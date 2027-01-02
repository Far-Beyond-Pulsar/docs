---
title: "Multiplayer in a game"
description: "How a networked Pulsar game works, from replication and prediction to dedicated servers, zones, browsers and voice chat."
order: 1
lastUpdated: "2026-12-31"
---

This page explains how a networked game built with Pulsar works: who decides what happens, what information is sent, how players join, how a dedicated server runs and what has been measured. Read it if you are making a multiplayer game or working on the networking code. Measurements at large scale are in [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing). Several people working together in one *editor* session is a different feature, described in [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions).

## The basic model

In Pulsar, the server is **authoritative**: its copy of the game is the true one, and players' machines, called **clients**, follow it. There are two ways to run a networked game, and both use the same networking code.

- A **listen server** (sometimes called "peer to peer") is one player's game that also runs the server in the same process. The other players connect to it. There is no network of equal peers, and the host is the authority.
- A **dedicated server** is a separate program built from the same project, with no window, renderer or local player.

A listen server is simply a dedicated server with a local player and a renderer added, so every rule is written only once.

Unless a section says otherwise, everything on this page is built. The main things that are not built are host migration and prediction of anything other than the player's own character and the vehicle they drive. See [Not built](#not-built) for the full list.

## One shot, seen from three machines

Ana and Ben play on a dedicated server. A message needs 50 ms from each of them to the server. Ana sees Ben and presses fire. What happens?

1. **On Ana's machine**, her own character reacts at once. Waiting for the server would make the game feel slow, so her machine **predicts** what her own input will do. It sends the input, not the result.
2. **After 50 ms the server** has the input. In its next tick it runs the same step for its copy of Ana. This copy is the true one. The server decides whether she may fire and whether she hits, and it lowers Ben's health. Ben has run on since Ana saw him, so the server looks for him where he was on her screen ([Judging shots by what the player saw](#judging-shots-by-what-the-player-saw)).
3. **Ben's health is a replicated field.** The server sends the change to every player who should know of it. Nobody sends it to a player on the other side of the map, for whom it is of no interest.
4. **After another 50 ms Ana sees it.** If the server's Ana stood somewhere else than she thought, her machine moves her there, softly where it can.

Two things follow for your own game. A rule such as "a shot costs one bullet" runs on the server, because a player can change the program on their own computer. And a player never says "I hit Ben". They say "I pressed fire", and the server finds out the rest.

The sections below take these parts one by one: roles, what replicates, the server's tick, interest, prediction and joining. The dedicated server, worlds on several servers and voice come after that.

## Where the code is

| Part | Where it is |
|---|---|
| Differences between states, segments, interest and budgets, with no socket or clock | SceneDB, in `pulsar_scenedb::cells` |
| Sockets, encryption, channels and congestion control | `crates/core/pulsar_net` (the editor's sessions use its `secure`, `udp` and `stream` modules) |
| The game's side: roles, spawning, values, remote calls and zones | `crates/core/pulsar_game/src/net` |
| Taking a remote movement step for a character | `pulsar_scene_model::piloted` and the character and physics plugins |
| What a player asks of something else they drive | `pulsar_scene_model::helm` and that thing's plugin, such as the vehicles plugin |
| The server program | `pulsar_game::server`, built by `pulsar_package` |

## Roles

Each running game has a role, held in a session resource called `NetRole` next to `SessionKind`. The roles are `Standalone` (no network), `ListenServer`, `DedicatedServer` and `Client`. Code asks one question of it: `has_authority()`, which is true on a server and in a standalone game.

Objects with a special role in a session exist in different places:

| Session role (class) | Exists on | Sent to |
|---|---|---|
| Game Mode | The server only | Nobody |
| Game State | The server and clients | Everyone |
| Player Controller | The server and its owner | The owner only |
| Player Character and other objects in the world | The server and clients | Whoever interest selects (see below) |

On a listen server there is only one world. The host's player is read and drawn directly from the authoritative state, with no prediction and no connection back to itself. This costs nothing extra. Its risk is bugs that only remote clients see, so the multi-process tests always include a remote client.

## Saying what replicates

To **replicate** something is to keep it the same on the server and clients by sending it over the network. Nothing replicates by default. A field, component or class variable must opt in, and everything else costs no bytes and no processing time.

```rust
#[replicated]                          // server to everyone relevant
health: f32,
#[replicated(to = owner, on_change = on_ammo)]
ammo: u32,
#[replicated(lossy, step = 0.01)]      // high rate, newest wins
aim_yaw: f32,
```

The class derive macro reads the attribute and registers it through reflection, the same registry that the editor's per-field collaboration rules use. The names for the conditions follow SceneDB's replication types. The attribute is mapped onto `pulsar_scenedb::cells`: numeric fields become numbers in a layout, stored at reduced precision (**quantised**), and everything else goes as reliable messages, encoded once per object. The `Transform` (position, rotation and scale) of an entity marked as replicated also replicates, with its own quantisation.

**Remote calls** let one machine ask another to run a method. Mark a method with `#[remote(server)]`, `#[remote(owner)]` or `#[remote(all)]`, reliably or not. A call to the server is checked there: the caller must own the target, calls are rate limited and arguments are bounded.

In Blueprints (Pulsar's visual scripting), a variable has a "Replicated" setting and a change event, custom events have a "Runs on: server / owner / everyone" setting, and there is a `Has Authority` node. Scripting languages get the same features through `ModuleBuilder`.

Only the server can **spawn** (create) and **despawn** (destroy) replicated objects, and these messages are reliable. A client that tries to spawn a replicated class is told it is an error. Objects placed in the level are matched by their stable id, while spawned ones get a `u32` network id assigned by the server.

## One server tick

The server advances the game in fixed steps called **ticks**. Each tick does the following:

1. Read incoming datagrams (network packets) and queue each player's inputs by tick.
2. Run the simulation (scripts, component ticks and physics) at the fixed rate.
3. Capture the changes once, using a combined change cursor, into one snapshot shared by all players.
4. For each player, in parallel, choose what is of interest, apply the byte budget and build a datagram.
5. Send.

A client sends its inputs (repeating them until the server acknowledges them), predicts the movement of its own character, corrects that prediction against the server's state and shows everyone else three of the server's updates in the past (`TickInterp`), which is 100 ms at the usual 30 updates per second. When the server's machine has too much to do and it sends fewer, the client notices and shows everyone moving at the server's pace, so they move slowly but evenly. The network thread does no simulation and never locks the world for writing.

### Prediction

**Prediction** means that a client acts on its own input immediately instead of waiting for the server. A client predicts the character its player controls and corrects it from the server's answer, as described in [Players, calls and control](#players-calls-and-control). It also predicts what a plugin moves for its player, such as the car they drive ([Control of vehicles and other things](#control-of-vehicles-and-other-things)). Everything else is shown slightly in the past. Predicting the bodies that a character or a car touches, or a whole class of bodies, is not built.

## Interest: what each player is told about

The server does not send every object to every player. A player is told about whole cells of a grid around its camera, set by an entry radius, an exit margin and a maximum number of objects. Near objects are sent more often than far ones, and within a byte budget the most overdue are sent first, as described in [Replication for many players](#replication-for-many-players). An object can be visible to everyone or to its owner only. A separate maximum viewing distance per class is not built.

A player's place is the camera only while they have no character. As soon as the server has a character for them, that character's place counts, whatever the client says. The camera of a player without a character, such as a spectator or someone who waits to play again, counts as they report it. The setting **Free Camera without a Character** (`free_view`) turns that off. Such a player then sees what is around the last place where the server had their character, and nothing nearby before the first. Turn it off when nobody should be able to look around the level without playing. A connection that has not yet said who the player is gets nothing nearby in either case.

An object that only the players near it are told of is seen up to a distance from the origin of the world, or of [the frame it is on](#things-on-a-planet-or-a-ship). The distance depends on the cell size, because the cells are counted in 32 bits along each axis. The server that players connect to, which is the gateway in a world of several servers, logs this distance when it starts.

| Cell size | Reach along each axis |
|---|---|
| 50 m (the default) | 107 million km, about 0.7 of the distance from the Earth to the Sun |
| 100 m | 215 million km |
| 1,000 m | 2.1 billion km |
| 4,096 m or more | 8.8 billion km, which is the most |

An object further out leaves what players see, and is sent again when it is back within reach. The same happens while its scale is above 524,288 along any axis, so a planet should not be a small sphere scaled up to its size. A player keeps their own character on their own machine, so that they can bring it back. An object whose position, rotation or scale is not a finite number stays where players last had it. The log names the first objects to which this happens and says which value was wrong. After that it only names one now and then, with the count so far.

### Things on a planet or a ship

A player is told where something is relative to what it is on. A planet that flies at 30 km/s would otherwise change the position of everything on it in every tick, and a machine that shows the planet a moment later would show its things in the wrong place.

What a thing is on is the first of these that applies:

1. Its parent in the hierarchy.
2. The ship whose [physics grid](/docs/engine-dev/scene-data/physics-grids) it is inside.
3. The [rigid frame](/docs/engine-dev/scene-data/frames) whose gravity pulls it the most. It is let go a little further out than it is taken, so that something at the edge does not go back and forth.
4. The level.

A crate that lies on a flying planet therefore sends nothing. Two players on two planets, 150 million km apart, each see their surroundings to within 3 mm.

- **Everyone is told where the frames are.** A frame that is replicated sends its pose, velocity and spin to every player, and each machine works out its way from there. A new pose is sent only when that way is wrong by more than 1 mm or a billionth of a radian.
- **The server sends its game time** while a frame moves. A player's machine shows the frames, and what is on them, at the same moment of that time.
- **When something changes what it is on**, the positions it came from are converted too. It is seen to walk on evenly when it steps off a ship. An object that rests goes with what it is on until the moment it is put under something else, and stays there from then on.
- **A player's own character** is said to stand on its planet or in its ship. The server's machine and the player's show the planet at different places, and agree about the spot on it. The player is not set back for how the planet flies.
- **A shot** is judged where the shooter saw the target relative to the ground of the shooter.

Give the object of the frame a `ReplicationComponent`, so that players hear of its pose. Scripts have nothing else to do: `Transform` is still where a thing is in the level, or under its parent. These limits remain:

- A frame that something steers, such as a ship under thrust, has a new pose in every send, about 140 bytes for each player.
- Something on a frame that a player's machine does not have yet is shown once the frame is there.

All of this also holds in [a world on several servers](#planets-that-move).

The tests are `net/frames_tests.rs` in `pulsar_game` and, with real physics and a bad network, `plugins/installed/tests/integration/planets_players.rs`.

## Starting a session, and what replicates

You can start a session from a script, from the command line, from Rust or from the editor's play controls.

### From a script

A main menu made in Blueprints uses the nodes of the **Multiplayer** category. Scripting languages call the same functions as `session::host` and so on.

| Node | What it does |
|---|---|
| **Host Game** (port, password, level) | Becomes a listen server and starts the level. Port 0 means the project's port, and an empty level starts the current one again. |
| **Join Game** (address, password) | Asks the server at `host:port` to take you. Instead of an address you can give what a [session service](#session-services) uses, such as the host's join code. |
| **Get Join Code** | On a host, what players give to **Join Game** when they do not know its address. It is empty without a session service, and until the service has answered. |
| **Find Games** | Asks the session service for games to join. The event **GamesFound** answers. |
| **Ask Server** (address) | Asks the server at `host:port` what it is, without joining it. The event **ServerAnswered** answers. |
| **Get Found Games**, and **Get Found Game** Name, Level, Version, Players, Max Players, Ping, and **Does Found Game Have Password** | What the last search found. The first gives a list of addresses for **Join Game**. The others take one of them. |
| **Invite Friends** | Opens the session service's own window for inviting friends, if it has one. |
| **Leave Game** (level) | Leaves the session, or stops hosting it, and goes on alone in the level. Name your main menu here. |
| **Get Session State** | `offline`, `hosting`, `joining`, `joined` or `lost`. |
| **Get Remote Player Count** | On a server, the number of players on other machines. |

Hosting starts the level over, so that the server has seen everything that happened in it. Joining changes nothing until the server answers. Then your level ends and the server's level loads. The server also sends a number made from what its level file holds, and a player whose file holds something else leaves the session with the kind `version`. Carriage returns are not counted, so a checkout on Windows matches one on Linux. A level that is played from unsaved changes in the editor, or a sublevel, is not compared. Your game instance and its widgets stay, so a "Connecting" screen keeps working.

These events report what happened. Handle them in the game instance, because the level usually changes right after.

| Event | When |
|---|---|
| **SessionStarted** (hosting, error, kind) | A session you asked for began, or could not. The error is empty when it worked. |
| **JoinCodeChanged** (code, error) | The game you host has a join code now. If the code is empty, there is none, and the error says why. Players who know your address can still join. |
| **GamesFound** (count, error) | A search was answered. The error says why the service could not search, and is empty when it did. |
| **InvitationAccepted** (address) | The player accepted a friend's invitation outside the game, or the invitation started the game. Ask the player if you need to, then call **Join Game** with the address. Nothing joins by itself. |
| **ServerAnswered** (address, game, version, compatible, players, max players, password, ping, error) | The server asked with **Ask Server** answered, or did not. |
| **SessionEnded** (reason, kind) | The session is over. The reason is empty when you left yourself. |

The error and the reason are sentences for a player. The **kind** says the same to the game, so that it can offer the right thing: it is empty when nothing went wrong, and otherwise one of these.

| Kind | What happened |
|---|---|
| `busy` | There already is a session, or one on its way. |
| `address` | The address is none, or its port is taken. |
| `setup` | The game could not set the session up, such as a level that did not load. |
| `no_answer` | Nobody answered. A wrong password looks like this too. |
| `lost` | A session that was up went quiet. |
| `closed` | The server ended the session, or left. |
| `version` | The server runs another version of the game, or its level holds something else than the level of the player. |
| `full` | The server has no room. |
| `turned_away` | The server or its moderator turned the player away, in their own words. |
| `identity` | The player could not be told apart or did not prove who they are. |
| `service` | The session service could not do its part. |

No password is in an event or in the log.

### What a server says before a join

**Ask Server** shows a player a server before they join it, as **Find Games** does for a service's games. The answer has the project's name, the version of the server's build, how many players are on other machines and how many may be, whether joining takes a password, and the time there and back. **compatible** is true when the project's name and the network protocol are those of the asking game. **version** is what the game set as its version, and is empty in a game run from the editor. A server that does not answer within three seconds is reported as not heard from. A gateway of a world in zones counts only its own players.

The question is for an address. A join code or another address of a session service cannot be asked. The answer is not sealed or signed, and anyone who can reach the port can ask, so take it as a hint of what a join would find.

When the server goes away, the client's state is `lost` and its world stops changing. Call **Leave Game** to return to your menu.

### From the command line or Rust

Call `TickLoop::host` or `connect`, or pass `--listen [PORT]`, `--serve [PORT]`, `--connect HOST:PORT` or `--password TEXT` (also `PULSAR_NET_PASSWORD`) to a built game. The arguments work in a game with a window and in one that runs without. With `--listen`, a game with a window is a listen server: its player plays along. With `--serve`, nobody plays on the server. `--connect` also takes what a session service uses as an address, such as a join code. `--session-service NAME` names the service to use instead of the project's, and `none` means none. Arguments that begin with `+`, which a store may add when it starts the game, are left to the store's plugin. To try a worse network, add `--net-latency MS` and `--net-loss PERCENT` to a game that connects.

### From the editor

Choose a session type, the number of players and the network conditions in the multiplayer panel of the toolbar. **Play** and **Build & Run** then start one game window for each player on your machine, on the project's port. A dedicated server gets one more window of its own. The simulated latency and loss apply to the connections of the clients. With **Client**, one game joins a server that already runs on your machine.

A session in the editor always runs as built games in their own windows, also for a project whose gameplay is only scripts. The first run therefore compiles the game. The **Server tick rate** choice in the panel does nothing yet: the server uses the project's setting.

### Session services

A server is reached at an address. A player at home has none that others can call, and nobody likes to type one. A **session service** brings players together in some other way: with a store's lobbies and invitations, with a list of games, or with a code. The engine knows no such service. A plugin brings one, and **Host Game**, **Join Game**, **Find Games** and **Invite Friends** use it.

| Plugin | Service | How players meet |
|---|---|---|
| Join Codes (`pulsar.join_codes`) | `codes` | The host reads out a code. See [Joining by a code](#joining-by-a-code). |
| None | `none` | By address, as in a home network or with a rented server. |

Two settings on the Multiplayer page choose:

- **Session Service** is the short name of the service. When it is empty, the game uses the first one, by name, that is set up. With `none`, players join only by address.
- **Who May Join** is `Everybody`, `Friends` or `Invited Only`. A service that knows friends or lists games follows it. Join codes do not need it, because only the players you give the code to can join. A service that lists games shows only those that everybody may join, so with `Friends`, the default, **Find Games** does not find a game hosted this way.

A service never stands in the way of hosting. If it does not work, for example because the store's program is not running, the game is hosted by address and **JoinCodeChanged** brings the reason. Whoever knows the address can always join beside it.

#### Writing a session service

The contract is the crate `crates/core/pulsar_sessions`. A plugin's root adds one registration:

```rust
p.add(pulsar_sessions::SessionServiceRegistration {
    origin: p.origin(),
    name: "lobbies",
    label: "My Lobbies",
    service: &MyLobbies, // implements SessionService
});
```

| `SessionService` | What it does |
|---|---|
| `readiness` | `Ready`, `Off` (not set up in this project, or not for this kind of run) or `Failed` with the reason |
| `host` | Takes the game's bound socket and announces the game. It returns an `End`, or an error that gives the socket back. |
| `takes`, `join` | Whether an address is this service's, and the way to the game there |
| `find` | Looks for games. Leave it out if the service has no list. |
| `invitation` | An invitation that the player accepted outside the game |

An `End` has two halves. The `way` is a `Datagrams`, the engine's trait for anything that sends and receives datagrams. The game's encryption, password and congestion control run over it as over any network, so a service sees only sealed packets. The way that `host` returns also passes on what arrives at the socket, which is why joining by address keeps working. A player who comes through the service and has no address gets a made-up one from `peer_address`.

The `session` is the service's part while the session lasts. The game asks it for `news` in every tick, tells it the level and the number of players with `describe`, and drops it at the end.

Nothing in a service may wait. The game thread calls the service and the session, and the network thread uses the way. A service that needs time answers `Asking` first. Packets sent before the way is found may be lost, because the game sends them again.

`pulsar_game/src/net/online.rs` is the game's side. `pulsar_game/src/net/online_tests.rs` has a complete small service in memory, and `plugins/vendor/join_codes/src/service.rs` is a real one.

### Joining by a code

A player at home usually cannot be called from outside. Their router only lets in answers to something that went out, so a friend who types the host's address reaches nothing. A **join code** solves this: the host reads out eight letters and digits, such as `7KQ2-M9XD`, and the friend gives them to **Join Game** in place of an address.

The Join Codes plugin does this, for games that no store brings together. It needs a **relay**, a small server on the internet that both players can call. The relay is the program `join_relay`, which you run yourself. [The plugin's README](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/tree/main/plugins/vendor/join_codes) says how. There is no public relay that every project may use. Without one, hosting works as before and there are no codes.

1. Run `join_relay` on a server with a public address, and open UDP port 7000.
2. In Project Settings, on the Join Codes page, enter its name or address in **Relay Server**. A server can also take it from the environment variable `PULSAR_JOIN_RELAY`.
3. In your main menu, call **Host Game**. When **JoinCodeChanged** arrives, show its code.
4. Give your **Join Game** screen one text field. It accepts a code or an address. A code may be typed in capitals or small letters, with or without the dash.

A dedicated server gets a code in the same way, and writes it to its log.

#### What the relay does

The code is in `plugins/vendor/join_codes`: `net/` has the protocol and the part of each end, `src/` is the session service, and `server/` is the relay.

```mermaid
sequenceDiagram
  participant H as Host
  participant R as Relay
  participant P as Player
  H->>R: open a game
  R->>H: your code
  P->>R: join, with the code
  R->>P: where the host is
  R->>H: where the player is
  P->>H: joins through the relay
  H-->>P: knocks at the player's router
  P-->>H: knocks at the host's router
  P->>H: continues directly
```

- **The game starts through the relay at once**, whatever the routers do. Meanwhile both ends send small packets straight to each other. Each router then sees an answer to something its own player sent, and lets it in. This is called **hole punching**.
- **When a packet has gone both ways, the relay is no longer used** for the game. The connection does not notice the change. If the direct way stops working, the relay carries the game again after 3.5 seconds.
- **Some routers do not allow this**, for example when both use a different port for each address they call. Those games stay on the relay.
- **Players in the host's own home** connect inside the home network. The relay tells two players their addresses at home only when both have the same internet address.
- **A code belongs to its host.** It is made from a secret that only the host's game has, and is different for each session. If the relay restarts, the host has the same code again within seconds, and running games continue.
- **Guessing is slow.** There are about a million million codes, and one address may try 5 a second.

#### What the relay can see

The players' packets are encrypted between them, so an honest relay cannot read them. It sees who plays with whom, and how much they send. If you do not trust whoever runs the relay, set a long password. Without one they could pretend to be the host, and they could find a short one by trying many guesses.

A player who joins with a code learns the host's internet address, and the host learns theirs. This is true of every game that a player hosts.

#### Tested, and not tested

The tests in `plugins/vendor/join_codes/net/src/tests.rs` simulate homes behind several kinds of router. Two games were also run in two separate networks on one machine, each behind its own Linux router that translates addresses:

| Routers | Joined after | Way the game took |
|---|---|---|
| Keep one port for each player | 0.3 s | Directly. Only a short message every 5 seconds still went to the relay. |
| Use another random port for each address | 0.3 s | Through the relay |
| The direct way is blocked during the game | 0.3 s | The relay took over, and the player stayed in the game. |
| The relay restarts during a game that needs it | 0.3 s | The player stayed in the game. |

Real home routers and mobile networks have not been tried.

Not built: joining by code from a browser, codes for a world on several servers (its gateways have public addresses), and one address for several relays.

### Passwords and roles

Without a password, traffic is still encrypted, but anyone may join and a player cannot check that the server is the one it claims to be. Set a password when that matters. A password should be long, because a short one can be guessed. The role is available as `NetRole` (`has_authority()`), and a client spawns no game mode.

![Project Settings, Multiplayer page, with port, player limit, rates and bandwidth budget](/docs/assets/multiplayer-game/01-settings.png)

*The multiplayer settings of a project.*

`TickLoop::replicate(entity)` marks an object for replication. Its spawning, despawning and stored transform then replicate. Level objects are matched by stable id, and interest is measured by distance from the camera that the client reports. Every tick, a client overwrites the transforms of other objects with the server's values, shown about 3 sends in the past (`net::shown`), except for its own character. Rotation and scale are sent in fixed steps, and the size of the position step is a setting.

The test `pulsar_game/tests/integration/multiplayer.rs` covers this with 100 objects, two clients and a late joiner, all in one process over a loopback connection. Packet loss is covered by the `pulsar_net` tests. The tool `tools/net_bots` measures how much load a server can take; see [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing).

### Limits

- Scripts still run on clients, including `world::spawn`, which creates an object that exists only on that machine. Use `game::has_authority` (see [Replicated variables and properties](#replicated-variables-and-properties)).
- A replicated child object sends its transform relative to its parent, and is under the same parent on the player's machine. This includes one that is spawned at run time, also in a world on several servers.
- A plain object spawned from nothing has no mesh on the client. Only class instances and level objects look right.

## Replication for many players

Replication is built for servers with hundreds of players. There is no shared copy of the world, the data is divided into segments per grid cell that no two threads share, and the cost for each player depends only on what is near that player. The core is in SceneDB (`pulsar_scenedb::cells`), which knows nothing about sockets or clocks, and `pulsar_game::net` connects it to the game. The module `pulsar_scenedb::cells::world` does the same for the `#[replicate]` fields of any `World`, but the game has its own rules about who replicates what and uses the core directly.

```mermaid
flowchart LR
  subgraph game["game thread"]
    g["read what changed<br/>write it into blocks<br/>send orders (channel)"]
  end
  subgraph frame["frame"]
    f["the blocks of bytes<br/>that changed, moved"]
  end
  subgraph net["network thread"]
    n["(and its helpers)<br/>keeps 32 versions of each segment<br/>per player: what is in range and due<br/>per segment: one diff for each baseline in use<br/>per player: copy its diffs, seal, send"]
  end
  g --> f --> n
```

**Segments.** The objects in a cell (50 m across) are stored in segments of a few slots. Each segment is a block of bytes holding a record of fixed size per object. An object that moves into another cell changes segment, but only a little past the edge, so that an object standing on the edge does not flip back and forth. Positions are whole steps from the corner of the cell, so they are as precise 100 km away as at the origin.

**Frames.** Objects that are on a planet, on a ship or under a parent are kept in cells of their own for each such frame, in its coordinates (`Publisher::set_in`). The server tells the network thread where each frame is in the world (`Fanout::set_anchor`). A frame that moves therefore changes no segment, while how near a player is to an object is still measured in the world. The key of the frame is sent once with each segment that is new to a player, and takes one byte for the level.

**Publishing takes no lock.** The game hands the network thread a `Frame` containing the blocks that changed, which then belongs to that thread. Four frames may be waiting. Beyond that, changes stay with the publisher until there is room, so a slow network thread costs a bounded amount and receives the newest state. A segment in which nothing changed is not included.

**The game never waits for the network.** `net::server` runs in the tick, reading transforms and publishing them. `net::delivery` is a separate thread. When it is slower than the game, it skips the ticks it has been overtaken by.

**Differences are computed once.** What is sent is which bytes of a segment's block differ from a version the client already has, as offsets and new bytes. Players who have the same version get the same difference, so in a crowd the cost of encoding does not grow with the number of players.

**Rates depend on distance.** A segment in the nearest third of the radius is due in every send, one in the next third in every second send and one in the farthest in every fourth. Within a player's byte budget the most overdue segments go first, so nothing is starved.

**Lost datagrams are not repeated.** A client acknowledges which datagrams arrived, and the next data is built on what the client has. Something that has stopped moving is sent again once its datagram is known to be lost.

**Reliable messages** say which objects exist (`Spawn`, encoded once per object), which ones left and which level objects were destroyed. A client creates an object once both its introduction and its state have arrived.

**What a client reads cannot reach outside a block.** Every difference in a datagram is checked against the size of its block before any byte of it is written, in safe code, into the client's own copy and never directly into a `World`. Both sides compare a fingerprint of the layout when a client joins (`Welcome`). The server reads no differences from players.

The limits are 2^17 segments, 32 versions of each, 64 datagrams in flight per player, 4,096 players and 65,536 destroyed level objects remembered for those who join later. When more than that are destroyed, the log says so once, and players who join from then on still see the objects that are destroyed afterwards.

Not built: velocity in the blocks (so a steadily moving object still changes on every send) and sending many datagrams per system call. See also [Replicated variables and properties](#replicated-variables-and-properties), [The transport](#the-transport) and [One world on several servers](#one-world-on-several-servers).

## Replicated variables and properties

This section covers what an object tells clients about itself besides where it is. The core is also `pulsar_scenedb::cells` (`Value`). The game's part is `pulsar_game::net::fields` (what is said) and `scripting/driver/mirrored.rs` (what a client does with it).

### What is replicated

- A class variable with "Replicated" set in the variable details of the Blueprint editor, or `@replicated()` on a TypeScript field. "When it changes" (`@onChange("method")`) names an event that runs on clients when a new value arrives. It runs at most once a frame, after all of the frame's values are in place, and does not run on the server.
- The match: its phase, clock and result, which the server tells every player ([match phases](/docs/engine-dev/gameplay/gameplay-framework#match-phases)). Nothing has to be marked.
- A component property marked with `#[property(replicated)]`. So far these are `HealthComponent.health` and `max_health`, a light's `enabled`, `intensity` and `color`, and what a `VehicleComponent` is made of and how its pedals, gear and engine are.

An object replicates when its class has a replicated variable, when it has a `ReplicationComponent`, or when Rust code called `TickLoop::replicate`. The component can also turn replication off, and it says who receives the object: nearby players or everyone. The game state is always replicated to everyone, and a client mirrors it rather than spawning its own.

### How a value travels

Values travel in the same datagrams as the segments, encoded once for everyone who receives them. A lost value is not repeated as such: it is sent again with whatever value it has by then. A client can therefore miss a value that was soon overwritten, but it never ends up with an old one, because every value carries the tick at which it was said.

An object's `Spawn` message says how many values belong to it, and the object is created once they have all arrived, so its first `begin_play` already sees them. A value too long for a datagram goes as a reliable message, and one over 16 KB is refused.

A variable is compared once a tick with what was last sent. Properties are read only when their component has changed. A client that writes a replicated variable itself gets the server's value back within 8 frames. A property that it writes stays until the server's next change, so plugins should ask who is in charge before writing one. The server and the client must have the same class: `Spawn` carries a hash of its replicated variables, and values for a class that differs are refused.

In scripts, `game::has_authority` ("Has Authority") is true on the server and in a game without a network. Rust code and plugins call `pulsar_class::replication::has_authority(world)`; `HealthComponent` takes damage only where this is true.

Not built: sending only the changed parts of arrays, a rate or priority per variable, and exported Rust actors with replicated variables (the export refuses such a class). Load test runs gave the same numbers with replicated values in place, although the test bots' objects say no values.

## Players, calls and control

### Players

Everyone in a session has a number. Number 0 is the server's own player, and also the player in a game without a network; others receive theirs when they join. Once a client is ready, the server spawns a player controller and a character for it, a little apart from the others. They are destroyed when the player leaves and return when the player comes back (see [What stays of a player](#what-stays-of-a-player)).

An object belongs to a player when it, or an object above it in the hierarchy, has an owner (`pulsar_class::replication::{set_owner, owner_of}`, with the nodes "Set Owner", "Get Owner" and "Is Mine"). A client is told only about what is its own. A player's controller goes to that player only, and the game mode goes to nobody. A variable replicated "To its owner" follows ownership: a new owner is told, and the previous one stops hearing about it.

### Calls between machines

A Blueprint event has "Runs on" (Where It Is Called, Server, Owner or Everyone) and "Delivery" in its details. TypeScript has `@runsOn("server" | "owner" | "everyone")` and `@unreliable()`. A call is made like any other. The compiler puts one native call at the start of such a function (`remote::here`), which decides whether to continue on this machine or to pass the call on, so every way of calling the function is covered. The server refuses these from a client:

- a function that does not run on the server, or that the class does not have;
- a call on an object that the client does not own;
- arguments that do not read as the function's arguments, or that are longer than 4096 bytes;
- more than 60 calls a second.

Each refused call is dropped. The log names the player at most once every 10 seconds, with the number of calls that were refused since, so a client that sends too much cannot fill the log.

### Judging shots by what the player saw

A player sees the others where they were a moment ago. Another player who sprints at 7 m/s has run 1.4 m further by the time a shot over a connection with 50 ms of delay each way reaches the server. Without a remedy, a player with a slow connection would have to aim in front of everyone. **Lag compensation** is the remedy: the server looks for the others where the shooter saw them.

It needs no work in a Blueprint or a TypeScript class. Make the shot an event that runs on the server, and give it the start and the end of the shot. The fields of an event are numbers, so each point is three of them. Every raycast, sweep and overlap in that event, and in what it calls directly, then finds the others where that player saw them. The same event finds them where they are when the server itself calls it.

It works in three steps.

1. Every call from a client carries the moment that the client was showing, as a fraction of a server tick.
2. The server keeps where the objects it replicates stood, for as long as the setting `lag_compensation_ms` says. It keeps where each stood on its planet, ship or parent, so a target on a planet is found where the shooter saw it on the ground. An object that has not moved there is not kept again.
3. While the server runs the call, physics queries made with `Filter::as_seen(world)` treat each object that has moved since as standing where it stood then. The `physics::` functions of scripts all do so. Rust code that decides what a player hit must call `as_seen` itself.

No object is moved for this, so nothing else in the tick sees the past. The query is carried to each such object instead. The player's own character stays where the server has it, and so do whatever that character stands on and the vehicle the player drives, because a player sees these without delay. In [a world on several servers](#one-world-on-several-servers), the gateway translates the moment into the time of the server that runs the call.

There is a price, which every game with lag compensation pays. A player who has already reached cover can still be hit, because the shooter saw them outside it. The setting limits how long this lasts: when a shot is older than the limit, the server looks as far back as the limit and no further. With 100 ms of delay each way, a shot is about 350 ms old when the server judges it. If its message was lost once and sent again, it is about 700 ms old, and at the default limit it can miss a runner. It is **Lag Compensation (ms)** in the project settings, 400 by default, and 0 turns lag compensation off. A client can lie about the moment it saw, but it cannot reach further back than the setting.

These things are found where they are now, and not where the player saw them:

- the shape of a character and the pose of its animation, so a player who has just crouched is judged by the crouching shape at the earlier place;
- terrain, and loose bodies that belong to no object;
- pushes and blasts, which act on bodies in the next physics step;
- the queries of 2D physics.

The code is in `pulsar_scene_model::past` (what is kept), `net/capture.rs` (keeping it), `scripting/driver/calls.rs` (running a call in the past) and the `queries.rs` of the physics plugin (finding objects there).

### Control of characters

A player's machine does not wait for the server before walking its character, and the server believes nothing the machine says about where the character is. Both play the character through the same numbered steps of 1/60 of a second, made from the same nine bytes describing what the player is asking for (direction, view, jump, crouch and sprint). These bytes are called **asks**. The rules live in `pulsar_scene_model::piloted`, which is where three parts that do not know about each other meet:

| Part | On the player's machine | On the server |
|---|---|---|
| Network (`pulsar_game::net`) | Sends the asks that the server has not answered, again with every new one. | Takes them as asks for that player's own character, whichever it is, and answers with where the character stood. |
| Character plugin | Makes a step from what the player is asking now. | Makes the same step from what was asked. |
| Physics plugin | Plays the step at once. When the server's answer differs by more than 1 cm, it goes back there and plays the later steps again. | Plays the step. |

A correction is not seen as a jump: what is shown glides to the corrected position with a half life of 0.1 seconds, unless it is more than 3 m away. The server plays asks at no more than 1.05 times its own clock, with half a second to catch up, so sending asks more often does not make a player faster. Of the waiting asks it keeps the newest 32. After 0.25 seconds without one, the character stands still, and falls if there is nothing under it.

Any nine bytes are asks that a player could make. An ask contains no speed or position and does not say which character it is for. Speeds are the server's: a client that changes `walk_speed` itself is corrected. For that reason, sprinting is expressed as `sprint` and a `sprint_speed` on the character.

A character in the air keeps its momentum while up turns under it, as on a jump from one round body to another. What it keeps besides its walking speed is `drift` in `Stand`, the record of how it stood after a step, so that a correction starts from the same speed. It is gone when the character lands or swims. Saved games do not hold this record.

An animation that moves its character (root motion) is part of the same steps: each machine puts what its own animation did into the step it makes, and a correction plays it again. The server's Montages play on every machine. See [networked root motion](/docs/engine-dev/gameplay/animation#networked-root-motion).

Input events run only on the player's own machine. If the server published them again, a Blueprint graph would run its input twice for one key press. What a key does for everyone goes through an event that runs on the server, while walking, looking, jumping, crouching and sprinting travel as asks.

Everything that the server moves carries `pulsar_scene_model::motion::Mirrored` on players' machines, along with the speed at which it appears to move. A character controller with this mark does not fall or walk there. It only takes on its size and reports whether it stands on something, and the character plugin tells the animation how it is moving. `CharacterComponent.crouching` is replicated, so others see a crouch. `PlayerInputComponent` listens to this machine's input devices only on objects owned by the local player and on objects owned by nobody.

### Control of vehicles and other things

A plugin can let a player steer something that is not a character. It puts `pulsar_scene_model::helm::Helm` on the object on both machines. On the player's machine the plugin writes what the player holds down into it, in at most 200 bytes that only the plugin understands. The network sends that at least 60 times a second, whether it changed or not, and up to 120 times when it did. The newest one counts. The server takes it only from the player who owns the object, and the plugin there reads it. In a world on several servers, a gateway passes it on to the zone that has the object.

The server alone decides how the thing moves, but its player does not have to wait for that. Two more parts of `Helm` let a plugin predict:

- **`go_ahead`**, on the player's machine, says that the plugin moves the object itself. The network then does not put the object where the server had it.
- **`answer`**, on the server, holds at most 128 bytes about how the object really moved. The network brings them to the owner only, and the plugin there reads them with `take_answer` and corrects what it had wrong.

A plugin that uses neither shows the object to its owner as to everyone else, with the delay of the network.

The vehicles plugin (`vehicles_component::online`) is the example:

| Machine | What it does with a vehicle |
|---|---|
| The server | Simulates it. The pedals are those of the player who owns the object, or of the server's scripts and NPCs if nobody does. After 0.25 seconds without a word from its player, the throttle, brake and steering are released. When the player stops owning it, the server applies the brake. |
| The owner's machine | Simulates it too, at once, with the player's own pedals. It sends the pedals, steering, handbrake, clutch and gear of each physics step, and corrects the vehicle from the server's answers. |
| Every other player's machine | Shows it where the server has it. |

Both machines that simulate a vehicle play the same numbered asks, one for each physics step. `vehicles_component::course` holds the rules:

1. The owner's machine keeps how the vehicle stood before each ask: its position, rotation and velocities. It sends the asks that the server has not answered, up to 32, so a lost datagram does no harm.
2. The server plays one ask per physics step, in order, so sending more of them does not make anybody faster. When one is late it goes on with the last one. If asks are late repeatedly, it waits one step longer for them from then on, and if they always wait, it waits one step less.
3. The server answers with how the vehicle stood before the ask it played.
4. The owner's machine compares that with what it kept for the same ask. If it differs by more than 5 mm, 0.003 radians, 0.05 m/s or 0.05 rad/s, the vehicle is moved by a part of the difference over about 0.1 seconds, and the next answers tell what is left. If it differs by more than 3 m or 1 radian, all of it is corrected at once.

A character goes back and plays its later steps again. A vehicle does not, because that would take the whole physics scene back with it. Instead, everything that it did since the compared ask is moved and turned together with the place where it was then. On the same ground, this gives the place that playing the steps again would give. If the ground differs, the next answers correct the rest.

An answer is as old as the way to the server and back, and the springs and tyres may have put the difference right by then. This is why only a part is corrected: 80% of the place on the ground and of the heading, and 40% of the speeds along the ground. Of the height and the lean, which swing on the springs, it is a smaller part the older the answer is: 25% for an answer that is 0.2 seconds old, and 10% for one that is 0.5 seconds old. Correcting all of it made a parked car bounce half a metre high, because each correction pushed against a swing that was already over.

Physics applies the correction before a step, through `BodyDriver::place` in `physics_api::drive`, so the wheels find the ground where the vehicle now is.

Some vehicles are not predicted, and their driver sees them with the delay of the network. This applies to a vehicle that a joint holds to another body, such as one with a trailer, and to a vehicle in a physics grid, such as one aboard a ship. Two machines have the other body or the ship at different places, so their results never agree. `StepScene::is_free` says whether a body is one of these.

**Limit.** What a predicted vehicle hits is not predicted. The owner's machine has other cars where they were a moment ago, so a collision between two moving cars looks different there at first and is then corrected.

To show a vehicle, another player's machine makes its body kinematic, so that only the server's transforms move it. It runs the same tire, suspension and engine simulation under the body without applying any force. Wheels, skid marks, sounds and readouts come out of that, and only the pedals, the gear and whether the engine is on are sent for them.

### Measurements

The test `plugins/installed/tests/integration/multiplayer.rs` runs a dedicated server and four clients playing a Blueprint game over a link with 100 ms of delay each way and 5% packet loss. The players walk and sprint in four directions, jump and crouch.

| What was measured | Result |
|---|---|
| When a player's own character moves after input | In the same ticks. The server's copy moves 6 ticks (100 ms) later. |
| Corrections during 6 seconds of walking and sprinting | 1 per player, for the fall at the start. |
| A player's own character once it stands still | Exactly where the server has it. |
| Other players once they stand still | Within 2 mm (positions are sent in steps of 2 mm). |
| Longest step of a player's own character in a tick while sprinting at 7 m/s | 0.12 m, which matches 7 m/s. |
| A character that the server moved by 3.6 m | Within 1 cm on every machine within 2 seconds. |

A second test in the same file has one player shoot at the middle of another, who sprints up and down 8 m away, over the same link. With `lag_compensation_ms` at 1000, 10 of 10 shots hit. With 0, none of 4 did, because the runner was at least 0.8 m further when each shot was fired.

The test `a_driver_does_not_wait_for_the_server` in `plugins/installed/tests/integration/vehicles_multiplayer.rs` runs a dedicated server and two clients over the same kind of link, 100 ms each way and 5% packet loss. A tick is a 60th of a second. A car needs some ticks to get going even without a network, because the engine has to turn it first.

| What was measured | Result |
|---|---|
| Ticks from the pedal until the car moves for its driver | 12 to 13. Without a network it is 12, and before vehicles were predicted it was 42 to 43. |
| The same on the server, and for another player | 23 to 24, and 42 to 43. |
| The driver's way from the server's in 8 seconds of bends, up to 11 m/s | Within 3 mm in 3 of 4 runs, and 58 mm in the other. |
| The most the driver's car changed its step from one tick to the next in those bends | 2.2 to 2.3 mm in 3 of 4 runs, and 20 mm in the other. On the server it was 2.2 mm. |
| The driver's car and the server's, once it stands after a push that only the server knew of | 4 to 5 mm apart. |

### What is not built, and what is known

- Anything else that moves a player's character, such as a moving platform, another player or a push, is not predicted on that player's machine. It is corrected afterwards, which shows as a soft pull.
- Other players are shown 100 ms in the past. The server allows for this when it judges a shot, but not when two characters bump into each other.
- A character that turns its body on its own (`orient_rotation_to_movement`) turns independently on each machine. It is not corrected, and ends up the same.
- Where another player is looking is not sent, only how their body is turned.
- Bodies moved by physics, such as crates, still run in each machine's own physics and are moved back to where the server has them.
- A vehicle with a trailer or aboard a ship is not predicted on its driver's machine. It answers after the way to the server and back, plus the 100 ms that everything is shown in the past.

## The transport

The transport is the layer that moves bytes. `pulsar_net::game` uses one UDP socket with encrypted ("sealed") datagrams between a `Host` and its `Client`s. It has no threads and no clock of its own; its owner polls it. Its parts each live in a file under `pulsar_net/src/game`:

| Part | What it does |
|---|---|
| `door` | Decides who gets in: the join cookie, limits and the handshake. |
| `link` | One connection, which puts channels into datagrams. |
| `path` | Tracks which datagrams arrived, how long a round trip takes and what is lost. |
| `congestion` | Decides how many bytes per second a connection may send. |
| `reliable` (one level up) | Delivers messages that all arrive, in order. |

### Joining

A client says hello and receives a **cookie**: a message authentication code of its address and hello, computed with a secret of the host. Only a hello that comes back with its cookie is given a key exchange and memory, which nobody can trigger from an address that is not theirs. The reply is shorter than the hello, so a host is of no use for flooding somebody else. After that, one address (for IPv6, a /64 block) may begin 5 handshakes a second, 20 at once, and all addresses together 2,000 a second. Players on the server's own machine have no limit of their own. The cookie always costs one extra round trip, because a server that only asked for it while under attack would have a second way to join that was hardly ever tested.

The question of **Ask Server** is apart from the handshake. It is one datagram of 512 bytes of content, and the answer holds at most 256 bytes of status, so it too cannot flood anybody. Questions have the same limits as handshakes, counted separately. A server from before this was added does not answer, and can still be joined.

### Datagrams and loss

A datagram carries one of three things: pieces of the reliable channels, a piece of state, or a message sent once. Each may also carry an `Ack` (the newest datagram received, the 63 before it and how long the answer waited), so most acknowledgements cost no datagram of their own. State that has been overtaken is dropped on arrival. Other data that arrives late is accepted, once.

A datagram is judged lost when three later ones have arrived, after 1.25 round trips or after silence. What is then repeated, immediately, is only the part of the channel that was in it.

There are two **channels**. `Main` carries what the game cannot continue without: spawns, calls and the level. `Bulk` carries values too long for a datagram, so that a long value does not hold up a call.

### Congestion control

A game sends few bytes but needs them early, so the transport watches the queue along the route and not only packet loss.

- A queue is detected when a round trip is more than 30 ms (or a quarter) longer than the shortest of the last ten seconds. The sender then sends less than is arriving until the queue has gone.
- Loss counts only when it is higher than usual for that link. A radio link that loses 20% of what is sent keeps its rate.
- A cut in rate is also a test: if a queue or a loss stays the same after five rounds of sending less, something else is causing it, and the rate goes back up.
- The rate starts at 120 kB/s, grows only while the game has more to send than it may, and stays between 4 kB/s and 8 MB/s. The project's "Budget per Player" setting is a second limit.
- When nothing arrives at all, an eighth of the rate continues to be sent, so that the end of an outage is noticed, after which the limit is found again.
- While state is waiting, reliable messages get at most half of the rate, and they are always guaranteed their share.
- Unreliable calls and voice are of no use later, so they are sent even when the rate allows nothing more. They use up what state may send, but not the share of the reliable messages, so a call that must arrive still leaves when a cut takes the rate below what voice needs.
- `Viewer::pack` receives what the link can take at that moment. What does not fit is sent later, the most overdue first.

### Socket buffers

The sockets ask the operating system for buffers of 8 MB. Linux grants at most `net.core.rmem_max` (often 208 kB), so a busy server should raise it: `sysctl net.core.rmem_max=8388608`, and likewise `wmem_max`.

Measurements are in [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing) under "Slow links and fake joins".

### Not built

- Sending many datagrams with one system call. Measured on Linux, `sendmmsg` saves less than 10% of the cost of a send, and segmentation offload (GSO) needs several full datagrams for one player to save more, which a player seldom gets.
- Reading the socket on more than one thread. With 1,000 players, reading takes 4 ms of every 33 ms on the network thread. Sending already uses every core.
- Finding the largest datagram a link accepts. It is 1,200 bytes everywhere (for a browser, what its QUIC connection found).

## Who a player is

A player's number lasts for one session, but their **identity** lasts. It is 32 letters and digits, available to scripts through `game::player_identity(player)` ("Get Player Identity") and to Rust through `pulsar_class::replication::identity_of`. A server that keeps something about a player, such as their possessions, position or a ban, stores it under this identity.

**The identity is a key pair on the player's machine** (`pulsar_net::player`, using Ed25519 signatures), created the first time they host or join and stored in `player.key` beside the game's saves. The identity is the start of the SHA-256 hash of the public key. There is no account and no service to contact, so it works on a local network and on any server.

**It is proved, not just claimed.** Both ends of a connection derive the same 32 bytes from its handshake, different for every connection. The first thing a client says is its public key and its signature over those bytes. The server checks this once, with no extra round trip, and what one server learns cannot be used to pose as the player on another. A wrong proof, a second proof or no proof within 10 seconds ends the connection, and the reason appears in the player's log. With the proof, the client says which version of the network protocol it speaks. If the server speaks another one, it turns the player away and says so.

**One internet address has a limited number of places.** Otherwise one person could fill a server on their own. The limit is 8 players for each IPv4 address or IPv6 `/64` network, and players on the server's own machine do not count. People in one home, school or office often share an address, so if more of them play together, raise **Max Players per Address** in Project Settings, **Multiplayer**.

**Several games on one machine are different players.** A game holds a lock on its key while it runs. A second instance of the same project takes `player 2.key`, and so on. Testing with three windows therefore gives three players, and the same three next time.

**One identity plays once.** A player who joins while still playing elsewhere replaces that connection, so a player whose game crashed does not wait for the old connection to time out, and their possessions are never in the world twice. The server knows everyone's identity, while a client is told no one else's. The hosting player has one too. In a game without a network the identity is empty.

This system has limits. Whoever has the key file is that player, and whoever loses it becomes a new one. One person can create many identities, so a ban by identity only stops someone who does not try to get around it. A key file that cannot be read is left alone, and the player gets a new identity for that session, with a warning. The file is protected like any other of the user's files and no more. It is never part of a synchronised project, and the generated `.gitignore` leaves it out.

Not built: platform tickets (such as Steam's), which prove ownership of an account. These would come from a plugin and stand beside this system.

### Removing and refusing players

A server can have a player leave, so that one person cannot spoil the game for the others. The player's `SessionEnded` event has the reason as its error text, which the game can show.

- **Remove Player** (`session::remove_player`) ends a player's session. They may join again.
- **Refuse Player** (`session::refuse_player`) does the same, and the server does not let them in again.
- **Allow Player** (`session::allow_player`) takes an identity off the list of refused players.

The nodes work on the server only, and the player who hosts a game cannot be removed. In Rust, call `TickLoop::remove_player`.

A dedicated server that was started with `--stdin` also takes these lines on its standard input, and answers in its log:

| Line | What it does |
|---|---|
| `players` | Lists the players, by number and identity |
| `remove 12 Reason` | Removes player 12 |
| `refuse 12 Reason` | Removes player 12 and refuses them from now on. An identity can take the place of the number |
| `allow IDENTITY` | Lets a refused player join again |
| `refused` | Lists who is refused, and why |

The list is the file `refused_players.json` in the folder of the game's saves, or the file given with `--refused-players FILE`. It holds one line for each identity, with the reason. A server reads it again every 2 seconds, so several servers can share one file and a person can edit it. If it cannot be read when a server starts, the server does not start, because it would otherwise let everyone in. If it becomes unreadable later, those who were refused stay refused and the log has an error.

An identity is a file on the player's computer. A player who deletes it is a new player to every server, so refusing someone does not stop a person who knows this. Use a password for a game among friends.

In a world on several servers, the gateways hold the connections and the list. The two nodes that remove a player also work on the server of a zone, which passes the request on, but the lines and Allow Player belong to a gateway. Gateways on one computer share the file. On several computers, copy it.

The code is `net/refused.rs` (the list), `net/door.rs` (the lines) and `net/delivery.rs` (who is turned away).

## What stays of a player

A player who leaves and comes back finds their character, with what it was carrying, where they left it, and finds their script variables. The server keeps a record for each identity, in memory while it runs and in every saved game. How this works, and what a game's scripts need to know, is described in [Saved games](/docs/engine-dev/gameplay/save-games) under "Players on other machines" and "Players who left". Keeping these records when a dedicated server stops or crashes is covered next.

## A server that keeps its world

A server can write its world to storage as it is played, so that the next server continues where the last one left off: the level, every object, the scripts, which layers of the level are on, and every player with what they own. Enable this with `--world FILE` or `--world postgres://user@host/database#name` (or the `PULSAR_WORLD` variable, because an address may contain a password). The `--level` option is for starting a new world. The internal design is described in [Saved games](/docs/engine-dev/gameplay/save-games) under "A server that keeps its world".

- **A crash loses at most the seconds since the last save**, set by the `project.multiplayer` setting `keep_world_every_s` (5 seconds). A clean stop loses nothing.
- **What belongs together stays together.** A save is the world at the end of one tick, written in one transaction. A trade that happened in one tick is there for both players after a crash, or for neither.
- **To confirm a trade**, a script calls **Save Game** and tells the players when **On Game Saved** arrives, at which point it is on disk. Trades made at the same moment share one write. The name passed to Save Game is only handed back: such a server has no save slots, and **Load Game** says so.
- **Players who are away cost no memory.** What they own is in the store, however many they are, and is read a tick or two after they return. If it cannot be read, they wait, because starting them over would overwrite what they own.
- **One server holds a world.** A second one is refused. With Postgres, a server that lost its connection and was replaced can no longer write anything and stops with an error.
- **When the store fails**, for example because a disk is full or a database is unreachable, the game continues, nothing is reported as saved, and the save is retried every 2 seconds with everything that is missing.

The storage code is in `crates/core/pulsar_world_store`: a table of keys and values with batches written as a whole. It can use a file (SQLite) or Postgres, and another database is one more implementation of its `Store` trait. A game that packages a server gets both.

### Crash testing

The test `pulsar_game/src/save/tests/killed.rs` kills a server whose players are trading at random moments, restarts it and compares the results. With `PULSAR_KILLS=1000`:

| Store | Kills | Trades confirmed | Lost, doubled or partly applied |
|---|---|---|---|
| File | 1,000 | 70,918 | 0 |
| Postgres 16 on the same machine | 1,000 | 73,389 | 0 |

A kill ends the process. A machine losing power was not tested. Both stores wait for the disk to report that it has the data (`synchronous = FULL`, Postgres' default), which is as reliable as the disk's report.

### What it costs

These were measured with 1,000 players and 20,000 objects created during play, in a release build on a 4-core cloud machine. "Tick" is a tick without a save; a save happens within one tick.

| Changed since the last save | Tick | The tick that saves | On disk after |
|---|---|---|---|
| Nothing | 1.1 ms | 7.5 ms | 50 to 60 ms |
| 100 objects and 100 players | 1.3 ms | 8.1 ms | 59 ms |
| 2,000 objects and 1,000 players | 3.8 ms | 17.9 ms | 120 ms |
| Everything (the first save) | 10 ms | 121 ms | 287 ms |

The first save of a level writes everything, as does the first save after a sublevel appears or disappears. Every other save writes only what changed.

Not built: a transaction that includes something outside the world (such as a payment to a shop), going back to an earlier state of the world (copy the file, or use the database's own backups) and playing a kept world with a server from the editor.

## The dedicated server

Before strangers can reach a server, read [Before you run a public server](/docs/guides/game-dev/public-server).

The command `pulsar package --project DIR --out DIR --server` produces `<project>-server`, the libraries it loads and its content.

```text
<project>-server [--port N] [--level LEVEL] [--max-players N] [--tick-rate HZ]
                 [--password-file FILE] [--refused-players FILE] [--session-service NAME]
                 [--world WHERE] [--content DIR]
                 [--log FILE] [--stdin] [--ticks N]
                 [--browsers | --certificate FILE --certificate-key FILE]
                 [--zones FILE (--zone NAME | --gateway N | --host ADDRESS | --director)
                  [--zone-secret-file FILE] [--zone-listen ADDRESS] [--metrics ADDRESS]]
```

**The program** is `pulsar_game::server`: the game's tick loop at a fixed rate (the `project.multiplayer` setting `tick_rate_hz`, 30 by default), with no window or renderer. It stops cleanly on Ctrl+C or a terminate signal. Windows has no signal that one program can send another for this, so a program that starts the server gives it `--stdin` and writes the line `stop` to its standard input; this works on every system. Told a second time, by either way, the server exits at once. When it falls more than 250 ms behind, it discards that time instead of running a burst of ticks, and says so in its status line once a minute. That line also has `queued_bytes`, the reliable messages that have not arrived at the players, and `turned_away`, the players it did not let in. A gateway logs the same two. `--log` writes a log file that never grows beyond `server_log_limit_mb`.

**Its role** is `NetRole::DedicatedServer`, started with `TickLoop::serve`. Nobody plays on the server itself: the game mode and game state run, but no player controller or character is spawned. A player who connects gets both, and the game mode receives `on_player_joined`.

**How it is built.** `pulsar_platforms::entry::prepare_server` creates a package from the generated game crate without its `client` feature. That feature is what turns on `pulsar_game/client` (the renderer and window), the plugins' `gpu` features and the `client_only` plugins (see "What a dedicated server leaves out" in [the plugin system](/docs/engine-dev/foundations/plugin-system)). What remains of the renderer is 16 small `helio-*` crates that only hold the values from which components take their defaults (`helio-mats`, `helio-settings` and the row types of some passes). They link no GPU code.

**Content.** Textures, materials, sounds, render pipelines and the files of `client_only` plugins are left out (`pulsar_package::client_only`), and nothing is prepared for drawing. Meshes are included whole, because physics makes colliders from them.

The test `crates/core/pulsar_project/tests/integration/server_build.rs` guards this: it reads what a project's server is built from and compiles it. The ignored test in `plugins/installed/tests/integration/server_build.rs` also builds that server and runs 1,000 ticks.

Not built: a server build in the editor's build configurations (the play panel's dedicated server is the game without a player), building a server for a different platform from the one doing the build, meshes reduced to what collision needs and a slower tick when nobody is connected.

### In a container

`deploy/containers/` in Pulsar-Native has a `compose.yaml` and Dockerfiles that run the server, the join-code relay and a UDP proxy on your own machine or host. None of them calls a service of anybody else.

```text
cd deploy/containers
SERVER_DIR=/path/to/out SERVER=mygame-server docker compose up -d
```

`SERVER_DIR` is the folder that `pulsar package --server` made, and `SERVER` is the name of the program in it. Players connect to UDP port 7777, or the port in `PORT`. The world is kept in the volume `world`, and `docker compose stop` ends the server cleanly. The image is Ubuntu 24.04, so the package must be built on a machine whose C library is no newer than that.

- **The relay** (`--profile relay`) takes the folder in `RELAY_DIR`, which holds `join_relay` and the Rust standard library it links. `relay.Dockerfile` says how to make it. It runs on the host's network, because it must see players' own addresses. A server or a game reaches it through `PULSAR_JOIN_RELAY`.
- **The proxy** (`--profile proxy`) is nginx passing datagrams on from port 7778. The game's traffic is sealed between player and server, so a proxy has nothing to decrypt and cannot read it. Every player then comes from the proxy's address, so they share the limit of handshakes from one address, 5 a second and 20 at once. Use a proxy only where you need one.

## One world on several servers

A large world can be split across several servers. It is cut into **zones**, each with its own server. Players connect to a **gateway**, which presents all zones to them as one world. A player who walks from one zone to the next keeps their connection, their character and everything they see. The code is in `pulsar_game::zones` (the map, moves and connections), `tick/zones.rs` (what leaves and what arrives) and `net/{gateway,merge,feed,post,across}.rs`.

```text
<project>-server --zones zones.json --gateway 1 --port 7777
<project>-server --zones zones.json --zone west --world west.world
<project>-server --zones zones.json --zone east --world east.world
```

All three processes also need the same secret of at least 16 characters, given with `--zone-secret-file FILE` or `PULSAR_ZONE_SECRET`. The zones file says which server has which ground and is the same for all; its format is described in `zones/map.rs`. A cut can be across x, y or z. A cut across y divides the world by height, so a tower or the space above a town can have a server of its own. A zone needs `--world`, a store of its own (see [A server that keeps its world](#a-server-that-keeps-its-world)). `--zone-listen` is for a machine whose own address is not the one the others call.

### Trying it on one machine

To see a world on several servers without writing the files by hand, run `scripts/local-zones.sh`. It builds a server, writes a zones file and a secret, and starts a gateway and two zone servers. Players connect to port 7777. It prints the folder that has the logs and the worlds, and Ctrl+C stops every server.

```
scripts/local-zones.sh                                   two zones with the engine's own content
scripts/local-zones.sh --zones 4 --port 9000
scripts/local-zones.sh --server out/mygame-server --content out/Content --level levels/town.level
scripts/local-zones.sh --seconds 60                      stop after a minute; fails if a server ended
```

The zones are cut across x, 200 m apart, so the script is for trying a deployment, not for a level with its own zones file.

### Seeing the zones in the editor

Put the zones file at the root of the project as `zones.json`, open a level and turn on **Server Zones** in the viewport's **Overlays** menu. The viewport draws the part that each zone has, in a colour of its own with its name over it, for the ground of the level and for every moving frame that the file cuts. The parts of a frame turn and stand with it.

A zone's part has no end on some sides. The viewport cuts it off 64 m past the cuts and the objects of the level, and 256 m either side where neither gives it a size. The overlay reads the file when it is turned on and after each save. Press **Read again** after you edit the file.

### How zones work

- **What belongs to a zone** is everything that a single server has to decide: objects with a script, a `ReplicationComponent` or a component whose class acts by itself (`ClassSpec::one_server`, such as NPCs and their groups), and objects made during play. The rest of a level is scenery and is present on every server, as it is on every client. The level is loaded whole everywhere, so splitting a world saves simulation work and not the memory used by scenery.
- **A folder does not tie its things together.** A folder is an object without a component, under nothing but folders, that is neither a rigid frame nor a content space. It is on every server with the scenery in it. Each thing in it that a server decides belongs to the zone it stands in, and moves by itself, keeping its place in the world. A script that moves, hides or destroys a folder does so on its own server only. Give the parent a `ReplicationComponent` or a class if its contents have to stay together.
- **A rigid frame or a content space**, such as a ship, belongs to one zone, with all that is in it. A planet that several servers share is the exception; see [Planets that move](#planets-that-move).
- **What is loose in a ship goes with the ship.** Crates, vehicles and characters inside a [physics grid](/docs/engine-dev/scene-data/physics-grids) are not under the ship in the hierarchy, but belong to the ship's zone. The ship's own place decides, and everything aboard leaves in the same save, however much there is. Whoever boards a ship of another zone goes to that zone. A player who arrives while the ship flies on is put back at the same spot aboard. Something that stands still on every server, such as a station that is scenery, takes nothing along.
- **A driver stays the driver.** The [owner](#control-of-vehicles-and-other-things) of a vehicle still owns it in the next zone, and their pedals count there from the first moment. If the character is under the vehicle in the hierarchy, it goes along and keeps its seat. If not, it stays in its own zone while its player drives on.
- **A move loses nothing and duplicates nothing**, whenever any server stops. What is moving leaves the world in the same save that puts it into a numbered parcel. The parcel is sent once the store has that save, and is dropped once the other side's store has it (`zones/moves.rs`). An object moves when it is 4 m outside its zone, along with everything under it but without the folder it is in, and a player moves with everything they own.
- **What waits for a stopped server has a limit.** Parcels for a zone whose server is gone stay in the memory and the store of the sender. When 4,096 parcels or 64 MiB wait for one zone, nothing more goes there. Objects and players that walk into its ground stay with the server they are on, and play goes on for them. They go on by themselves when the zone takes something again. No parcel is ever dropped. The log says when a zone reaches the limit and when things go there again.
- **All servers of zones run the same game.** When two of them connect, each says which component classes its program has and which classes its content has, and packaged content also says which levels (`zones/runs.rs`). If these differ, the connection is refused, and the log of the servers says whether the build or the content is another one. Until both run the same, nothing moves between them, and what is on its way waits in the store of the zone it leaves. In a project folder, levels are not compared.
- **What cannot be read stays where it was.** If a zone still receives a parcel that it cannot read, it puts nothing of it into its world and does not confirm it. The other zone keeps that parcel and everything that goes there after it, and sends it again when the two servers next connect, for example after the server that could not read it was replaced. Until then nothing more arrives from that zone, and the log says so as an error.
- **When a server stops**, its players stay connected and see its objects standing still. The next server with the same store continues from the last save (at most `keep_world_every_s`, 5 seconds, earlier), and the players continue with it.
- **When a zone lost its store**, the zone that takes in new players cannot know who was lost with it, because some players had already gone on to a third zone. When such a player wants to play, it asks every zone whether it has them, and lets them begin anew only when none has. Each zone is asked twice, so that a player who moves in the meantime is not missed (`zones/search.rs`). A zone whose server is not there is waited for, because it may come back with its store. Until then the player has no character, and never two.
- **When the zone that takes in new players lost its own store**, it does not know who went on from it. Another zone that knew it before tells it so, and from then on it asks every zone about each player it does not know. A store that is new cannot know whether there was one before it. For that reason, while a world begins, a new player waits until the servers of all zones have been there once.
- **What stands just across an edge** exists as a copy, up to the `border` distance in the file (50 m). Bodies collide with it and scripts can find it and read its variables, but its scripts do not run. An event marked to run on the server, owner or everyone runs where the real object is, wherever it is called from. Destroying a copy is refused with a warning. A copy is not stored, and an object that has left stays gone from this zone's store while its copy is here (`capture::kept_here`).
- **Several gateways** may share the players. Each has a number. A player who joins again through another gateway replaces their older connection.
- **Connections between servers** are encrypted, and only those who have the secret can take part. The servers find one another again automatically.
- **Objects from the level that were destroyed during play** are reported to players who join later, even after the server restarts. This applies with and without zones.

### Testing

| Test | What it does | Result |
|---|---|---|
| `zones/moves.rs`, the rules alone | 1,000,000 moves with random crashes and lost messages. | 0 lost, 0 doubled. |
| `save/tests/zones.rs`, `PULSAR_ZONE_MOVES` | Three game worlds with players, trades, objects and crashes. | 1,000,041 moves and 4,639 crashes: 0 lost, 0 doubled. |
| `save/tests/zones_by_height.rs` | Two server processes cut across y, with a crate that moves up and down between them. | One owner at a time, and it keeps what is in it. |
| `save/tests/zones_nested.rs` | Objects deep in folders or under other things. | The place in the world decides under folders, and the parent decides under another thing. |
| `save/tests/killed_zones.rs`, `PULSAR_ZONE_KILLS` | Three server processes killed at random moments. | 1,000 kills and 151,963 moves: 0 lost, 0 doubled. |
| `net_bots --zones 4 --check` | Many players through a gateway, with objects walking across zones. | See [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing). |

### What a game has to know

- A level object that players can carry away needs a `ReplicationComponent` or a script. Without one it is scenery, and each server has its own.
- An object that a save rule leaves out of saves does not move to another zone and has no copies.
- A level can place a loose object, such as a crate, in a ship that belongs to another zone. The servers do not wait for one another when they start. If the server of the crate runs first, it has no ship yet, so the crate falls through the place where the deck will be. Place such an object in the ship's zone, or create it in play once the ship is there.
- A plain function called on a copy acts only on the copy, and is overwritten by the next update. Use an event that runs on the server instead.
- A trade between players in two zones is not a single step. Move one player first, or make it two trades that can each be undone.
- When a zone's server comes back without a player's character, the player is told so. They control nothing until they have another one.
- When a zone loses its store and begins anew with an empty one, everything that was in it is lost. Players who were there get a new character where new players begin, whether they stayed connected or join again.
- The game mode and game state that players see are those of the zone containing the level's start point, where new players begin. The other servers run their own, which players do not see.
- Such a world stays in its level: **Open Level** is refused. A sublevel that is shown must not contain objects that a zone decides.
- The zones in the zones file are fixed. A store knows which ground it was made for and refuses a different map. It also refuses a version of the game that divides the level in another way, because things would be lost or be there twice. For zones that change with the load, see the next section.

Not built: a trade across an edge as one step, one game state shared by all zones, and copies of players or controllers across the edge of what everyone sees.

### Planets that move

A planet that flies through the level would leave the zones behind, because their borders stand still. The zones file can therefore also cut a [rigid frame](/docs/engine-dev/scene-data/frames) of the level. Such borders are in the coordinates of the frame, so they fly and turn with it. This works for anything that is a rigid frame, and a planet is the usual case.

```json
"frames": {
  "earth": { "share": ["west", "north"] },
  "moon": { "pose": "west",
            "ground": { "y": 0, "below": "north", "above": "south" } }
}
```

A frame is named by the id of its object. There are two ways to divide one:

- `share` lists the zones that get an equal part each. The engine finds the middle and the size of the planet from its gravity when the level loads. It refuses a number of zones that it cannot divide evenly enough, and says so.
- `ground` cuts the frame as the level's ground is cut. Each cut is at a multiple of 512 m.

A zone may have a part of several frames, and of the level's ground as well. These rules apply:

- **What belongs to a frame** is what is under its object in the hierarchy, and what its gravity pulls the most. A crate that lies on a planet is thus in one of the planet's zones wherever the planet is. Everything else goes by the level's ground.
- **One server moves a frame.** It is the zone in which the frame's object begins, or the one named by `pose`. The other servers hear each new pose from it. If this server begins again from an older save, the others tell it the pose they know.
- **All servers have the same game time.** This holds in every world with a rigid frame, so also in one that has ships and no planets. Each server asks the first zone that is running for the time and makes its own ticks up to 2% longer or shorter until the two agree. A server that is more than a second behind goes on at the right time at once.
- **What leaves a zone keeps its place on the frame.** Its parcel says where it is on the planet, and not where it is in the level. By the time the parcel arrives, the planet has flown on.
- **A store also keeps the poses and the time**, so a planet flies on after a restart as if nothing had happened.
- **Players see one planet.** Every server says where the frames are in its own world, and calls them by its own numbers. The gateway of a player joins them by the id of their object (`net/merge/grounds.rs`). It passes on the pose from the zone that moves the frame, and the time of one zone. If that zone is silent, another one takes its place. Where a player listens, speaks or looks from is worked out by the gateway too, from their place on the frame.
- **Players notice nothing at a border.** They are told where things are [on the planet or the ship](#things-on-a-planet-or-a-ship), which stays the same when another server takes over.

These limits remain:

- Zones that change with the load cannot have frames.
- A level without a frame that the zones file names is refused.
- The object of the frame needs a `ReplicationComponent`. Without one, players do not hear of the pose.
- Objects just outside the reach of a planet's gravity have no copies in the planet's zones, and the other way round.
- A player who left the game on a planet comes back at the same place in the level. The planet may have flown on by then.
- Physics takes along what lies on moving voxel ground. It does not do so for something loose on another kind of frame, apart from a [physics grid](/docs/engine-dev/scene-data/physics-grids).
- A frame that gets a very different speed from one tick to the next does not take along what lies on it. Give a planet its speed when the level begins.

The tests are `save/tests/planets.rs` and, with real physics on a voxel planet, `plugins/installed/tests/integration/planets_zones.rs`. In the second one, a crate and a player stay within 0.1 m of their place while they go from server to server, on a planet that flies at 29.8 km/s and on one at 900 m/s.

`planets_walk_zones.rs` beside it has two servers, a gateway and two players. One of them walks over the border on a planet at 29.8 km/s and is never set back, and the other sees them walk. `ships_zones.rs` checks that cargo lies still on a player's screen while the ship changes zones. The joining is tested in `net/merge_tests.rs`.

## Zones that split and join with the load

With one more program, the **director**, the borders between zones change automatically. The director splits a zone in two, across x or z, when its server has too much to do, lets a server with little to do give its ground to its neighbours and gives the zone of a stopped server to another one. All servers are alike, and each waits until it is given a zone. Everything else works as described in the previous section.

```text
<project>-server --zones world.json --director --metrics 127.0.0.1:9100 --world 'postgres://server@db/game#{zone}'
<project>-server --zones world.json --host 10.0.0.11:7101             --world 'postgres://server@db/game#{zone}'
<project>-server --zones world.json --host 10.0.0.12:7101             --world 'postgres://server@db/game#{zone}'
<project>-server --zones world.json --gateway 1 --port 7777
```

```json
{ "$schema": "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/raw/refs/heads/main/tools/schemas/zones.schema.json",
  "director": "10.0.0.10:7100", "border": 50,
  "rules": { "split_above": 0.7, "merge_below": 0.45, "split_after_s": 5, "merge_after_s": 60, "spares": 1 } }
```

The `--host` option is the address at which the other servers reach this one. In `--world`, `{zone}` stands for the name of each zone (`zone-0`, `zone-1` and so on, while the director's own is `director`). Any server must be able to open any zone, so across several machines this needs a database. The rules shown are the defaults and may be left out. A server's **load** is the share of its time that it spends: on ticks, or on its network thread if that is more.

- **The director is not what keeps the world safe.** A split or join only changes who has which ground. What stands on it then moves as it does when walking across, in parcels that no crash can lose or duplicate. Servers may briefly disagree about borders, and no zone is ever written by two servers, because its store has a single writer.
- **A split** takes a waiting server, gives it an empty zone and only then half the ground, cut so that both halves have about the same amount of work. A zone is never cut narrower than twice `border`. The director always keeps `spares` servers waiting to take over for a server that stops. With none left there is no split, so start as many servers as the busiest hour needs, plus one.
- **A join** gives a zone's ground to the zones on the other side of its edge. Its server keeps running until everything has left and nothing is on the way to it, then closes the store and waits again. It also waits until the store of the first zone has everything that is in its [logs](#between-the-servers-of-a-world-in-zones), such as the ground that was dug there, because nobody reads the store of a closed zone.
- **A border rests** for 15 seconds after changing, so that zones do not swing back and forth.
- **A server that stops unexpectedly** is replaced as soon as its connection breaks. One that is told to stop (Ctrl+C, a terminate signal, or `stop` with `--stdin`) asks to be replaced first and exits when another server has its zone, which is how to take a machine out of service.
- **If the director stops**, the world continues with the current borders and servers. Only a server that stops in the meantime is not replaced until the director restarts. The director remembers its decisions, waits 7 seconds for the existing servers and continues.
- **The first zone**, `zone-0`, begins with the level, receives new players and never gives its ground away.
- **Monitoring.** The `--metrics` address reports the number of zones, waiting servers, splits and joins, each zone's server, load, players and objects, in the format Prometheus reads. It also reports, for each zone, the parcels that wait for other zones (`pulsar_zone_waiting_parcels` and `pulsar_zone_waiting_bytes`), how many zones have reached the limit for waiting parcels (`pulsar_zone_full_neighbours`) and how many sent something that cannot be read (`pulsar_zone_unread_neighbours`). `pulsar_zone_lost_parcels_total` counts the parcels for a zone that never came, for example because another zone went on from an older copy of its store. `pulsar_zone_refused_connections_total` counts the connections that a zone's server refused. Both start again at zero when another server takes the zone. For each gateway, `pulsar_gateway_queued_bytes` is the replication queue, the bytes of reliable messages that have not arrived at its players, `pulsar_gateway_most_queued_bytes` is the same for the player with the most, and `pulsar_gateway_turned_away_players_total` counts the players it did not let in. A queue that keeps growing means that connections cannot take what is sent to them. `pulsar_zone_logs_wait` is 1 for a zone that would close, but whose logs the first zone has not stored yet. If it stays at 1, look at the server and the store of `zone-0`. `pulsar_refused_connections_total` counts the connections that the director refused, for example from a server of another version. The numbers have no password and name the address of each server, so do not open them to the internet. Use `127.0.0.1` when Prometheus runs on the same machine, or an address that only your own network can reach. The director logs a warning for any address that other machines can reach.

The code is `zones/directory.rs` (the borders and how they may change), `zones/director.rs` (the decisions, with no knowledge of clock, network or disk), `zones/{office,desk}.rs` (the director's and servers' ends of their connections) and `server/{host,direct}.rs` (the two programs).

### Testing

| Test | What it does | Result |
|---|---|---|
| `zones/director_tests.rs`, `PULSAR_DIRECTOR_HOURS` | The decisions alone, through a simulated day of crowds and crashes. | Over 24 hours: up to 39 zones, none longer than 0.5 seconds without a server while the director was running, and one zone again at the end. |
| `save/tests/zones_that_change.rs`, `PULSAR_ZONE_STEPS` | Game worlds with players and objects, while borders change and servers stop at random. | 24,000 steps, 380 splits and 382 joins: 0 lost, 0 doubled. |
| `save/tests/directed.rs`, `PULSAR_DIRECTED_KILLS` | The real programs: director, servers, gateway and a player. | 12 kills, some of them of the director: the player kept their connection and character, and a zone was at most 6.0 seconds without a server. |
| `net_bots --servers N --kill-every S --check` | Many players and a wandering crowd, with servers killed meanwhile. | See [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing). |

Not built: starting and stopping machines automatically (the numbers are available to whatever does this), moving a zone to a better machine and more than one level.

## Kinds that replicate by themselves, and copies

**Replication by kind.** The code that brings an object to life can declare that nearby players receive it, by putting `pulsar_class::replication::Replicated` on the object, so that nobody has to set this up. NPCs do this. An object's `ReplicationComponent` has the final say.

**Copies of level objects.** An object that the server creates during play is either an instance of a class, which clients also have, or a bare object. One that is a copy of a level object carries `CopyOf` with that object's id, and `Spawn` sends it. The client builds the copy from the level file, not from the object in its own world, because play may have changed that object or destroyed it (`net::copies`, `LevelPart`). The file is read once more, on a worker thread, when the first copy arrives, and a level shown inside the level is read the same way. The contents of a copy get the id `copied_child_id(copy, child)` on every machine. A saved game keeps `CopyOf`.

**NPCs across zones.** In a world on several servers, an NPC thinks on the server where it is. A neighbouring server's copy of it walks as it is told, and other NPCs there see it and step around it. The starting point of its patrol moves with it, so its route does not shift. What it was doing and what it remembered starts again on the next server (`plugins/installed/tests/integration/npcs_zones.rs`).

Not built: changes that the server made to a level object before copying it are not in the copy that a client builds, except for what is replicated.

## Players in a browser

A player in a web browser joins the same server as everyone else, on the same UDP port, and exchanges the same messages. There is no second protocol, proxy or set of limits.

**How it connects.** A web page cannot open a UDP socket, but it can open a **WebTransport** session, which is HTTP/3 over QUIC and supports datagrams. Each of those datagrams carries one of the sealed datagrams of [the transport](#the-transport), byte for byte, so joining, channels, loss handling, congestion control and identity are the same code for both kinds of player. QUIC's own streams are not used.

**One port.** A datagram that neither belongs to one of the server's connections nor starts one is passed to QUIC (`game/browser.rs`). That is the `quinn-proto` library, which has no threads or sockets and is polled like the rest. `wtransport-proto` reads and writes HTTP/3 frames, and `ring` does all the cryptography. Only Pulsar's congestion control is in charge; QUIC's is switched off (`Unhindered`), because two on one connection would hold each other back.

**Limits.** An address must prove itself (QUIC's Retry) before a handshake costs anything, and the handshakes one address may begin are counted together with those of desktop players. At most 1,024 browsers may be connected without having joined, each for at most 10 seconds, with the oldest making room for a newer one.

A datagram that does not fit is sent in two halves (`game/halves.rs`). A cell needs 1,150 bytes and QUIC promises less, although in practice Chromium takes 1,211 and nothing is split. Closing the browser tab ends the connection at once, without waiting for a time-out.

### The certificate

A browser connects only to a server that shows a certificate.

| Server option | In code | What a page needs |
|---|---|---|
| `--certificate FILE --certificate-key FILE` | `Certificate::Files` | `name:port`. For a server with a domain name and a certificate from an authority. The files are read again every hour. A broken file is reported, and the last good one is kept. |
| `--browsers` | `Certificate::MadeHere` | `host:port#hash`. The server makes its own certificate, which is valid for 12 days (browsers accept at most 14) and is replaced every 10. The hash is written to the log and returned by `TickLoop::admit_browsers`. It changes with the certificate and at each start. |

Without either option, browsers are not answered. With zones, the gateways accept browsers (`Gateway::admit_browsers`) and the zone servers refuse these options.

In the page, a game calls `TickLoop::connect("host:port#hash")` as it would anywhere. The key described in [Who a player is](#who-a-player-is) is kept in the page's `localStorage` (`pulsar.player`, a single entry of fixed size). Two tabs of one browser are therefore the same player, and the later one takes over. A web page cannot host a game.

### Which browsers work

Chromium and Firefox have been tested. Safari has supported WebTransport since version 26.4 and was not tested. The session is opened using the protocol drafts that all three know. Newer drafts need QUIC's `RESET_STREAM_AT`, which `quinn-proto` does not have.

The test `just page-player --check --loss 0.05` (`tools/page_player`) builds the game for the browser, opens it in a browser without a window, has a desktop player join the same server over links that drop datagrams, and compares what each sees with what the server has. Without `--check` it serves the page so that you can look at it. The continuous integration system does not run it, because it needs `wasm-bindgen` and a browser. It only checks that the page's module compiles (`scripts/check-web.sh`). The tests in `game/browser/tests.rs` run everywhere, using a page written in Rust.

| Browser | Loss each way | Both players joined after | 200 objects moved and 20 ended | Largest difference |
|---|---|---|---|---|
| Chromium | 0%, 5% and 15% | 0.5 to 0.8 s | Seen by both | 2 mm |
| Firefox | 0%, 5% and 10% | 2.2 s, including its start-up | Seen by both | Within the same limit |

The cost of a browser player to the server is recorded in [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing).

### Not built

- **A whole game in a browser.** What runs there is the game without its renderer (`pulsar_game` without `client`): the world, its replication and the native functions of scripts. Drawing it is covered by [Platform support status](/docs/engine-dev/building/platform-support), section 7.
- Session services, and so joining by a code. A page needs an address.
- Letting a page find a server's address by itself, and passing the hash of a server-made certificate to pages.

## Voice chat

Players can talk to each other through the game's server. The audio plugin handles the microphone and playback (see "Voice chat" in `plugins/vendor/audio/README.md`), while the session handles the network and knows nothing about sound. The two meet in the world at `pulsar_scene_model::talk`.

```mermaid
flowchart LR
  mic["microphone"] --> talker["Talker (Opus)"] --> say["talk::say"] --> c1["client"] --> server["server"] --> who["who may hear it"] --> c2["client"] --> heard["talk::take_heard"] --> hearing["Hearing"] --> mixer["mixer"]
```

Opus is the audio codec that compresses the speech.

- **The server decides who hears whom.** A `talk::Speaker` on a player's character has a reach in metres and the name of a channel. The server reads it at each send, and a player's own copy is ignored. The game thread hands changes to the network thread, which passes packets on as they arrive (`net/voices.rs`), so a voice does not wait for a tick.
- **By distance**, measured from the speaker's camera to the listener's, with 10 m extra because both have moved since. How loud the voice is is decided by the listener: the voice is a sound placed at the speaker's character.
- **By channel**, wherever the two players are. The listener is told whether a voice arrived by distance or by channel.
- **At most eight voices at once** reach a player: those on the channel first, then the nearest. Another voice takes a place only if it is 20% nearer, or after half a second of silence. A crowd of any size therefore costs a player the same: 8 voices are about 30 KB/s.
- **Limits** are 60 packets a second from each player and 512 bytes per packet. Excess is dropped before anything reads it, and the server never looks inside a packet.
- **Packets are loose**: lost ones are not sent again. Each carries enough of the previous one to fill a single gap (Opus forward error correction).
- **The cost of a packet depends on how many hear it**, not on how many players there are. The network thread keeps listeners in cells of 32 m and speakers of each channel by name. In a measurement on one core of a cloud machine, with players 20 m apart, a tenth of them talking and 26 listeners per packet, a packet cost 3.7 µs with 5,000 players, compared with 335 µs when every player was checked. With 20,000 players and 2,000 talking, this takes 37% of a core, not counting the sending.

With zones, the gateway passes voices on according to what the speaker's zone says. With several gateways, the speaker's gateway checks what the speaker may send, passes it to its own listeners and hands it on with who may hear it and from where (`orders::Speech`). Gateways do not know about each other, so the speaker's zone relays the message (`net/post.rs`, on its network thread, never through the game); while that zone is down, another zone does. Each gateway then finds the listeners among its own players, and the limit of eight voices is applied there, whichever gateway the speakers use. Everything said within one step of a gateway goes as one message. A zone tells the gateways whether there are others, so with a single gateway nothing extra is sent. A dedicated server opens no audio device and links no codec.

The tests are `net/voices.rs` (distance, channels, crowds, floods, and cells compared with checking everyone), `net/voice_tests.rs` (server, clients and hosting player), the gateway merging tests (`who_hears_a_player_is_said_by_the_zone_they_are_in` and `what_a_player_says_goes_to_the_other_gateways_through_a_zone`), `save/tests/gateway.rs` (`players_hear_who_came_through_another_gateway`: two gateways and three zones, across a border, over a channel and with the speaker's zone gone) and `plugins/installed/tests/integration/multiplayer.rs`, in which a packaged game with a dedicated server and four players over a link with 100 ms delay and 5% loss hear exactly whom they should.

Not built: every other gateway receives every packet that is spoken, even one with no listener for it. Speech is about 4 KB/s for each player who is talking.

## Logs: what a component keeps that only grows

Some data only grows, such as the edits made to a voxel terrain, and there are too many to send again as a property every time one is added. For this, a component's crate registers a **log** (`pulsar_class::replication::ReplicatedLogRegistration`). The networking code carries the log to every server and player, and does not know what is in it.

A log consists of **entries**. Each entry has an **author**, which is one run of one server, and the entries of an author are numbered 1, 2, 3 and so on. A copy of the log always has the first so many entries of each author. These counts are called its **heads** (`Heads`). Comparing the heads of two copies shows exactly what each one lacks, however long they were apart. The component's crate provides these functions:

- **`each`** lists the components in the world that have a log.
- **`base`** identifies what the log was before anyone wrote to it, which is what the level brought. Copies with a different base do not exchange entries.
- **`heads`** returns the counts. It is asked every tick, so it must cost almost nothing.
- **`since`** hands over what a copy with given heads lacks, in pieces of at most 48 KB.
- **`hear`** takes in entries that others wrote. All entries of one call are one change.
- **`digest`** returns a number for what the log amounts to. Copies with the same base and heads must have the same digest, and a difference between two servers is logged as an error.

The crate also decides in which order the entries of several authors take effect. That order must be the same on every copy, whatever arrived first.

### From a server to its players

On the server, `capture` compares the heads of every log at each send (`net/logs.rs`). The network thread keeps the encoded pieces for the level and how many each player has been sent, so that a late joiner receives the same sequence from the start. It sends them on the bulk channel, with at most 512 KB in flight to a player at once.

On the client, each piece names its object by stable id, the class and which instance of it is meant, and the level by the tick at which it started. A piece waits until its object exists, and one from an earlier level is dropped. Everyone in the level receives the whole log, wherever they are.

When a server loads an older save while players stay in the level, the log loses entries that the players have. The server then starts the log again for them. Their copies keep what they show until all of the older log has arrived, and change to it in one step.

### Between the servers of a world in zones

In a world with [several servers](#how-zones-work), every server has a copy of every log, and each can write to it at any time. The rules are in `logs/rules.rs`, which knows nothing of networks or worlds:

- A server tells all others at once what it wrote itself.
- It also tells its heads to each server that it meets, and to all of them at most once a second while they change.
- A server that lacks entries asks one server that has them. If no answer comes for 5 seconds, it asks another one if it can. A server that was away therefore receives what it missed once, and not from everyone.

A gateway keeps a copy of each log as well, and tells its players from that copy. Players therefore keep receiving the whole log when a zone's server is away. A gateway never writes entries of its own.

A server can crash after it told a gateway of an entry and before the entry reached the store or another server. Players have seen that entry, and only the gateway still has it. A gateway therefore keeps the entries that no store is known to have, and gives them back to the servers when none of them has them.

A server that comes back after a while does not yet have what was dug in the meantime. If an object moved to it at once, the object could stand inside ground that was dug away long ago. What arrives from other zones therefore waits until the server has every entry that the servers it met had (`tick/zones/arrivals.rs`). It waits for at most 5 seconds in total, so a server that cannot catch up does not hold anyone up for longer. Parcels that wait are not confirmed. If the server stops in the meantime, the sender still has them and sends them again.

With zones that [split and join with the load](#zones-that-split-and-join-with-the-load), the store of a closed zone is not read again. A server closes its zone only when the store of the first zone, which never closes, has all entries of its logs. For this reason, each server also tells the others which entries its store has.

### The log of a voxel terrain

The edits of a voxel terrain are a log (`journal/entries.rs` in `helio_voxel_data`). Each edit has a name made of an order number and its author, and a new edit gets a higher order number than all edits that its server knows of. All copies sort the edits by name. An edit that arrives late is put in its place among the others, so every copy ends with the same ground. Edits in the level's own edit file are not sent, because players already have it.

The edits of an asteroid field are a log in the same way. A late edit of a rock rebuilds only the rocks that it changes.

A kept world and a saved game store the edits of both apart from the rest of the component. How this works is described in [Saved games](/docs/engine-dev/gameplay/save-games#logs-are-saved-in-blocks).

Not built: prediction of a player's own edit and keeping only what is near a player.

## States: what a plugin simulates for the whole level

Other data changes constantly, such as a simulated fluid, which belongs to no component and has mostly changed again before every player has heard about it. A plugin registers this as a **state** (`pulsar_class::replication::ReplicatedStateRegistration`). Its `news` function says what changed, as parts that each have a 64-bit key and at most 48 KB, and `hear` takes in the newest version of a key on a player's machine. A part with no bytes means the part is gone.

- **Only the newest is kept.** The network thread keeps one message per key, in the order in which they were said (`Row` in `net/states.rs`), and how far each player has heard. A newer message replaces the older one and moves to the end of the queue, so a slow player skips what was overtaken, and a late joiner is told only what exists now.
- **Not too much is queued.** A player has at most 128 KB of state queued, because queued data can no longer be overtaken. State goes on the bulk channel after the logs, so that a hole dug in the ground arrives before the water that runs into it.
- **With nobody playing, nothing is asked.** When the first player joins, everything is said again (`anew`).
- **The plugin decides how much to send.** `news` is asked at every send and knows best what is worth the bytes. The fluid system says what is new or at rest at once, and sends what keeps moving within 64 KB a second.
- **On the client**, data that no plugin has taken yet, because the level has only just loaded, waits, keeping the newest version of each key.

The engine tells the match this way too, as the state `game.match` (`pulsar_game/src/scripting/driver/match_state.rs`), for which clients have no game mode to mirror.

What play changes in the [scenery of a level that streams](/docs/engine-dev/scene-data/level-streaming#scenery-that-play-changes-on-the-server) is told this way as well, as the state `pulsar.scenery` (`net/scenery.rs`). It goes only to the players who are near. `Row` remembers for each player which parts they were too far from, and looks at those again when the player has moved 16 m.

Use a log for what must be received in full and in order, and a state for what only matters as it is now.

The tests are `net/states.rs`, the fluid system's `online.rs` and `plugins/installed/tests/integration/fluids_online.rs`, in which a dam breaks on a server with two players, one of whom joins during the flood. A plugin cannot say that a part is only for the players who are near.

In a world with [several servers](#how-zones-work), each server simulates its own states, and players are told of none of them. The exception is a state that is the same everywhere: one that is also registered as a [shared state](#shared-states-what-is-the-same-in-every-zone) under the same name. Every zone's server sends such a state to the gateways. The gateway keeps the newest value of each key and sends it to its players, also to those who join late.

## Shared states: what is the same in every zone

Some things belong to no zone of a world with [several servers](#how-zones-work), because every server has to know them at all times: the time of day, or which layers of the level are on. If one server decided them, the others would have to wait whenever that server was away. A **shared state** (`pulsar_class::replication::SharedStateRegistration`) is held by every server instead. Each goes on with it by itself, tells the others what it has, and takes from them what is newer.

- **`now`** returns the whole state as bytes. It is asked every tick, and the other servers are told when the answer differs from the last one. A state that changes all the time, such as a clock, returns something new only now and then. A server that another one meets is told all of it.
- **`hear`** takes in what another server has. The state itself defines which of two is newer, by an order that is the same on every server. All servers then agree in the end, in whatever order they hear of one another. The number of times a state was set makes a good order, with a second value for two that were set equally often.
- **`class`** names the component that holds the state, if there is one. An object made during play for such a component stays on its server, since every server has its own.

The code is in `tick/zones/shared.rs`. The level's layers, the NPC plugin's day clock and the age of the rocks in asteroid fields are the shared states so far. The age of the rocks is also a state for players, because every player has to see a rock turned the same way. Layers are a special case, because only the first server decides about them and the others ask it. While it is away they stay as they are ([layers in a world of several servers](/docs/engine-dev/scene-data/level-streaming#layers-in-a-world-of-several-servers)). The tests of both states are in that file and in `plugins/installed/tests/integration/npcs_zones.rs`. Without zones, a shared state is never asked.

## The protocol number

Two builds can play together only if they read each other's bytes the same way. The number `PROTOCOL` in `pulsar_game/src/net/protocol.rs` says which way that is, and a server refuses a player with another one.

The test `wire_bytes_are_those_of_this_protocol` keeps the bytes of one sample of every message in `net/protocol/golden.txt`. It also keeps the fingerprint of the layout of an object's state. If you change what goes on the wire, the test fails. Raise `PROTOCOL` and write the file again:

```
PULSAR_WRITE_WIRE=1 cargo test -p pulsar_game --lib wire_bytes
```

The test does not cover the messages between the servers of a world in zones, which have their own number in `zones/links.rs`. Raise that one too when what a server hands to another changes. A server with another number is refused with the reason "it runs another version of the game".

## Project settings

Multiplayer settings are in Project Settings, **Multiplayer** (`project.multiplayer`, defined in `pulsar_settings/src/project/multiplayer.rs`). The server's values win, and clients are told the ones that matter when they join. A dedicated server's command line can override some of them.

| Page | Setting | Default |
|---|---|---|
| Connection | Port and timeout | 7777 and 10 s |
| Session | Maximum players, maximum players per address, how often a kept world is written, lag compensation and server log limit | 16, 8, 5 s, 400 ms and 50 MB |
| Rates | Sends per second and server ticks per second | 30 and 30 |
| Bandwidth | Budget and burst per player | 64 kB/s and 16 kB |
| Interest | Radius, exit margin, cell size, most objects per player and free camera without a character | 150 m, 20 m, 50 m, no limit and on |
| Quantisation | Position step | 2 mm |

## Not built

- **A session inside the editor viewport** is not built. Multiplayer play runs separate games, as a shipped game does.
- **The server tick rate** of the editor's multiplayer panel is not passed to the games.
- **Host migration** is not built. The project owner chose to offer all three outcomes when a host leaves, as a project setting: end the session (the default), wait or move the host to another player.
- **Lag compensation for shapes and poses** is not built: the server goes back to where others stood, but not to how they crouched or how their animation posed them.
- **Predicting bodies that a character touches, or a class of bodies,** is not built. It needs physics on the client and server to agree closely, which has not been verified.
- **Rollback netcode and replays** are out of scope until requested.

A real network with correlated packet loss has never been tried, and neither have Android or Quest devices as clients.

The following design decisions have been made: a listen server has one world, the default rate is 30 ticks a second, game traffic is encrypted by default, and the physics prediction mode is chosen per class.

---
title: "Gameplay framework: a whole game in Blueprints"
description: "This page explains the components, events and nodes that let a project built only with Blueprints become a complete game."
order: 4
lastUpdated: "2026-12-31"
---

A game needs more than objects that move: it needs health, score, a way to win or lose, and a way for the player to use things. This page describes the components, events and nodes that let a project that contains only Blueprints (the engine's visual scripting) provide all of these, and it lists what is still missing.

Related pages cover the neighboring topics: [roles and traits](/docs/engine-dev/gameplay/traits), [running a game and switching levels](/docs/engine-dev/gameplay/gameplay), [saved games](/docs/engine-dev/gameplay/save-games) and [multiplayer games](/docs/engine-dev/multiplayer/multiplayer-game).

## A coin and a pit

Think of the smallest real game: collect ten coins, do not fall into the pit. In Blueprints alone it needs four things.

| The game needs | What gives it |
|---|---|
| Touching a coin adds a point | The coin hears `On BeginOverlap` and calls `add_points` on the `ScoreComponent` of the Game State |
| The pit kills | A trigger in the pit applies damage, and the player's `HealthComponent` raises `On Died` |
| The player gets another try | The Game Mode hears `On Died`, waits a second and calls `Respawn Player` |
| Ten coins win | The Game Mode sees the score and calls `End Match` |

Notice who decides. The coin does not know how many are needed, and the player does not know that death means another try. Things report what happened to them, and the Game Mode holds the rules. If you want three lives next week, you change one Blueprint.

## The design

The framework follows one system. **Components** report what happens to them through engine events, the game's **rules** are Blueprints attached to the roles (such as the Game Mode), and the engine offers script nodes only for the things that the running session alone can do. No new trait methods were added, so no contract version changed and no existing Blueprint breaks.

The design also leaves room for server authority later. Health changes from damage in one place (the component), and respawning and the match result are requests made by a script, which the driver refuses on a client.

## Health, death, respawn, winning and losing

`HealthComponent`, from the gameplay plugin, holds `max_health`, `health` and `can_be_damaged`, and has `damage`, `heal`, `revive` and `is_alive`. It listens for `Damage` on its object. A project that has no instance of it pays no cost.

![A Blueprint with Health and Score components and an On Died event wired to Respawn Player](/docs/assets/blueprint-gameplay/06-wired.webp)

*Death and respawn wired in a Blueprint. The gameplay components are listed on the left.*

The component raises two events. `On HealthChanged` (with entity, health and max health) is raised on the object's channel on any change, which is useful for heads-up displays and hit reactions. `On Died` (with entity and instigator) is raised both on the object's channel and globally, so the object can react with a `Self`-scoped handler while the game rules react globally.

The nodes `Get Game Mode`, `Game State`, `Player Controller` and `Player Character` (`game::mode`, `state`, `controller` and `player`) find the role objects. `Respawn Player` and `Set Spawn Point` create a new character of the level's class, possessed by the player, at the checkpoint or at the start. `End Match` (with a flag for whether it was won) and `On MatchEnded` record and announce the result; the first result counts until the level is loaded again. `Restart Level` loads the current level again from its file.

A typical game loop works like this. The Game Mode starts things in `on_game_start`. Hazards call `apply_damage`. Pickups send a custom score event to `Get Game State`, which updates its HUD widget. The Game Mode hears `On Died`, waits for a delay, and then calls `Respawn Player` or `End Match`. `On MatchEnded` shows a screen whose button calls `Restart Level`.

Put the delay before a respawn in the Game Mode, because the dying character's script ends with the character. When the HUD first appears, read `health` with the component's getter in `begin_play`, since the event only reports changes.

The tests are `plugins/installed/tests/integration/game_loop.rs` (a packaged, headless game using only Blueprints) and the unit tests in `plugins/vendor/gameplay/src/health.rs`.

## Score, finding objects, interaction and match time

### Score

The score belongs to no single coin or player, and many objects read it. A component's value can be read from any object without knowing its class. `ScoreComponent` therefore holds `score`, with `add_points` and `reset_score`, and can be read by going from `Get Game State` to the component to `score`. Put it on the Game State for a team score, or on a controller or character for a personal one. `On ScoreChanged` (with entity, score and delta) is raised on the object's channel and globally, for HUDs and win conditions.

### Finding objects

The nodes `Find All Objects of Class`, `Count Objects of Class` and `Find Nearest Object of Class` (`world::find_all_of_class`, `count_of_class` and `nearest_of_class`) answer questions such as which doors to open or how many enemies are left. An object destroyed in this frame is left out, and one spawned in this frame appears in the next frame.

### Interaction

Two components make "press a key to use this" work. `InteractableComponent` (with `prompt`, `enabled` and `extra_reach`) marks what can be used. `InteractorComponent` (with `reach`, `half_angle_deg` and `interact`) goes on whoever acts. Its focus is the nearest interactable within reach and in front of it, where "in front" follows the camera's control yaw when the camera follows the actor, and the object's -Z axis otherwise.

`On InteractionFocusChanged` (with entity, target and prompt) drives the "press E" text, and the prompt is empty when nothing is in reach. `On Interacted` (with entity and instigator) is raised `Self`-scoped on the thing used, and globally.

The default character has both the component and the key: `IA_Interact` (E, or the left face button of a gamepad) calls `interact`. For a character of your own, add an `InteractorComponent`, handle `On IA_Interact` or an action of your project, and call `InteractorComponent.interact` from there.

The interactor can show the prompt itself. Its `prompt_widget` names a widget with a text parameter called `Prompt`. While something is in reach, the widget is on the screen of the player who owns the character, and the parameter holds the text of the object. The default character uses `plugins/Gameplay/widgets/InteractPrompt.widget`. To change how it looks, copy the widget into your project and choose the copy. With no widget set, nothing is shown and the events are raised all the same. The gameplay plugin contains no widget code: it places a `WidgetComponent` on the character by its class name when something comes into reach and removes it afterwards, so without the UI plugin there is no prompt.

### Match time

The nodes `Get Match Time`, `Is Match Over` and `Was Match Won` report the clock and result. The clock starts with the game mode and stops at End Match. For a time limit, compare `Get Match Time`, or use a `delay` in the game mode.

### Match phases

A match is often more than "running" and "over": players wait in a lobby, warm up, play, and go to overtime. A **match phase** is a name that says which of these the match is in. A match starts in `playing`. `Set Match Phase` moves it to any name of your own, up to 64 bytes, and `End Match` moves it to `over`. `Get Match Phase` returns the name, and `Get Match Phase Time` the seconds since that phase began, which is what a warmup countdown compares.

Every change raises `On MatchPhaseChanged` (with phase and previous). For example, the Game Mode sets `waiting` in `on_game_start`, sets `playing` when `Get Player Count` reaches two, and sets `overtime` when the time limit passes with the score level.

A phase is only a name. It stops no input, moves no character and does not reset `Get Match Time`, which counts from the start of the game mode. The rules that a phase stands for are the Game Mode's. A level with no game mode has no phase.

In a multiplayer game only the server sets the phase and ends the match. Its players' machines are told the phase, the clock and the result, so the same five nodes and both events work there, which is what a HUD needs. Three things differ on a player's machine:

- **Before the server has told it**, `Get Match Phase` returns an empty name. The first `On MatchPhaseChanged` follows, with an empty previous phase, so a HUD can start from that event.
- **`On MatchEnded` is raised only for an end that happens while the player is there.** Who joins afterwards reads `Is Match Over` and `Was Match Won`.
- **Only the newest state is sent**, at each change and once a second for the clock. A player may miss a phase that lasted less than one send. The clock runs on locally between messages, for at most three seconds without one.

A world split into zones keeps no match clock across its servers, and its players are told nothing about the match.

### How these events are registered

The health, score and interaction events belong to the gameplay plugin (`plugins/vendor/gameplay/src/events.rs`). Each is offered by a `ComponentEventRegistration` of the component that raises it, which is the engine's extension point for a plugin's events. A name without a `Class.` part gets `On`, `Send` and `Broadcast` nodes like a built-in event. If the plugin is disabled, the events are on no hub and in no palette, and a Blueprint that names one fails to compile with a message that says which plugin it needs (`explain_disabled_plugin`; tested in `plugins/installed/tests/projects/disabled_plugin_events.rs`). `MatchEnded`, `MatchPhaseChanged` and the match clock belong to the core engine, because the match result and the game mode role live in the core game loop.

Beyond events, objects can talk to each other with `Send <Event> to` an entity found by the nodes above, and with component getters and methods on that entity. Timers and spawning need nothing new: `delay`, `timer::set`, `schedule::*`, `world::spawn` and `destroy` cover them.

The tests for this group are `plugins/installed/tests/integration/gameplay_framework.rs` (one packaged, headless Blueprint project for each group of nodes) and the unit tests in the plugin's `score.rs` and `interaction.rs`.

## Trait calls and HUD values

### Calling a trait on another object

A **trait** is a named set of methods that a class can implement (see the [traits page](/docs/engine-dev/gameplay/traits)). Two nodes work with every trait in a project, whether it is the project's own, the engine's or an enabled plugin's.

The first is `trait::call::<trait id>::<method>`, shown as "Call <method>" in the category `Traits/<Trait>`. Its inputs are `target` (which means this object when left unwired) and the method's parameters. The compiler imports `trait::call@<id>.<method>`, a polymorphic native function that queues a `WorldCommand::CallTrait`. The driver applies it at the end of the script phase through the one dispatcher, so both Blueprint events and native implementers run. Trait events have no return value, so neither does this node. An object that does not implement the trait, or that no longer exists, is left alone. An object spawned in the same frame has no script yet.

The second is `trait::implements`, which takes an entity and a trait id, path or name and returns a boolean.

Calling a trait or method that does not exist, or with parameters different from the trait's current ones, is a compile error that names the node. A scope that discards commands, such as a level ending or the game instance shutting down, also discards trait calls made within it, just as it discards spawns.

### Showing values on the HUD

No new node is needed. Handlers for `ScoreChanged` and `HealthChanged` set widget parameters with `WidgetComponent`'s setters, and the clock is read with `game::match_time` on each tick (this is tested in `plugins/installed/tests/integration/gameplay_framework.rs`). The UI and gameplay plugins know nothing about each other; your Blueprint connects them.

Declarative widget binding, where a widget shows a game value without any script, was deliberately decided against. Values reach widgets through a script, as described above. The other half of that request, exposing a widget's parameters and functions as typed Blueprint nodes, is separate work.

## The match and checkpoint in saved games

The work in this section had not yet been run when it was written.

A saved game, a level that you leave and enter again, and a kept world all hold the level's checkpoint (`game::set_spawn_point`), the match clock, phase and result (`SaveData::rules`). They are restored before anything in the level begins and again after `begin_play`, so a `begin_play` that sets up a new game does not undo them (its `set_spawn_point` is dropped when the save has a checkpoint). `MatchEnded` is not announced again, so a HUD that shows the result should read `Is Match Over` and `Was Match Won` in `begin_play` or when `GameLoaded` happens. A kept world writes the clock in steps of 10 seconds. The test is `the_checkpoint_and_the_match_come_back_with_their_level` in `pulsar_game/src/save/tests/left.rs`.

## Pause the game from a script

A pause menu needs the world to stand still while the menu still works. `game::set_paused` (**Set Game Paused**) does this, and `game::is_paused` reads the state. This work had not been run when it was written.

While the game is paused, the tick still runs and game time does not move. The table shows what follows from that.

| Stops | Keeps working |
|---|---|
| Physics, animation and movement that use game time | Widgets and their events |
| Waits for a time, `schedule` timers and `timer::set` timers | Raw key and controller events |
| Input actions, except those that are set to work while paused | Saving and loading |

`wait::frames` counts ticks, so it goes on while the game is paused. Sounds also go on playing, because the pause does not reach the mixer. A level load ends the pause, and so does the end of the session. Only the server can pause a multiplayer game. A client that calls `game::set_paused` changes nothing, and a warning goes to the log.

The pause of **Play in Editor** is a different thing. It stops the tick itself (`TickLoop::set_paused`), so no script runs.

The script does not change the input mode or show a menu. Call **Set Input Mode** with `UI` when you pause, and with `Game` when you resume. The Coin Run sample does this in `src/classes/Menu/class.ts`.

## Change the speed of game time from a script

Slow motion is a factor on game time. `game::set_time_scale` (**Set Time Scale**) sets it, and `game::time_scale` (**Get Time Scale**) reads it. A factor of 1 is normal speed, 0.5 is half speed and 2 is twice as fast. The tick multiplies its delta by the factor from the next tick on.

| Follows the factor | Does not follow it |
|---|---|
| Physics, animation and movement that use game time | Voice chat |
| `Delay`, waits for a time, `schedule` timers and `timer::set` timers | Play time in saves and level streaming |
| The delta that `tick` gets | Widget animations that use the real-time clock |
| Cutscenes and widget animations that use the game clock | `wait::frames`, which counts ticks |
| The speed and pitch of sounds, within the range a voice can play (0.05 to 4) | |
| The renderer's clock (wind, particles and shader time) | |

The engine limits the factor to the range 0.0001 to 100. A value of 0 or less therefore leaves the game nearly still. To stop it, use `game::set_paused`. A value that is not a finite number gives 1. A level load sets the factor back to 1, and so does the end of the session.

The factor of a script and the [time dilation](/docs/engine-dev/gameplay/cutscenes#time-dilation) of a cutscene multiply. `game::time_scale` returns only what a script set.

Only the server can set the factor in a multiplayer game. A client that calls `game::set_time_scale` changes nothing, and a warning goes to the log. The server does not send the factor to clients.

## Variables, protection, line of sight and multiple players

The features in this section also had not yet been run when they were written.

- **Player Start** is a World Settings field in `ui_level_editor` (`world_settings.player_start`, `pulsar_traits::roles::PLAYER_START_KEY`).
- **Respawn protection** is set with `HealthComponent.spawn_protection`, in seconds, where 0 turns it off. The object takes no damage for that long after `begin_play` and `revive`. The `protect` and `is_protected` methods are available too.
- **Line of sight** for interaction is enabled with `InteractorComponent.blocked_by_walls` (off by default). A solid collider between the interactor and an object then hides the object. The check uses the physics plugin's `raycast_all` (`gameplay/src/sight.rs`), and the physics plugin is an optional dependency.
- **Another object's variables** can be read with `object::get_bool`, `get_int`, `get_float`, `get_string`, `get_entity` and `has_variable`, in the `Objects` category. A read sees the value as of the start of the scripts in this frame. The driver copies variables only while a loaded class imports one of these nodes (`scripting/object_natives.rs`).
- **Trait replies** let a trait method answer. In a trait method's event, use `trait::reply_number`, `flag`, `text` or `object`; a component method's return value counts as a reply too. The caller hears `TraitReplied` (with from, method and value) on its own channel, and only the first reply counts. The reply is an event and not a value pin, because the call runs at the end of the script phase.
- **Players** have their own nodes: `game::set_player_spawn_point` (a player's own checkpoint, which takes precedence over the level's; only the local player's checkpoint is saved), `game::player_count` and `game::player_at`.

Respawning one player is done with `game::respawn`. State that belongs to a player should be kept on their controller, which survives a respawn and is found with `game::controller_of`.

## What is still missing

The gaps are listed with the largest first.

- **Templates.** The sample games in `assets/examples` (see [Sample games](/docs/guides/game-dev/sample-projects)) are whole game loops with a HUD, but the Hub offers none of them as a project template yet.
- **Object to object.** A trait method's default body does not run when a class places no node for it, and a trait return value is not available as a pin of the call node (that would need the virtual machine to call into another instance).
- **Interaction.** The key drawn in the default prompt widget is fixed text (its `Key` parameter, "E"). It does not follow the player's own key bindings or a gamepad.
- **Zones.** A world served in zones has no match state that its players are told of.
- **Multiple players.** Other players' own checkpoints are not stored in saved games.

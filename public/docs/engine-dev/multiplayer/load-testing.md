---
title: "Load-testing a multiplayer server"
description: "How to put many headless players on a server with net_bots, what the results mean and the figures measured so far."
order: 52
lastUpdated: "2026-12-29"
---

The tool `tools/net_bots` connects headless players to a headless server and reports how long the server's ticks take, how much it sends and how much memory it holds. It needs no GPU or window and links no renderer, like a dedicated server. Use it to check that a change to replication still converges and does not make the server slower. How replication works is described in [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game).

Why simulate players at all? With two people on two computers everything works. The questions that decide whether a server survives its first evening need a crowd: does a tick still fit into its time with 250 players? What does a player with a bad connection see? What happens if somebody sends 50,000 false requests a second? The tool gives you that crowd on one computer. Each of its **bots** is a real client without a window. It joins, moves, and compares what it was told with what is true.

## Commands

```
just net-bots                                    50, 100 and 250 players, 1,000 moving objects, 5% loss
just net-bots --bots 100 --objects 10000         another load
just net-bots --moving 10                        one object in ten moves
just net-bots --bots 1000 --objects 10000 --player-threads 3   a full server
just net-bots --link-kb 10                       players on slow links, 10 kB/s each
just net-bots --flood 50000                      50,000 fake joins a second meanwhile
just net-bots --zones 4                          the world on four servers behind a gateway
just net-bots --zones 2 --hotspot 80             a crowd across a border, 80% on one side
just net-bots --servers 6 --kill-every 20 --day 240   zones that split and join, a server killed every 20 s
just net-bots --bots 8 --seconds 5 --check       exit 1 if a player was lost or ended with a wrong object
just net-bots --npcs --bots 250 --objects 10000 --in-sight 700   the objects are NPCs that think
just net-bots --npcs --objects 10000 --in-sight 700 --zones 4    the same NPCs on four servers
just net-bots --out <folder>                     also write report.md and report.json
```

`--help` lists the other options (loss, latency, jitter, objects in sight, respawns, rejoins, rate and duration). The same bots run in `pulsar_game/tests/integration/net_bots.rs`, which checks the outcome and no timing.

## What a run does

- The **server** is a process running `TickLoop::host`, the server a game runs. Objects walk about a square world and some are destroyed and replaced each second. The world grows with the number of objects, so a player always has about the same number in sight.
- The **players** are `pulsar_game::net::Bot`s in a second process: a client connection with no game behind it. They join, look from a moving place, acknowledge, leave and join again.
- They talk over UDP on loopback. Each socket is wrapped in `pulsar_net::link_sim`, which loses and delays datagrams both ways and keeps their order. `--link-kb` also adds a narrow queue of 0.4 seconds, like a home router.
- `--flood` adds a third process (Linux and Windows) that sends joins which never complete.
- `--npcs` makes the objects NPCs of the `pulsar.npcs` plugin in a town with a navmesh.
- `--zones` puts the world on several servers, each with its own store, behind a gateway. `--servers` adds a director that splits and joins zones; `--kill-every` kills servers.
- At the end everything stands still and each player's objects are compared with the server's. Missing, misplaced and extra ones are counted. A player receives whole cells, so objects up to two cell sizes past the margin are not counted as extra.

The numbers come from `ServerStats` (`TickLoop::server_stats`). The report also has a table for each player's connection, from `TickLoop::server_player_loads`. It shows the least and most kilobytes a second that one player was sent, and the deepest **queue**: the bytes of reliable messages that waited for a player. A queue that keeps growing means that a player's connection cannot take what the server sends it.

`capture` (finding what changed) is part of the game's tick. The network thread does, per send, `receive`, `interest` (what each player is due), `encode` (each segment once per baseline), `state` (sealing and sending) and `reliable`.

Runs differ by about 10% in light cases and more in heavy ones. Compare a change only with a run on the same machine on the same day.

## Results

The base figures came from a 4-core cloud machine shared by the server and the players (players using up to three cores), 5% loss, 40 to 50 ms each way, about 100 objects in sight, 30 Hz requested and everything moving.

| Players | Objects | Tick, ms | 99% of ticks, ms | Send, ms | 99% of sends, ms | Sends per second | kB/s per player | Memory, MB |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 100 | 1,000 | 1.1 | 1.5 | 1.7 | 2.3 | 30.0 | 12.4 | 48 |
| 250 | 10,000 | 10.6 | 15.1 | 5.0 | 10.1 | 30.0 | 13.7 | 104 |
| 1,000 | 10,000 | 9.4 | 15.4 | 17.7 | 33.4 | 30.0 | 14.4 | 121 |
| 1,000 | 50,000 | 47.0 | 71.5 | 22.1 | 50.8 | 19.4 | 9.6 | 339 |
| 500, all in one place | 1,000 | 1.2 | 2.4 | 14.2 | 29.7 | 30.0 | 59.0 | 81 |

The main conclusions:

- Every player joined, none was lost, and each ended with exactly the server's objects.
- The tick time depends on the number of objects, not players.
- 1,000 players with 10,000 moving objects hold 30 Hz with about one core of work.
- 50,000 moving objects do not hold 30 Hz. Half of that tick is the tool moving the objects and half is capture, which runs on one thread.
- Removing the renderer from the server saved about 16 to 19 MB.

Replication now uses SceneDB's cells, which send changed bytes. Compared with the previous packed form, capture takes about a sixth less, a send up to a sixth less, and traffic is about a fifth higher where the link has room. Before segments were shared between players, 250 players with 10,000 objects took 1,161 ms per tick and lost 116 connections, which is why each segment is now encoded once per baseline and distant objects are sent less often.

### NPCs

With `--npcs --objects 10000 --in-sight 700`, a tick has 33.3 ms. At 250 players it took 22.8 ms (99% of ticks within 32.5 ms) and held 30 Hz; before the work on large NPC counts (see [NPCs](/docs/engine-dev/gameplay/npcs)) it took 54.5 ms and sent 18 times a second. On four zones with 100 players the zones ran about 2,500 NPCs each and every player ended with exactly the right ones; since all processes shared four cores, this shows that zones are correct, not that they are faster.

An important lesson from killing servers: a server that takes over a zone begins with the whole level, and building the level's navmesh on the tick's threads stalled ticks. A game now builds on background threads that let others go first (`editor_task_queue::pools::spawn_background`), and the editor writes the navmesh into the level before packaging, so servers only read it.

### Slow links and fake joins

Congestion control was measured with 100 players behind links too narrow for them. On a 10 kB/s link it cut what was sent from 16.1 to 6.8 kB/s and the age of 99% of objects from 2,700 ms to 800 ms. Fake joins did not break real ones: with 1,000 players and 100,000 fake joins a second the send rose from 17 to 25 ms, with no lost connections. The receive buffer matters: `net.core.rmem_max` was 4 MB on that machine, and with the common 208 kB a flood fills the socket buffer while the server sends and real datagrams are lost, so raise it on a server.

### Several servers

With 10,000 moving objects on four zones and a gateway, 1,000 players received as many bytes and objects as fresh as from one server, and every object ended in exactly one zone. The gateway's send cost is that of a single server, so more players need more gateways. The zones tick at the same moments by the wall clock (`net/slots.rs`); otherwise the gateway sent 58 times a second instead of 30 with half as many bytes again. Machines whose clocks differ by more than about 8 ms see that effect. It costs bandwidth and, for each send, up to half a send interval of delay. It does not affect which moment a shot is judged at, because the gateway tells each zone the moment in that zone's own send numbers.

A 15-minute run with 10,000 players, 10,000 objects, 7 servers and 3 gateways, killing a server every 15 seconds, had 18 splits and 16 joins, lost no connections and lost or duplicated no objects. Half of the times a zone had no server lasted at most 1.0 s, and the longest (with the director killed too) 8.1 s. Because everything shared 4 cores, the world was sent only twice a second with about 10 objects in sight.

### Players in a browser

For a 1,000-byte state in a release build, one send costs 2.4 µs to a desktop player and 4.1 µs to a browser player, and one datagram read 0.9 µs and 3.0 µs. Measure with `cargo test --release -p pulsar_net what_a_page_costs -- --ignored --nocapture`. `net_bots` has no browser players.

## What the tool does not measure

- Players send only where they look from, not gameplay input.
- No physics, scripts or animation run on the server except with `--npcs`.
- Loss is independent per datagram, not in bursts, and order is kept.
- The players share the machine with the server.
- Whether more servers carry more players: that needs several machines and has not been tried.

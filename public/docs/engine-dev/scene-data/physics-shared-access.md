---
title: "Physics and shared access to the scene"
description: "How the physics step exchanges data with SceneDB, what it costs and what is needed to write without the scene-wide lock."
order: 53
lastUpdated: "2026-12-30"
---

The physics plugin (`plugins/vendor/physics_plugin`, repository `Plugin_Physics`) simulates on its own thread and exchanges typed messages with the game thread. This page explains that exchange and the rules that limit how far it can be made parallel. SceneDB's shared access types (`SharedWorld`, `SharedView`, `SharedSlot`, `write_many`, coalesced change cursors) are documented in `crates/external/scenedb/docs/SHARED_ACCESS.md`.

![A simulated cube resting on the ground during Play in Editor](/docs/assets/physics/06-play-cube-landed.webp)

*Physics running in Play in Editor: the cube has fallen and come to rest.*

## One crate falls

A script gives a crate a push at the start of a frame. The crate has a place in the scene (`Transform`, which everyone reads) and a place inside the physics engine (which only the physics thread knows). The page is about keeping these two in step without either side waiting.

1. The game thread notes that somebody other than physics changed the crate, and puts a message "push crate 7" into the physics thread's inbox.
2. The physics thread works through its inbox, advances the simulation by a fixed step and puts "crate 7 is now here" into its outbox.
3. In a later frame the game thread takes this message and writes the new place into the scene. The renderer draws it.

In step 3 there is a trap. The game thread has just changed the crate's `Transform`. In the next frame, does step 1 see "somebody changed the crate" and send it back to physics? It must not, or every crate would be pushed around by its own shadow. For this reason physics remembers the last value that it wrote and ignores a change that equals it.

## Data flow

The simulation thread, named `Pulsar-Physics` (one per session), never sees the `World`. Rapier's state lives on that thread. Each tick, the `pulsar.physics.step` system does four things on the game thread:

1. It reads a `Transform` change cursor to find which bodies someone else moved (editor, script or level load). It compares each value with what physics last wrote itself.
2. It applies the results from the simulation's outbox, writing `Transform` and velocities back.
3. It reads changed physics components through change journals and sends them to the simulation.
4. It publishes physics events.

Results arrive one frame late and are fenced against moves made by others. All reads go through journals, not scans.

The step runs inside the component phase of the tick, which holds the scene write lock (`write_in_turn` on the `RwLock<SceneDb>` in `crates/core/pulsar_game/src/tick/phases.rs`). Every component system and script callback shares that one acquisition, so physics takes no lock of its own.

## After a panic in the simulation

A panic is Rust's way to stop on an error. When a simulation step panics, Rapier's state may be half changed, so the physics thread throws it away and does not simulate until it has a new one. The scene still has everything needed to make one, as it does at the start of Play. In the next frame, the game thread ends every contact and overlap that the lost simulation had reported, and sends all colliders and bodies again. Each body goes on from its last place in the scene, at its last speed.

Whatever caused the panic may still be in the level. After three panics within ten seconds, physics stands still until the next Play. Each panic is in the log, and the editor [reports it](/docs/engine-dev/foundations/crash-reports).

The scene does not know everything that the simulation knew. A joint that had broken holds again after a panic.

## What shared access already gives

`Transform` is a shared cell: `TransformValue` is `SharedPlain` (24 + 12 + 12 bytes with no padding), so an object can be moved through `world.shared_view().write::<Transform>(..)` while others read it. Some editor and script paths do this. Physics reads `Transform` through a **coalesced** change cursor, which turns many writes of one entity into one record. A turning character capsule is treated as gameplay's facing rather than as a move by someone else, so walking does not stall while the view turns.

Physics still writes through `get_mut`, under the exclusive lock. The scene is still an `Arc<RwLock<SceneDb>>`; it does not own a `SharedWorld`.

## Rules for shared writes

- **Never add a shared writer to a world that any plain reader can reach.** `SharedView` has no `get` and no query, and `shared_view` borrows the world mutably for the life of the view. A plain `&T` read is not safe against a concurrent shared write. Every reader of the written component must either use `SharedView::read` (a sequence lock, never torn) or be excluded while the writer runs.
- Do not use `World::par_for_each` to write physics results. It hands out `&mut T` directly and skips the change journal, the GPU mirror and object subscriptions, so bodies would not move on screen and other consumers would miss the change.
- A shared write with a plain change cursor is 8 to 14 times slower than `get_mut` once a writer's staging lane (4,096 slots) fills. Use coalesced cursors for whole-frame batches.
- `RigidBodyComponent` cannot be `SharedPlain`, because it has padding, so its velocities cannot be written shared as the struct stands.

`Transform` is read by many parts of the engine: the renderer's GPU mirror and scene read, hierarchy composition, editor interaction, script natives, several change-journal consumers and many plugins. These are the readers that would have to move to shared reads before physics could write without the lock.

## Costs and limits

A moving dynamic body costs two journal records per frame (its `Transform` and its `RigidBodyComponent` velocities). Physics ignores its own velocity records, so they are not re-read and sent back to the simulation.

SceneDB's change journal keeps 65,536 entries. Past about 32,000 moving bodies, every frame reads `Overflowed`, and physics falls back to rescanning and resetting every body. This also calls `set_position` on every body, which wakes sleeping ones; whether that changes visible behaviour has not been checked. At 100,000 bodies the rescan makes `read_parts` cost about 29 ms to 46 ms depending on the machine's load.

Game-thread round trip per frame, measured with no simulation thread:

| Moving bodies | Cost |
|---:|---:|
| 1,000 | 0.27 ms |
| 10,000 | 3.0 ms |
| 100,000 | 76 ms |

Writing back costs about 130 to 170 ns per body at 1,000 to 10,000 bodies and about 300 ns at 100,000. In a microbenchmark without the GPU mirror, a shared write with a coalesced cursor cost about 31 to 37 ns per entity against about 56 to 61 ns for `get_mut`, and overflow at 100,000 entities appeared in every variant. The benchmarks are `#[ignore]` tests:

```sh
cargo test --release -p physics_plugin -p scenedb_impl -p profiling_impl \
  --features scenedb_impl/gpu,scenedb_impl/telemetry <name> -- --ignored --nocapture --test-threads=1
```

## Not built

- `SceneDb` owning a `SharedWorld`, with the renderer, hierarchy and editor readers moved to an exclusive gate or `SharedView::read`.
- Writing results with `write_many` or `SharedSlot`, and moving velocities into a small plain `BodyVelocity` component. The second is a change to the public component and needs a decision.
- Taking the step off the scene-wide write lock, and not journaling physics' own writes for physics, so that the journal size is no longer the limit.
- Moving shared-editing replication readers to the same gate.

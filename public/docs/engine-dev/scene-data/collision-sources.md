---
title: "Collision sources"
description: "How the scene's colliders are published so that any effect can read them in the same way."
order: 6
lastUpdated: "2026-12-30"
---

Several visual effects need to know where the solid objects in a scene are. Smoke has to flow around a wall, and sparks should land on the floor instead of falling through it. Rather than give each effect its own private copy of the colliders, Pulsar publishes them once, in one format that says nothing about what kind of effect will read it. The physics plugin produces this data, and any plugin may consume it. This is called a *contract*: a named, typed piece of data that one side publishes and another reads.

![A cube with a StaticMeshComponent, a RigidBodyComponent and a ColliderComponent listed in the Properties panel](/docs/assets/physics/05-collider-added.webp)

*A cube with a collider, the component that makes it a collision source.*

The collision contract is owned by the frame, not by any plugin. It lives in `helio_frame_api::collision` (`crates/renderer/helio/crates/helio-frame-api/src/collision.rs`), with its shader code in `src/shaders/collision.wgsl`. No plugin owns a separate collider row for its own use.

For example, a smoke effect runs on the graphics card and moves 100,000 small cells of air. For each cell it has to know whether there is a wall. It cannot ask the physics engine, which lives in main memory on another thread. With this contract, the physics plugin writes each collider once into a buffer on the graphics card: "a box, here, this large, turned like this, moving this fast". The smoke reads the buffer. So can sparks, rain or cloth, and physics never learns who reads it.

## The pieces

As of 2026-12-21, the contract consists of the following parts.

| Piece | Where it is |
|---|---|
| The contract itself: the buffer key `collision_sources` (`COLLISION_SOURCES`), `CollisionSourceRow`, `shape`, `axis`, `effects`, `PlacedCollider`, the placement and `table()`. | `helio_frame_api::collision` |
| The WGSL structs, kinds, effect bits, `collision_applies`, `collision_shape_sdf`, `placed_collider_sdf` and `placed_collider_velocity` (imported with `//!use frame_collision`). | `helio-frame-api/src/shaders/collision.wgsl` |
| The placement step, which turns a source row at its owner into a `PlacedCollider`. | `helio-frame-api/src/shaders/collision_place.wgsl` |
| The mask gate in the row join (`RowTable::gated_on_bits`). | `helio-scene-join` |
| The producer: `ColliderSourceRow`, derived from `ColliderComponent` on every write, with velocities written back from the simulation. | `physics_plugin::components::collision_source` and `collider.rs` (`collect_velocities`, `write_back`) |
| A consumer: neural fluids, whose solvers gather their colliders for each volume on the GPU. | `plugins/vendor/neural_fluids/feature/src/scene_rows.rs` and `.../neural_fluids/feature/shaders/neural_fluids_colliders.wgsl` |
| A consumer: particles, which test each step of a particle's path against the shapes on the GPU. | `plugins/vendor/particles/feature/src/scene_rows.rs` and `.../feature/shaders/particle_sim.wgsl` |

## The source row

The producer writes one *source row* for each collider. A row is 20 words (80 bytes) long.

| Words | Field | Meaning |
|---|---|---|
| 0 | `effects` | Which effects may use the collider (the bits are listed below). A value of 0 makes the row inert. This is the word consumers use to filter. |
| 1 | `layers` | Physics layer membership bits (bit `i` is layer `i`). It is 0 when the producer resolves no layers. Physics writes 0: it resolves the project's `.physlayers` for the simulation, but no consumer filters by layer. |
| 2 | `kind` | 0 none, 1 box, 2 sphere, 3 capsule, 4 cylinder, 5 cone. Any other value is inert to readers that predate it. |
| 3 | `axis` | 0 X, 1 Y, 2 Z: the direction a capsule, cylinder or cone runs along. |
| 4..7 | `center` | The offset of the shape's centre in the owner's space. `w` is `METRES` (0), or `OWNER_SCALE` (1) when the offset and `dims` take the owner's scale. |
| 8..11 | `dims` | For a box, the half extents. For a sphere, the radius in `x`. For a capsule, cylinder or cone, the radius in `x` and the full length in `y`. |
| 12..15 | `linear_velocity` | Velocity of the shape's centre in metres per second, along world axes. It is zero for a collider that no body moves. |
| 16..19 | `angular_velocity` | Angular velocity in radians per second, along world axes. |

Placing a source row at its owner produces a *placed row*, `PlacedCollider`, of 32 words. It holds the transform from the frame's space into the collider's local space (an affine matrix of three rows), the centre in the frame, the kind, axis, effects, layers, dimensions and both velocities. The velocity of the collider at a point `p` is `linear + angular × (p − centre)`.

A shape is placed where physics simulates it, which is at its owner's position and rotation. Its sizes are metres, and the owner's scale does **not** change them unless the row says `OWNER_SCALE`. Physics writes that for a collider whose `scale_with_object` is on. It writes the row without knowing the owner, so the placement does the scaling, by the [same rules as the simulation](/docs/engine-dev/gameplay/gameplay#a-simple-shape-and-the-scale-of-its-object). A placed row is always in metres, so a consumer does not need to know. Hidden owners still collide, since there is no visibility filter.

### Effect bits

Each consumer has a bit in the `effects` word: `FLUIDS` (1, for participating media and fluid simulations), `LIQUID_SURFACES` (2), `POINT_SIMULATIONS` (4), `SOUND` (8) and `NAVIGATION` (16). Bits 5 to 30 are free, and `ALL` (`1 << 31`) means every effect, including ones added later. A consumer places a row if the row has either the consumer's bit or `ALL`.

The collider has a toggle for two of these. **Affects Fluids** controls `FLUIDS` and is off by default (older saves used the name `fog_obstacle`, which is still read through a serde alias). **Affects Particles** controls `POINT_SIMULATIONS` and is on by default, so that sparks land on whatever the player stands on. The other bits are reserved for the effects they name and will get a toggle when a consumer for them exists.

### Turned colliders

A row has a centre and an axis, but no rotation of its own. The `ColliderComponent::rotation` setting turns a shape about its centre in the owner's space, and the producer folds that rotation into the row (in `collision_source.rs`, function `source_shape`). Spheres, and shapes turned by right angles, stay exact. Any other rotation turns the shape into the box that surrounds it, aligned with the owner's axes. A cone that points backwards along an axis is also turned into its box.

The result is that nothing passes through a turned collider, but it takes up more room than it really has: a thin panel or a long pole at 45 degrees looks like a solid block to fluids and particles. Adding a rotation to the row (four words, read by `collision_place.wgsl`) would make these exact, but nothing needs it yet.

### What is not in the row

The row carries no edge softness and no push strength. How a medium responds to a wall is up to that medium, so each consumer keeps its own settings (the old per-consumer row carried two physics constants for this). Convex hull and triangle mesh colliders have no compact form yet, so physics writes an inert row for them. A new shape kind, such as a hull's planes in a side buffer or a signed distance field brick, would take the next value after `shape::LAST` together with its data, and readers that predate it would ignore it.

## Adding a consumer

To make a new effect react to colliders, follow these steps.

1. Depend on `helio-frame-api`, which any plugin layer may do.
2. Add `collision::table(label, YOUR_PLACED_KEY, collision::effects::YOUR_BIT, capacity)` to your plugin's own `RowJoin`. Declare your placed buffer as `BufferContract<collision::PlacedCollider>` and mark that you `consumes` it.
3. In WGSL, write `//!use frame_collision` (and pass `collision::SNIPPET` to `module_with`), then test points with `placed_collider_sdf` and `placed_collider_velocity`. Never copy the structs or the distance function; the `one_owner` test catches copies.
4. When your table is absent, bind a buffer holding a single zero row. A zero row is unplaced (kind 0), so no point is ever inside it.
5. If your effect has no bit, add one in both `collision::effects` and `collision.wgsl` (a layout test checks the two against each other), and add a toggle on the collider in the physics plugin.

## A consumer with its own space: neural fluids

A fluid simulation tests the points of its own grid, which means millions of tests per step, so it cannot walk through all the placed rows for each point. Instead, its table places up to 1024 rows, and one workgroup per simulated volume maps them into that volume's grid (shape, centre, axes and both velocities). It keeps the colliders that reach the volume's box, in row order and up to 256 of them, and writes them in the solver's own record format. The solver then marks which colliders reach each tile of 8×8×8 cells, and its compute kernels test only those.

Nothing is read back to the CPU. The gathering step runs on a stepped frame when the version of the placed rows or of the volume rows has changed, and it sizes the indirect dispatch of the mask (no dispatch at all if nothing reached the box). Another consumer with the same need should follow this design. The plugin's README, under "Collision sources", records the details, limits and measured cost.

## Cost

On the producer side, inserting, editing or removing a collider writes one row, through SceneDB's derived-row mechanism. For velocity, the collider behaviour walks only the bodies that Rapier considers awake on each run, writes rows only for publishing colliders on those bodies, and writes one zero when a body stops. Static colliders and sleeping bodies cost nothing per frame. A component edit made between two runs derives the row with zero velocity until the next run, which is at most one frame.

On the consumer side, there is one join table, re-derived only when the source rows, the owners' transforms or the generations change (one packed dispatch of one workgroup). A frame in which nothing changes costs a signature comparison. A project without the producer has no source buffer, so the table places nothing. If there is no consumer, nothing is built at all.

## Other systems that use colliders or physics

An audit on 2026-12-21 looked at every system that touches colliders or physics on its own behalf.

- **Neural fluids** (and neural fog, since removed) used to consume `neural_fog_obstacle_sources` from the fog plugin's `api`. It has been moved to this contract.
- **Water** reads no collider data. Physics asks `pulsar_liquids` where a liquid is and tells it what stands in it, so a boat makes waves without a collider row. The older `WaterHitboxSourceRow` has been removed, and the `WaterSim` channel of the old `PhysicsComponent` no longer reaches the water.
- **Fluids** (`pulsar.fluids`) simulate on the CPU and take the ground from `pulsar_solids`, which includes voxel terrain and thin walls.
- **`physics2d`** has its own 2D world and no coupling to 3D colliders.
- **Particles** consume this contract under `POINT_SIMULATIONS` (built after the audit). Each step first lists the colliders within reach of a component, and its particles test only those. An emitter that does not have `Collide` set pays nothing.
- **Foliage** gives solids and takes none: the trunks and rocks of a [foliage volume](/docs/engine-dev/geometry/foliage-volumes) are a source of `pulsar_solids`, not rows of this contract.
- **Decals, audio, AI and character** code do not consume colliders today. Each would add a table under its own bit.

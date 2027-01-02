---
title: "Object groups, rigid frames and sublevels"
description: "How an object's position is resolved through its parents, and how rigid frames and sublevels move large groups cheaply."
order: 50
lastUpdated: "2027-01-01"
---

Objects in a level can contain other objects. When you move a container, everything inside it has to move with it, and the renderer has to do this cheaply. This page explains how Pulsar resolves those positions, what a *rigid frame* is, how sublevels are shown, and what the limits are.

## A ship with 10,000 parts

A ship sails through the level. It holds 10,000 objects: planks, barrels, lamps, a cat. The obvious way to move it is to take each object and add the movement of the ship. That is 10,000 writes for each frame and another 10,000 rows to send to the graphics card, for a ship on which nothing changed.

Now store each object relative to the ship. The barrel is "2 m left of the mast", and this stays true wherever the ship goes. Only one thing changes per frame, the position of the ship. Somebody still has to compute where the barrel is in the world, and there are two ways:

- In an **ordinary group**, the GPU computes it and stores it for each object that is in a group that moved. The processor writes one row, and the graphics card does the 10,000 additions, which it is good at.
- In a **rigid frame**, not even that happens. Every object of the ship carries the number of the ship. When a corner of a plank is drawn, the shader looks up the ship's position under this number and applies it. Nothing is stored again.

So make a rigid frame of whatever moves often and has many parts: a ship, a train, a lift with a room in it. For a table with four chairs that you move once in the editor, an ordinary group is right.

A place in which positions are counted from its own origin, like the deck of this ship, is called a **coordinate space**. Sublevels and [portals](/docs/engine-dev/scene-data/portals) are such spaces too, and all of them share one numbered table.

## Why the hierarchy is resolved on the GPU

Many engines resolve a parent's movement on the CPU, by rewriting the world position of every descendant. Pulsar already keeps the scene on the GPU (SceneDB columns are mirrored to GPU buffers, and joins turn them into draw rows), so the hierarchy is resolved there as well. The same mechanism serves ordinary folders, rooms, ships, sublevels and portals.

The goals behind the design are these:

- Moving a group costs a constant amount of CPU work, however many objects it holds.
- Moving a *rigid* group costs a constant amount of GPU work too, because its members are not rewritten.
- Membership is dynamic. Reparenting an object into a ship changes how it is drawn without any CPU re-tagging.
- Positions stay precise far from the origin.
- There is one authored model. Editor folders, sublevels and portal destinations are the same kind of thing.

Skeletons (which have their own palette path), physics joint hierarchies and sheared frames are not goals of this system.

## Parent-relative transforms

The `Transform` component in `pulsar_scene_model::components` is **relative to the object's `Parent`**, or to the world when the object has no parent. `Parent` is the only authored relationship. The position is stored as `f64`, and rotation (Euler angles in degrees, applied in YXZ order) and scale are `f32`.

`Transform` is a shared cell, so read it with `Transform::load`. It can be written through `world.shared_view()` while the frame reads it. Never insert a bare `TransformValue`, because that is a different component. See [Physics and shared access](/docs/engine-dev/scene-data/physics-shared-access).

Two derived rows are mirrored to the GPU: `ObjectParent` (one `u32` per entity holding the parent's entity index plus one, with zero meaning no parent) and the hidden flag.

The **HierarchyResolve** derivation (`helio-scene-derivations/src/hierarchy_resolve.rs`, shader `hierarchy_resolve.wgsl`) runs before the scene and environment joins. For each object it walks the parent chain (at most 64 steps) in one compute thread and writes the composed world transform. It republishes the result under the same `Transform::packed` key, so the joins and every other reader of that key see world-space rows and know nothing about hierarchies. It does nothing until the parent column has been written at least once, so a flat scene keeps all of its fast paths.

The CPU counterpart is `pulsar_scene_model::hierarchy_transform`, with `world_transform_of`, `world_matrix_of`, `set_world_transform`, `local_for_world` and `reparent_keeping_world`. It uses the same Euler convention as the shaders, and the test `the_gpu_composes_a_parent_chain_like_the_cpu` checks that the two agree.

In the editor, the gizmo works in world space and writes local values, and reparenting keeps the object's world pose. Scene files are version `2.2` (parent-relative). Older files are converted when they are loaded (`file_has_world_space_transforms`). A generated child of a class has its slot's local transform, so it follows its root without any re-layout.

### Precision far from the origin

Rows are published relative to the frame's world origin. The origin is removed from the topmost ancestor's position *before* anything is added to it, so a nested object far from the origin keeps the precision of its small offset. The error is therefore bounded by the size of the group, not by its distance from the origin. The resolve publishes a marker (`TRANSFORMS_ORIGIN_RELATIVE_KEY`) so that the joins skip their own origin subtraction. Content that is both very far away and very large belongs in a rigid frame, whose origin is composed in `f64`.

### What is recomputed when something moves

SceneDB records which rows of the `Transform` and parent columns were written. The resolve uses these records to seed a changed set, then each row checks its own chain for a changed ancestor, and only those rows are recomposed. They are appended to a GPU-built moved list, so the scene join can take its "only the moved owners" path through an indirect dispatch. A full resolve happens on the first frame, after a reallocation, after an origin change, or after a gap in a column's flush sequence.

## Rigid frames

A **rigid frame** is a parent whose contents are stored relative to it and are never rewritten when it moves. A frame is a rigid transform (translation, rotation and uniform scale) with one entry in a coordinate-space table. Its members are drawn through that entry, which is applied once at join or vertex time.

You author a frame in the editor with **Make Rigid Frame** in the hierarchy context menu, and remove it with **Make Ordinary Group**. Both are undoable. The mark is stored as the object property `rigid_frame: true`, so it survives save, load, undo and duplication without a file format change.

The resolve publishes two results: world rows (for lights, environment volumes and anything that is not aware of spaces) and placement rows composed only up to the nearest frame, together with the object's space id. The scene join places meshes from the placement rows and writes the space id into bits 8 to 15 of the instance flags. The G-buffer, occlusion, [virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime), impostor, shadow and ray-tracing passes all honour those bits.

### One allocator for every kind of space

Rigid frames, sublevel placements and portal projections are authored differently but need the same thing at run time: a slot in the coordinate-space table. No kind numbers the table itself, and none knows about the others.

- Anything that defines a space registers a `SpaceDefiner` through `inventory` in the crate that owns the component. `pulsar_scene_model::frames` registers `RigidFrame`, and the sublevel modules in `engine_backend::scene` register theirs.
- `sync_spaces(&mut World)` is the allocator. It gives every claimed object a `SpaceSlot` in the range 1 to 255 (0 means the world), removes the slot when the claim ends, and can be run any number of times. `needs_space_sync(&World)` is its read-only check.
- Spaces that have no entity, such as portal projections, take slots through `helio_core::CoordinateSpaceAllocator`, which `engine_backend::scene::SpaceTable` implements over the same table.
- `SpaceSync` in `engine_backend::scene` runs the allocator when needed, builds the table each frame and uploads it only when it changes. The editor renderer and both game render paths use it.

`frame_table(world, origin)` composes every space's world matrix in `f64` and hands it over relative to the frame origin. The renderer keeps the previous frame's table so that moving frames produce motion vectors. When the origin steps, it moves that table along, so both tables are relative to this frame's origin and a frame that stands still has no motion. A slot that another object took over since starts without motion.

### Static objects inside a frame

A `Static` object inside a rigid frame is fixed only relative to the frame. The join therefore marks it movable in the world, because static shadow casters and ray-tracing instances are keyed to a fixed world transform and would otherwise go stale.

## Where a frame is

A `Transform` stores its angles in 32 bits. On something as large as the Earth, that puts a point at the surface up to 0.85 m from where it should be. A rigid frame therefore has a pose of its own in `f64` (`FramePose`): a position, a rotation, a velocity, a spin and the time at which it is there. The code is in `pulsar_scene_model::frames`.

A frame can be moved in two ways, and the last one in a tick counts:

- **`set_pose`** puts the frame somewhere with a velocity and a spin, and the frame goes on from there by itself. Use this for a planet that turns. The way of a frame is a straight line, so a moon that circles needs a new pose every tick, or a parent frame that spins.
- **Writing the owner's `Transform`**, as a script, a physics body or the editor does. The velocity and spin are then measured from one tick to the next. They are noisy, and a jump counts as speed for one tick. A frame that nobody writes any more stands still.

The `Transform` of a frame is only its rounded pose, so do not build a frame's matrix from it. Use these functions instead:

| Function | What it gives |
|---|---|
| `pose_of` | The pose of a frame, in its direct parent |
| `world_pose_of` | Where any object is in the level, in `f64` |
| `place_of` | The position of any object in the nearest frame above it |
| `world_matrix_of` | The matrix of any object, with the exact poses of the frames above it |
| `convert`, `convert_pose` | A point, or a thing that moves, taken from one frame to another |

`world_transform_of` also starts from the exact poses, but its result has 32-bit angles. `convert` goes through the nearest object above both frames, so two things on one planet keep their precision wherever the planet is. Drawing and streaming go through the middle of the level. An `f64` there has steps of 0.03 mm at the distance of the Sun and of about 2 m at a light-year. The table that the renderer reads is in `f32`, so drawing does not have the precision of the poses yet.

### The key of a frame

A frame has a key, which `frame_key` works out from the id of its object. It is the same on every machine and in every run, and streaming names frames by it. A level in which two frames have the same key does not load, and the error names both. Give one of them another id.

### Frame time

Frames move in game time (`frame_time`). It starts at 0 with a new game and stands still while the game is paused or while the objects of a level come into the world. A host whose clock is shared with other machines calls `TickLoop::set_frame_time` before each tick. Time never goes back: when the shared clock is behind, the frames wait for it. The log says so once if it is more than a second behind.

Saved games and the stores of servers keep the time and the poses, and the engine puts them back when it loads one. A host that has them from somewhere else, for example because it joins others, calls `TickLoop::start_frame_time` with the time and the poses it kept (`keep_frames`). It may do this before, during or after the load of the level. The frames get their poses once the level's objects are under their parents and before the surroundings are chosen. Two rules apply:

- While a level is being played, ask for the next level first. Otherwise the call is for the level that is played.
- When a load fails, what was said for it is dropped. Call `start_frame_time` again for the next level.

Kept poses name a frame by its object's id, so a frame whose id changed loses its kept pose, and one that was renamed does not. A frame's size is not part of a kept pose: it stays the one in the `Transform`.

### Frames that another machine leads

The machine that leads a frame reads its `FrameRecord` from `frame_records`. The others pass the record's `there` to `set_led_pose`, with a `PoseOrder` that says which of two poses is the newer one. A pose that comes late changes nothing, and one for a frame that is not in the world yet waits for it. What is written to the `Transform` of such a frame on another machine is undone in the next tick, and the log says so once.

The servers of [a world in zones](/docs/engine-dev/multiplayer/multiplayer-game#planets-that-move) do this for the frames that the zones file names. Every server does it for its players with each frame that is replicated; see [Things on a planet or a ship](/docs/engine-dev/multiplayer/multiplayer-game#things-on-a-planet-or-a-ship).

## Sublevels

A level can show another level file inside itself through the `SubLevelDisplayComponent`. `engine_backend::scene::sublevel_display` instantiates the file's objects under the displaying object as generated children (`LevelInstanceMember`). They are rebuilt from the file and are never saved with the level that shows them. The displaying object becomes a rigid frame, so moving it moves the whole sublevel with one matrix.

The same file may be shown by any number of objects, and each gets its own copy, with ids prefixed by the displaying object's id. The components in each copy get ids of their own too, because a world holds a component id only once. Such an id is worked out from the displaying object's id and the id in the file (`runtime_level::derived_instance_id`), so it is the same every time the level loads, and a saved game finds the component again. A file that displays itself, directly or through others, is refused. So is a file whose components cannot be loaded, and none of its objects stay in the world. In a running game only the game's tick applies displays, between two ticks. File reading and parsing happen on a worker thread; see [Level loading](/docs/engine-dev/scene-data/level-loading).

A second, lower-level kind of placement (`SubLevelActorRow`, in `engine_backend::scene::sublevels`) is also a space definer. It folds its authored matrix into the object's `Transform` once, because a space has exactly one placement. A level-asset format for its content and an editor interface for placing it do not exist.

## Content-space partitions

`pulsar_scene_model::partitions` tags objects with `ContentSpace(n)` (property `content_space`) and offers `assign_space`, `objects_in_space`, `space_roots`, `spaces_present` and `unload_space`. A partition is a key on rows, not a separate `World`, because separate worlds would defeat batched GPU drawing. SceneDB itself has no per-partition journals or mirror flush ranges yet.

## Seeing the spaces of a level

An object that stands in the wrong place is often in another space than you think. To see the spaces, open the viewport's **Overlays** menu and turn on **Coordinate Spaces**. The viewport then draws:

- the axes of the level at its origin, and the axes of every rigid frame and placed sublevel at theirs. X is red, Y is green and Z is blue. The name and the number of the space stand beside them.
- for the selected object, its own axes in thick lines, the axes of the level in thin lines, and a white line from the origin of the space it is in.

When the camera is within the pull of a planet's gravity, the axes of that planet's frame are drawn heavier and its name ends in "camera here". Where several pulls overlap, the one that is nearest for its size counts, as it does for the zones of a server world. The panel says the same in its first line.

The panel of the overlay lists each space with its origin, the space it is inside and its key. For the selected object it gives the position in its frame and in the level. While a game runs, the **Events** panel of the Game tab has the same list, with the speed of each space. Both come from `engine_backend::scene::debug_tables`.

## Finding a world point on the screen

`pulsar_scene_model::drawn_view::DrawnView` answers where a world point is on screen. It holds the eye position (`f64`), the view-projection relative to the eye, and the picture size of a frame as it was really drawn, including the lens field of view but not overscan or jitter. The editor's `HelioRenderer::project_world_point`, scripts and widgets all use it.

The renderer hands it to render-host parts before a frame is drawn, so something that follows an object on screen never lags. A game's renderer also publishes it on the world, so Rust can read `drawn_view::last_drawn(world)` and scripts can call "World To Screen" (`game::world_to_screen`). That value is from the last drawn frame. Editor viewports, capture tiles, headset eyes and servers publish none.

## Limits and known problems

- At most 255 spaces are drawn through a slot, because the id is 8 bits of the instance flags. A rigid frame beyond that is still a frame, with a pose and a key, but it is drawn as an ordinary group. Moving such a frame rewrites every member's row, so the slots go to the frames that gain most. A moving rigid frame without a slot takes one from a rigid frame that is still, the one with the fewest objects first. When every slot holder moves, it takes the slot of a frame that holds less than half as many objects as it does (a frame counts as one object, and what is in a nested frame counts for that frame). Placed sublevels keep their slots. How near a frame is to the camera plays no part.
- Every tick looks at every rigid frame. The cost with thousands of them has not been measured.
- The changed-ancestor scan is proportional to the number of rows in a frame with a change, although rewriting is proportional to the number that moved.
- When the frame origin moves in a camera-relative scene, every row is resolved again.
- A moving frame still advances the placement buffer's generation, so the join runs its moved path with an empty list.
- On some GPUs the compiler drops the low half of the origin (`(position - hi) - lo` loses `lo`), giving up to about 0.25 m of error at planet radius. The hierarchy resolve and the function that the joins, voxels, foliage interactors and mesh instance sets share (`less_origin`) guard their sums, so that the low half stays whatever order a compiler adds in; `pair_order.rs` in `helio-scene-derivations` tests both. Use `less_origin` in a new shader that takes the origin off a position. Fog and sky subtract by themselves, but only to find the distance to a planet's centre, which is too large for the low half to matter.
- Stored foliage takes a rounded origin off an `f32` position. Its plants lie on a flat grid, so this shows only far from the middle of a level: up to about 1 cm at 100 km and 6 cm at 1,000 km.
- `Transform` cannot express shear. A rotated, non-uniformly scaled parent over a rotated child resolves to the nearest shear-free result. When you put an object under such a parent in the editor, or take it out, the object can change shape, and a notice says so. `reparent_keeping_world` returns the same answer to code (`KeptPose`).
- An object under a parent with a scale of 0 cannot be seen. When you put an object there, a notice says so. The object keeps the place it was put at, so it is right again when the parent has a scale of 1 on that axis.
- Scripts that read the raw `Transform` see parent-relative values. Use `world_transform_of` for world poses. [Colliders](/docs/engine-dev/gameplay/gameplay#colliders-under-other-objects) and [kinematic and static rigid bodies](/docs/engine-dev/gameplay/gameplay#rigid-bodies-under-other-objects) follow their parents. A dynamic body or a [character](/docs/engine-dev/gameplay/gameplay#characters-under-other-objects) under a frame stays where physics has it when the frame moves.
- Physics runs beside the game, so ray casts and overlap queries find the colliders of a moving frame where they were one tick ago. On a ship that flies at 300 m/s in a game with 60 ticks a second, that is 5 m behind what is drawn. A ray that starts where the frame was in that tick meets exactly what was drawn then.
- A voxel world requires a scale that is positive and the same along all three axes. It may be parented and rotated.
- Hiding a group and grouping undo have rough edges: grouping is one undo step per moved object plus one for the folder.
- The hierarchy shows no indicator for a rigid frame, and the inspector has no field for it.
- The picture tests in `plugins/installed/tests/render_acceptance.rs` check where ordinary, transparent and dense meshes of a frame are drawn, and the motion of an ordinary mesh when the origin steps. The motion of virtual geometry and impostors at that moment has no picture test.
- When a mesh changes frames in the same update in which its new frame takes over the old frame's slot, it has one frame of wrong motion.
- Dense meshes inside a frame are drawn from their triangles, not from their clusters.
- What is seen through two portals that are turned relative to each other has one frame of false motion when the origin steps.

## Not built

- A placement expansion stage that culls each placement once and shares one set of content rows between several placements.
- Portal chains reusing frame composition (the slots are shared, but the composition code is separate).
- A SceneDB partition key with per-partition journals and streaming.

See also [Portals as coordinate spaces](/docs/engine-dev/scene-data/portals).

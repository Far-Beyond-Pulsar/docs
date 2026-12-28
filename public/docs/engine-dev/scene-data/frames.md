---
title: "Object groups, rigid frames and sublevels"
description: "How an object's position is resolved through its parents, and how rigid frames and sublevels move large groups cheaply."
order: 50
---

Objects in a level can contain other objects. When you move a container, everything inside it has to move with it, and the renderer has to do this cheaply. This page explains how Pulsar resolves those positions, what a *rigid frame* is, how sublevels are shown, and what the limits are.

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

The resolve publishes two results: world rows (for lights, environment volumes and anything that is not aware of spaces) and placement rows composed only up to the nearest frame, together with the object's space id. The scene join places meshes from the placement rows and writes the space id into bits 8 to 15 of the instance flags. The G-buffer, occlusion, shadow and ray-tracing passes all honour those bits.

### One allocator for every kind of space

Rigid frames, sublevel placements and portal projections are authored differently but need the same thing at run time: a slot in the coordinate-space table. No kind numbers the table itself, and none knows about the others.

- Anything that defines a space registers a `SpaceDefiner` through `inventory` in the crate that owns the component. `pulsar_scene_model::frames` registers `RigidFrame`, and the sublevel modules in `engine_backend::scene` register theirs.
- `sync_spaces(&mut World)` is the allocator. It gives every claimed object a `SpaceSlot` in the range 1 to 255 (0 means the world), removes the slot when the claim ends, and can be run any number of times. `needs_space_sync(&World)` is its read-only check.
- Spaces that have no entity, such as portal projections, take slots through `helio_core::CoordinateSpaceAllocator`, which `engine_backend::scene::SpaceTable` implements over the same table.
- `SpaceSync` in `engine_backend::scene` runs the allocator when needed, builds the table each frame and uploads it only when it changes. The editor renderer and both game render paths use it.

`frame_table(world, origin)` composes every space's world matrix in `f64` and hands it over relative to the frame origin. The renderer keeps the previous frame's table so that moving frames produce motion vectors. When the origin steps, it moves that table along, so both tables are relative to this frame's origin and a frame that stands still has no motion. A slot that another object took over since starts without motion.

### Static objects inside a frame

A `Static` object inside a rigid frame is fixed only relative to the frame. The join therefore marks it movable in the world, because static shadow casters and ray-tracing instances are keyed to a fixed world transform and would otherwise go stale.

## Sublevels

A level can show another level file inside itself through the `SubLevelDisplayComponent`. `engine_backend::scene::sublevel_display` instantiates the file's objects under the displaying object as generated children (`LevelInstanceMember`). They are rebuilt from the file and are never saved with the level that shows them. The displaying object becomes a rigid frame, so moving it moves the whole sublevel with one matrix.

The same file may be shown by any number of objects, and each gets its own copy, with ids prefixed by the displaying object's id. The components in each copy get ids of their own too, because a world holds a component id only once. Such an id is worked out from the displaying object's id and the id in the file (`runtime_level::derived_instance_id`), so it is the same every time the level loads, and a saved game finds the component again. A file that displays itself, directly or through others, is refused. So is a file whose components cannot be loaded, and none of its objects stay in the world. In a running game only the game's tick applies displays, between two ticks. File reading and parsing happen on a worker thread; see [Level loading](/docs/engine-dev/scene-data/level-loading).

A second, lower-level kind of placement (`SubLevelActorRow`, in `engine_backend::scene::sublevels`) is also a space definer. It folds its authored matrix into the object's `Transform` once, because a space has exactly one placement. A level-asset format for its content and an editor interface for placing it do not exist.

## Content-space partitions

`pulsar_scene_model::partitions` tags objects with `ContentSpace(n)` (property `content_space`) and offers `assign_space`, `objects_in_space`, `space_roots`, `spaces_present` and `unload_space`. A partition is a key on rows, not a separate `World`, because separate worlds would defeat batched GPU drawing. SceneDB itself has no per-partition journals or mirror flush ranges yet.

## Finding a world point on the screen

`pulsar_scene_model::drawn_view::DrawnView` answers where a world point is on screen. It holds the eye position (`f64`), the view-projection relative to the eye, and the picture size of a frame as it was really drawn, including the lens field of view but not overscan or jitter. The editor's `HelioRenderer::project_world_point`, scripts and widgets all use it.

The renderer hands it to render-host parts before a frame is drawn, so something that follows an object on screen never lags. A game's renderer also publishes it on the world, so Rust can read `drawn_view::last_drawn(world)` and scripts can call "World To Screen" (`game::world_to_screen`). That value is from the last drawn frame. Editor viewports, capture tiles, headset eyes and servers publish none.

## Limits and known problems

- There are at most 255 spaces, because the id is 8 bits of the instance flags.
- The changed-ancestor scan is proportional to the number of rows in a frame with a change, although rewriting is proportional to the number that moved.
- When the frame origin moves in a camera-relative scene, every row is resolved again.
- A moving frame still advances the placement buffer's generation, so the join runs its moved path with an empty list.
- On some GPUs the compiler drops the low half of the origin (`(position - hi) - lo` loses `lo`), giving up to about 0.25 m of error at planet radius. The test `camera_relative_frames_get_positions_relative_to_the_world_origin` showed it. The hierarchy resolve and the function that the joins share (`less_origin`) guard their sums, so that the low half stays whatever order a compiler adds in; `pair_order.rs` in `helio-scene-derivations` tests both. Other shaders that do this subtraction themselves have not been checked.
- `Transform` cannot express shear. A rotated, non-uniformly scaled parent over a rotated child resolves to the nearest shear-free result, and the editor does not warn.
- Physics and scripts that read the raw `Transform` see parent-relative values. Use `world_transform_of` for world poses.
- Voxel worlds require an unparented, unrotated owner.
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

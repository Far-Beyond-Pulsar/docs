---
title: "Picking and sub-objects"
description: "How the editor picks objects by shape, and how one plant among millions can be selected, moved and deleted without ever becoming an object."
order: 55
lastUpdated: "2026-12-29"
---

Clicking in the viewport selects what is under the pointer. Meshes, sprites, lights and physics objects are one object each. A foliage layer, however, is one object that holds millions of plants. This page describes the **pick contract** that serves both: each kind of component states its own shape, and a component with many parts can answer for them from its own data.

The contract names no kind. Core and editor code speak only of shapes, handles, sub-objects and edits; words such as plant or cell appear only in plugins. The layer gate (`just arch`) enforces this.

Suppose you click a birch in a forest. The birch is record number 1,204,331 in a file, not an object. The editor does not know this. It asks every kind of component the same question: does this ray hit you, and where? The foliage answers "yes, at 31 m, and it is my part number 1,204,331". A crate answers "yes, at 40 m". The nearer one wins. The editor now shows a gizmo on the birch, and when you drag it, it tells the foliage to move part 1,204,331. No object was made for the tree at any point.

## The contract

A plugin submits a `PickRegistration` (category `render.pick`, in `crates/core/engine_backend/src/scene/pick/`). It has three levels, each optional above the first.

| Field | Meaning |
|---|---|
| `origin`, `name` | The plugin package and a stable id. A disabled plugin's registration is skipped. |
| `shape` | The object's shape in its local space: `Box`, `Sphere`, `Capsule` or `Custom`. |
| `hit` | A ray test that refines the shape, such as a triangle test. Without it the shape is the answer. |
| `triangles` | Visits content triangles, for placement and origin code. |
| `sub_objects` | Functions that answer for the parts of the object. |

Core tests spheres and capsules itself. A box is only the broad phase: a kind that supplies just a box is picked by its box. `Custom` leaves the answer to the kind's `hit`.

A `hit` returns a `RayTest`:

- `Done` is an answer from memory.
- `Deferred` may read the disk and runs on a thread that may wait.
- `Coarse` means only the content's coarse structure was met, such as a layer's cell. A click takes it only when no object has a surface under the ray, and object placement never rests on it. Without this, a camera inside a cell would make every click select the layer.

A `PickRay` carries the ray in the object's local space and also in the world in f64. Very large objects such as voxel planets need the second, because their local space is coarse in f32.

```rust
p.add(PickRegistration {
    origin: p.origin(),
    name: "foliage.pick",
    shape: layer_shape,
    hit: Some(layer_hit),
    triangles: None,
    sub_objects: Some(&LAYER_SUB_OBJECTS),
});
```

Ties are broken by distance, then in favour of the already selected object, then by the lowest `StableId`. A box select takes an object only when its whole projected bounds lie inside the rectangle.

**Icons are separate.** Lights and audio sources are selected through their icons (`ViewIconRegistration`), because an icon selects the thing it represents. Icons are tested first. Keep this path out of the pick contract.

## Sub-objects

A sub-object is named by an opaque `InstanceHandle(u64)` and is **never** given an entity. One entity per plant would need about 10 GB at 100 million plants and make every click linear in that number.

`SubObjectFns` holds:

| Function | Purpose |
|---|---|
| `noun` | What the parts are called ("plants"), for counts in the interface. |
| `pick_ray` | Handles hit by a ray, nearest first, up to a limit. |
| `pick_volume` | Handles inside a box selection, up to a limit, nearest first. It must use the kind's own spatial structure and never pass over every part. |
| `resolve` | The pose, bounds and label of one handle. |
| `count` | How many parts the object holds. |
| `numbering` | A token of what handles are counted over (for foliage, the files' content keys). When it changes, older undo steps are refused. |
| `apply` | Performs an edit and returns the edit that undoes it. Without it the kind's parts can be selected but not edited. |

The selection is an `InstanceSelection` on the owning object, holding a `HandleSet` of sorted, disjoint ranges. The object stays the selected object everywhere else, and selecting another object clears the part selection. A box select takes at most 100,000 parts (`MAX_BOX_SUB_OBJECTS`), and the inspector says when the limit cut it. The object header shows a line such as "1 of 4,007,012 plants selected".

## Moving, deleting and undo

For kinds with `apply`, the editor creates one **selection proxy**: a transient entity at the first selected part's pose, with no `StableId` and no parent, so that the hierarchy, level save and inspector never see it. The gizmo moves the proxy. When the drag ends, the move becomes `InstanceEdit::Transform`, and the returned inverse becomes one undo step. Delete acts on the selected parts while there are any; Duplicate is refused. A shared editing session refuses these moves, because the edits are not replicated.

The `Transient` marker (in `pulsar_scene_model`) is kind-neutral. Anything carrying it must not be saved or listed.

## The foliage layer

The stored foliage layer (`plugins/vendor/foliage`) is the first user. Its own cell grid serves as the hit structure, so picking costs no extra memory beyond a coordinate-to-cell table built on the first pick.

- A ray walks the cells it crosses from near to far and tests each plant of a crossed cell.
- A plant's shape comes from its mesh: `MeshOutline` (in `helio_mesh_api`) is a stack of eight height bands, each boxing what the triangles occupy in that band. The meshes plugin makes it while loading the mesh for impostors. Until then a capsule from the type's radius and height is used. A click in a notch of a crown can still hit its band.
- The plant's pose is the same as the drawer's, so a leaned or turned plant is picked where it is drawn.
- A box select takes whole cells as ranges and tests plants only in cells that the rectangle's edge crosses. A plant is taken by its middle.
- Delete, restore and move go to the foliage volume's own edits.

Measured on a synthetic layer of 3.99 million plants in 10,609 cells: about 7.5 µs for a click from above and 13.4 µs for a long ray at plant height, about 20 ns per plant tested. A ray that crosses the whole layer and misses everything would be about 0.8 ms (arithmetic, not measured). The cost depends on plant density along the ray, not on the size of the layer.

## Limits and what is not built

- Selected stored plants are outlined: the foliage plugin draws each one's whole mesh into the selection mask, leaned in the wind as it is drawn, at most 4,096 at once. The outline needs the mesh in the shared pools, which `foliage.near_geometry` holds; with that setting off there is no outline. Leaf cards outline as whole quads, as cut-out meshes do.
- Box-select cost on a large view is not measured; it runs on the render thread when the mouse is released.
- The 100 million plant case has not been tried. If CPU picking proves too slow there, the planned fallback is a GPU id channel behind the same functions. Every drawn form (near geometry, impostor, instanced parts) would then have to write a 32-bit id; 16 bits are not enough.
- Handles are plant indices in the layer file, so they are only valid for one numbering.

## Checking it by hand

Use a level with a stored foliage layer:

1. Click a plant: the layer is selected, the header says one plant is selected and the gizmo sits at the plant.
2. Click another plant: the selection is replaced.
3. Click bare ground or sky beside the layer: the layer is not picked.
4. Click between two plants of a clump: no plant is selected.
5. Shift-drag a rectangle after selecting a plant: the count becomes the number of plants in the box.
6. Meshes, icons and sprites must pick as before.

The same behaviour is covered headless by `plugins/vendor/foliage/tests/layer_pick.rs` and the interaction tests in `engine_backend`.

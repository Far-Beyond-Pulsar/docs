---
title: "Streaming mesh instance sets"
description: "Why mesh instance sets are not yet unloaded by distance, what it would save and the agreed design."
order: 54
lastUpdated: "2026-12-29"
---

[Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) stay loaded in full today. **Distance streaming of sets is not built.** This page records the analysis and the design, so that whoever builds it does not start again.

The surprising result is that unloading distant copies would save very little. A copy is only a small record. What fills the memory is the mesh itself with its ray-tracing structure, and that has to stay as long as a single copy is near. The table shows this for one level.

## What it would save

The figures were calculated, not measured, for a large sample level of about 2.29 million pieces in 1,510 groups using 568 meshes, from its placements, bounds and cooked files at ten camera positions.

| Held on the card | MiB | Leaves by distance |
|---|---|---|
| Instance records | 70 | 46 with a 256 m range, but only 2 if pieces one pixel or larger must stay |
| Fallback copies (shadows and rays) | 1,320 to 1,910 | under 1 % |
| Ray-tracing structures of the meshes | 1,260 to 1,490 | under 1 % by distance; about 270 to 310 if only traced meshes had one |
| Virtual geometry pages | 640 | already a pool filled on demand |
| Mesh textures | up to 3,072 | already follow demand and a budget |
| Lighting, render targets and the rest | about 4,400 | do not depend on the sets |

The larger part cannot leave because the level uses the same meshes everywhere: within 256 m of every camera are 564 to 567 of its 568 meshes, and within 64 m still 87 to 98 %. **Distance is the wrong lever for such a level.** It is the right one for a level made of several places that use different meshes.

Distance alone would also damage the picture. About a million pieces beyond the streaming range are still 4 pixels or larger, and sets have no far stand-in. A cell could therefore leave only when both of these hold:

1. Every viewer is beyond the level's load range for the cell (scaled up for large pieces).
2. Its largest piece is smaller than a minimum pixel size there, or beyond its set's `draw_distance`.

## Design

Sets would add no new distances or switch. The level's own `level_streaming`, cell size and load range (see [level loading](/docs/engine-dev/scene-data/level-loading)) decide, and the editor keeps everything loaded.

**Step 1: meshes.** `InstancedMeshHost` withdraws a group's `OwnedGeometryWant` while no cell of its sets is wanted, and returns it when one comes within range. The existing grace period then releases the copy, pages, ray structure and textures. A set's mesh has a ray-tracing structure only while one of its instances is among the traced ones; the structure must be built before the instance joins the scene, so that no frame is missing a reflection or shadow. Meshes load nearest first. This step would save about 0.3 GiB on the sample level, almost all of it ray-tracing structures.

**Step 2: records.** The unit is a run of 64 consecutive cells (up to 4,096 records, 128 KiB). Cell rows stay on the card, and a cell that is out has a count of 0, which the culling already skips, so no shader changes. A worker reads the file and at most 1 MiB is uploaded a frame, nearest first. A new setting `mesh_instances.stream_min_pixels` (default 1, range 0 to 32) would keep instances larger than that on screen. The main risk is that arriving records redraw the lights' static shadow maps.

It was decided to measure the whole level first, build step 1 afterwards, and **not** build step 2 for now: at 32 bytes a piece it pays off only from about 15 million pieces, or once distant cells have a stand-in.

## Not verified

It is not known how much occlusion hides beyond the range, how long a ray structure takes to come back and what its absence looks like, or how many meshes are traced.

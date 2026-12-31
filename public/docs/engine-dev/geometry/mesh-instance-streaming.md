---
title: "Streaming mesh instance sets"
description: "How a level that streams releases the meshes of far mesh instance sets, and why the records stay."
order: 54
lastUpdated: "2026-12-30"
---

In a [level that streams](/docs/engine-dev/scene-data/level-streaming), the game releases the **meshes** of [mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) that are far from every viewer, and loads them again before the viewer arrives. The **records** of the sets, which say where the copies are, stay loaded. This page says when a mesh leaves, what that saves and why the records stay.

The surprising result is that unloading distant copies would save very little. A copy is only a small record. What fills the memory is the mesh itself with its ray-tracing structure, and that has to stay as long as a single copy is near. The table shows this for one level.

## What distance can save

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

## When a mesh leaves

Sets add no new distances and no switch. The level's own `level_streaming`, cell size and load range decide (see [level streaming](/docs/engine-dev/scene-data/level-streaming)). A level that does not stream keeps everything loaded, and so does the editor. A game that you play in the editor streams as the game does, and the editor has everything again when you stop.

Each set divides its copies into **cells**, which are boxes of copies that lie together. A cell is **wanted** while one of these holds:

1. A [streaming source](/docs/engine-dev/scene-data/level-streaming#asking-for-a-place), such as the camera, is within the level's load range of it. The range doubles each time the largest piece in the cell is twice as wide again as a streaming cell of the level.
2. The largest piece is at least one pixel across there, and the source is within the set's `draw_distance` (when the set has one).

The sets that use one mesh with the same materials form a **group**. A group asks for its mesh while a cell of any of its sets is wanted. When none is, `InstancedMeshHost` withdraws the group's `OwnedGeometryWant` and does not draw or trace its sets. After the grace period of the geometry host, the mesh, its virtual geometry pages, its ray-tracing structure and its textures are released. Sets have no collision, so nothing that a body can touch changes. On the sample level above, this would save about 0.3 GiB, almost all of it ray-tracing structures. The figure is calculated, not measured.

So that a mesh does not come and go at one distance, there is a margin. A released mesh returns at 1.25 times the distances above, and a held mesh leaves past 1.5 times them. A moving source also wants what it may reach in the next four seconds, at most the load range. Released meshes return nearest first, at most eight in one frame.

The host keeps a mesh when it cannot judge it. That is the case for a mesh whose size it cannot read, for a set in a coordinate space or in sublevel content, for a view without perspective, and for a level that leaves its sizes to the engine and has none picked in its file yet. A new set in a streaming level asks for its mesh only after its records and the size of its mesh are read.

The host does not look at the cells in a frame in which nothing changed. It looks again when a source or a set's object has moved a sixteenth of a streaming cell, or when the sets or the view's zoom change. In an unoptimised test build, looking at 60,000 cells took about 5 ms.

A returning mesh needs time to load. The margin is what gives it that time: a copy joins the ray-traced scene only when the mesh's ray-tracing structure is built. A viewer that jumps (a teleport) can therefore see the place without these copies for a moment. `is_ready` of a [streaming source](/docs/engine-dev/scene-data/level-streaming#asking-for-a-place) does not wait for them.

## Records

The records stay loaded. The design for releasing them is kept here in case a level grows enough to need it. The unit is a run of 64 consecutive cells (up to 4,096 records, 128 KiB). Cell rows stay on the card, and a cell that is out has a count of 0, which the culling already skips, so no shader changes. A worker reads the file and at most 1 MiB is uploaded in a frame, nearest first. A new setting `mesh_instances.stream_min_pixels` (default 1, range 0 to 32) would keep instances larger than that on screen. The main risk is that arriving records redraw the static shadow maps of the lights.

It is not built because it saves little: at 32 bytes a piece it pays off only from about 15 million pieces, or once distant cells have a stand-in.

## Not verified

The release of meshes was tested without a graphics card. The memory it frees, the time a mesh takes to come back and what its absence looks like were not measured. It is also not known how much occlusion hides beyond the range, or how many meshes are traced.

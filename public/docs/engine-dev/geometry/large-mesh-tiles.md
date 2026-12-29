---
title: "Large mesh tiles"
description: "How meshes that span the world, such as terrain, are split into tiles at load time so that hidden parts are not drawn."
order: 53
lastUpdated: "2026-12-29"
---

A mesh that spans the world, such as a terrain, used to be drawn whole every frame. Every culling stage (frustum, depth pyramid, baked visibility and the shadow casters' culls) works on object rows, one for each material section, and each row carried the instance's single bounding sphere. With the camera inside that sphere, nothing could be culled. Large meshes are therefore split into spatial **tiles** as they load. Each tile is a row with its own sphere, so the existing culling stages remove the mesh piece by piece.

For example, a terrain of 2 km by 2 km was one row. If you stood in the middle and looked north, the southern half was drawn as well, although it was behind you. With tiles, the half behind you is dropped, and so are the valleys that a hill hides.

## How it works

- `meshes_component::mesh_tiling` splits each section's triangles with a k-d split on their centroids, on the asset worker.
- Triangles and vertex data are only reordered (indices by tile, vertices by first use). The mesh draws the same surface from the same memory, and the `.mesh` file and import are unchanged.
- A tiled geometry has its own content key (content id plus tile options), so that pools and ray-tracing structures never mix the two orders.
- Each tile's bounding sphere reaches the object row through `MeshSectionDraw`. A zero radius means "use the instance's sphere".
- Virtual-geometry and impostor meshes are left alone, because they have their own culling.

## Settings

Project Settings, group `mesh_tiles` ("Large Mesh Tiles"). The settings are read as a mesh loads, so a change applies when the mesh is loaded again.

| Key | Default | Range |
|---|---|---|
| `enabled` | on | |
| `min_triangles` | 500,000 | 10,000 to 100,000,000 |
| `min_extent` | 500 m | 0 to 100,000 m |
| `tile_triangles` | 32,768 | 1,024 to 1,000,000 |
| `occlusion_test` | off | |

Tiles skip the depth-pyramid test unless `occlusion_test` is on, using the flag `INSTANCE_FLAG_NO_OCCLUSION`. The test reads the previous frame's depth, so with it on a tile can appear a frame late after a fast turn.

A tiled mesh cannot use an `LODComponent`'s authored levels, because the section counts differ. It keeps its own geometry.

## Why tiles

The problem was measured in a forest level on an RTX 4090: two terrain meshes drew 10.9 million triangles a frame from two draws, never frustum culled, and the G-buffer took 6.4 ms of a 31 ms frame. From the field of view, tiles were expected to remove a half to two thirds of those triangles. That saving has not been measured. Note that the statistic `STAT_VERTICES` counts indices; divide by three for triangles.

Two other approaches were rejected:

- **Virtual geometry** for terrain. Its simplification moves attributes that a terrain material reads per vertex, and its file and pages would be about twice the size of the classic buffers. A graded terrain grid has little detail below a pixel to remove, so the useful part would be the culling, which tiles give.
- **Culling on the CPU.** A section row already is a draw of a sub-range with its own bounds and its own culling. A second path would cost CPU time every frame and would miss shadows and the depth pyramid.

## Open points

- The picture with tiles on and off, GPU times, shadow draw counts and added load time have not been compared.
- A flat, wide tile's sphere is much larger than the tile. Using a box for each section would cull the ring of tiles at the edge of the view; this is worth doing only if a measurement shows that the ring matters.
- A second depth-pyramid pass against the current frame's depth would remove the late tile and allow `occlusion_test` to be on by default.

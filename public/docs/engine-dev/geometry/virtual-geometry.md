---
title: "Virtual geometry"
description: "How very detailed meshes are cut into clusters and drawn at the detail their size on screen needs, and how to use and change the feature."
order: 50
lastUpdated: "2026-12-29"
---

**Virtual geometry** (VG) draws a very detailed mesh as many small **clusters** of triangles. For each part of the mesh, and for each frame, the GPU picks a level of detail that is as simple as possible while still differing from the original by less than a set number of pixels. The cost of a mesh then follows the pixels it covers rather than the number of triangles in its source.

This page explains the idea, how to turn it on, the settings, the code layout and the file format. Two further pages cover [how a frame is drawn and streamed](/docs/engine-dev/geometry/virtual-geometry-runtime) and [testing, debug views and known limits](/docs/engine-dev/geometry/virtual-geometry-testing). How closely simplified meshes match their originals is measured in [VG shape fidelity](/docs/engine-dev/geometry/vg-shape-fidelity).

Why not switch between whole versions of a mesh, as [authored LOD](/docs/engine-dev/geometry/lod) does? Think of a cliff that begins at your feet and ends a kilometre away. If the whole cliff is fine, the far end wastes millions of triangles. If the whole cliff is coarse, you stand on a polygon. The cliff has to be fine here and coarse there at the same time, without a crack in between. Cutting it into small clusters makes that possible.

## Terms

- A **cluster** holds at most 128 triangles and 128 vertices and belongs to one material section.
- A **group** is a set of neighbouring clusters that are simplified together.
- The **DAG** (directed acyclic graph) is the ladder of finer and coarser groups that the builder makes.
- A **cut** is the set of clusters drawn for one view. Every path from a root to a leaf crosses it exactly once.
- A **page** is a 128 KiB block of clusters. Pages are what is loaded into video memory.
- **Tau** is the allowed error on screen, in pixels. The setting is called Shape Error.
- **Cooking** is preparing a mesh for virtual geometry.

## Using it

Virtual geometry is a property of each mesh instance. `StaticMeshComponent::virtual_geometry` is reflected, so the level editor shows it as a checkbox and scripts can set it. Each mesh asset also has a default, set with the Virtual Geometry switch under "Mesh Settings" in the mesh viewer (`MeshAssetSettings::virtual_geometry`). A component takes the asset's value when it is placed or when its `mesh_asset` changes; after that it keeps its own value.

The optional `VirtualGeometryComponent` only tunes an instance: a raster tier lock, an error scale (`lod_error_scale`), "root only" and whether it casts shadows. A virtual-geometry mesh without this component uses the defaults.

When an instance has virtual geometry on for the first time, the host builds the cluster data on a background task named "Build virtual geometry: *mesh*". The mesh draws classically until the coarsest pages are resident, and then switches. A failed build is reported in the Problems panel with the reason.

The following cannot use virtual geometry and stay classic:

- Static meshes whose movability is `Dynamic` (deforming), because clusters are built once.
- Blended (transparent) material slots. Alpha-tested ("masked") and two-sided materials are supported.
- Meshes whose coarsest level is larger than 16 pages (see "Limits" below).

### Characters

A skeletal mesh can be drawn as clusters too, placed by its pose. `SkeletalMeshComponent::virtual_geometry` turns this on for one character. It is off by default.

The cluster data of a skeletal mesh is a separate file beside the mesh, named `<mesh>.skmesh.vgeo`. The editor prepares it on a background task, and packaging a game ships it with the mesh. A game never prepares it, so a game without the file draws the mesh's ordinary levels of detail. A character also keeps those levels when:

- the levels of the mesh do not share the same material sections, or
- a material slot is one that virtual geometry cannot draw, such as a transparent one.

The ordinary levels stay in use for ray tracing in every case.

Virtual geometry and authored [mesh LOD](/docs/engine-dev/geometry/lod) are alternatives, not layers. While an instance is using virtual geometry, its `LODComponent` does nothing. If virtual geometry is on but not ready, the authored LOD still applies, so there is never a frame with neither.

Virtual geometry needs a graphics device with `INDIRECT_FIRST_INSTANCE`, at least 22 storage buffers and 8 storage textures per shader stage, and 4 bind groups (`virtual_geometry_supported` in `feature/vg`). On other devices the graph is exactly the classic one and meshes keep their full geometry.

## Settings

The settings are in Project Settings, group `virtual_geometry` (`component/src/vg_settings.rs`). All apply while the editor runs, except Keep Thin Shapes, which needs a restart. None rebuilds the renderer.

| Key | Default | Range | Meaning |
|---|---|---|---|
| `mode` | `auto` | `auto`, `force_hw_raster`, `off` | `off` draws every mesh in full. `force_hw_raster` uses only the hardware rasteriser, for comparison. |
| `shape_error` | 1.33 | 0.1 to 16 | Tau, in display pixels. Halving it draws up to four times as many triangles. |
| `plant_detail` | 0.35 | 0.1 to 1 | How much the errors of plants and other crowded meshes count. Lower is coarser. |
| `level_hysteresis` | 0.25 | 0 to 1 | How much closer to the threshold a part must get before changing back to the coarser level. |
| `level_fade_band` | 0 | 0 to 1 | Cross-fades between levels over this share of the threshold. Replaces hysteresis while on. |
| `prefetch_factor` | 2 | 1 to 8 | How early finer pages are loaded before the cut needs them. |
| `ask_in_view`, `ask_margin` | off, 10 % | 0 to 50 % | Request detail only inside the picture and a margin around it. |
| `fallback_relative_error` | 0.01 | 0.0001 to 0.25 | Error of a mesh's simple copy, as a share of its radius. |
| `fallback_largest_error` | 0.02 m | 0.001 to 10 m | Largest error of a simple copy, however large the mesh. |
| `coarsest_copy_error` | 0 (off) | 0 to 0.25 | Allows rougher copies where they keep at least 80 % of the surface. |
| `fallback_budget_mb` | 0 (automatic) | 0 to 16,384 | Video memory for all simple copies together. Automatic is what they need at their coarsest, plus an eighth of the card's memory in steps of 256 MiB (at least 256 MiB, at most 2,048 MiB, and 256 MiB where the card cannot be read). |
| `keep_thin_shapes` | off | | Widens simplified vines, roots and grass so that they do not fade out. After a restart, every mesh is prepared again as it is used, and packaging prepares the rest. |
| `two_phase_occlusion` | on | | Leaves out hidden pieces, using last frame's depth and then this frame's. |
| `fit_cut_outs` | on | | Draws leaf and two-sided clusters with only the triangles they hold. |
| `compute_edge`, `compute_edge_leaves` | 4 px | 0 to 32 | Longest triangle edge that the compute rasteriser draws, for solid and for cut-out or two-sided surfaces. |
| `page_budget_mb` | 0 (automatic) | 0 to 65,536 | Video memory for loaded detail. A fixed value is at least 64. |
| `coarser_when_full`, `coarser_limit` | off, 16 px | 1 to 64 px | Raises the error of everything together while the view needs more memory than the pool holds. |
| `page_uploads` | 16 | 1 to 256 | Most pages uploaded in one frame. |
| `swap_budget_ms` | 4 | 0 to 1000 | Most time a frame spends switching instances to loaded detail. 0 means no limit. |
| `max_visible_clusters` | 4,194,304 | 4,096 to 33,554,432 | Ceiling on clusters drawn in a frame. Memory grows only as needed. |

## Where the code is

The whole feature lives in the meshes plugin, `plugins/vendor/meshes`. Helio's core knows nothing about it.

| Part | Path |
|---|---|
| Shared formats and WGSL mirrors (no GPU dependency) | `vg/format` (`helio-vg-format`) |
| Page codec | `vg/codec` (`helio-vg-codec`) |
| Builder: clustering, grouping, simplification, packing | `vg/build` (`helio-vg-build`) |
| Page streaming and memory budget | `vg/stream` (`helio-vg-stream`) |
| Graph node, inputs and runs | `feature/vg` |
| Instance tree, cull, raster, shade | `feature/vg-bvh`, `feature/vg-cull`, `feature/vg-raster`, `feature/vg-shade` |
| Components, host, settings, instance derivation | `component/src` (`virtual_geometry_host.rs`, `virtual_geometry_instances.rs`, `vg_settings.rs`) |

`helio-vg-format` is the single definition of every struct and bit layout that crosses the builder, the streamer and the GPU passes. Its tests pin sizes and validate the WGSL. Change a layout there and nowhere else.

The scene database stays the only owner of the scene. Virtual geometry derives its instance rows on the GPU from the scene join's `static_objects` rows; it keeps no second CPU copy of the scene and runs no `World::query` in render code.

## How a mesh is built

1. **Cluster** each material section into clusters of at most 128 triangles.
2. **Group** neighbouring clusters with `meshopt_partitionClusters` (16 clusters a group, limited by what fits a page).
3. **Simplify** each group to fewer triangles while the group's border stays locked, so that neighbouring groups cannot open cracks. Edges shared between material sections and the mesh's own open border are locked too. Simplification (`meshopt_simplifyWithUpdate`) accounts for normals and texture coordinates and may place new vertices. Texture seams are not locked.
4. **Split** the result into parent clusters and repeat until one group remains.

A group that cannot shrink enough within its error limit passes its clusters up unchanged. Small disconnected pieces such as leaf cards are simplified on their own, and left out only once they are about a pixel wide. Meshes that would otherwise keep too much in their coarsest level are continued with more freedom (vertices at chart joins and open borders may move).

The stored error of a group is measured against the original surface in both directions, includes a term for tilted normals and sliding texture coordinates, and never decreases from child to parent. That ordering is required: the GPU draws a cluster exactly when

```text
project(self_error) <= tau  &&  project(parent_error) > tau
```

Every cluster can be tested alone with this rule, with no communication between neighbours.

A simplified piece of a character can look right in the pose it was modelled in and wrong once a joint bends. The builder therefore measures the error of a skeletal mesh in that pose and in four sample poses, and stores the largest. A vertex that simplification moves takes its joints from the nearest point of its own connected piece of the original surface. The nearest point of any piece would be wrong where two pieces touch, for example where a head reaches into a neck.

### Crowns far away

A leaf of a distant tree is smaller than a pixel. Simplified as triangles, a crown keeps a triangle or two for each leaf until leaves go missing. The coarse levels of loose pieces are therefore made of **cells** instead (`vg/build/src/cells.rs`).

A cell stands for the surface inside one cube of space. It is a single vertex: the mean place of that surface, the normal and texture coordinates of one leaf in it, picked at random by area, and the share of the cube's face that the surface covers. It is drawn as a rectangle that always faces the view. Each pixel of the rectangle is kept or left out so that the kept share matches the cover. The builder then thins the cells until, seen from six directions, they hide as much as the original surface does.

The rectangle has the shape of the surface in the cube (`CellShape`). The builder measures the direction in which that surface is longest, its length in that direction and its width across it. A twig that passes through a cube therefore becomes a thin strip along the twig, and leaves spread over the whole cube become a square. The strip looks shorter when the twig points towards the eye. A strip that is too small to hide the cover of its cell is drawn wider, and then longer, until it is large enough (`vg_cell_footprint`).

The direction takes the place of the tangent in the vertex of the cell. The length has fifteen steps and the width has seven, and both fit in unused bits beside the tangent, so the shape needs no extra memory. The table shows how much the picture of a tree differs from the picture of its full mesh. The difference is summed over all pixels and divided by the area of the tree.

| Tree and height on screen | Squares | Shapes |
|---|---|---|
| Fir, 120 px | 0.172 | 0.160 |
| Fir, 60 px | 0.199 | 0.176 |
| Fir, 30 px | 0.250 | 0.210 |
| Small broad tree, 60 px | 0.082 | 0.076 |
| Island tree, 120 px | 0.067 | 0.055 |

The kept share also depends on how far the leaf of the cell is turned to the eye (`vg_cell_seen`). A flat leaf that faces the eye shows its whole area, and a leaf seen on edge shows nothing. The average over all directions is one half. A cell therefore keeps up to twice its cover when its leaf faces the eye, and none of it when the leaf is on edge. A cell that is more than half full has less room to gain, so it also loses less. A full cell stays full from every side.

Without this rule, leaves on edge would count as much as leaves that face the eye, and the crown would be lit wrongly. The effect is largest when the sun stands behind the tree. The table shows the mean direct light on a fir that is 60 pixels tall, before shadows, as a share of the light on a surface that faces the sun. The sun is 46 degrees high.

| Position of the sun | All triangles | Cells without the rule | Cells |
|---|---|---|---|
| Behind the eye | 0.50 | 0.44 | 0.50 |
| At the side | 0.22 | 0.25 | 0.22 |
| Behind the tree | 0.045 | 0.076 | 0.044 |

Cells begin at the first level where they continue the loose pieces with half as many pieces as triangles would. From then on the cells of each level are √2 times larger than those of the level before. The builder decides for each cluster when it joins them:

- **Loose leaves** join at once, because many of them share a cube.
- **Twigs** join when that gives no more cells than they have triangles. A twig passes through many cubes alone, so it stays as triangles until it is hardly longer than a cell.
- **Trunks and other connected surfaces** join only when they are also thinner than a cell. A wide trunk made of cells would lose its straight edge and break up into dots.

While cells grow, the remaining triangles may not deviate by more than the size of the next cells. Otherwise they would become too coarse to join, and a tree of ten pixels would still carry all the triangles of its roots.

The error of a level of cells is the size of a cell, so the rule above for drawing a cluster applies to cells unchanged. A mesh that is mostly one connected surface has no cells. Neither has a mesh with a skeleton.

| Fir of 505,494 triangles, height on screen | Drawn with triangles only | Drawn with cells |
|---|---|---|
| 120 px | 32,549 | 17,810 |
| 60 px | 15,270 | 4,433 |
| 30 px | 4,094 | 1,351 |
| 10 px | 1,911 | 127 |

## File format and layouts

The cluster data is a `.vgeo` image. It is stored as an optional chunk inside the native `.mesh` file (`PMSH`, version 4 and later), after the untouched classic geometry. For geometry without a native `.mesh`, it is kept at `.pulsar/cache/vgeo/<content id>.v<FORMAT_VERSION>.vgeo`. It is keyed by the content id of the source geometry. Two constants decide when caches are rebuilt: `FORMAT_VERSION` (10) in `vg/format` and `COOK_REVISION` (26) in `vg/build`. Raise `COOK_REVISION` when the builder's output changes.

| Item | Layout |
|---|---|
| Header (`VgeoHeader`, 88 bytes) | Magic, version, content id, asset header and offsets of the hierarchy, group table, page directory and pages. The builder's meta block, which begins with the position lattice (`origin`, `step`), follows at offset 88. |
| Page directory (`PageDirEntry`, 16 bytes a page) | File offset, stored size, cluster count, range of DAG levels. |
| Page (128 KiB on the GPU) | A 32-byte header, then cluster records, cluster bounds, positions, attributes and indices. |
| Cluster record (`GpuCluster`, 64 bytes) | Own and parent error spheres, backface cone, own and parent error, triangle and vertex counts with the material slot, stream offsets, producing group, flags. |
| Cluster bounds (`GpuClusterBounds`, 28 bytes) | The box of the cluster's own vertices and its longest edge. |
| Attributes (16 bytes a vertex) | Normal and tangent (snorm8), UV0 and UV1 (f16). A cell stores its cover in the fourth byte of the normal. |
| Positions | Quantised on an 18-bit lattice for the whole asset, so that neighbouring clusters decode to identical values. |

On disk each page is **coded** without loss (`vg/codec`): triangles refer to shared edges, positions and attributes store what a prediction leaves, and zstd packs the result. Files take roughly 8 to 19 bytes for each source triangle, including every level; uncoded they took 42 to 68. Decoding one page takes about 0.6 ms on one core and happens on loading threads. Predictions use only integers and exactly rounded operations, so every platform decodes the same bytes.

The two error spheres and the culling bounds have different jobs. All clusters of a group must be cut at the same distance, so the error is projected at the group's sphere. That sphere is several times larger than a cluster, so culling uses the cluster's own box instead.

## Limits

- A visibility id has 25 bits for the cluster and 7 for the triangle.
- The coarsest pages stay resident permanently and may take at most 16 pages (2 MiB) for one asset (`MAX_ROOT_PAGES`).
- A group holds at most 32 clusters.
- The page pool is one storage buffer and therefore at most about 2 GiB.

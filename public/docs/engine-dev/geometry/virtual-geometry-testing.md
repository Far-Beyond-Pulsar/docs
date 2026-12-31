---
title: "Testing and limits of virtual geometry"
description: "Debug views, test scenes, measured costs, known problems and rejected approaches for virtual geometry."
order: 52
lastUpdated: "2026-12-29"
---

This page is for people changing [virtual geometry](/docs/engine-dev/geometry/virtual-geometry). It lists the tools for looking at it, the measurements behind past decisions, what is still wrong and what has already been tried.

## Find the cause of a fault

Most reports begin with "this mesh looks wrong", and the debug views narrow it down. A few examples:

| What you see | Look at | What it tells you |
|---|---|---|
| A mesh is coarse although it is close | Page residency (107) | The fine clusters are not loaded. The memory is full or the loading is slow |
| It is coarse and everything is loaded | Error against tau (109) | The mesh stores a larger error than it has, so the cull thinks that it is good enough |
| A mesh costs too much | Triangle size (102), triangles per tile (105) | Many triangles smaller than a pixel lie over each other, as in foliage |
| It is not drawn by virtual geometry at all | The mask (114) | The switch is off, or another renderer of the same world does not support it |

## Debug views

The views appear in the editor's debug-view menu under "Virtual Geometry". A view can also be chosen with `Renderer::set_debug_mode(id)` or with the environment variable `VG_DEBUG_VIEW` (an id or a key). Ids are stable and are never renumbered. When no view is selected they cost nothing. The list is `helio_vg_format::debug_view`.

The views cover triangle and cluster ids (20, 21), level of detail and detail against the root (100, 101), triangle size (102), raster tier (103), compute overdraw and triangles per tile (104, 105), page residency (107), culling survival and error against tau (108, 109), instance id (110), barycentrics, visibility normal and material bin (111 to 113), the virtual-geometry mask (114) and composed plants (115 to 119).

Some are approximations: "level of detail" is derived from the cluster's error because clusters store no level, and "culling survival" shows only clusters that survived.

## Test scene and capture mode

The stress example lives in the meshes plugin. It provisions and cooks its own assets. Run it from the Pulsar-Native root:

```powershell
cargo run -p meshes-examples --features vg-stress --bin vg_stress --release
cargo run -p meshes-examples --features vg-stress --bin vg_stress --release -- --scene forest
cargo run -p meshes-examples --features vg-stress --bin vg_stress --release -- --prepare
```

`--prepare` cooks without a window or GPU. `--force-recook` rebuilds the caches. The variable `VG_STRESS_TAU` sets tau. The guides `examples/VG_STRESS.md` and `examples/VG_FOREST.md` describe the controls and capture mode (still images with statistics, and `--capture-diff before after`).

Tests worth knowing:

- `vg/build/tests/lod_validation.rs` checks how many triangles are selected over many resolutions and distances, and CPU-rasterised coverage.
- `vg/build/tests/shape_fidelity.rs` compares cuts with originals.
- `feature/vg-cull/tests` compare the GPU cull with a CPU reference exactly.
- `feature/vg/tests/skinned.rs` compares posed clusters, and their motion vectors, with a mesh that was posed beforehand.
- `feature/vg/tests/shadow_casters.rs` compares a shadow atlas drawn from clusters with one drawn from the mesh. At the finest cut the covered texels are identical. At the default cut the outline may move by one texel.
- `crowd_frames` in the installed-plugin tests draws the same walking people with ordinary levels and with clusters (`CROWD_FRAMES_DRAWN=levels,clusters`) and times both. It runs only when asked for with `--ignored`.
- `vg/codec/tests/pages.rs` checks exact round trips and that damaged files are refused without a panic.
- `virtual_geometry_acceptance` in the installed-plugin tests compares virtual geometry with classic drawing. Run GPU acceptance suites one at a time (`--test-threads=1`); in parallel they run out of memory or drift past tolerances.

## Measurements

These justify current design choices. They were taken on the hardware named and are not guarantees.

| Change | Measured |
|---|---|
| Culling by each cluster's own box instead of its group sphere, one raster choice by edge length | Cull and raster time roughly halved or better in most views on an RTX Spark laptop; one close view went from 16.6 to 5.3 ms. Clusters drawn fell by 22 to 92 %. |
| Root shortcut for distant instances (test the root clusters directly, skip the hierarchy) | 100,000 distant instances: cull jobs 3.40 million to 0.30 million, early cull 2.13 to 1.18 ms. |
| Publishing an object-structure marker so that moving objects refits the tree instead of rebuilding | 100,000 instances, 1 % moving: tree 10.98 to 0.09 ms, frame total 30.9 to 5.4 ms. |
| Following changes only in host upkeep | 1,000 meshes with 100 instances each: 16.4 ms to 6 µs per sync when nothing changes. |
| Not noting texture demand in the hardware cut-out raster, and by turns in the compute one | RTX Spark laptop, thirty layers of leaves over 1024×1024 (`what_layers_of_leaves_cost`): hardware raster 15.6 to 0.83 ms with DX12 and 0.80 to 0.50 ms with Vulkan, compute raster 2.2 to 2.0 ms with Vulkan. DX12 suffered most because its shaders read an atomic by locking it. |
| Leaving the pose code out of frames without skinned clusters | RTX 4090, museum at 1920×1080: the early cull of a crowded forest view had grown by 0.10 to 0.14 ms with the pose code. Without it, two of three runs measured within 0.04 ms of the cull before characters, and the first within 0.17 ms. |
| Shadow maps drawn from clusters, camera at rest | RTX 4090: 0.03 to 0.09 ms more in frames of 4.1 to 4.4 ms. The shadow passes themselves did not change, because nothing was drawn again. |
| Shadow maps drawn from clusters, walking camera | RTX 4090: 0.5 to 0.6 ms more in frames of 4.3 to 4.8 ms, because the sun's maps are drawn again as the camera moves. The shadow pass takes 0.48 ms at the median and up to 1.8 ms in the worst frame. The trees of this scene cast no shade in the shadow maps before the change, so the comparison is with missing shadows. |
| Builder handling of disconnected foliage | Pinned root pages across a set of test assets fell from 3,671 to 55. |

## Known problems

- **Stalls of about 2 seconds in the early cull** were seen on an RTX Spark laptop (Vulkan). The traversal no longer spins on unwritten queue slots, but the laptop shows the stalls with and without that change, so the cause is unknown.
- **Fixed cost of the early cull.** On an RTX 4090 the early cull takes about 0.3 ms however little is in view, estimated from the seven views of the museum at 1920×1080. The whole early cull takes 0.36 to 0.81 ms in those views. The late cull, which starts with many jobs, takes 0.08 to 0.19 ms. What remains is likely the time in which work spreads through the levels inside each mesh, where each level is one more trip through the queue.
- **Distant leaf trees.** Scatter forests of leaf-card trees can look sparse or speckled at a distance. The builder has since improved (CPU measurements show aspens matching the original), but the forest has not been looked at on a GPU since.
- **Trees at middle distance** are still far from one triangle per pixel. Replacing a leaf with anything but itself deviates by the size of a leaf, so this needs a different representation: instanced plant parts or [impostors](/docs/engine-dev/geometry/mesh-impostors).
- **Far-instance floor.** A mesh's coarsest level can still be about a thousand triangles, so the cost of very many distant instances scales with their number.
- **Root shortcut coverage.** Assets with more than three root leaf nodes keep the full hierarchy walk. The three leaf indices are stored in header words that shaders do not otherwise read.
- **Visibility clear value on DX12.** The `R32Uint` visibility target is cleared to `0xffffffff`, but on DX12 empty pixels read back 0. It is harmless today because resolving also requires a nonzero depth. A new reader that trusts the empty marker alone would shade cluster 0.
- **Near-plane triangles** are skipped by the compute rasteriser, and compute triangles over 64 pixels lose bit-exact watertightness.
- **Hardware coverage.** Most testing was on one NVIDIA card (Vulkan) and in the DX12 editor. AMD, Intel and Metal are largely untested.
- **A renderer pipeline without the VG node** leaves the renderer-support answer at its last value.

## Rejected approaches

Do not retry these without a new idea. More builder experiments are listed in [VG shape fidelity](/docs/engine-dev/geometry/vg-shape-fidelity).

| Approach | Why it was removed or rejected |
|---|---|
| A third "dense" tier (tiled depth peeling and a ray-query path) | It never beat the compute rasteriser at any measured density (up to 9.3 triangles per pixel per tile) and cost two bins, a pass and its own id space. |
| A screen-wide density multiplier on the error | Two controllers fought each other and caused flicker. There is one error rule. |
| A limit on the triangles of each 16×16 screen tile (the overdraw valve) | It made single meshes coarser than their neighbours: dark lumps among the people of a crowd, about 380 of 10,000. On an RTX 4090 it saved no measurable time there, or in a forest with a crowd. |
| An in-house graph partitioner with groups of 4 to 8 clusters | Replaced by `meshopt_partitionClusters`; locked vertices per level fell from 25 to 48 % down to 18 to 25 % on a test sphere. |
| Very large groups at every level | Distant objects got worse: coarser cut steps and looser spheres. Large groups are used only near the top. |
| Stored errors with a blanket safety margin or relaxed for appearance | Too conservative on solids (tens to hundreds of times too many triangles) or not a bound. The error is measured. |
| Clusters with room for 255 vertices, and groups of 4 clusters for leaves | The processor counted 25 to 50 % fewer clusters, but an RTX 4090 was slower. The cull walks three to four times as many groups, and a group costs as much as four clusters. Full clusters in groups of 16 drew 11 to 25 % more triangles, which cancelled the gain. |
| Merging leaf cards into larger ones | Crowns became over-covered, with visible oversized cards. |
| Ray-tracing the VG proxies in the engine world | The capped proxy was up to 22 % of the mesh radius off. The engine traces the fallback copy. |

## Not built

- Rays against clusters. Rays see the fallback copy.
- Shadows from the clusters of stored foliage and Clade plants. They cast through their impostors.
- A smaller resident page layout, or page decoding on the GPU.
- Static meshes that deform.
- Alpha scaling by mip level to stop very thin masked strokes fading with distance. Classic drawing has the same behaviour.

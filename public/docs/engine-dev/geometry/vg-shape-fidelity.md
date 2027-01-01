---
title: "VG shape fidelity"
description: "Measurements of how closely a simplified virtual-geometry mesh matches the original."
order: 2
lastUpdated: "2026-12-29"
---

**Virtual geometry** (VG) draws a mesh as many small clusters of triangles and picks, for each part of the screen, a level of detail simple enough to be cheap but close enough that you cannot tell. This works only if the simplified versions really do look like the original. This page records how that is measured, what the measurements show, how the builder handles meshes that are hard to simplify, and which ideas were tried and rejected.

A few terms are used throughout. **Cooking** is preparing a mesh for virtual geometry. The result is a **DAG** of clusters (a directed graph of coarser and finer groups), and a **cut** through it is the set of clusters drawn for one view. **Error** is how far a simplified surface differs from the original, usually expressed in pixels on screen.

## What can go wrong when a mesh is simplified

Three examples show why this needs measuring and why no single number is enough.

- **A fern.** Its fronds are thin. Remove a triangle and a frond is gone. From far away the fern then covers less of the screen than it should and fades out as you walk away. What to measure: the **covered area**.
- **A rock from a photo scan.** Its shape survives simplification well, but its texture is cut into thousands of small charts. A large triangle across several charts shows colours that belong elsewhere, as dark red specks. What to measure: the **colour difference**.
- **A statue.** If the outline moves by several pixels when the level changes, you see it pop. What to measure: the **overlap of the outlines**.

For each of them there is also the question of how much is too much. The page answers it by comparing with a tiny movement of the camera. If moving the camera by half a pixel changes the picture more than the simplification does, nobody can see the simplification.

## How it is measured

All measurements on this page were made on the CPU. A comparison on the GPU, with virtual geometry on against off for the same mesh, has not been run, because the engine's test build was blocked.

The test harness is `plugins/vendor/meshes/vg/build/tests/shape_fidelity.rs`. It rasterises the cut of the DAG at an error tolerance (tau) of 1 pixel against the full mesh from near, middle and far cameras (768 pixels high, with 2× supersampling). It reports silhouette IoU (intersection over union, which is 1.0 when two outlines overlap exactly), area, depth root-mean-square error and normal error.

The diagnostics `cpu_ab_real_meshes` (run with `VGFIX_MESHES="name=path.mesh;..."`), `cpu_ab_synthetic` and `dag_levels` are ignored by default. Setting `VGFIX_CPU_OUT=<dir>` writes labelled image sheets: `<mesh>_<camera>_cut-left_full-right.png` and `<mesh>_<camera>_debug_clusters-error-trisize-diff.png`. The second shows cluster colouring, cut error in pixels, triangle size in pixels (green is about one pixel) and differences in coverage and normals. The test `synthetic_shapes_keep_silhouette_and_simplify` is not ignored and guards against regressions. Images are never committed.

## Cook revision 19

The measurements describe cook revision 19 (`COOK_REVISION` in `vg/build/src/lib.rs`). The meshes plugin has since moved to revision 22, so measure again before relying on the figures. In this revision `simplify.rs` simplifies each small piece by itself, without merging cards, and `thin.rs` leaves pieces out only once they are about a pixel wide at the level's error.

The next table shows a test of the benchmark aspen trees with their leaf texture (`cpu_textures_real_meshes`, 1440 × 1080, 1.33 pixel error). It gives the colour difference between the cut and the full mesh on a scale of 0 to 255, as the mean and the 99th percentile, over the meshes aspen_A to aspen_D.

| Camera | Triangles kept, compared with the source | Cut, mean difference | Cut, 99th percentile | Change from half a pixel of camera movement, 99th percentile |
|---|---|---|---|---|
| Near | 24 to 41% | 0.7 | 4.3 to 4.8 | 12 to 13 |
| Middle | 10 to 18% | 0.7 to 1.0 | 3.9 to 4.5 | 8 to 10 |
| Far | 2 to 3% | 1.5 to 2.4 | 4.8 to 7.3 | 0.4 to 3.2 |
| Very far | Under 1.5% | 0.1 to 1.5 | 0.1 to 1.4 | 0.0 |

The image sheets that were examined for the far camera (aspen_A and aspen_C) show the same crown on both sides, with no flecks of another colour and no oversized leaf cards. The forest level has not been looked at on a GPU.

## The error a level stores

For every class of mesh measured, geometry keeps its silhouette at 1 pixel of error (an IoU of at least 0.989). What decides how far a mesh can simplify is the error stored with each group. That error is the larger of the position error and a **shading term** covering tilted normals and sliding texture coordinates.

The shading term is limited by `deviation.rs::measure`, so that appearance can refine the geometric bound but cannot switch the level of detail off altogether. It is the 99th percentile of the errors of individual samples, at most `4 x position error + a quarter mean edge` (the constants `SHADING_PERCENTILE_PERCENT` = 99 and `SHADING_GAIN` = 4). The 95th percentile was tried and discarded the sharp features of small objects: the far normal error of a rock rose from 2.7 to 18.5 degrees. Changing the gain (1.5, 4 or 16) makes no difference.

An object about a pixel in size cannot be judged by silhouette IoU. A grass blade moved by half a pixel, which is within tolerance, scores 0.5 whatever the builder does. Compare its covered area instead.

## Part grouping

Many plants repeat the same leaf many times. The function `group_parts(mesh, options)` in `plugins/vendor/meshes/vg/build/src/parts.rs` finds such pieces in a mesh and groups them into **prototypes**, with one transform per copy, leaving the rest as a remainder. The plant cook derives its instanced source from this (`helio_clade_build::source::from_mesh`).

The grouping has two steps.

1. **Extraction.** The mesh is split into connected components by exact vertex position. A component counts as leaf-like if it has at most 512 triangles, is at most 25% of the mesh diameter long, and its thinnest axis is at most 35% of its middle one (or it is needle-like). Everything else (trunk, branches and large pieces) stays in the remainder.
2. **Prototypes.** Leaf-like pieces with the same topology are fitted to a leader of their class by matching vertices (Horn's method: rotation, uniform scale and translation, or an affine map where the `affine` option allows it). A fit is accepted when every vertex lands within `tolerance` of the piece size, texture coordinates match within 1e-3 and normals within 25 degrees. Leaders are chosen greedily, and a class with fewer than `min_instances` members stays in the remainder. Mirrored leaves do not fit and stay unique.

The options (`PartsOptions`) and their defaults are:

| Option | Default |
|---|---|
| `tolerance` | 0.06 |
| `uv_tolerance` | 1e-3 |
| `normal_tolerance` | 25 degrees |
| `max_leaf_tris` | 512 |
| `max_leaf_size_frac` | 0.25 |
| `max_flatness` | 0.35 |
| `min_instances` | 3 |

The option `segment_fused`, off by default, splits a piece that is not leaf-like into smooth patches and tests each as a leaf. The section on rejected ideas below explains why it is off. The regression tests are `grouping_gathers_identical_leaves_and_leaves_the_trunk` (in `vg/build/tests/shape_fidelity.rs`) and the tests in `parts.rs`.

## Meshes that would not simplify

The coarsest clusters of a mesh, its **roots**, stay in video memory permanently, and may take at most 16 pages. Some meshes ended far above that limit and could not be used as virtual geometry: photo scans with thousands of texture-coordinate charts, plants cut from outlines (with no vertex inside), and thin tubes that fold flat.

When a build ends above the limit, it now returns to the first level at which a group could not be simplified, or an earlier one that had lost area, and continues with more freedom (the `free` mode of `simplify_group`). Vertices where charts meet, folded edges and the mesh's own open border may then move, although the corners of the border stay within the error limit. The borders between groups stay locked, so no gaps open between them. Every other mesh is built as before, to the same bytes (checked on five meshes).

A triangle that then stretches across several charts would show everything the texture contains between them, which produced dark red specks on the far view of a rock scan. Such a triangle is instead given corners of its own, with the texture coordinates that the original surface has there, on the one chart where the triangle's middle lies (`charts.rs`). No position changes. The shading error of these levels is at least as large as their triangles, so they are drawn only where triangles are about one pixel.

The table compares the colour difference to the full mesh with the real textures, before and after this fix (0 to 255, mean and 99th percentile; `cpu_textures_real_meshes`, 1080 pixels high, 1.33 pixel error), alongside what half a pixel of camera movement changes.

| Mesh and camera | With specks | Now | Half a pixel of movement |
|---|---|---|---|
| Rock scan, near | 2.8, 16.7 | 2.8, 16.7 | 7.4, 28.7 |
| Rock scan, middle | 2.1, 10.6 | 2.3, 11.3 | 7.5, 26.4 |
| Rock scan, far | 10.8, 58.1 | 4.2, 22.4 | 6.9, 23.2 |
| Rock scan, very far | 8.3, 28.2 | 5.4, 21.3 | 6.8, 21.0 |
| Fern, far | 0.8, 2.0 | 0.8, 2.0 | 2.9, 5.0 |
| Elderberry 08, far | Not measured | 2.1, 10.3 | 6.0, 25.4 |

## Thin shapes

A strand narrower than the error a level is allowed to make loses width and fades out with distance. To prevent this (`widen.rs`), the builder measures what each thin piece covers from seven sides before and after simplification, and widens what remains to match. The error is measured on the widened result.

Meshes that needed the extra freedom described above always get this treatment. Other meshes get it when the project setting **Keep Thin Shapes** is on (`virtual_geometry.keep_thin_shapes`, off by default; `--keep-cover` in `cook_meshes`). Changing the setting needs a restart. The editor then does not draw data that was made for the other value: it draws the full mesh and prepares it again, and packaging does the same. A game draws the data it was shipped with.

### Meshes that could not be built before

The next table shows covered area compared with the full mesh, with the outline overlap in brackets (CPU harness, 1 pixel error, 768 pixels high, one far camera each). Overlap penalises a strand of the right width that is one pixel out of place, so read the area first.

| Mesh | Triangles | Before | Now |
|---|---|---|---|
| Rock scan | 993,682 | Could not be built | 1.00 (1.00) |
| Fern | 254,049 | Could not be built | 1.00 (0.98) |
| Elderberry 08 | 792,374 | Could not be built | 1.00 (0.97) |
| Ivy embankment | 2,182,363 | Could not be built | 0.97 (0.93) |
| Bare cliff vine 02 | 1,317,264 | Could not be built; 0.67 (0.63) when freed but not widened | 0.95 (0.59) |
| Bare cliff vine 01 | 2,320,920 | Could not be built | 0.90 (0.74) |

### Meshes that always built

The next table shows middle and far cameras (at a third and a twelfth of the screen height) for meshes that built without extra freedom, with the setting off and on.

| Mesh and source triangles | Setting | Middle: area, triangles | Far: area, triangles |
|---|---|---|---|
| Hornbeam ivy 04 (1,353,120) | Off | 0.79, 116,757 | 0.71, 82,333 |
| Hornbeam ivy 04 | On | 0.94, 112,938 | 0.99, 88,843 |
| Roots 08 (1,433,472) | Off | 0.91, 44,668 | 0.77, 34,488 |
| Roots 08 | On | 0.97, 49,347 | 0.93, 34,680 |
| Hanging vine 11 (1,926,612) | Off | 0.96, 139,640 | 0.91, 89,578 |
| Hanging vine 11 | On | 0.99, 146,896 | 0.95, 85,448 |

With the setting on, seven meshes (6.3 million triangles) took about 11% longer to cook (41.2 and 39.9 seconds instead of 37.3 and 35.5), the files changed by at most 1% and the number of triangles drawn changed by between -5% and +11%.

Where the whole object is only about 26 display pixels large, the vines still lose coverage (0.64 to 0.89). At 1440p with a 60 degree field of view and the default Shape Error setting, that happens beyond 800 m for the cliff vines (which stand within 200 m of each other in the sample level) and 225 m for a hanging vine, where a strand is in any case far thinner than a pixel.

A freed mesh takes about twice as long to build, because the first attempt is discarded from the failing level onward. A mesh that still cannot be built appears as a finding in the Problems panel with its file, the reason, how many of its corners share no vertex and what would help (`explain.rs`).

## Ideas that were tried and not kept

These are listed so that nobody tries them again without a new idea. Unless stated otherwise, they were measured on the CPU on a hazel tree of 891,000 triangles.

- **Merging leaf cards** (removed in revision 19). Enlarged leaves over-cover the crown, and at the edges of a level they showed as oversized cards.
- **Instanced leaf parts beside a `.vgeo` file** (removed). The middle-distance cut fell from 570,000 to 290,000 triangles, but with an IoU of 0.972 (0.84 at far range). Instanced plant parts are now the job of [Clade](/docs/engine-dev/geometry/clade-editor-plan) ([Clade: close-range plants built from repeated parts](/docs/engine-dev/geometry/clade)). The remainder, twigs with leaves fused to them (151,670 of 221,884 triangles), was the largest cost, and neither connectivity nor material can separate it.
- **Cutting fused leaves off by smooth patches** (`segment_fused`). This also tears bark into false leaves, with an IoU of 0.816 at middle distance. A cut based on thickness along the stem is the next thing to try.
- **Thinning from the inside out**, so that outer leaves survive first. The far IoU was 0.723 instead of 0.837: the crown becomes hollow and the background shows through.
- **The `meshopt Permissive` option**, which collapses edges across attribute seams. The far IoU of a horse model fell from 0.985 to 0.978, and the arches it was meant to help did not move.
- **Removing the lock on non-manifold borders.** Locked vertices fell from 82% to 32%, with no change in the level reached.

## Open problems, by value

1. A tree at middle distance is still far from one triangle per pixel at an IoU of 0.99 (about 50 triangles per pixel on the hazel). Replacing a leaf with anything but itself deviates by the size of a leaf, so this needs a different representation rather than a better error measure: either instanced parts ([Clade: close-range plants built from repeated parts](/docs/engine-dev/geometry/clade)) or switching to an impostor, a flat picture of the object, sooner ([Mesh impostors: activation, atlases and baking](/docs/engine-dev/geometry/mesh-impostors)). The distance at which the handover happens has not been measured.
2. Meshes with non-manifold edges stall (a procedural arch stays at 36% of its source). What remains are group borders and corners where three wedges meet. The next step is to merge planar regions before simplifying.
3. GPU frame times, virtual geometry compared with the classic path, and the GPU's level selection have not been measured.

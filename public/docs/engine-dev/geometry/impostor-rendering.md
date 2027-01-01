---
title: "Drawing mesh impostors"
description: "How an impostor is selected, handed over from geometry and marched, its performance options, and its measured quality."
order: 51
lastUpdated: "2026-12-29"
---

This page covers how a resident impostor atlas is turned into pixels. For activation and baking see [Mesh impostors](/docs/engine-dev/geometry/mesh-impostors).

## Why a stand-in is not a flat picture

The simplest stand-in for a tree is a photo on an upright card. It fails as soon as you walk past it, because the photo turns with you and shows the same side. A **mesh impostor** improves on this in two ways.

First, it has many pictures, taken from all around the tree. When you look from a direction between two of them, the nearest ones are used. All pictures of one tree together are its **atlas**.

Second, each picture stores how far away every point was, not only its colour. For each pixel on screen the shader can therefore follow the line of sight into the picture until it meets a leaf or a branch. This walk is called the **march**. A gap in the crown stays a gap, a branch in front hides the trunk behind it, and the tree can be lit, because a point has a position and a direction.

One pixel at the edge of a crown shows what happens:

1. The tree is 300 pixels wide on screen, less than the switch size of 680, so its triangles are skipped and the pixel runs the march.
2. The shader picks the three pictures taken from the directions nearest to yours.
3. In the first one it steps along the line of sight. It passes above one leaf, through a gap, and ends behind another leaf, where this picture cannot see.
4. It therefore asks the second picture, which looks from another side and shows a twig there.
5. The colour, normal and depth of the twig go into the G-buffer. Lighting treats them like any other surface.

The rest of the page gives the exact rules of each step, then the options for speed and the measurements.

## Selection and hand-over

In each view, an instance whose bounding sphere is narrower on the display than the switch size (`impostors.switch_size`, 680 display pixels by default, following the "simplify distance" quality choice at 900, 680 or 500) is skipped by the geometry cull and drawn as a stand-in. At 680 pixels on a 1080-line display with a 45 degree view, a tree 10 m across changes about 19 m away. Halving the size doubles the distance and keeps about four times as many full trees.

Geometry, virtual geometry and stored plants share one rule, `mesh_impostor_takes` in the meshes api's `representation.wgsl`. A virtual geometry instance hands over through the same bounds: it is marked `VG_INST_IMPOSTOR` and the cluster cull asks the same function, in the frame's main view only. Portal occurrences and instances outside the root space keep their clusters.

### The dissolve band

`impostors.dissolve_band` is a share of the switch size over which mesh and stand-in are both drawn with complementary dot patterns. 0 (the lowest quality choice) swaps at once; 0.25 fades between the switch size and a quarter more. The pattern is a 16 by 16 Bayer matrix keyed by the sphere's centre, so it is static and does not flicker. With a band there is no threshold to flicker across, so no hysteresis state is kept. With 0, a camera that moves back and forth across the switch flips the instance. Everything in the band is drawn twice, so keep it narrow. A pattern hashed over time was not chosen, because without enough temporal resolve it looks worse than a fixed one.

`impostors.draw_distance` (metres, 0 means no limit) stops drawing stand-ins beyond a distance, which leaves distant hills bare.

## Drawing

Two graph passes do the work: `ImpostorCull` and `ImpostorGBuffer`. They write into the G-buffer with depth and velocity, so lighting treats a stand-in like a mesh. In the Forward pipeline `ImpostorForward` takes the place of the second and lights the stand-in at once (see [Forward pipeline](/docs/engine-dev/rendering/forward-pipeline#impostors)).

For each instance a proxy (a box near the camera, a flat rectangle for stored plants beyond `far_quad_distance`, 192 m, or a hexagon with `far_proxy = hexagon`) says only which pixels to march. The ray itself is built from the pixel (`impostor_ray`). Shadow casters march from a point on the box.

The march picks up to three of the baked views around the viewing direction (`views_per_ray`, 3 by default, following the "far detail" quality choice). Where a leaf hides what is behind it in one view, the next view is asked. It works like this:

- A pixel counts as hidden behind a leaf only within a shell behind it (`depth_shell`, 0.12 of the mesh radius), after which the next view is asked.
- At most 40 steps are taken, then 6 refinements.
- The coverage threshold is drawn at random per pixel as `0.03 + 0.94 * r`, and a texel with less than 2% coverage never counts as solid, so the mip filter's fringe does not make ghost hits.
- The view and threshold draws are stratified, stepping by one over the golden ratio and by the square root of 3 minus 1. These steps **must not** equal the temporal jitter's sequence (0.7549 and 0.5698): when they did, a fixed grain appeared that the temporal resolve could never average out.

### Normals and close views

With `drawn_leaf_normals` (on), each pixel draws one normal from the distribution whose mean is the texel's averaged normal. Lighting the averaged normal instead left foliage at only 0.74 of the luminance of the real triangles; drawing from the distribution gives 0.98 to 1.05. The cost is per-pixel noise that only a temporal resolve removes.

When a stand-in is seen closer than it was baked for, `settle_magnified_coverage` (on) fixes the coverage threshold at 0.5 and narrows the normal distribution with the pixel's size in texels, so a single unresolved frame does not show trunks as salt and pepper.

A still screenshot has no temporal history, so the screenshot path draws settling frames of the frozen scene (90 with the temporal resolve) before the frame it keeps.

`mip_bias` (-0.75) makes stand-ins sharper with more shimmer below 0, and softer above. `trilinear` (on) blends between mip levels, which avoids a visible step in sharpness for three more texture reads per pixel.

### What is affected by the hand-over

The selection outline covers impostor instances, and click picking is a CPU ray against the mesh's triangles whatever draws it. Portal occurrences draw geometry. XR has not been checked.

## Performance options

| Setting | Default | What it does |
|---|---|---|
| `skip_empty_tiles` | on | Each view and mip level is split into 32 by 32 tiles with a depth range per 8 columns; pixels that look past the plant do no march. Same picture, faster |
| `march_range_clamp` | `tiles_depth` | Searches only where the atlas holds something: `off`, `tiles`, or `tiles_depth` |
| `near_hull` | off | Tries only the pixels inside a 13-direction outline of what the views hold, instead of the box |
| `flat_below_size` | 0 (off) | Below this width a plant uses a flat picture |
| `small_plant_size` | 0 (off) | Below this width a plant looks through one view only |
| `coherent_view_pick` | off | Picks views coherently across neighbouring pixels |
| `march_path` | raster | `compute` marches in compute, with limits `compute_max_instances`, `compute_tile_refs` and `compute_max_per_tile` |

The counter `meshes.impostor.out_tiles` counts pixels the tiles rejected, and debug view 142 shows march steps. `meshes.impostor.instances` counts scene-object impostors and does not include stored foliage.

### The near hull

The near hull stores one outline for each mip level from 0 to 2, block of 2 to 4 views and corner cell, using at most 48 vertices (drawn as up to 36 vertices). It takes `4 * (1 + 145 * 9 * grid²)` bytes per atlas, about 0.75 MB at a grid of 12. It falls back to the box for mip level 3 and coarser, for more than 4 views, and when the eye is inside the box. It has not been timed on a GPU.

The choice of outline was made from CPU area measurements on real trees. A silhouette hull per view saved only 11 to 21% of pixels and was rejected for not reaching a 25% bar. The 13-direction shape saved 28 to 31% near the camera. A perfect mask would save 68%.

## Measured quality and cost

These were measured against the mesh's own triangles with 64 samples per pixel, in five directions between the baked views, on one 2.06 million triangle tree with a 12 by 12 by 256 atlas:

| View size | Coverage ratio | Coverage error | Luminance ratio |
|---|---|---|---|
| 384 px | 0.97 to 1.01 | 0.10 to 0.15 | 1.00 to 1.03 |
| 96 px | 0.94 to 1.01 | 0.06 to 0.11 | 0.99 to 1.02 |
| 40 px | 0.96 to 1.02 | 0.06 to 0.08 | 0.98 to 1.02 |

A stand-in is visibly softer than the triangles once a texel is larger than a pixel, so the switch size should keep a texel no larger than a pixel. On a 2560 by 1440 still of a forest on an RTX 4090 the walking view cost 14.9 to 18.2 ms with impostors, against 27 to 28 ms with virtual geometry alone.

## Atlas quality choices that were decided

The bake and march constants follow SmartImposter because the technique is what defines them. In particular, a shell of 0.3 radius was tried (it raised coverage by 2 to 5% on three trees) and reverted to 0.12, because a metric on three meshes is not evidence about the look, and 0.3 smeared trunks seen from the side. Scene composition and cost trade-offs, such as the dissolve band, belong to a project's settings rather than to engine defaults.

## Known problems

- Far crowns get less direct light than the same trees drawn as geometry (Pulsar-Native issue 2216, unresolved). A CPU model suggests that the lighting and the atlas normals are not the cause; the atlas's surface points lie slightly off the leaves' own surfaces, so without a shadow bias they see less sun. The shadow atlas bias, the traced shadow term and real leaf cards are not modelled. The next step is to compare both with debug view 10, the shadow heatmap.
- Pixels hidden behind other stand-ins are rejected per pixel by early depth, but whole instances are not occlusion culled, except for stored plants (see [Stored foliage rendering](/docs/engine-dev/geometry/stored-foliage-rendering)).
- Without a temporal resolve, drawn normals add noise; there is no deterministic alternative yet.
- Views near the top of a hemisphere atlas are the weakest (smeared leaves at about 82 degrees of elevation).
- Seen in a test: pale rims around cut-out holes in the triangle frame that the stand-in does not have. Not investigated.
- No check prevents two passes from claiming the same debug view number.

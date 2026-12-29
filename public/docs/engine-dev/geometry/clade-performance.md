---
title: "Clade performance"
description: "The cost target for Clade plants, what was measured, what bounds the cost, and which optimisations worked or did not."
order: 54
lastUpdated: "2026-12-29"
---

This page records the measurements that shaped [Clade](/docs/engine-dev/geometry/clade). All GPU timings come from an RTX 4090 in the editor, mostly on a test forest of about four million trees (`forest_ref_layout`). Timings change between runs by about half a millisecond or more, so compare only interleaved A/B runs.

If you only want the conclusion: near trees cost time for each **triangle**, not for each pixel, so the way to make them cheaper is to draw fewer triangles, and the measurements below show which ideas did that. A forest of a few trees in the foreground and thousands of impostors behind them spends most of its time on those few.

## Targets

The aim is that the cost of Clade follows screen pixels and visible clusters, never the number of plants or the number of source triangles. The targets were a whole GPU frame of at most 8.3 ms (120 frames a second) on the forest at 2560x1440, and 10 ms for a forest drawn only with Clades. **Neither target has been met.**

## Why the classic drawer was not enough

Drawing near plants as their whole mesh costs time per triangle, not per pixel. A probe across a four-fold change in pixels per plant found a steady 49 to 70 microseconds per hazel and 134 to 171 microseconds per beech, which is 9 to 12 billion triangles a second. Triangle count is therefore the right unit for a budget. Moving the impostor hand-over out to match reference renderers cost about 7 ms more on the forest floor and 4 ms in the canopy.

## Current measurements

Near-plant passes, performance upscaling preset, with the old and new shader versions of the last round of optimisation:

| Pass (ms) | Dense canopy, before | after | Middle distance, before | after |
|---|---|---|---|---|
| Choosing clusters (`VgCullEarlyFoliage`) | 3.0 to 3.5 | 1.3 to 2.3 | 2.6 to 2.7 | 1.9 |
| Drawing (`VgRasterEarlyFoliage`) | 2.0 | 2.0 | 1.6 to 2.3 | 1.3 |
| Colouring (`VgShadeFoliage`) | 2.6 to 2.9 | 2.4 to 2.8 | 1.6 to 1.9 | 1.6 to 1.8 |

The colouring cost was then cut sharply by a fix to texture streaming notes, described below: `VgShadeFoliage` fell from 2.45 to 2.9 ms down to 0.43 ms in the dense view and from 1.6 to 1.9 ms down to 0.32 ms in the middle view, and the whole dense frame fell from about 13.3 to about 10.8 ms (measured in a 3456x1374 window).

Triangles submitted per frame, with fog off and near trees only in the Clade layer:

| View | Clade near trees | Full meshes (shrubs and ground cover) | Impostors | Total | Total if Clade were classic |
|---|---|---|---|---|---|
| Forest floor | 2.34 million | 27.4 million | 1.26 million | 31.0 million | 61.7 million |
| Canopy | 0.26 million | 0 | 1.25 million | 1.51 million | 3.14 million |
| Ridge | 0 | 0 | 0.92 million | 0.92 million | 0 |

Shadow casters and terrain are not counted. The floor figure shows that shrubs and ground cover, not trees, dominate what is left there.

### Triangles drawn per frame in the forest

These counts were read on 2026-12-25 over the editor's MCP server, on an RTX 4090 with the level `forest_ref_layout` (virtual geometry on for the tree layer only), fog off, `impostors.switch_size` at 320, and a 3052x1169 viewport rendered at 2045x784 (TSR balanced). The camera was held at the stations of `bench\cameras\forest_ref_layout.json`, with three samples per station that agreed to 0.2%.

| Station | Clade (near trees) | Full meshes (shrubs, ground cover) | Impostors (12 triangles per box) | Total | Full meshes if the classic drawer replaced Clade |
|---|---|---|---|---|---|
| floor | 2,340,000 | 27,418,646 | 1,261,000 (105,086 impostors) | 31,020,000 | 61,688,850 |
| canopy | 257,000 | 0 | 1,249,000 (104,102 impostors) | 1,506,000 | 3,143,352 |
| ridge | 0 | 0 | 915,000 (76,221 impostors) | 915,000 | 0 |

To repeat the measurement, call the `clade_frame_report` tool twice, a few seconds apart; its `triangles` value is what the Clade cull emits after culling. `show_performance` gives `foliage.stored.near_triangles` (what the near drawer's indirect draws submit after view culling) and `foliage.stored.as_impostors`. Shadow casters and the terrain are not counted. A level saved with `StoredFoliageComponent` must name `FoliageVolume` first, because there is no alias, or it loads with no foliage.

## What worked

- **The hierarchy above the pieces.** Before it, a far plant could not get cheaper than its number of parts. With merged levels, beech_B at 150 m went from 408,000 triangles to 125,000 and an aspen from 54,000 to 6,900.
- **Bundling many parts into one cluster.** With one cluster per leaf, a dense view tested 11.5 million clusters and overflowed the bins.
- **The cluster budget**, which removed the overflow and the shards it caused.
- **Testing whether a parent is refined once per cluster group** instead of once per cluster. The dense view went from 1.29 million cluster tests to 785,000.
- **A job queue using atomic add** instead of compare-and-swap, which let only one workgroup claim work per memory round trip.
- **Shading in 8x8 pixel tiles**, without decoding vertices in the resolve.
- **Taking turns for texture streaming notes.** Every texture read in a compute pass wrote the mip level it wanted into one shared atomic word per texture, so a screen full of leaves queued on a few words. Each pixel now reports once every 16 frames. This was most of the colouring cost.
- **Treating a colour texture with no holes as opaque**, even if the material claims to cut out, so only real cut-outs read uv and alpha in the raster.
- **Incremental edge walking and per-workgroup tile counters** in the compute rasterizer. These are expected to help by 10 to 25% of the raster pass, but this was never measured separately.

## What did not help

| Idea | Result |
|---|---|
| Occlusion culling inside crowns | 1 to 3% of a beech's triangles, none of a hazel's. |
| Testing hidden clusters against finer depth | 996 clusters hidden instead of 215 out of 235,000. |
| Sending small leaf clusters to the software raster | Not faster (drawing 5.3 to 6.4 against 3.2 to 5.9 ms in a slow-clock test). |
| Reading object rows four words at a time, or one texture read instead of eight | No change. |
| 256 traversal workgroups | 512 was better (1.9 against 2.7 ms in the dense view). |
| Coarser bark | Thin twigs are part of the crown's coverage, so doubling bark error lost 1.7% of the area. |

## Open costs

None of these has been measured after the fixes above.

- A dense view still tests about 554,000 of 785,000 clusters at levels that are then refined. Starting the walk nearer the level an instance needs could remove that.
- A cluster is skipped only when its whole span of thinning ranks is thinned. Thinned parts inside a cluster that survives are still drawn as collapsed triangles.
- The hardware vertex stage still evaluates the part rule once per vertex.
- A near-tree view is made of triangles smaller than a pixel: a beech at 10 m draws about 2.3 million, more than its own original mesh.
- A tighter proxy shape for impostors, which are the largest pass at middle distance.
- A composed plant costs about 1 ms of culling whatever the view holds. The `clade.cull` modes exist to reduce this but have not been compared in an A/B run.
- Early on, a plant first landing in a scene produced frames of 42 to 83 ms for about three seconds. Shader compiles were moved off the frame and registration was spread out, but the cause of all of these slow frames was never confirmed.

## The measurement methods

- Use fixed camera stations and interleave the two versions (A, B, A, B), with time to settle after each change.
- Discard readings from an idle viewport, which report no frame time and must not be averaged as zero.
- Keep the screen on. With the screen off the graphics card stays at low clocks and timings are two to three times too high.
- Start the editor again between shader versions, and trust repeated whole-frame numbers over a single pass's time.

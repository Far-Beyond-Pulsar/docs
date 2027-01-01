---
title: "Stored foliage rendering"
description: "The GPU cull, far impostors and points, near geometry, occlusion, settings and statistics of stored plants."
order: 57
lastUpdated: "2026-12-29"
---

Stored plants have no entity, so none of the engine's object paths see them. The foliage plugin draws them with its own passes, which feed the meshes plugin's drawers through contracts in `helio_mesh_api`. The CPU never visits a cell or a plant; cost follows the cells and plants in view, never the size of the file. See [the file format](/docs/engine-dev/geometry/stored-foliage-format) and [foliage lighting](/docs/engine-dev/geometry/foliage-lighting).

## From four million plants to one frame

A forest file holds, for example, four million trees, sorted into square **cells** of ground. A frame can show perhaps some hundred thousand of them. The GPU gets from one number to the other in steps, and each step works only on what the one before left over:

1. **Cells.** Is this square of ground in view, and is it not behind a hill? Most cells end here, and their trees are never looked at.
2. **Plants.** The same questions for each tree in the remaining cells.
3. **Near, far or a dot?** A tree that is wide on screen goes on the near list and is drawn with geometry. A narrower one goes on the far list and is drawn as an [impostor](/docs/engine-dev/geometry/impostor-rendering). One of less than three pixels becomes a point.
4. **Draw** each list with the drawer for it.

The processor of the computer takes no part in this. It starts the steps and never learns which trees were drawn, except through counters that arrive later. This is why four million trees cost it no more than four.

## The pipeline

1. **Cull** (`StoredCullPass`, `stored_cull.wgsl`). One compute lane sizes the work from the layers' real cell counts. The cell stage tests each cell against the view and lists survivors, then the plant stage tests their plants and lists them as near or far by the same impostor switch rule meshes use. Lists and counters are published as `STORED_VISIBLE`, `STORED_COUNTERS` and `STORED_NEAR_LIST`. While nothing the list depends on changes (camera, pools, settings) the list is reused and nothing is dispatched (`stored_reuse_lists`).
2. **Far impostors** (`StoredExpandPass`, `stored_expand.wgsl`). Counts, lays out and fills instance rows and one indirect draw per atlas slot, and offers them to the meshes' impostor G-buffer drawer through `ImpostorSources`. Each row is 212 bytes. The rows are split into depth bands by count quantiles over 64 depth bins, so early depth rejects hidden pixels; fixed distance edges were rejected because an aerial view put everything in the last band. GPU scopes are "Stored expand: count", "layout" and "fill".
3. **Far points** (`stored_points.wgsl`). Plants too small to march (`far_point_size`, 2.7 display pixels) are rasterised by compute from 16 by 16 thumbnails per view (`IMPOSTOR_THUMBS`) without rows or atlas reads, and resolved into the G-buffer. A plant whose atlas has no thumbnails draws nothing here.
4. **Near plants.** What a near plant draws depends on the volume:
   - With `virtual_geometry`, the cull's near list becomes Clade instances in the frame's virtual-geometry run (`stored_vg.wgsl`, `VgPublished`), culled, rasterised and shaded with the scene's meshes. A small plant is drawn as one proxy instance; a larger one as its placements, each tested before a row is reserved. A virtual geometry volume never draws a plant's classic mesh.
   - Without it, `StoredNearPass` (`stored_near.wgsl`) counting-sorts near plants into one indirect draw per (type, section) and hands the rows to the classic G-buffer drawer through `ClassicSources`. The meshes' host holds the sections through `OwnedGeometryHost` with one hidden holder entity per mesh, and each section has its own sphere cull. The drawer is not in the graph while no layer has a type with sections.

The hand-over between near geometry and impostor uses the shared dissolve rule; rows carry the impostor's sphere and `INSTANCE_FLAG_IMPOSTOR_READY` when the atlas is resident. The Clade budget is enforced within the frame: the nearest plants are kept and the rest are listed far, so Clades never cost more clusters than the virtual-geometry bins hold.

## Occlusion

With `stored_cull_occlusion` (on), occlusion takes two passes, except in the Forward pipeline, which draws the meshes too late for the second and culls by the view alone. The first tests cells and far plants against the depth pyramid, which holds last frame's depth, and sets aside what it hides. The second (`StoredCullPass::late_pass`), running after the meshes and near plants are drawn, builds a pyramid from this frame's depth and lists whatever was set aside but is not hidden now. A plant is left out only when both depths hide it, so plants revealed by motion appear in the same frame.

An earlier single test against last frame's depth was removed: after a teleport or a screenshot that depth belonged to a different view, and the type sizes did not bound what was drawn, so most of a forest interior vanished while edge plants survived.

A second option, `stored_occlusion` (off), draws the nearest depth bands of impostors, builds a pyramid from them and culls rows in later bands (`StoredLatePass`); `stored_occlusion_early_percent` (50) sets the split.

## How a type gets its atlas

A volume's types have no mesh objects. The foliage host adds one `ImpostorWant` per type to the layer's own entity, and the meshes' host loads the mesh, keys the atlas, loads or bakes it and writes the key back. The foliage plugin publishes the key per type row as `foliage_stored_type_atlas`, and the expansion looks it up in `impostor_ready`. A plant whose atlas is not resident is still listed and counted (`no_atlas`) and draws the frame the atlas arrives. With `fill_missing_stand_ins` (on), a far plant whose type has no resident atlas is drawn as geometry until it has one. In a virtual geometry volume it is drawn as its Clade, within `clade_max_clusters`. In other volumes the classic near drawer draws it, in the rows of `near_max_plants` that the plants near by size leave.

A hidden template mesh object per type was considered and rejected, because it could not be proven that such an object stays out of the batch, the shadow casters and the ray scene. Putting the atlas slot in the type column was also rejected.

## Render graph nodes

The nodes are registered only while the plugin is enabled. The stored ones are `Foliage: Cull Stored Plants`, `Foliage: Stored Plants As Impostors`, `Foliage: Recover Stored Plants`, `Foliage: Stored Plants As Impostors (After Recovery)` (used with the two-pass occlusion), and the late occlusion node. See [Render graph](/docs/engine-dev/rendering/render-graph).

## Frame origin

**Every shader that decodes a stored plant must subtract the frame origin.** When it did not, the plants followed the camera in steps. Near-plant rows are frame-relative.

Layer transforms are read from `foliage_stored_layer_rows`, indexed by layer number. An earlier bug indexed it by entity index, so no stored plant drew.

## Settings

These are in the foliage settings group. Sizes are in display pixels. Quality presets set several of them through the project's overall quality choice. Settings that are only numbers passed to shaders apply on the next frame (`StoredLive`); others rebuild the graph.

| Key | Default | Meaning |
|---|---|---|
| `near_geometry` | on | Draw near plants as geometry |
| `near_max_plants` | 8192 | Most full plants; the farthest beyond it become impostors |
| `near_leaf_alpha` | hashed | How near leaves treat alpha |
| `near_ground_conform` | on | Bend near plants to follow the ground |
| `clade_max_clusters` | 0 (the renderer's limit) | Cluster budget for leaf-by-leaf plants |
| `fill_missing_stand_ins` | on | Draw plants while stand-ins load |
| `clade_placement_depth_cull` | off | Test Clade placements against depth |
| `far_point_size` | 2.7 | Below this, draw a point |
| `thin_size` | 0 (off) | Thin plants smaller than this |
| `impostor_row_budget_mb` | 256 | Memory for impostor rows, about 1.27 million plants |
| `thin_distant_impostors` | off | Thin the smallest plants when rows run out |
| `impostor_depth_bands` | 8 | Depth bands for early depth |
| `impostor_band_balance` | count | Or balance by screen width |
| `impostor_row_shrink_frames` | 600 | Frames before rows shrink |
| `stored_cull_occlusion` | on | Two-pass occlusion |
| `stored_occlusion` | off | Impostor-on-impostor occlusion |
| `stored_reuse_lists` | on | Keep lists while nothing changes |
| `stored_list_capacity_k` | 4096 | Visible list capacity |
| `stored_fast_workgroups` | on | Faster workgroup scheme |
| `stored_sway` | 0 | Whole-plant wind lean |
| `portal_eyes` | 1 | Extra portal views culled |

Shadow settings are on the [lighting page](/docs/engine-dev/geometry/foliage-lighting). Rows that do not fit a budget are dropped and counted rather than overrunning memory. Buffers for lists are held only while a level has a stored layer, because they are over a hundred MiB.

Wind: stored plants lean in the level's single wind, read back a frame or two late. Without wind, their rows are kept unchanged.

## Statistics

Counters are prefixed `foliage.stored.`: `cells`, `cells_tested`, `tested`, `listed`, `near`, `far`, `as_impostors`, `rows`, `no_atlas`, `thinned`, `overflow`, `past_draw_distance`, `missing`, `filled`, `vg_instances`, `vg_dropped`, `vg_dropped_frames`, `shadow_plants`, `shadow_rows`, `shadow_faces` and `shadow_plants_all_faces`. Debug view numbers 158 to 165 are reserved for stored far plants, but nothing paints them yet.

## Performance history worth knowing

- The first far-field run used 2.8 GB of buffers and drew only 36% of an aerial view's plants, because the row budget dropped the rest. This is why buffers are now tied to budgets and lists are reused.
- A drawer for near plants must not read the file or the whole visible list; its cost follows the near list only.

## Not built

Ray-traced far plants using per-cell bottom-level acceleration structures were studied only (wgpu has no GPU-written top-level structure). Reduced near geometry levels and double-sided plane cards are not built.

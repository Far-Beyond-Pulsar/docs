---
title: "Drawing Clade plants"
description: "The GPU passes that draw Clade plants, the cluster budget, shading, wind, settings, debugging tools and known limits."
order: 53
lastUpdated: "2026-12-29"
---

This page follows a [Clade](/docs/engine-dev/geometry/clade) plant through a frame. Everything per plant happens on the GPU. The CPU only keeps resident data up to date.

A few words come from the cook, the step that prepares a plant in the editor. A **prototype** is one part, such as a twig with its leaves. A **placement** is one copy of a prototype on the plant. The **proxy** is a simplified version of the whole plant in one piece. **Thinning** draws only some of the leaves and makes those larger.

## One beech in one frame

The cooked beech has 743 placements of four prototypes. Suppose you walk away from it.

- **It fills the screen.** All 743 placements are sent to the cull. Each asks how coarse it may be. The twigs in front of you are drawn with every leaf, those at the far side of the crown with simpler ones.
- **It is about 750 pixels wide.** A leaf is now smaller than three pixels. More simplification would not help, because the number of leaves is the problem. So a part of the leaves may be left out while the rest grow to cover the same area. You see the same crown.
- **It is smaller still, and its proxy would be wrong by less than a pixel.** The plant becomes a single instance, the proxy, which costs a small part of 743 placements.
- **It is narrower than the switch size.** The impostor takes over, and this page no longer applies.

Which case holds is decided again for every plant in every frame, on the GPU. The rest of the page describes the passes that do it, the budget that keeps a dense forest within limits, and the settings.

## When a plant is drawn as a Clade

A stored foliage plant is drawn as a Clade when all of these are true: its layer has Virtual Geometry switched on, the setting `clade.enabled` is on, the plant is inside the impostor hand-over distance, its cooked plant is resident, and the cluster budget has room for it. `clade.enabled` does not depend on the project's virtual-geometry mode. With the mode off, the virtual-geometry machinery runs for Clade alone and ordinary meshes are drawn classically.

A placed mesh object (a static mesh component) can also be drawn as a Clade if the setting `clade.mesh_objects` is on and the mesh already has a source. Nothing is derived for mesh objects. These use a virtual-geometry run of their own (`helio_mesh_api::VG_PLANTS`), and their shadows still come from the classic mesh. Views through portals, which that run does not draw, keep the classic mesh. The run has a cluster budget: half of what one of its cluster bins holds, counted with every placement of a plant in view. The plants nearest the camera are drawn as Clades and an object past the budget draws its mesh. A source added while the level is open is found within a tenth of a second for each mesh still without one.

## Residency

`owned_composed_host.rs` holds a plant for every mesh that needs one. It first loads a current `.cladevg`, and only asks the preparation thread when nothing current exists. This matters because preparation runs on a single first-in first-out thread shared with impostor baking, and a plant that was already cooked once waited minutes behind atlas bakes. A plant that really needs preparing can still wait behind them.

A plant nobody wants any more is kept resident for 60 seconds, so switching a layer off and on does not load everything again. An earlier version dropped everything at once and left no tree on screen for about three seconds.

Once every prototype is resident, the host publishes the placements, the part table (whose header is rewritten every frame with the current settings) and the plant's materials mapped onto the mesh's sections. Foliage goes to the most leaf-like section (alpha-tested, else two-sided). With several foliage materials, as with heather's leaves and flowers, each takes its own section so flowers keep their colour. A derived plant's material `i` simply uses section `i`.

## The frame

The passes run in this order.

1. **Stored cull** (`stored_cull.wgsl` in the foliage plugin). It culls cells of plants, then plants, and classifies each plant as near, far or a point. Near plants also go on a compact near list of up to 1,048,576 entries. Cells and far plants hidden by the previous frame's depth are tested again against this frame's depth, so nothing visible is left out (setting `foliage.stored_cull_occlusion`, on by default). A near plant is never set aside by depth.
2. **Compose** (`stored_vg.wgsl`). A near Clade plant becomes **either one proxy instance or its placements, never both and never neither**. It becomes the proxy when the proxy is resident, the plant is narrower on screen than the width its cook tested the proxy at, and the proxy's error is under one pixel. Otherwise each placement is tested against the view frustum and a one-pixel size floor before any memory is reserved for it. Passing placements write one instance and one object row per material. Rows are packed and counted, and only the difference from the previous frame is cleared.
3. **Cluster cull** (`vg-cull`). It tests each instance as a whole (frustum, size and depth), then walks its hierarchy and clusters, choosing clusters whose error projects under the threshold. A composed instance is never dropped for being small, because thinning and enlargement are what keep a far plant's coverage. Clusters are filled in thinning-rank order, so a cluster whose whole span of ranks is thinned this frame is skipped.
4. **Raster** (`vg-raster`). Small triangles go to a compute rasterizer and larger ones to the hardware. Each stage places a composed vertex with `vg_composed_place`, which applies the part's thinning and enlargement and collapses a thinned part to a point.
5. **Shade** (`vg-shade`). Materials are evaluated once per covered pixel from a visibility buffer and written to the shared G-buffer. Each material graph is compiled into its own compute program off the frame; until it is ready, a table-driven program shades those pixels.

The part table allows many parts per cluster. A cluster of up to 128 triangles can hold pieces of many parts, with one byte per vertex naming the part. This is why the cluster count does not grow with the leaf count.

## The cluster budget

The virtual-geometry cull has a fixed number of clusters in each of its bins, and drops what arrives after a bin is full. It can coarsen its cut until the bins fit, but only while even the coarsest cut fits. The stored cull therefore counts, for every near Clade plant, the fewest clusters it could possibly cost, and admits plants from nearest to farthest until half of one bin is used (`cs_clade` in `stored_cull.wgsl`, explained in `clade_budget.rs`). Plants past that are listed far and drawn as impostors. The setting `foliage.clade_max_clusters` can lower the budget but never raise it (0 means as much as the bins allow).

An older budget counted placements instead (`clade_max_placements`, 4,096), which is about five beech trees. Before any budget, dense forests overflowed the bins, and the automatic coarsening drove every plant to flat shards.

## Limits that can be hit

| Limit | What happens past it | How it is reported |
|---|---|---|
| Cluster budget | Farther plants are drawn as impostors, or not at all without an atlas. | A warning from the stored cull. |
| The device's largest buffer binding, for object rows | The budget is lowered until the rows fit. | The same warning, naming the limit. |
| Instance, object or job buffers while growing | Placements are dropped, or a plant draws as its proxy, for a few frames until the buffers grow. | `foliage.stored.vg_dropped` and `vg_dropped_frames`, with a warning if it persists. |
| 65,536 placements in one plant | The rest of that plant is not drawn. | A warning from the expansion. |

## Level changes and the hand-over

A level of the cut is refined at a threshold and only coarsened again when the error moves a further share past it, so a camera wavering at one distance does not flip back and forth (`virtual_geometry.level_hysteresis`, default 0.25). The alternative `virtual_geometry.level_fade_band` cross-fades levels by dithering and is off by default; while it is on it replaces the hysteresis. Its GPU cost has not been measured.

The change from geometry to impostor can dissolve pixel by pixel with `impostors.dissolve_band` (off by default). There is no dissolve between the proxy and the placements; the switch happens where the difference is under a pixel.

## Lighting

All forms of a plant shade the same material graph through deferred lighting.

| Input | Classic mesh | Clade | Impostor | Far point |
|---|---|---|---|---|
| Colour | Material graph and plant tint | The same | Mean of the texel's samples, tinted | The view's thumbnail, tinted |
| Normal | Mapped leaf normal | The same | Mean of leaf normals turned to the view | The thumbnail's mean |
| Occlusion | Material | Material times crown occlusion | Material, part occlusion and crown sky | From the impostor |
| Transmission | One leaf's cosine | The same | Broad crown lobe | Broad crown lobe |
| Roughness | Material with specular anti-aliasing | The same | Baked mean | The view's mean |

**Crown occlusion** combines two things computed by the cook: how much of the sky the crown hides around each placement, and a short-range part occlusion. One function, `helio_mesh_api::crown_sky_light`, scales the light by `mix(0.3, 1, visibility)` for both Clade and the impostor bake. The floor of 0.3 is the light that neighbouring leaves scatter back.

Two optional settings make small near trees shade more like their stand-ins: `clade.crown_normal_blend` turns leaf normals toward the crown's shape, and `clade.broad_transmission` lets back-lit light through as a whole crown does. Both are off by default because the best values have not been measured.

A near tree has baked into it the shade that its own leaves and branches cast on the sky's light, as its distant stand-ins do. A mesh has no such shade, so a near tree can look darker than the same mesh drawn classically. `clade.lift_baked_shade` trades one difference for the other: raising it lightens near trees toward the mesh and away from the stand-in. It is 0 by default.

Known differences that remain:

- A classic mesh has no crown or part occlusion.
- With the sun behind the crown, the broad lobe passes about twice as much light as the average of single-leaf cosines.
- The impostor does not bake a material's specular reflectance, and far points have no emission.
- The composed cook writes no second uv set, so a material graph on a Clade tree reads the first set for both. A virtual-geometry mesh that is not composed gives its graph the mesh's own second set, as the classic path does.
- The virtual-geometry rasters cut out on the alpha of the material's base colour role, while the classic path cuts what the evaluated graph leaves. The two agree where the graph's mask is a texture's alpha at the mesh UV, and where the graph wires no mask and the material is cut out as its source was. A graph whose mask is any other expression is not cut out by the rasters.
- The classic near drawer cuts leaves against a hashed threshold by default, while Clade uses the material's fixed one. `clade.dotted_leaf_edges` gives Clade the hashed threshold too. It is off by default, and its effect on coverage and colour has not been measured.

## Sidedness

Clade follows each material's own sidedness, like the classic drawer: a one-sided material culls its back face and a two-sided one draws both. Alpha-tested and two-sided materials go to their own raster bins. Mirrored placements and mirrored pieces keep the correct front face.

A mesh imported before meshes recorded their sidedness reads as one-sided, which makes leaves vanish when seen from behind. Re-importing the mesh fixes it.

## Wind

Clade has only plant-level sway. The row writers shear the whole plant about its base in the level's wind and its [gusts](/docs/engine-dev/rendering/wind), so classic geometry, Clade instances and impostors lean the same way, and the previous frame's lean is written for motion vectors. The setting is `foliage.stored_sway` (default 0, off). Shadows, the ray-tracing scene and far points do not sway. Branch bend and leaf flutter are not built.

## Shadows

A stored Clade plant casts no geometry shadow. Its sun shadow comes from the impostor proxy drawer or the traced sun shadows, so it has the atlas's shape.

A design for geometry shadows was agreed but not built. A second kind of caster would be added to the existing shadow source list (no second shadow drawer). It would reuse the frame's composed instances, cull them against each shadow face with an orthographic error (about two shadow texels) and no depth pyramid, and raster depth only, with leaf cut-outs using a fixed alpha test. Both casters would cast in the hand-over band, and shadows would stay in the cached static layer until wind moves them.

The design has the shadow cut reuse the composed instances of the main view. Those are chosen for the camera: the stored cull lists near plants in view, and the expansion writes only the placements inside the view frustum. A shadow drawn from them alone would lose everything that casts from outside the view, so the caster needs its own expansion of the plants each face reaches.

## Settings

All `clade.*` settings are in project settings, group Clade (`component/src/clade_settings.rs`). They are all advanced and apply immediately. Sizes are in display pixels. A project normally picks only **Near Tree Detail**, which sets the three main sizes.

| Key | Default | Meaning |
|---|---|---|
| `enabled` | on | Draw near trees of Virtual Geometry layers as Clades. |
| `mesh_objects` | off | Also draw mesh objects that have a cooked Clade. |
| `level_error` | 0.67 px | How far a simplified piece may be from its true shape. |
| `solid_error_scale` | 1 | Multiplier for bark. It currently has no effect on the GPU, because one group of clusters can hold both bark and leaves. |
| `thin_leaves_under` | 2.7 px | Leaves smaller than this are thinned. 0 draws every leaf. |
| `max_boost` | 3 | Largest leaf enlargement. |
| `thin_twigs_under` | 1.3 px | Twigs thinner than this are thinned. |
| `thin_twigs_shorter` | 43 px | Only twigs shorter than this are thinned. |
| `max_twig_widen` | 16 | Largest twig thickening. |
| `cull` | `full` | `full` tests every piece, `frustum` skips depth tests, `plant` tests each tree once. |
| `thinned_dither` | 1 (off) | Draw up to this many times the thinned pieces, each for only part of the pixels. |
| `temporal` | off | Rotate thinned survivors every frame. |
| `crown_normal_blend` | 0 | Crown shading blend. |
| `broad_transmission` | off | Crown-style back light. |
| `crown_starts_under` | 800 px | The tree width under which the two settings above start. |
| `lift_baked_shade` | 0 | Lightens the shade that near trees have baked in on the sky's light. 0 draws it as baked and 1 removes it. |
| `dotted_leaf_edges` | off | Cuts leaves against a hashed threshold instead of the material's fixed one. |
| `force_level` | 0 | Draw every piece at one level (1 finest, 8 coarsest). For debugging. |

The narrower cull modes emit more clusters. If that would change the picture (a bin or the job queue overflows), the renderer switches back to `full` and says so in the Problems panel.

## Debugging

- **Debug views** (Virtual Geometry category): Plant Pieces (115), Plant Piece Level (116), Plant Thinning Rank (117), Plant Enlargement (118), Composed Plants (119, green for Clade and blue for other virtual geometry) and Plant Highlight.
- **MCP tools:** `clade_report` and `clade_why` explain a plant file's levels and distances. `clade_frame_report` asks running renderers to count what the Clade cull emits: clusters and triangles per level, instances walked, not ready or drawn as impostors, and parts kept, thinned and enlarged.
- **Frame statistics:** `foliage.stored.vg_instances`, `vg_dropped` and `vg_dropped_frames`.
- A headless A/B test (`plugins/installed/examples/clade_regress.rs`, case `clade_stored_stand` in the meshes regression cases) renders a small generated birch. It only says whether the picture changed; the CPU harness is the fidelity gate.

## Faults that have been fixed, and their lessons

- **The trunk vanished in the editor but not in tests.** The hardware raster passed each bin's start as `first_instance` of an indirect draw. The editor creates its graphics instance without indirect-call validation, and on DirectX 12 the value is then silently ignored. Each bin's start is now passed as a vertex attribute instead. Test raster changes on DirectX 12 with empty instance flags.
- **Leaves flashed on a still camera.** The automatic budget coarsening oscillated around a sharp threshold. The controller now remembers where it overshot and stays put until the demand changes clearly.
- **Toggling a layer measured the toggle, not Clade.** A/B comparisons must run each mode in its own process with the layer set before the first frame.

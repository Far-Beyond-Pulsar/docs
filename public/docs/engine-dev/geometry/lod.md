---
title: "Authored mesh LOD"
description: "How an object switches between hand-made mesh versions according to its distance from the camera."
order: 1
lastUpdated: "2026-12-29"
---

**Level of detail** (LOD) means drawing a simpler version of an object when it is far away, where the extra detail would not be seen. Pulsar has two separate layers of LOD. **Authored** LOD uses mesh assets that an artist made, and is controlled by the `LODComponent`. The renderer also has its own geometric LOD, which it computes internally. This page describes authored LOD: what the component does, how a selected level reaches the screen and what rules a developer must keep.

For example, an artist makes three versions of a lighthouse: one with every window frame, one with the windows painted on, and one that is little more than a white cone. In the `LODComponent` they set the second for distances above 80 and the third above 400. A player who walks away sees the detail go at a point where they cannot tell. The artist decides what may be lost, and that is the reason to do it by hand: a program does not know that the red stripe matters more than the railing.

## The two layers

The `LODComponent` chooses an authored mesh asset for an object according to distance thresholds and a bias. The choice is made separately for each render view.

The chosen asset can then use the renderer's geometric LOD. Helio's **virtual geometry** (described in [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry)), which picks detail from small clusters of triangles automatically, is an alternative to authored LOD and not a layer on top of it. While an instance is using virtual geometry, its `LODComponent` does nothing. Renderers that draw ordinary ("classic") meshes do not need to use virtual geometry.

The component expresses only which representation to use. It does not manage memory budgets, pinning or eviction. Switches between levels are immediate. A future renderer may add a per-view cross-fade, but the component exposes no transition fields until a renderer consumes them.

## How a level is selected and drawn

LOD levels are an ordered list of authored mesh references with increasing distance thresholds in world units. A positive `lod_bias` multiplies the thresholds by `2^-bias`, so that coarser levels are chosen sooner.

The component writes a compact, growable table on the GPU, keyed by its component instance entity. The meshes plugin installs a step called `AuthoredLodSelection` after the part of scene preparation that does not depend on the camera. It chooses an asset using the active view camera, the owner's generation, visibility and the authored thresholds. The selector is scoped to the view and does not scan the scene on the CPU.

The view reads the selection demand back from the GPU asynchronously and requests the chosen asset through the shared cache `Residency<LoadedMesh>`. While it loads, the ordinary `StaticMeshComponent` mesh is drawn as a fallback. Once the asset is in memory, the view takes a lease on its geometry in SceneDB's shared pools of vertices and indices. The lease is released when the view stops selecting the asset, and the component keeps no strong references to asset data or to variants that are not selected. SceneDB still owns the memory budget for the data on the CPU, while the view-owned GPU leases make the lifetime of active geometry explicit.

To draw the selected level, `AuthoredLodSelection` writes the section ranges and bounds of the chosen asset into the joined `static_objects` rows. It writes them in the scene join's own buffer, so there is one list of object rows. This matters for the previous transform in each row, which motion vectors use. The join updates it when an object stops, without changing the generation of the rows, so a second copy of the list would keep the old value. When no level is selected any more, or when the asset leaves memory, the same step puts the ranges and bounds of the base mesh back.

A change to the selection or to the table of resident assets rebuilds the grouping of draws. A change that only moves objects keeps the faster path, which updates only the rows that moved. While no authored level is in memory, the step writes nothing. A camera that moves through a scene without authored levels therefore costs nothing for each object here. If an authored level is not yet in memory, no invalid geometry is published and the base mesh is drawn.

## Materials of a level

The object rows belong to the base mesh, one row per mesh section, and carry the base instance's materials, including any overrides. A level's geometry is drawn into these rows (in `authored_lod_apply.wgsl`, following the rule of `LevelSections::draw`) using the first rule that applies:

1. **By material name.** When every material of the level has the name of one of the base mesh's material slots, the level's sections of a material are drawn in the first base section of that material. Base sections whose material the level does not have draw nothing.
2. **By position.** Otherwise, when both meshes have the same number of sections (for example, because materials were renamed), sections are matched in order.
3. **Fallback.** Otherwise the base mesh is drawn, and the Problems panel lists which materials the level has and which the mesh has.

A level's own materials are never drawn, so a level that merges several materials into a new one (such as an atlas) falls into the third case. An unnamed material, or one whose sections do not form a single index range, is matched by position only.

## Rules for developers

- Do not store Helio meshlet indices or meshlet error thresholds in `LODComponent`. A meshlet is a small cluster of triangles used internally by the renderer.
- Do not load assets synchronously or scan the `World` from a render pass.
- Do not keep every authored variant in memory just because the component references it. An authored reference and demand to keep an asset resident are separate things.
- Keep authored level selection independent of the renderer that consumes it, so that classic mesh renderers can use it without adopting meshlets.
- Cross-fades need transition state owned by a render pass for each view, and are not part of the component's contract until that is implemented.

## Verification

The test `plugins/installed/tests/render_acceptance.rs` checks that the rendered mesh changes across a distance threshold, that a positive bias selects the coarser asset sooner, and that disabling `LODComponent` restores the base mesh. The `LODComponent` is no longer registered as an unfinished component.

The work on this feature is tracked in [Pulsar-Native#1053](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/1053).

---
title: "Virtual geometry at run time"
description: "How virtual geometry instances are prepared, culled, rasterised, shaded and streamed each frame, and the rules that keep this correct."
order: 51
lastUpdated: "2026-12-30"
---

This page describes what happens once a mesh has been cooked. For the concepts, settings and file format, read [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry) first.

## A statue in one frame

Follow a statue of two million triangles through one frame. It is 20 m away and covers about 300 by 600 pixels, so at most 180,000 pixels can show anything of it.

1. **Is it visible at all?** The GPU tests the box around the statue against the view and against what stood in front of it in the last frame.
2. **How fine must each part be?** The statue is stored as clusters of up to 128 triangles, in many levels from coarse to fine. For each part the GPU starts with a coarse cluster and asks how many pixels its shape would be wrong. If the answer is more than the allowed error (1.33 pixels by default), it looks at the finer clusters below. The face may end up finer than the back of the plinth. The set of clusters it stops at is the **cut**.
3. **Is a part hidden?** Clusters behind the statue's own shoulder, or behind a column, are dropped.
4. **Which triangle is at each pixel?** The remaining clusters are drawn. They write only a number for the triangle and a depth, no colour yet.
5. **What does the pixel look like?** One pass goes over the pixels, looks up the triangle and computes the material once for each pixel.

Of two million triangles, some hundred thousand were drawn. If the camera moves closer, step 2 gives finer clusters. Some of them may not be in video memory yet. The coarser ones stay on screen, the missing block of clusters is loaded, and a few frames later the detail is there. This loading is the **streaming** that the second half of this page describes.

Shadows and rays need a shape as well, also before any cluster is loaded. For them the statue keeps one simple copy of itself, the **fallback copy**, and the next section begins with it.

## Instances and the fallback copy

A mesh with stored cluster data is loaded with only a **fallback copy**: one cut through its DAG at a fixed error, with every material section preserved. The full triangles exist on the GPU only as cluster pages. The fallback is what rays see. The main view and the shadow maps draw it until the clusters they need are resident.

The host (`virtual_geometry_host.rs`) decides which instances swap, and the swap is a world write made only on frames that need one. The rules are:

- An instance shows its fallback only when its switch is on, the mode is not `off`, and the graph found a capable device.
- The fallback is written into the world, which every renderer of that world draws. It is therefore shown only while **all** of those renderers draw virtual geometry. A second viewport with virtual geometry off keeps the full geometry for both. Without this rule two renderers swap the same meshes back and forth every frame.
- Turning virtual geometry off, an incapable device or a failed build show the full geometry again.
- Picking and the cluster builder always read the full geometry.
- The host follows the component change journal. A still scene costs nothing per asset. Each request for an asset is paired with a release, so a level change gives the memory back.

Where the copy's error comes from, in order: the asset's own `vg_fallback_error`, else `virtual_geometry.fallback_relative_error`, never more than `fallback_largest_error` in metres. A share of the radius alone is metres on a terrain tile, whose dips would then lie in the shadow of its own copy. Rays that leave a surface pass a hit on the copy of that same surface, because the drawn cut may stand slightly off the copy.

## Runs

The VG passes are grouped into **runs**. Each run has its own buffers, targets and depth pyramid, so two runs never share state.

| Graph node | Draws |
|---|---|
| `virtual_geometry` | Every instance that stands where it is: the scene's meshes, and instances published by an owner without level objects, such as stored foliage. |
| `virtual_geometry_portals` | The scene's instances again through portal chains. |
| `virtual_geometry_sets` | [Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets). |
| `virtual_geometry_plants` | Mesh objects with a cooked Clade, drawn twig by twig, when the project asks for it. |

The main run draws after the terrain, so that terrain hides meshes, and before impostors, which meshes hide.

An owner that publishes instances into the main run supplies four buffers: instances (each flagged `INST_PUBLISHED`), object rows, a part table and a count. All four are published or none.

## Passes of one frame

In order: stream begin, instance tree (BVH), inputs, early cull, early raster, depth pyramid, late cull, late raster, stream end, shade.

### What stands in a rigid frame

The row of a mesh in a [rigid frame](/docs/engine-dev/scene-data/frames) or a placed sublevel is relative to that frame, and it is not rewritten when the frame moves. Each pass that reads the row therefore places it through the frame's entry in the coordinate-space table:

- The instance tree is built from the placed bounding spheres. When a matrix of the table changes and no row does, the tree keeps its shape and only its boxes are measured again.
- The cull places an instance once, when it writes the context of that instance. The rasterisers and the shading read the matrix from the context.
- The impostor switch, the shadow casters and the classic passes use the same placed sphere (`placed_sphere` in `api/src/shaders/draw_rows.wgsl`). A frame that scales its contents scales their radius too, so every pass takes the same form of a mesh at the same distance.

A ship with ten thousand dense parts therefore costs one matrix and one refit of the tree for each frame in which it moves.

A mesh with a cooked Clade is an exception: inside a rigid frame it is drawn as a mesh, not twig by twig.

### Culling

The traversal starts from the tree over instances and continues into each asset's cluster hierarchy through one job queue, so one huge asset and very many small ones follow the same code. There is no per-instance dispatch.

Each node or cluster is tested against the frustum, the screen-space error rule, a backface cone and the depth pyramid. Occlusion is **two-phase**: the early phase uses last frame's depth, and whatever it rejects is tested again against this frame's depth. As a result nothing appears a frame late. If a needed child page is not resident, the resident parent is drawn and the page is requested, so there are never holes. Frustum, depth, cone and density tests use the cluster's own box; only the error rule uses the group sphere.

Three refinements keep the cut stable and affordable:

- **Hysteresis.** A group that was refined last frame stays refined until its error is below `tau / (1 + level_hysteresis)`. The error bound `error <= tau` always holds; only the finer side is held. The choice between the two rasterisers has a 15 % band for the same reason.
- **Crowded meshes.** A mesh with far more triangles than pixels it covers (a tree, typically) has its errors counted by less, down to `plant_detail`. The measure (`helio_vg_format::crowding`) is read from the hierarchy when the asset is registered. Measured on a GPU cull of 60 firs, this reduced 3.5 million triangles to 1.2 million.
- **Budget.** When a bin would overflow, the cull raises its error threshold until the cut fits, small instances first, so clusters are not dropped arbitrarily.

The detail of a mesh depends on the view, the mesh and that budget. It does not depend on what else covers the same pixels, so a person in the middle of a crowd is as fine as one who stands alone at the same distance.

The traversal is one dispatch for each phase. Its workgroups stay alive until no work is left: each works on its own list of jobs, and shares part of it when others have none. The walk of the instance tree starts six levels below its root, from up to 64 nodes at once, because work that starts from one job needs many steps to reach every workgroup. The levels that are skipped are not tested: one step tests 64 nodes as fast as one. A workgroup that holds more jobs than its next step can test hands on all the others. Every frame still pays for the steps in which the work spreads through the levels inside each mesh.

### Rasterisation

There are two rasterisers, both writing a visibility id and depth:

- **Hardware.** The vertex shader fetches clusters itself (vertex pulling) through indirect draws. Bins are a surface family (one-sided, two-sided, cut-out) times a triangle class of 32, 64, 96 or 128 triangles.
- **Compute.** A cluster whose longest triangle edge on screen is under `compute_edge` pixels is rasterised in a compute shader with 64-bit `atomicMax`. Without 64-bit atomics a tiled shared-memory kernel is used instead, and masked clusters fall back to the hardware path. An edge over 128 pixels is never sent to compute. Along each row of pixels, a triangle's thread visits only the span that the triangle can cover.

Alpha testing happens at raster time, before a pixel can compete for depth, with the same rule as classic drawing (`helio_mats::vg_alpha`). The hardware rasteriser and the shadow maps only read the leaf texture. They do not note its mip level for texture streaming, because a fragment shader that writes memory loses early depth rejection, and hidden leaves would then be shaded too. The shading of the visible pixels notes it, and so does the compute rasteriser, where each pixel takes its turn once in sixteen frames. Two-sided materials skip the backface cone test.

### Shading

A compute pass recomputes perspective-correct barycentrics from the three vertices of each visible triangle and writes the same G-buffer and depth as classic meshes, so lighting and everything after it are unchanged. Materials are shaded by kernels binned by material program, at most 256 programs with visible pixels in a frame. A program that has no bin yet is shaded through the material table until the GPU's request has been read back.

While virtual geometry is drawing an instance, the classic main view skips it (`classic_suppressed`). The editor's [selection outline](/docs/engine-dev/rendering/render-graph#the-selection-outline) still draws the fallback copy into its mask. Shadow maps decide for themselves, as the next section describes.

### Characters

A character's clusters are stored in the pose the character was modelled in. Every rasteriser and the shading pass move each vertex by the joints that hold it, at most four. The cull enlarges a cluster's bounds by how far those joints have moved.

The poses are one table on the GPU (`SKIN_POSES`, written by `component/src/pose_table.rs`). It has a row for each instance, with the number of joints and where this frame's and last frame's matrices start, followed by the matrices. The skin cache owns the table, because it decides which pose an instance shows, and a pose shared by several characters is stored once. The shading pass places each triangle in both poses, so the motion vectors are exact.

A frame without skinned clusters uses pipelines that leave the pose code out. Otherwise every cluster of the scene would pay for characters that are not there.

Rays do not see the clusters of a character. They meet the ordinary level of detail that the mesh shows, in the same pose. The two surfaces are close but not equal, so a ray that leaves the drawn surface may start just under the traced one, and the character would then shadow itself. The rows that describe a character to the ray tracer therefore carry `RAY_INSTANCE_CUT` while it is drawn as clusters. A ray passes the character's own surface where it meets it from behind and within the error of a drawn cut, about one pixel. That distance is enough because a level is shown only where it differs from the finest one by less than a pixel. A larger distance would also pass real shadows, such as the shadow of an arm on the body.

### Shadows

A light that uses shadow maps draws the meshes of this page from their clusters. This covers static meshes, moving meshes and characters. The shadow atlas exists only where rays do not shadow the lights: on devices without ray queries, and where fog or a transparent surface reads a shadow map.

The work is divided between two owners. The shadow pass (`feature/shadow`) decides which casters a **face** holds and in what form. A face is one view of a light, such as one cascade of the sun or one side of a lamp. The form is the classic mesh, an [impostor](/docs/engine-dev/geometry/impostor-shadows) or the clusters. Virtual geometry then picks and draws the clusters. The two meet at `helio_mesh_api::ClusterCasterDrawer`.

Starting a cull costs the GPU about the same however little it finds. The faces of one layer of the atlas that are redrawn in the same frame therefore share one cull, up to eight of them. The steps on the GPU are:

1. The caster cull marks the instances whose clusters each face wants and leaves their classic triangles out.
2. `vg_shadow_faces.wgsl` turns each face into a view for the cluster cull, and its marks into starting jobs. Each job carries the number of its view.
3. The cull picks clusters with the same error in pixels as the main view, measured in the texels of the face. A distant cascade therefore takes far simpler clusters than a near one.
4. The hardware rasteriser draws the clusters of all these faces together, as depth only. Each triangle is moved to the tile of its face and clipped at the edges of that tile. Cut-outs use the opacity of their own material.

Clipping at the tile needs a device with clip distances (`CLIP_DISTANCES`). On a device without them each face has a cull and a draw of its own, with the tile as the viewport.

A face is drawn again only when a caster or its light has moved, and only in the parts that changed, so a scene at rest costs nothing here. The `ShadowDirty` pass (`feature/shadow-dirty`) finds those parts. It remembers every movable object from the last frame, lists the ones that moved, came or went, then tests each of them against each face in a GPU thread of its own. Faces that see none of them keep what they have. A single thread that walked the list for a whole face would make the time grow with the number of moving characters.

The processor learns which faces the graphics card found only two or three frames later. When an object appears or disappears, it does not wait for that: the shadow scheduler visits the faces in the same frame, up to 192 of them, and the card still decides which ones are drawn. A new object therefore has its shadow in its first frame. A device that cannot let the graphics card count its draws (`MULTI_DRAW_INDIRECT_COUNT`) still waits.

When a face had to use coarser clusters than it wanted, it asks for the missing pages. It is drawn again once more pages have arrived, after 8 frames at first and at most 256.

A face falls back to the classic copy while its clusters or pipelines are not ready, when it is past the eight faces that one caster cull can list, and on devices without a GPU draw count.

## Streaming and memory

The hierarchy and the root pages are always resident, so streaming only adds detail. The rules of the page pool are:

- A page is uploaded only after the pages it depends on, and is not evicted while a dependent page is resident. The cut therefore stays closed.
- Each page's priority is the error that shows on screen without it, recorded as one of 16 classes. The largest error is served first, parents before children.
- A full pool gives up unused pages, then prefetched ones, then pages in use whose error is at least two classes smaller than the one waiting. A rule based on how often a page was requested starved meshes near the camera and must not return.
- With `page_budget_mb` 0, the limit follows the card's free memory less a reserve of an eighth of the budget (512 to 2048 MiB), and is at least 512 MiB.

Statistics are named `meshes.vg_detail_*` (held, limit, wanted and the largest error waiting), and the Problems panel reports "Detail Memory is full". A mesh whose coarsest level does not fit in the memory at all is drawn with its simple fallback instead. The Problems panel names these meshes, says what they are drawn with and which setting to raise, and the mesh gets its detail as soon as there is room. The Memory Explorer lists each asset's fallback, classic and page bytes.

## Rules for changes

**Indirect draws and `instance_index`.** An indirect draw whose vertex shader indexes data with `@builtin(instance_index)` must not rely on a nonzero `first_instance`. On DX12 without indirect-call validation (the editor's `InstanceFlags::empty()`), `SV_InstanceID` starts at 0 even though the adapter reports `INDIRECT_FIRST_INSTANCE`, so the draw reads the wrong rows. Pass the base as an instance-rate vertex attribute instead, either through `helio_mesh_api::draw_slots` or, as the VG raster does, with `first_instance = 0` and a stride-0 attribute. Tests for indirect draws must create their wgpu instance with `InstanceFlags::empty()`, or they hide the fault.

**Last frame's place.** `StaticObjectRow::prev_transform` holds where the object stood in the last frame, kept by the scene join. Motion vectors are computed from it. A producer that writes this frame's transform there makes everything that moves smear.

**No spinning on another workgroup.** A GPU does not promise that another workgroup runs, so the traversal offers a job only after it is written and never waits in a loop for a slot.

**Every loop is bounded** by a constant shared with Rust and tested. See [Shader loop safety](/docs/engine-dev/rendering/shader-loop-safety).

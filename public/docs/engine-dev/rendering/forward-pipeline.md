---
title: "Forward pipeline and pipeline switching"
description: "What the Forward pipeline does and lacks compared with Deferred, how switching pipelines behaves and how to check it."
order: 50
lastUpdated: "2026-12-30"
---

A level chooses a render pipeline in World Settings (see [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)). The **Deferred** pipeline is the complete one. This page describes what is different about the others, especially **Forward**, and the known weaknesses of switching between them.

The two names describe when a surface is lit.

- **Forward** lights each object while it draws it. The shader that colours a wall also goes through the lights. If a chair is then drawn in front of the wall, that work was wasted.
- **Deferred** draws all objects first and only writes down what each pixel shows: its colour, direction and roughness. It lights the pixels afterwards, once each. The written-down values are the **G-buffer**.

Deferred needs more memory for these values, and gains something important from them. Every later effect, such as ambient occlusion, bounced light, decals or fog, can ask the G-buffer what is at a pixel. Forward has no such record, and most of what it lacks below follows from this one difference.

Use Forward for a simple scene of static and skeletal meshes on a weak graphics card, where memory bandwidth is what limits you. For everything else use Deferred.

The findings come from a read-only audit of the source made on 24 December 2026. Nothing was built, run or looked at. Items marked "inferred" follow from several pieces of code and need a run to confirm.

## The selectable pipelines

The `pulsar.default_pipelines` plugin generates these from the enabled plugins:

| Pipeline | What it runs |
|---|---|
| `Deferred` | Shadows, G-buffer, lighting, GI, sky, fog, post-processing, with an upscaler or FXAA. |
| `DeferredFxaa` | Deferred with FXAA in place of temporal anti-aliasing. |
| `Forward` | Forward-lit opaque geometry without a G-buffer. |
| `Sprites2D` | A 2D world with no lighting and no tone mapping, used by `.level2d` files. |

The forward lighting model is registered by the lights plugin. Without that plugin, `Forward` resolves to unlit G-buffer shading, so its description is then wrong (inferred).

Some example pipelines of `render_bps` (LeanForward, NoPostProcess, DebugOverlays) contain no pass that draws meshes, although their descriptions suggest otherwise. Minimal draws nothing by design.

## What Forward lacks

Only static and skeletal object meshes are drawn. **Foliage, virtual geometry, mesh instance sets, impostors, decals, voxel terrain and portals are not drawn**. World Settings says so under the pipeline's name: it lists the steps of the G-buffer phase that the chosen pipeline goes without (`pipelines::left_out_of`). It reads the graph, not the level, so it lists them whether or not the level uses them. All of these draw in or before the G-buffer phase. Some of them may still cast shadows while being invisible (inferred).

In addition:

- Opaque surfaces receive no shadows from shadow maps, although transparent surfaces and fog do, so they disagree with the ground.
- There is no global illumination, sky light or reflection. The engine's ambient light has intensity 0, so faces turned away from every light are black.
- There is no ambient occlusion, screen-space or planar reflection, water transmission or baked irradiance.
- No motion vectors are written, so there is no temporal resolve or motion blur.
- Buffer view modes that need a G-buffer show nothing (inferred).

## Wasted work in Forward

| Waste | Fix |
|---|---|
| The ray-traced direct-light chain may run and read a G-buffer that nothing writes (inferred; check the profiler for `lights_direct` passes). This is probably the largest cost. | Gate the chain on the lighting model. |
| Shadow maps are rendered every frame although opaque geometry never samples them. | Either sample them in the forward shader, through the same shadow group transparent surfaces use (recommended, as it is also a correctness fix), or do not render them. |
| Portal and visibility culling runs for things Forward cannot draw, and texture feedback draws the geometry a second time. | Skip them when nothing consumes the result. |
| Every covered fragment runs full lighting, with no depth prepass or front-to-back order. | Add a depth prepass or sort segments, and keep `discard` to cut-out pipelines. |

## Resolution and occlusion

The render scale follows the TSR preset whenever TSR quality is set, without checking that the graph has a TSR pass. With upscaling on, `Forward`, `DeferredFxaa` and `Sprites2D` therefore render small and are stretched with no temporal reconstruction. With upscaling off, every pipeline renders at the project's `render_scale`, which defaults to 0.75. Set it to 1.0 before comparing sharpness.

The occlusion cull tests against the previous frame's depth pyramid and passes everything through when the camera, scene or size changed. While the camera moves, nothing is occlusion culled, in Forward and Deferred alike.

## Switching pipelines

Choosing a pipeline sends the request to every viewport. A pooled task named "Build Helio renderer" starts an off-thread graph build, and the new graph is installed when it is ready. A newer request replaces one that is in flight. The camera jitter setting is taken from the new graph when it is installed.

![World Settings with the Render Pipeline section open, set to Deferred](/docs/assets/forward-pipeline/01-world-settings.webp)

*The pipeline selector in **World Settings**.*

| Situation | What the user sees |
|---|---|
| First build, or coming from "None" | A status screen, "Building the render pipeline". |
| Switching between two working pipelines | The old picture keeps drawing. The panel already shows the new name and there is no progress indication. |
| The build fails | A status screen with the reason and an error in Problems. The previous working graph is gone. |

Known weaknesses:

- The loading overlay follows the short scheduling task, not Helio's off-thread build. One indicator driven by `pipeline_change_pending()` would fix this.
- `pipeline_state` and `list_pipelines` are called while the panel draws and can block on the UI thread during registration or probing.
- The registry watcher drops events when it lags, so a saved graph edit can be missed.
- A broken edit of the current pipeline removes the last working picture instead of keeping it and reporting the error.
- Scene and feature derivations are only ever added, so one from the previous pipeline may keep running (inferred).
- Pipeline factories capture the node registry as it was at registration, so enabling or disabling a plugin may leave old nodes until a `.rendergraph` file changes (inferred).
- A settings change can leave a viewport on "Building the render pipeline" (see [Render runtimes](/docs/engine-dev/rendering/render-runtimes)).

No render regression case uses Forward.

## Checking by hand

1. Switch between Deferred, Forward, DeferredFxaa and None ten times. Every switch must arrive, with no stuck "Building" screen. Switching twice quickly must leave the last choice.
2. With split viewports, all must change together.
3. Break the current project graph and save: the error must appear in the viewport and in Problems, and fixing it must recover.
4. Compare Forward with Deferred from the same camera: meshes and materials, shadows, faces away from lights, missing object kinds, cut-outs, sky, fog and many local lights.
5. Note the pass list in Forward, including any `lights_direct`, denoise, shadow and cull passes and their times.

Do not use a very large forest level for these checks on a machine where it is known to reset the GPU.

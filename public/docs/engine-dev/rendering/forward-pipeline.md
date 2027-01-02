---
title: "Forward pipeline and pipeline switching"
description: "What the Forward pipeline does and lacks compared with Deferred, how switching pipelines behaves and how to check it."
order: 50
lastUpdated: "2026-12-31"
---

A level chooses a render pipeline in World Settings (see [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)). The **Deferred** pipeline is the complete one. This page describes what is different about the others, especially **Forward**, and the known weaknesses of switching between them.

The two names describe when a surface is lit.

- **Forward** lights each object while it draws it. The shader that colours a wall also goes through the lights. If a chair is then drawn in front of the wall, that work was wasted.
- **Deferred** draws all objects first and only writes down what each pixel shows: its colour, direction and roughness. It lights the pixels afterwards, once each. The written-down values are the **G-buffer**.

Deferred needs more memory for these values, and gains something important from them. Every later effect, such as ambient occlusion, bounced light or decals, can ask the G-buffer what is at a pixel. Forward has no such record, and most of what it lacks below follows from this one difference.

Use Forward for a level of static and skeletal meshes and grass on a weak graphics card, where memory bandwidth is what limits you. Forward also draws every other kind of object, but a level that has one needs a G-buffer for it (see [Kinds without a forward version](#kinds-without-a-forward-version)) and saves less. For everything else use Deferred.

The findings about switching and about wasted work come from a read-only audit of the source made on 24 December 2026. Items marked "inferred" follow from several pieces of code and need a run to confirm.

## The selectable pipelines

The `pulsar.default_pipelines` plugin generates these from the enabled plugins:

| Pipeline | What it runs |
|---|---|
| `Deferred` | Shadows, G-buffer, lighting, GI, sky, fog, post-processing, with an upscaler or FXAA. |
| `DeferredFxaa` | Deferred with FXAA in place of temporal anti-aliasing. |
| `Forward` | Forward-lit opaque geometry, with a G-buffer only in the levels that need one, and with an upscaler or FXAA. |
| `Sprites2D` | A 2D world with no lighting and no tone mapping, used by `.level2d` files. |

The forward lighting model is registered by the lights plugin. Without that plugin, `Forward` resolves to unlit G-buffer shading, so its description is then wrong (inferred).

Some example pipelines of `render_bps` (LeanForward, NoPostProcess, DebugOverlays) contain no pass that draws meshes, although their descriptions suggest otherwise. Minimal draws nothing by design.

## When to pick Forward

Pick `Forward` for a game that runs mostly on Apple devices, and `Deferred` for one that runs mostly on a PC with a strong graphics card.

The GPU of an Apple chip draws the picture in small tiles, in fast memory of its own. Forward writes one colour per pixel and stays in that memory. Deferred writes several G-buffer textures to the shared memory and reads them back, which costs more there than on a card with its own memory. In the sample Coin Run on an M4 at 1080p, a frame took 16.8 ms in Forward and 41.8 ms in Deferred, both without upscaling.

The pictures are close, but not the same. In Forward, corners have no ambient occlusion, soft shadow edges are a little rougher, and objects that glow light their surroundings only through the light probes. See [What Forward lacks](#what-forward-lacks).

For this reason, a new level that is made on an Apple device names `Forward`. The level's file holds the choice, so the level looks the same on every device. A level that exists already keeps its pipeline. To change it, open World Settings and pick another pipeline in the first section.

## How Forward lights a surface

The mesh drawer (`helio-pass-forward-lit`) works out the surface at each fragment, exactly as the G-buffer's drawer does: the material graph, the normal map, the cut-out test and the side of a two-sided material that faces the camera. It then asks for the light in the same shader. Two shared pieces do that, so another plugin that draws in the Forward phase looks the same.

- **The light.** `helio_light_api::ForwardLighting` is bind group 3 of the drawer's pipeline. It holds the light list and its bins, the shadow maps, the sun's occlusion pages, the lamps' profiles and the atmosphere. The function `forward_light` (`//!use forward_light`) returns all the light that a surface sends to the camera: every light with its shadow, the ambient light of the sky, the sky mirrored in highlights, the light that the surfaces around it bounce, and the surface's own glow.
- **The output.** `helio_frame_api::forward` names what every drawer of the phase writes: the scene colour and the motion of the pixel. The motion lets temporal upscaling and motion blur work without a G-buffer.

Forward reads its shadows from the shadow maps on every graphics card. The direct light pass, which traces shadows for Deferred, builds nothing in this pipeline. A shadow map's texel can cover several pixels, and an edge one texel wide shows those texels as steps. Forward therefore filters the sun's edges over a disk of 1.5 texels in radius (`ShadowSettings::forward_sun_edge_texels`). A larger radius gives softer edges.

The shadow maps and the probes each need one more storage buffer than a small device may offer to a fragment shader. The group holds what fits (`ForwardLightParts`), shadows first. Without the shadow maps surfaces are lit through objects, and without the probes they take the open sky.

A surface reads the probes while it is drawn, so in this pipeline the probes update before the Forward phase. In Deferred they update after the G-buffer.

The test `like_deferred_gpu` in the drawer's crate draws one scene through both pipelines and compares the pictures. The scene has a sun, a sky, two lamps, an emitter, a metal box and a two-sided sheet. It has no G-buffer effects, which the test turns off in Deferred: ambient occlusion, contact shadows and screen-space reflections. A second test gives both pipelines the same made-up probes, to compare the bounced light. In both tests the two pictures differ only by rounding, at most 14 of 255 steps in one channel at the edges of objects. On a card with ray queries the test also draws Forward with them on, and expects the same picture and no traced or denoised light.

## Kinds without a forward version

Four drawers light what they draw: the one of static and skeletal meshes, the one of procedural foliage (see [Foliage](#foliage)), the one of mesh impostors (see [Impostors](#impostors)) and the one of loose ground (snow, mud and sand) near by. The cover that loose ground puts on everything open to the sky is a [surface change](#surface-changes). Virtual geometry, mesh instance sets, stored plants that are drawn as geometry or as points, voxels, wet ground, and what is seen through portals still draw into a G-buffer. A Forward frame therefore has a G-buffer part before the Forward phase. It runs only while one of these kinds has something to draw. A level without them has no G-buffer pass, and the G-buffer's textures do not exist.

What takes the G-buffer's way depends on what the kind's pass writes (`helio_frame_api::surface_route`):

- **A kind that writes depth draws objects of its own.** Only those objects go through the G-buffer. The node `forward_resolve` then lights them with the same light as the mesh drawer, and the meshes are drawn after it over the same depth.
- **A kind that writes the G-buffer but no depth changes objects that others drew.** Wet ground does this. While such a kind is there, every opaque object goes through the G-buffer, meshes included. The Forward mesh drawer leaves the frame and the G-buffer's own mesh drawer takes its place. A kind avoids this by handing its change to the surfaces' own shaders (see [Surface changes](#surface-changes)).

Three things in the code decide this, and a plugin only has to know the first:

- **`RenderPass::draws_nothing`** answers whether the pass has nothing to draw in this frame, for example because the scene has no voxel terrain. The graph asks it only in a Forward frame. A pass without an answer counts as drawing, so a level always pays for it.
- **`NodeDescriptor::stands_in_for`** marks a Forward node with the G-buffer node that it draws instead of. A plugin gives its kind a forward version this way.
- **`FrameNode::over_the_gbuffer`** marks a node that only works on what is in the G-buffer, such as the pass that clears it.

World Settings lists these kinds under the pipeline's name (`pipelines::through_gbuffer_of`). It reads the graph and not the level, so it lists them whether or not the level uses them. The log names each one when it first draws. A render graph that was saved without the G-buffer part does not draw these kinds at all, and World Settings lists them as left out (`pipelines::left_out_of`).

Two tests cover this. `like_deferred_gpu` draws an object of a kind without a forward version among meshes, both ways, and compares each picture with Deferred. `forward_route` loads a level with every plugin installed and expects no G-buffer pass, also with a decal and with grass.

## Surface changes

Some kinds draw no object of their own. They change what another object shows: a decal paints it, and snow covers it. In Deferred they write over the G-buffer. A Forward drawer keeps no surface to write over, so the change has to happen inside its shader, after the surface is worked out and before it is lit.

`helio_frame_api::surface_change` is how a plugin does that. It registers a `SurfaceChange`: a WGSL function from a surface to a surface, and the storage buffers it reads. The lights' shared function `forward_light` runs every registered change first. A plugin that draws in the Forward phase therefore adds nothing itself, and a decal looks the same on every kind of object.

The plugin also places a node before the Forward phase. It fills the buffers and publishes them as `SURFACE_CHANGES`, and is marked with `stands_in_for` as the forward version of the kind's G-buffer node. That G-buffer node still runs when other objects go through the G-buffer, so their surfaces are changed too.

Decals work this way. The pass `DecalBin` sorts them and finds the decals that may reach each tile of 32 by 32 pixels. A surface's shader tests only the decals of its tile and paints them with the same code as the G-buffer's pass (`decal_paint.wgsl`). The pass has no depth to go by, so a tile also lists decals in front of or behind what it shows, and each costs its pixels one box test. The pass `DecalFeedback` reports to texture streaming which decal textures the frame reads.

A change needs a graphics card that reads textures by handle and offers 20 storage buffers to a fragment shader. On a card without them, decals go through the G-buffer as described above. An object can refuse decals in both pipelines.

The test `like_deferred_gpu` in the decal plugin draws one scene with five decals through both pipelines and compares the pictures.

## Foliage

Grass and other procedural plants have a forward version, the pass `FoliageForward`. It shares its placement, its culling and its shapes with the G-buffer's pass (`foliage_draw.wgsl`), so a blade stands at the same place in both pipelines. Only the end of the shader differs: it hands the blade's surface to `forward_light` and writes the colour.

The pass has no depth prepass. The depth test keeps the nearest blade, but a blade that was drawn before the one in front of it was lit for nothing. Graphics chips that shade a screen in tiles, such as Apple's, remove hidden blades before they shade them. Other cards pay for them.

The foliage that is seen through a portal still goes through the G-buffer.

The test `like_deferred_gpu` in the foliage pass's crate draws a meadow of smooth and blocky grass through both pipelines and compares the pictures.

## Impostors

An impostor is a flat stand-in for a distant tree or mesh (see [Impostor rendering](/docs/engine-dev/geometry/impostor-rendering)). The pass `ImpostorForward` draws impostors in the Forward phase, for meshes and for plants stored in a foliage file. It uses the same shapes and the same search through the baked views as the G-buffer's pass (`impostor_draw.wgsl`), then hands the surface to `forward_light`.

Four things work only in the pass of the G-buffer:

- The faster search paths `march_path = compute` and `near_hull`. They change what a frame costs and not what it shows.
- The debug views that paint over the impostors.
- The second look at hidden plants (`stored_cull_occlusion` and `stored_occlusion`). It reads the depth of the meshes, which Forward draws later. Stored plants are therefore culled by the view alone, and more hidden plants are drawn than in Deferred.
- Traced sun shadows. Impostors cast into the shadow maps instead.

The test `like_deferred_gpu` in the impostor pass's crate draws two trees through both pipelines and compares the pictures. The search picks its view at random for each frame, so the test compares the same frame of both.

## Virtual geometry

Virtual geometry keeps its G-buffer in Forward. It first writes down which triangle each pixel shows, and then runs the materials over the whole screen in compute. A version that also lights the pixel would bind about 28 buffers in one shader, and Metal allows 29 with everything else included. The result is lit by `forward_resolve` with the same light as the other objects, so the picture does not differ. A level with virtual geometry pays for the G-buffer.

## What Forward lacks

- Bounced light comes only from the light probes (see [Bounced light](/docs/engine-dev/rendering/bounced-light)). Deferred can also trace it from every pixel, which shows finer detail. On a card without ray queries nothing updates the probes for meshes, so a surface takes the light of the open sky, even indoors.
- An object that glows, such as a coin, lights the ground and the walls near it only as far as the probes carry its light. In Deferred, traced light shows the glow at its feet.
- There is no ambient occlusion, contact shadow, screen-space or planar reflection, reflection capture, water transmission or baked irradiance. Highlights mirror only the sky.
- A level without an atmosphere has no sky light and no sky in highlights, as in Deferred.
- What is seen through a portal is lit at the place where it is drawn, not where it stands.
- Buffer view modes that need a G-buffer show nothing in a level without one (inferred).

## Wasted work in Forward

| Waste | Fix |
|---|---|
| Portal and visibility culling runs in levels that have nothing for it, and texture feedback draws the geometry a second time. | Skip them when nothing consumes the result. |
| Every covered fragment runs full lighting, with no depth prepass or front-to-back order. | Add a depth prepass or sort segments, and keep `discard` to cut-out pipelines. |

## Resolution and occlusion

The render scale follows the TSR preset whenever TSR quality is set, without checking that the graph has a TSR pass. With upscaling on, `DeferredFxaa` and `Sprites2D` therefore render small and are stretched with no temporal reconstruction. With upscaling off, every pipeline renders at the project's `render_scale`, which defaults to 0.75. Set it to 1.0 before comparing sharpness.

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

No render regression case uses Forward. The comparison test above is the only automatic check of its picture.

## Checking by hand

1. Switch between Deferred, Forward, DeferredFxaa and None ten times. Every switch must arrive, with no stuck "Building" screen. Switching twice quickly must leave the last choice.
2. With split viewports, all must change together.
3. Break the current project graph and save: the error must appear in the viewport and in Problems, and fixing it must recover.
4. Compare Forward with Deferred from the same camera: meshes and materials, shadows, faces away from lights, missing object kinds, cut-outs, sky, fog and many local lights.
5. Note the pass list in Forward, including any `lights_direct`, denoise, shadow and cull passes and their times.

Do not use a very large forest level for these checks on a machine where it is known to reset the GPU.

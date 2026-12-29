---
title: "Impostor shadows"
description: "How impostors cast sun shadows through shadow maps and ray tracing, how redraws are budgeted, and the limits."
order: 52
lastUpdated: "2026-12-29"
---

Trees that are drawn as stand-ins still need shadows, and drawing their triangles into the sun's shadow maps was the largest source of frame spikes in a forest. Impostors can cast shadows in two ways. Both are on by default. For the plants of a foliage volume, see [Foliage lighting](/docs/engine-dev/geometry/foliage-lighting).

The two ways answer the same question from opposite ends:

- **Shadow map casters** start at the sun. The sun looks at the forest and stores the depth of what it sees. A tree far from the camera is put into that view as its impostor instead of its triangles.
- **Traced sun shadows** start at the ground. A pixel of the forest floor looks towards the sun and asks each tree on the way whether its pictures show something at that place.

The first one needs a texture that has to be drawn again when something moves, and its sharpness is limited by the size of that texture. The second one costs time for each pixel but is as sharp as the pictures. By default the near part of the view uses maps and the farther part is traced. When all sun shadows are computed with rays (`shadows.sun_mode`), surfaces need neither, and the maps serve fog and other readers that ask for them. See [Shadows](/docs/engine-dev/rendering/shadows) for that choice.

## Shadow map casters

With `impostors.cast_shadows` (on), a distant mesh casts into the sun's shadow maps as its atlas, marched along the light's ray, instead of as triangles. The seam that offers these casters is `helio_mesh_api::ShadowProxies`. A proxy is used only where all of these hold:

- the shadow face is an orthographic sun face,
- the receivers cannot be triangles of the same instance (so a tree never shadows itself wrongly), and
- a texel of the face is no finer than a texel of the atlas.

On the forest test level this cut the 95th-percentile walking frame from 51.7 to 24 ms. `shadow_early_depth` (off) adds an early depth test to these casters.

Limits of proxy casters:

- Near cascades take no proxies. Meshes that [virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime#shadows) draws cast from their clusters there, and other meshes from their full triangles. With full triangles a redraw took about 10 ms on the forest; it has not been measured with clusters. A second cascade takes proxies only for meshes whose switch distance lies inside it.
- Only the caster cull chooses proxies. It covers the static layer only and at most 8 faces per frame, and takes 20 bytes per static caster per face region. Faces past the eighth, and devices without a GPU draw count, draw triangles. Culled and unculled faces are compared bit for bit in the `caster_cull_gpu` test.
- A second camera with a taller view than the main one, and instances seen through a portal, can draw triangles of a mesh that casts through its atlas into a cascade they read.
- An instance whose impostor is turned off keeps its proxy shadow in cached faces until they redraw, unless its edit moves the static caster generation (not checked).
- No GPU test compares proxy depth with triangle depth on a synthetic scene.
- Without `MULTI_DRAW_INDIRECT_COUNT`, and so without the caster cull, the forest level lost the device on an RTX 4090 while loading. The cause was not established; a frame longer than the driver's watchdog is the likely one.

## Redrawing shadow faces

Shadow faces are cached, and redrawing them in one frame causes spikes.

**Material table changes.** When the material table is rebound, cached faces are not invalidated at once. A face behind the table is redrawn after 30 quiet frames once it is at least 240 frames old, or unconditionally when it is 600 frames behind. There is no exact test of whether a face sampled a level that changed, so a face can hold an older cut-out level for up to about 10 seconds at 60 fps.

**Spread redraws.** The setting "Shadow Redraw Triangles per Frame (M)" (default 150, 0 turns spreading off) spreads a static redraw over frames. The new depth is drawn into a back tile and swapped in when complete. The distant cascade's position snaps along the light in steps of 500 m. On the forest the worst walking frame fell from 178 to 41 ms, while the 95th percentile rose from about 24 to 31 ms. Accepted costs:

- A distant cascade's new depth appears about 14 slices and 2 to 4 frames of readback later.
- A redraw holds a back depth texture (4 bytes per texel), 147 KB of frozen matrices and a one-region caster cull.
- Movable objects are redrawn into a held face every frame of a redraw.
- Devices without a GPU draw count do not spread.
- Camera turns faster than the old face covers (an estimated 0.25 degrees per frame sustained over a redraw) leave receivers to the next coarser cascade. After a cut or teleport, distant cascades refresh over up to about 40 frames, and receivers are lit where the coarsest is stale too. Helio has no camera-cut signal that could redraw in place.
- The coarser-cascade fallback exists only in the surface lookup (`shadow_filter.wgsl`), not in the fog or lens flare lookups.
- The triangle budget bounds triangles only; alpha-tested fill, proxy marching and the final swap are not metered.
- A cascade or light that the GPU finds has moved is redrawn without being charged to the budget, because the CPU learns of it two frames later. Several faces can therefore redraw in one frame.

## Traced sun shadows

With `impostors.traced_shadows` (on), the sun's shadow from impostor casters is traced per pixel against each tree's own atlas. Crowns then shadow crowns and ground without depending on shadow map resolution. Changing the setting rebuilds the render graph (applying it live never traced, because the history passes stood after the tracer).

The casters are sorted into a grid built across the sun:

- 512 by 512 cells of `traced_cell_metres` (8 m by default, which reaches 1792 m from the eye). 16 m cells reach 3584 m, but the picture was measurably worse beyond 1.8 km.
- Casters are static instances with a ready atlas, in the root space, in atlas slots below 128, with a radius of at most 64 m.
- Other plugins add casters through `TracedCasterSource`; a placed caster is 64 bytes and has `instance = TRACED_PLACED`.
- The grid's key includes the static order word, the move count and the world origin. Leaving out the origin caused shadows to vanish after a camera jump.
- Bounds are `TRACED_MAX_REFS` = 512 and `TRACED_PIXEL_STEPS` = 328 steps per pixel. The counters `traced_lookups_cut` and `traced_pixel_steps_most` show when they are reached.
- The receiver skips 5 cm plus a quarter pixel plus a texel of depth, which prevents a stand-in from shadowing itself.

The sun is row 0 of `DIRECTIONAL_LIGHTS`. Related settings:

| Key | Default | Meaning |
|---|---|---|
| `traced_shadow_first_cascade` | 2 | Cascade from which tracing replaces the maps |
| `traced_cell_metres` | 8 | Grid cell size (4 to 32) |
| `traced_shadow_block` | 1 | 2 traces one ray per 2 by 2 block |
| `traced_coverage_once` | off | A ray that starts inside a crown takes the coverage of that crown once, instead of at every layer of its depth. More sun reaches the crown's own leaves, and the shade inside it has less depth. The ground and neighbouring trees take a crown once either way |
| `traced_shadows_in_reflections` | off | Trace shadows in reflections too |

Debug views 72 to 75 belong to the tracer and exist only when the setting is on. The tracer's targets are frame resources declared per view graph. **Any new pass that samples the directional shadow maps must declare `SUN_SHADOW_MAPS` demand**, and a texture that is read by something that is not a view must be asked for by its reader, or the map is not drawn.

The project shadow setting `shadows.sun_mode` chooses whether the sun on surfaces is computed by rays (the default) or by maps.

### Limits of traced shadows

- Volumetric fog and other shadow-map readers do not see the traced trees. Ray fog reads a coarse sun map instead, enabled with `fog_shadows` (off by default) with `fog_shadow_resolution` 512 and `fog_shadow_reach` 512 m. Its contract is `coarse_sun.rs` in `helio-light-api`, and only ray fog reads it.
- There is no traced shadow past the end of the cascades.
- Casters over 64 m or past slot 128 stay in the maps.
- Sun faces past the 8 cull regions would still draw the trees, giving a double shadow.
- The reference list is capped at 8 million entries, and the drops are counted.
- In one measurement, foliage under traced shadows was far darker than under any shadow-map result. The record marks this as blocking use, and no later measurement confirming a fix is recorded.

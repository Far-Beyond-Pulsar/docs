---
title: "Ray fog"
description: "A fog that is seen only where light crosses it, used for shafts under foliage and light beams, with its components, settings and limits."
order: 52
lastUpdated: "2026-12-31"
---

Stand in a forest on a sunny morning. Between the leaves the sun comes through in bright beams, and between the beams the air is clear. Ordinary fog cannot give you that picture cheaply: if it is dense enough for bright beams, it also covers the whole forest in grey.

**Ray fog** is a medium that is only seen where light crosses it. It adds scattered light and nothing else: it does not dim or tint what is behind it and adds no ambient or sky glow. It therefore cannot wash out a picture or impair vision. It is used for sun shafts under a tree canopy and for visible beams from point and spot lights inside a volume.

It is deliberately not physically consistent, since a medium that scatters also absorbs in reality. The ordinary volumetric fog is the physical one, and both can be on together.

Ray fog is **off by default**. It has been verified on a small probe scene only; it has not been looked at or timed in a forest level.

## Which fog to use

| You want | Use |
|---|---|
| Mist that hides what is far away, smoke, a foggy valley | Volumetric fog |
| Beams of sun through leaves or a window, a visible cone under a street lamp, in otherwise clear air | Ray fog |
| Both, such as a misty forest with beams | Both together |

To see it, turn on **Ray Fog** in the project settings (`ray_fog.enabled`), add a **RayFogComponent** to an object and look towards the sun through something with gaps in it. The graphics card has to know which points in the air the sun reaches, so an object without a shadow gives no beams.

## Components

Ray fog belongs to the fog plugin (`pulsar.fog`) as a second feature, `helio.ray_fog`. Core and editor know nothing about it. Both components are in the level editor's environment entries.

`RayFogComponent` is the global fog: density (scattering per metre), intensity, anisotropy (a forward lobe makes shafts), maximum distance, height falloff and height, steps, tint and `max_brightness` (the soft cap).

`RayFogVolumeComponent` is a local volume: box or ellipsoid, sized and rotated by its owner, with the lights that take part (sun only, local lights only or all), a quality bias (0.5 to 2, multiplying its steps), a maximum distance from the camera (0, the default, is as far as the project setting) and a **uniform** or **wispy** mode. Wispy mode shapes the density with a tiling noise texture made once at startup, warped and drifting. Its controls are speed, contrast, warp, detail, drift and how far it follows the level's wind (see [Wind and gusts](/docs/engine-dev/rendering/wind); in a level without a wind only the authored drift applies). Overlapping volumes add, up to the cap.

## How it works

The idea is to walk along the line of sight and ask at each step whether light reaches that place. Take one pixel that shows a tree trunk 40 m away. The shader stops at 16 places between the camera and the trunk. At each place it checks whether the sun is visible from there. If 5 of the 16 places are in the sun, the pixel gets the light of those 5. A neighbouring pixel may have 9 places in the sun and is brighter, and the edge between the two is the edge of a beam. This walk is called a **march**.

In full, the march integrates for each pixel, from the camera to the first surface or the maximum distance, the density times the sum over lights of intensity, visibility, phase function and falloff. (The **phase function** says how much light turns towards the eye at a given angle.) There is no transmittance term, so the fog never darkens what is behind it. The graph node `ray_fog` runs after the froxel fog:

1. A noise pass, once.
2. A resolve pass that picks the view's volumes.
3. A march at a quarter of the resolution (by default), with jittered steps.
4. A temporal pass at the same resolution. History is dropped unless the camera and world origin are unchanged.
5. The result joins the frame's media as a layer (`media::join_layer`), and Helio's media composite places it at its depth among fog, smoke and clouds.

With the setting off, the graph has no ray fog pass and the picture is bit-identical.

A screen-space march was chosen over the froxel grid because shafts from leaf gaps are far smaller than a froxel, and it needs no large grid memory. A radial blur from the sun's screen position was rejected because it knows no depth or volumes and cannot do local lights.

### Brightness cap

Nothing adds a floor to the picture, and a soft knee limits the scattered light: `cap × (1 − exp(−S / cap))`. The sun and local lights have separate caps, because a sun's intensity is in lux and a lamp's in candela. The sun's cap is `shaft_cap × E_sun / π`; a local light's uses its intensity over the mean squared distance along the lit part of the ray. Results that are not finite are dropped and counted.

## Sun visibility

Shafts need to know, at points in mid-air, whether the canopy blocks the sun. This is the main limitation.

- **On devices with ray queries** (`sun_visibility = auto`), the march traces the ray-traced scene, including alpha-tested cut-outs (at most 16 alpha tests and 1024 candidates a ray). **Stored foliage is not in that scene, so it makes no shafts.**
- **`ray_fog.sun_maps`** (off by default) also compares lit samples against the sun's shadow maps, which do hold stored plants. This is how stored forests get shafts on ray-query devices. It costs the shadow atlas memory (160 MiB budget by default) plus the stored plants' face rows, and the shadow passes may cost considerably more than the march.
- **On other devices**, or with `maps`, the march reads the sun's shadow cascades. There is no dedicated near shadow face.

With the default 4 megatexel shadow update budget, each sun cascade is 1024 texels. How far a cascade reaches, and so how large its texel is, is not fixed: the splits follow the depth range of the view, from the nearest surface on screen (at most 50 m) to 1.1 times the farthest (at most 2000 m). By arithmetic, for a 45 degree vertical field of view at 16:9 with the nearest surface 0.5 to 2 m away, a texel of the second cascade (cascade 1) is about 2 to 3 cm when the farthest surface is 100 m away, 7 to 9 cm at 600 m and 17 to 22 cm at 1800 m. Leaf gaps are 5 to 30 cm, so in a long forest view cascade 1 and the coarser ones would not resolve the smaller gaps. A 2048 tile, which halves the texel, needs `update_megatexels` of at least 12. The values for a given view are read from the statistics `ray_fog.sun_texel_mm_0` to `_3` (and `ray_fog.sun_tile_0` to `_3`) wherever the march reads the maps. Near Clade plants cast no shadow yet.

The terrain's sun occlusion and the frame's sun transmittance (clouds) dim a sun sample on every tier, as they dim the volumetric fog's shafts (`ray_fog.sun_shading`). A device that binds only eight storage buffers leaves the terrain term out where it also reads the coarse sun map, and the Problems panel says so.

### How far trees shade the shafts

Ray fog has no reach of its own for tree shadows and gets no setting for one, because each tier already has its own.

| Tier | Entity trees shade the fog | Set by |
|---|---|---|
| Ray queries | every mesh within 300 m of the eye, and farther ones while they span at least 1 degree | `ray_tracing.culling_radius`, `ray_tracing.culling_angle` |
| Shadow maps | full meshes in the two nearest cascades; how far those reach follows the view | `impostors.traced_shadow_first_cascade` |
| Shadow maps, past those cascades | only with the coarse sun map, to 512 m; off by default | `impostors.fog_shadows`, `impostors.fog_shadow_reach` |

The 300 m of the ray tier is past the fog's default distance of 120 m, so nothing is capped there. On the maps tier two cascades stay the default: farther map casters are redrawn as the camera moves, and the coarse map costs memory and a pass. Stored plants stay in every sun face.

## Settings

Project Settings, group `ray_fog`.

| Key | Default | Values |
|---|---|---|
| `enabled` | off | |
| `preset` | custom | low, medium, high, custom (sets resolution and steps) |
| `resolution` | quarter | quarter, third, half |
| `steps` | 16 | 8, 12, 16, 24, 32; a component's own count replaces it |
| `max_distance` | 120 m | 20 to 500; caps every component |
| `shaft_cap` | 0 (none) | 0 to 2; a ceiling over every component's `max_brightness` |
| `sun_visibility` | auto | auto, maps |
| `sun_maps` | off | |
| `local_lights` | on | |
| `sun_shading` | on | clouds and terrain dim the sun's shafts |
| `temporal_blend` | 0.1 | 0.03 to 0.5 |
| `flutter` | 0.1 | 0 to 0.3; a slow noise standing in for moving leaves |

## Limits

All loops are bounded by constants shared with the shader: 8 global rows, 1024 volume rows of which 64 are used a view (those the frustum touches, nearest first) and 8 a pixel, 8 lights a volume, 2 suns, 256 lights scanned, 32 steps and 64 visibility taps a pixel. What is cut is counted and reported.

Transparent surfaces do not receive ray fog in front of them.

A camera that is in a coordinate space sees only the ray fog and the lights of that space (see [Portals as coordinate spaces](/docs/engine-dev/scene-data/portals)).

## Debugging and cost

Debug views 400 to 404 show the scatter alone, the shadow provider, taps used, cap hits and volumes. Statistics are `ray_fog.pixels`, `grid_pixels`, `taps`, `taps_cut`, `cap_hits`, `rays_cut`, `volumes`, `volumes_dropped`, `volume_rows_full`, `provider_maps`, `provider_rays`, `nonfinite` and, where the maps are read, `sun_texel_mm_0` to `_3` and `sun_tile_0` to `_3`.

Measured on the probe scene (RTX 4090):

| GPU time (ms) | 640×360 | 2560×1440 |
|---|---|---|
| Ray fog pass | 0.13 | 0.46 |
| Whole graphics queue, off | 0.57 | 2.41 |
| Whole graphics queue, on | 0.96 | 2.75 |
| On with `sun_maps` | 1.31 | 3.12 |

Regression cases are in `plugins/vendor/fog/regression/cases.toml` (off is identical, zero density, canopy shafts, a local beam, wispy smoke, volume stress and a temporal burst). The last two are not blessed yet.

A rule learned from a black-viewport fault: a pass that publishes its input as its output must declare it with `publish_alias`, or the pooled texture may be handed to a later pass.

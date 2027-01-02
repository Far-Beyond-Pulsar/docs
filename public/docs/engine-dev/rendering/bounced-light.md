---
title: "Bounced light and traced reflections"
description: "How light that bounces between surfaces is computed while the game runs, what each GI quality does, how reflections are traced, and which settings and limits apply."
order: 9
lastUpdated: "2026-12-31"
---

Light that reaches a surface straight from a lamp or the sun is **direct light**. Light that has first bounced off another surface is **bounced light**, also called indirect light or **global illumination** (GI). The plugin `pulsar.gi` computes bounced light and traced reflections while the game runs, so both follow lights and objects that move and ground that is dug. This page explains how the plugin works, how to choose its settings and where its limits are. For bounced light that is computed in advance, read [Baked lighting](/docs/engine-dev/rendering/baked-lighting).

Picture a white room with one red wall and a window. The sun shines through the window onto the red wall. The floor beside that wall gets no sunlight at all, yet in a real room it is neither black nor white: it is lit faintly, and in red, because the wall throws red light onto it. With direct light alone the floor would be black. This page follows that light from the wall to the floor and into the picture.

The plugin has no component and no editor panel. It adds passes to the [render graph](/docs/engine-dev/rendering/render-graph) and a page of project settings.

## The three parts

The honest way to find the light on the floor is to send rays from it in all directions and see how bright everything around it is. Thousands of rays per pixel would be needed, and a frame has time for less than one. GI therefore remembers light instead of computing it anew. It keeps light in two places and gathers it in a third. Each part covers what the others do badly.

| Part | What it knows about the room | What it is bad at |
|---|---|---|
| Probes | Light in the air, at points half a metre apart: near the red wall, red light comes from the left | Anything smaller than their spacing |
| Radiance cache | Light on surfaces: this piece of the wall receives strong sun | It knows only places that a ray has met |
| Pixels' gather | What this very pixel of the floor sees | It is noisy, because one pixel sends few rays |

The last one ends in the **denoiser**, a step that averages noisy values over time and over neighbouring pixels until they are smooth.

### The probes

A **probe** is a point in the air that stores the light arriving from all directions and how far away the surroundings are. The probes stand in six cubic grids around the camera, each with 24 probes along a side and twice the spacing of the grid inside it. With the default spacing of 0.5 m, the grids reach from 6 m to 192 m from the camera.

At 60 frames per second, each frame is the turn of up to 2,720 probes, and a probe that updates sends 64 rays. A faster frame takes a smaller share of the turns, so light settles in the same time at every frame rate. The probes that have just come into the grids go first and do not count towards that share.

Most probes hang in open air or lie in the ground, where no surface reads them. Such a probe falls asleep and updates in only one of its next four turns. It still updates now and then, because fog and particles may read it and something may be built beside it. It wakes as soon as an update finds a surface near.

A probe inside a wall or the ground is left out when light is read. When a pixel reads the probes around it, it compares its distance to each probe with the distances that the probe measured. A probe behind the plane of the surface gives it nothing, however thin the wall between them is. This keeps light from leaking through walls.

Fog, smoke, particles and glass read the probes too, so bounced light also shows on them. They also take the light of glowing objects from the probes. A probe stores that light apart from the rest, because a surface that already gets it from a light sample must not count it twice.

### The radiance cache

A ray that meets a surface has to know how much light that surface receives. The **radiance cache** stores this. It divides the surfaces that rays meet into **cells** and keeps the light that arrives at each. Near the camera the cells are small, and they grow with the distance. Because a cell takes light from other cells, light can bounce many times without longer rays.

A cell exists only where a ray that matters to the picture has met a surface. Where a cell's own ray meets a place without a cell, the probes give the light there. The cache spends its rays by need: new cells first, then cells whose light has changed, then the rest in turn. A scene at rest costs little. When the cache is more than half full, the cells that were read least recently make room.

### The pixels' gather

The probes cannot show detail that is finer than their spacing, such as the darkness under a table. At the qualities called **Pixels' rays**, the visible surfaces send rays of their own. The gather works in four steps:

1. One pixel of each block sends a ray. Where a small bright place gives much of the light, such as a patch of sun on a wall, later rays are aimed at it more often.
2. The cache gives the bounced light where the ray ends. A light sample with a **shadow ray**, which only checks whether something stands in the way of that light, gives the direct light there. The hit throws that light back as its own material does, so a polished table does not light the walls around it evenly.
3. The renderer's denoiser averages the result over up to 32 frames and over neighbouring pixels. It stops at the edges of surfaces and at the edges of the light itself, such as the shadow a pillar leaves in the light of a bright wall.
4. A search in the depth buffer adds the shading of creases that are smaller than a block.

A pixel that has just come into view has few samples, so it leans on the probes until it has enough.

### Rays from the lamps

The glass of a lantern, or the piece of ceiling right above a lamp, is small and very bright. A ray sent from the floor meets such a place only a few times in thousands. The rare ray that does would make its pixel, or its cell of the cache, far too bright, while the places around it would miss that light. In a room lit by lanterns this showed as soft pools of light that came and went.

The plugin therefore also sends rays the other way. Each frame, 128 rays leave from the lamps for the cache, and another 128 leave for the gather. Each pixel or cell that is being lit compares four of the places they met. It picks one by the light that the place would bring and checks the way there with a shadow ray. A place on a thin sheet, such as a curtain or a fence, lights only what is on the same side as the lamp, unless the material lets light through. Both kinds of ray count by how likely each was to find the place, so no light is counted twice or lost.

## When it runs

GI follows rays through the scene and looks at what they meet. It does not know any kind of object. It writes its rays into a buffer called a **ray stream**, and each kind of object that can be hit answers with its own **tracer**.

| Kind | How its tracer works | What it needs |
|---|---|---|
| Meshes | **Ray queries**, the hardware of the graphics card that follows rays through triangles | A card with ray queries, and **Hardware Ray Queries** on, which is the default |
| Voxel terrain | A walk through its own chunks in a compute shader | Nothing more than the terrain itself |

If no tracer runs, GI adds no passes and surfaces keep the ambient light of the sky. A scene of meshes on a card without ray queries therefore has no bounced light from this plugin. A voxel world still has it there, but its rays do not meet the meshes.

The [Forward pipeline](/docs/engine-dev/rendering/forward-pipeline) takes bounced light from the probes at each surface it draws. It never traces it from the pixels.

## Choose a quality

**GI Quality** decides what a pixel reads. It is in **Project Settings > Global Illumination**, and its key is `quality` in the group `gi`.

| Choice | Value | Rays from the pixels | Use it for |
|---|---|---|---|
| Probes only | `probes` | none | The lowest cost. There is no detail finer than the probes' spacing |
| Pixels' rays, 1 in 16 | `pixels_16` | one for each block of 4 by 4 | The default |
| Pixels' rays, 1 in 4 | `pixels_4` | one for each block of 2 by 2 | Finer detail at about four times the rays |
| Pixels' rays, every pixel | `pixels_1` | one for each pixel | Comparisons and still pictures |

These counts are in pixels of the [render resolution](/docs/engine-dev/rendering/upscaling), not of the finished picture. Secondary views, such as the mirrored view that water uses, always read the probes.

## Traced reflections

A reflection ray leaves a surface in the direction in which it mirrors. The plugin finds the light of what the ray meets in one of two ways:

- If the last frame showed that place, the ray takes its colour from there. The reflection is then as sharp as the screen, and it is also cheaper.
- Otherwise the radiance cache lights the place. This is why objects behind the camera show in a mirror.

The denoiser then smooths the result. A surface rougher than **Reflection Roughness Limit** sends no ray and takes the probes' light along its reflection. The change is gradual and starts at three quarters of the limit. Reflections are traced only in the main view and only by the deferred pipeline.

By default a ray ends at the first surface it meets, so a mirror seen in a mirror shows the light of the probes, unless the last frame showed that mirror. **Reflection Bounces** lets the ray go on for up to three more surfaces, and each step costs up to one more ray per traced pixel.

Where traced and screen-space reflections are both on, the traced ones are drawn over the screen-space ones. On a card without ray queries the order is the other way round. There the reflection rays do not meet meshes, so a ray that finds nothing may have passed through one. The screen-space reflection then shows wherever it found something, and the traced reflection fills the rest, with the sky where its ray found nothing.

If screen-space reflections and planar reflections are both on, no place is left for traced reflections. They then turn off, and the log says so.

## Settings

All settings are on the page **Global Illumination** in the project settings, in the group `gi`. A change takes effect without a restart.

| Setting | Key | Default | Meaning |
|---|---|---|---|
| Global Illumination | `enabled` | on | Off, nothing is traced and surfaces take the ambient light alone |
| GI Probe Spacing | `probe_spacing` | 0, which means 0.5 m | Distance between the finest probes. Use 1 m for open ground, where reach matters more than detail |
| Radiance Cache Size | `radiance_cache_slots` | 0, which means 18 | Slots as a power of two, from 12 to 24. The default of 262,144 slots takes about 40 MiB. A graphics device that cannot bind buffers of the size gets fewer slots, with a warning in the log |
| Radiance Cache Rays | `radiance_cache_rays` | 0, which means 32,768 | The most rays that light cells in a frame at 60 frames per second. A faster frame has a smaller share. More rays settle a moving view sooner |
| Radiance Cache Cell Angle | `radiance_cache_cell_angle` | 0, which means 40 at the default cache size | Size of a cell as seen from the camera, in thousandths of its distance. At 0, a cache with more slots has smaller cells |
| GI Quality | `quality` | `pixels_16` | See [Choose a quality](#choose-a-quality) |
| Pixel Hit Light Samples | `pixel_hit_samples` | 4 | Lights compared at the end of a pixel's ray before one of them gets the shadow ray |
| Traced Reflections | `reflections` | `half` | `off`, `half` (one ray for each block of 2 by 2) or `full` |
| Reflection Roughness Limit | `reflection_max_roughness` | 0.5 | The roughest surface that sends a reflection ray |
| Reflection Bounces | `reflection_bounces` | 0 | Further surfaces that a reflection ray follows, up to 3 |
| Reflect On-Screen Surfaces | `reflection_screen_hits` | on | Take what the last frame showed from that frame |

## What it costs

The cost of GI follows what is on screen and what changes, not how many objects or lights the scene has.

- **The probes** send at most 174,080 rays in a frame at 60 frames per second. A faster frame sends its share of them, and probes that no surface reads send a quarter. Their memory is about 26 MB.
- **The cache** costs up to its ray limit while the view moves, and much less when the scene is at rest.
- **The gather and the reflections** follow the render resolution and their quality.
- **The rays from the lamps** are 256 per frame at most, however many lamps there are. Each cell and pixel that uses one adds a shadow ray.

What one ray costs depends on the tracers, so dense foliage or a wide voxel view makes every part dearer.

## See what it does

Three debug views show one part each.

| View | What it shows |
|---|---|
| 36 | Each pixel in the colour of its nearest probe |
| 37, **GI Near Field** | The shading of creases |
| 39 | The cell of the cache at each surface, dark purple where a cell has no light yet |

The renderer's statistics count the work. `gi.probes.asleep` counts the probes that slept through their turn. `rays.gi` counts the rays of the probes and the cache, with those that leave from the lamps for the cache. `radiance_cache.cells`, `.new`, `.lit` and `.evicted` follow the cache. If `.evicted` stays high while the camera stands still, the cache is too small for the scene.

## Where the code is

The plugin is in `plugins/vendor/gi`.

| Crate | Folder | Contents |
|---|---|---|
| `helio-gi-api` | `api/` | What other plugins read |
| `helio-pass-gi` | `feature/` | The probes, the cache, the gather, the reflections and the settings |
| `gi_plugin` | `.` | The registration of the plugin |

The plugin's [`feature/README.md`](https://github.com/Far-Beyond-Pulsar/Plugin_GI/blob/main/feature/README.md) explains each pass and where its constants come from. Read it before you change the code.

## Known limits

- Meshes need a graphics card with ray queries. Without them, a scene of meshes keeps the sky's ambient light.
- A change of light takes some frames to spread, because the probes, the cache and the denoiser all average over time.
- Light that goes from the glass of one lamp to the glass of another is still found by chance, so it is noisier than the rest.
- A small object that blocks less than about a seventh of the light at a place is not recognised as a change. Its effect then appears over about 32 frames.
- If every object is removed from a scene, the probes keep the light they had.
- Bounced light ends at the outermost probe grid, 192 m from the camera at the default spacing, for the parts that only the probes light, such as fog.
- Reflections follow at most three further surfaces.

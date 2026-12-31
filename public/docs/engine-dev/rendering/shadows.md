---
title: "Shadows"
description: "How lights cast shadows with traced rays or with shadow maps, when each is used, which light properties and project settings apply, and what the limits are."
order: 10
lastUpdated: "2026-12-31"
---

A shadow is the answer to one question: what stands between a surface and a light? Pulsar answers it in two ways. With **traced shadows**, a ray goes from the surface towards the light and reports what it meets. With **shadow maps**, the scene is drawn from the light's side and the surface is compared with the stored depth. This page explains which way is used when, how to set up a light and how the shadow maps stay within their budget. The code is in the plugin `pulsar.lights`.

Pages of their own cover [impostor shadows](/docs/engine-dev/geometry/impostor-shadows), [shadows of stored plants](/docs/engine-dev/geometry/foliage-lighting) and [shadows drawn from virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime#shadows).

Four words come back on this page:

- A **ray query** is a request to the graphics card to follow a ray and say what it hits. Cards of recent years do this in hardware, older ones cannot.
- A **tracer** is the part of a plugin that answers rays for one kind of object, such as meshes or voxel ground.
- The **denoiser** averages noisy values over time and over neighbouring pixels until they are smooth.
- A **cascade** is one of four shadow maps of the sun. Each covers a farther part of the view than the one before, so near shadows are fine and far ones coarse.

## Which way is used

By default the deferred pipeline shadows lamps with shadow maps, because **Direct Lighting Method** is **Analytic**, and traces the sun on a graphics card with ray queries. With the method set to **Resampled**, such a card traces all shadows in the main view, draws no shadow map, and none takes memory. The maps are drawn when at least one of these is true:

- The card has no ray queries, or **Hardware Ray Queries** is off.
- **Sun Shadow** is set to **Shadow maps**.
- **Direct Lighting Method** is **Analytic**, or the direct light pass is off.
- The pipeline is Forward.
- **Planar Reflections** is on in the project. Its mirrored views have no traced lighting of their own, so they read the maps.
- A feature asks for the maps. For example, ray fog does so with its setting `sun_maps`.

Transparent surfaces and volumetric fog follow the same choice. They trace rays where no map is drawn and read the maps where there are some.

Voxel terrain never draws into shadow maps. It is traced on every card, because its tracer is an ordinary compute shader.

## Traced shadows

### The sun

Each directional light sends one ray per pixel to a random point on its disk. The denoiser averages the answers, and it blurs more where the object that casts the shadow is far away. A shadow is therefore sharp where an object touches the ground and soft at the far end of a tall tower. No bias is needed.

**Infinite Light Budget** says how many directional lights get such a ray, 4 by default, the brightest first. The others are treated like lamps.

### What a ray meets

A ray does not always meet exactly what is drawn. [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime#shadows) is traced as a simplified copy of the mesh, and a character as the level of detail that it shows. The plants of a stored forest are traced as crossed cards within 1000 m, the setting `ray_tracing.plant_radius` ([Foliage lighting](/docs/engine-dev/geometry/foliage-lighting)).

### Lamps and glowing meshes

This section is about **Direct Lighting Method** set to **Resampled**. With **Analytic**, the default, every lamp in reach is computed and shadowed with maps, and a glowing mesh is not a light: it lights its surroundings only through [bounced light](/docs/engine-dev/rendering/bounced-light).

A scene can have thousands of lamps, so a pixel cannot send a ray to each. It picks instead:

1. The pixel draws 8 candidates from a tree over all lights. Bright and near lights are drawn more often.
2. It keeps one of them, chosen by how much light it would bring to this surface.
3. It compares that light with the choice of the last frame and with those of neighbouring pixels.
4. Rays check whether the chosen lights are visible, and the denoiser averages the result.

The cost follows the number of pixels, not the number of lights. A mesh with a glowing material is a light as well and casts shadows in the same way. Skinned meshes, cut-out materials and glass are exceptions: they glow, but they are not sampled as lights.

### Voxel terrain and the sun

A ray that crosses a whole valley of voxels is slow. The terrain therefore keeps the sun's view of itself in small square **pages**, drawn only where something asks for them. Long rays read the pages after their first metres. A page stays until the ground under it changes or the sun has turned by about a tenth of a degree. Fog and the hits of bounced light read the same pages.

Only the terrain draws into these pages. Meshes do not.

## Shadow maps

The maps of all lights share one large texture, the **atlas**. A light needs one or more square tiles in it, called **faces**:

| Light | Faces |
|---|---|
| Spot | 1 |
| Directional | 4, called **cascades**, each covering a farther part of the view |
| Point or area | Up to 6, only those towards something in view |

The four cascades follow the depth of what is on screen, so a room gets much finer sun shadows than a landscape.

At most 256 lights have maps at once. Lights are ranked by how much of the screen they reach and by their `shadow_priority`. The size of a tile follows the size of the light's reach on screen, between 128 and 2048 texels. A light that finds no room gets no map.

A mesh is drawn into a face from the clusters of its [virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime#shadows), as an [impostor](/docs/engine-dev/geometry/impostor-shadows) or as its ordinary triangles.

### Static and moving objects

Each face has two layers. Objects that do not move are drawn once into the first layer and kept. Moving objects are drawn into the second. A scene at rest therefore redraws nothing. Three kinds of change cause a redraw:

- **An object moves.** Only the parts of the second layer that it touched are drawn again.
- **The number of moving objects changes.** The second layer of every face is drawn again.
- **An object at rest is added, removed or changes its shape.** The first layer of every face is drawn again.

If a first layer has very many triangles, its redraw is spread over several frames. The old shadow stays until the new one is complete, and moving objects are still drawn in each frame. A card that cannot take the number of draws from its own memory redraws the layer in one go.

## The properties of a light

These properties of the light component decide its shadow. The first column is the name in the category **Shadows**, unless the table names another category.

| Property | Default | Meaning |
|---|---|---|
| `cast_shadows` | on | Off, nothing blocks the light, whether traced or mapped |
| `cast_static_shadows`, `cast_dynamic_shadows` | on | With maps, whether objects at rest and moving objects cast. With rays they matter only together: if both are off, the light casts no shadow |
| `source_radius` (**Attenuation**) | 0 | The size of the light, which makes its shadow soft. It is a radius in metres for a lamp, and an angle in degrees for a directional light. For the latter, 0 means the real sun's 0.27 degrees |
| `shadow_softness` | 1 | Scales the size of a directional light. 0 gives a hard edge. Other lights ignore it |
| `cast_volumetric_shadow` | on | Whether the shadow shows in fog |
| `volumetric_shadow_intensity` (**Volumetrics**) | 1 | How dark the shadow is in fog. At 0 the light passes through as if nothing stood in its way |
| `cast_contact_shadows` | off | A short search in the depth buffer, 0.5 m long, for contacts that a map is too coarse for. With **Direct Lighting Method** set to **Analytic**, it is also added to a traced sun, because no ray meets grass blades. Surfaces that let light through, such as leaves and blades, do not take it from a traced sun: they would shadow themselves. **Resampled** does not use it |
| `shadow_priority` | 1 | Maps only: a higher number wins a tile sooner |
| `shadow_max_resolution` | 2048 | Maps only: the largest tile |

If a directional light shows its **Emitter Disk**, the size of that disk sets the softness instead.

### Set up a torch

A torch on a dungeon wall shows how these properties work together. Start with a point light and leave `cast_shadows` on.

1. Set `source_radius` to 0.05. A flame is about 10 cm wide, so the shadow of a chair is sharp at its feet and soft on the far wall. At 0 every edge would be equally hard.
2. Keep `cast_volumetric_shadow` on if the dungeon has fog, so that a pillar cuts a dark band into the glow.
3. If the game also runs with shadow maps and the room has many torches, raise `shadow_priority` on the ones the player walks past. They then get their tiles first.

A plugin can also give light to an object without a light component. Fire and lava do this with `helio_light_api::LiveLight`, and the lights plugin shadows them as it does a lamp that you placed.

### Smoke

Simulated smoke casts a shadow of its own on the ground, on water and on other smoke, out to 256 m from the camera. Local fog volumes that are not simulated cast none.

## Project settings

Two pages in the project settings belong to shadows. The page **Direct Light** (group `direct`) controls the traced lighting.

| Setting | Key | Default | Meaning |
|---|---|---|---|
| Direct Lighting Method | `quality` | `analytic` | `analytic`, the default, computes every lamp in reach exactly and shadows it with maps, so it has no sampling noise. `resampled` is the method above, for scenes with many lights |
| Light Candidates | `candidates` | 8 | Lights drawn for each traced pixel |
| Traced Pixels | `block` | 4 | One traced pixel for each 1, 4 or 16 |
| Infinite Light Budget | `infinite_budget` | 4 | Directional lights with a ray of their own |
| Sun Traced Pixels | `sun_block` | 1 | One sun ray for each 1, 4 or 16 pixels. Higher values cost less and lose fine shadows |

The page **Shadows** (group `shadows`) controls the maps, except for its first entry.

| Setting | Key | Default | Meaning |
|---|---|---|---|
| Sun Shadow | `sun_mode` | `rays` | Trace the sun or read its cascades. On a slow card the maps cost less, are coarser and end with the last cascade |
| Shadow Quality | `quality` | `medium` | Samples of the soft edge |
| Shadow Memory (MB) | `memory_mb` | 160 | Memory of the atlas, which sets its size |
| Shadow Max Resolution | `max_resolution` | 2048 | The largest tile for any light |
| Shadow Updates per Frame | `updates_per_frame` | 32 | The most faces redrawn in a frame |
| Shadow Update Texels (M) | `update_megatexels` | 4 | The most texels redrawn in a frame, in millions. It also limits tiles: at 4, no tile is larger than 1024 |
| Shadow Redraw Triangles per Frame (M) | `redraw_megatriangles` | 150 | A face with more triangles is spread over frames |
| Shadow Distance | `max_distance` | 500 m | How far from the camera lamps have maps |

To get tiles of 2048 texels, raise `update_megatexels` to at least 12. A tile has three layers, and one frame must be able to redraw all of them.

## Add something that casts

A new kind of object should support both ways, or it casts no shadow where the other one is used.

- **For rays**, register a tracer that answers the ray streams of the class `RayClass::Occlusion`. The passes that light surfaces then see the object without knowing it.
- **For maps**, draw into the render phase `Phase::ShadowCasters` with the targets in `SHADOW_ATLAS_TARGET`. Build nothing when the atlas is absent.

A pass that reads the sun's maps has to declare `SUN_SHADOW_MAPS` as a demand. Otherwise the sun gets no maps while rays shadow it. The contracts are in the crate `helio-light-api`, in `plugins/vendor/lights/api`.

## Find a wrong shadow

The debug view **Shadow Heatmap** shows the shadow factor of each pixel: white is lit and black is in shadow. If a shadow is missing, check these in order:

1. Is `cast_shadows` on?
2. With rays: is the object far away? Meshes past 300 m are traced only while they look larger than one degree. The settings are **Ray Tracing Culling Radius** and `culling_angle`.
3. With maps: is the lamp farther away than **Shadow Distance**, or does the scene have more lights than the atlas can hold?

If a moving character has dark patches with traced shadows, the crowd is larger than **Skinned Refit Budget (triangles)**. This setting of the **Ray Tracing** page says how many triangles of posed characters the rays see in their newest pose each frame, 1,048,576 by default. The nearest characters come first, and the rest keep an earlier pose. A higher number removes the patches and costs the graphics card more.

## Known limits

- In the Forward pipeline, a device whose fragment shaders can read too few storage buffers draws opaque surfaces without shadows.
- On a card without ray queries, glowing meshes give no direct light and cast no shadows from it.
- Traced shadows need some frames to settle. A pixel that has just come into view is noisier than its surroundings.
- With shadow maps, the sun's shadow of meshes ends with the last cascade, at most 2000 m from the camera.
- With maps, a light that finds no room in the atlas shines through objects.
- With maps, moving glass casts no shadow at all, because the tint is kept with the first layer.
- A glass object tints a shadow by its surface. **Glass Shadow Thickness** also counts its thickness, for shadow maps only.

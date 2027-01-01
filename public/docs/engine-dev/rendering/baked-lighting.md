---
title: "Baked lighting"
description: "How a level's bounced light and reflections are traced in advance, how a bake is stored and shown, how to bake from code and what it cannot do."
order: 53
lastUpdated: "2026-12-30"
---

To **bake** is to compute something about a level once, before it is shown, so that a frame only reads the result. The baked lighting plugin (`pulsar.bake`) bakes the light that bounces between surfaces and what each reflection capture sees. A program that hosts the renderer can also bake which parts of a scene can see each other. This page explains how a bake is made, stored and shown, how to run one from code and where the limits are. To bake a level in the editor, read [Bake lighting](/docs/guides/game-dev/baked-lighting).

Take a room with one window. Sunlight falls on a patch of the floor, bounces to the ceiling and from there into the corners. To compute this well takes minutes. If neither the room nor the sun moves, the answer is the same in every frame, so it is enough to compute it once and store how bright each spot of the walls is. That is a bake. The price is that the stored light does not know about later changes: open a second window, and the corners stay as dark as before until you bake again.

For bounced light that is computed while the game runs, read [Bounced light and traced reflections](/docs/engine-dev/rendering/bounced-light).

## What a bake holds

A bake has up to three parts. Each can be missing.

| Part | What it holds | What reads it |
|---|---|---|
| Lightmap | The bounced light that arrives at each surface, in one large texture (an **atlas**) with a region for each surface | The frame's indirect diffuse light |
| Reflection cubes | What the level looks like from each reflection capture, as a cube map with a blurred copy for each roughness | Reflections on surfaces near the capture |
| Visibility (**PVS**, potentially visible set) | A grid over the scene that says which cells can see each other. The editor does not bake it | The occlusion culling of meshes |

### Lightmaps hold bounced light only

Lights stay dynamic. Their direct light and their shadows are computed in every frame, so nothing is counted twice. The light of the sky and of glowing surfaces is in the lightmap as well. Glowing surfaces that the frame's own light sampler already answers for are kept in a second texture, which is shown only when the sampler does not run.

### What is baked and what is not

Only what never moves takes part: meshes and lights whose **Movability** is Static or Stationary. An object that moves neither blocks light nor bounces it in a bake, because its stored shadow would stay behind when it leaves. It is lit by the frame's other indirect light, for example the GI probes.

A light's **Indirect Intensity** counts in a bake as it does in the frame: it scales the light that bounces on from the surfaces that the light shines on.

## How a bake is made

The light is traced by the renderer's own path tracer, the crate `helio-pass-reference`, which is also behind the path-traced debug view. A **path tracer** follows light from surface to surface at random and averages many paths. Using it means that a bake sees the same materials, lights, sky and fog as the frame does, and that nothing has to be translated for a separate baker.

The path tracer normally starts its paths at the camera. For a bake, the host gives it other starts (`PathStarts`): a point and a direction for each texel of the lightmap, and for each texel of a capture's cube. `BakeJob` in the crate `helio-bake` does the following with them:

1. It lays the lightmap regions out in the atlas. If the wanted number of texels a metre does not fit, it takes the largest number that does.
2. It sorts the texels into groups that are close to each other, and gives the tracer one group at a time. The camera of the bake stands in the middle of the group, because meshes far from the camera can have less detail.
3. It reads each group's light back from the graphics card without waiting for it.
4. It removes noise. Each texel is traced in two halves, and the difference between the halves says how noisy it is. A texel is blended with its neighbours only as far as that noise explains their difference, so a real shadow edge stays sharp. Now and then a single path finds a small bright patch, such as a spot of sunlight behind stained glass. Its texel would become a bright dot, although the light belongs to the whole surface. The bake finds such light, because only one of the two halves saw it, and spreads it over the surface around it.

A mirror that throws sunlight onto a wall is an extreme case, because almost no path finds it. A path that has already met a dull surface therefore treats every further surface as at least a little rough. The reflected light arrives in a wider, softer patch, which a bake can compute. What a reflection capture sees directly stays sharp.
5. It fills the texels around each region from their neighbours, so that no dark seam appears at an edge.

Texels that start inside another object are dark for no visible reason. The bake recognises them because most of their paths meet the back of a surface, and fills them from their neighbours. Where a wall runs through a ceiling, the neighbours on one side are in a room and those on the other side are in daylight. The texels between them take the light of the darker side, so that no daylight leaks into the room.

### Lightmap layouts

A lightmap needs a second set of texture coordinates (UV1) in which no two triangles overlap. This is called a **lightmap layout**. The first set often repeats a texture across a surface, so it is never used.

Most meshes have no such layout, including the built-in shapes. The bake makes one for each of them (`helio_bake::Layout`): it cuts the mesh where its surface bends, lays the pieces flat and packs them. A mesh that is stretched differently in two places gets two layouts, so that a long wall made from a cube has as many texels a metre as the floor beside it. A mesh with a good layout of its own keeps it.

The made layouts are stored in the bake file, and mesh files are not changed. When the level loads, the meshes get their layouts within a budget of 2 ms a frame.

## How a level keeps its bake

A level has at most one `BakedLightingComponent`. Its `light_asset` property names a `.bakedlight` file, relative to the project. The packager follows properties whose names end in `_asset`, so a packaged game contains the file.

The parts in the crate `bake_component` do the following:

| Part | What it does |
|---|---|
| `extract` | Reads from the world which surfaces and captures to bake, and computes a hash of everything that the bake depends on |
| `bake` | Runs a bake on a small renderer of its own, frame by frame between the frames of the editor |
| `file` | Reads and writes `.bakedlight` files |
| `loaded` | Reads the file in the background when a level names it, tells each capture its cube, and gives the meshes their layouts |
| `host_part` | Gives each renderer the textures, and tells it which object has which lightmap region |

The file is compressed, and its first bytes carry the version of the format. A file of another version is not read, and the log says so. The hash in the file is how the editor knows that a level changed since it was baked. The bake keeps its surfaces by the ids of their components, so a renamed object keeps its light.

The Lighting mode, its panel and the tools for assistants are in the crate `bake_editor`. The tools are `level_editor_bake_lighting`, `level_editor_lighting_status` and `level_editor_cancel_lighting_bake`.

## Bake from a program

The crate `helio-bake-host` is for programs that use the renderer without the engine, such as the cathedral examples of the plugins. The frame's features must include `helio_bake_host::features()`, because they contain the nodes that show the bake. The code below bakes the scene that is in the world and shows the result from the next frame.

```rust
let config = BakeConfig::fast("my_scene")
    .with_store(helio_bake_host::disk_store("bake_cache"))
    .with_pvs();
let scene = helio_bake_host::bake_scene_from_world(&world);
helio_bake_host::bake(&mut renderer, scene, config)?;
```

The first lines say what to bake: the quick preset, a folder that keeps the result, and the visibility in addition. `bake_scene_from_world` then collects the meshes of the scene, and `bake` traces the light and gives the result to the renderer. It returns when the bake is finished. Here a mesh gets a lightmap only if it has a layout of its own.

Three qualities exist. The editor offers them by the names in the first column.

| Quality | Constant | Texels a metre | Paths for each texel | Surfaces a path meets | Side of a cube face |
|---|---|---|---|---|---|
| Preview | `BakeQuality::PREVIEW` | 2 | 64 | 8 | 64 |
| Medium | `BakeQuality::MEDIUM` | 5 | 256 | 8 | 128 |
| High | `BakeQuality::HIGH` | 10 | 1024 | 12 | 256 |

A bake is kept between runs only if the program gives it a store (`BakeStore`), which reads and writes bytes by name. `disk_store` keeps the file `<scene>_bake.bin` in the folder that you name. The file begins with a hash of the scene and the settings. When either changes, the scene is baked again.

## Baked visibility

**Occlusion culling** skips objects that are hidden behind others. Baked visibility lets it skip an object without testing it, because the bake already found that nothing in the camera's cell can see it.

### How a pair of cells is judged

The bake divides the bounds of the scene into cells. For each pair of cells it tries straight segments between random points of the two, and the pair counts as visible until every segment was found blocked. It stops at the first segment that gets through. Two rules prevent mistakes:

- Only opaque geometry that lies strictly between the two points blocks a segment. What stands inside a cell never hides that cell.
- Objects that can move, and surfaces that are blended, transparent or cut out by their texture, block nothing.

The settings of the pass are in `PvsConfig`.

| Setting | Default | Meaning |
|---|---|---|
| `cell_size` | 3 m | The side of a cell. Smaller cells give a finer answer, and take more memory and a longer bake |
| `ray_budget` | 256 | Segments tried before a pair counts as hidden. More segments find narrower gaps |
| `conservative` | on | A pair is hidden only if all the pairs around it were found hidden too |
| `max_ray_distance` | 500 m | Cells farther apart than this are not looked at and count as visible |

Leave `conservative` on. With it, a pair is hidden only after 49 times as many segments as its own were found blocked. Without it, a gap that the segments of one pair missed can hide what is behind the gap.

### How a frame uses it

The bake removes an object from a frame only when every cell that its bounds touch is hidden from the camera's cell. It has no say, and the object is tested as in a scene without a bake, in each of these cases:

- The camera or the object is outside the grid.
- The bounds of the object touch more than 64 cells.
- The object is marked as always visible, or as not taking part in occlusion.

## How it reaches the frame

The bake adds two nodes to the render graph. `bake_inject` publishes the lightmap regions, the reflection cubes and the visibility once a frame, and does no work on the GPU. `baked_irradiance` runs after the GI probes and writes the lightmap's light into the frame's indirect diffuse light, at the pixels that have a lightmap. All other pixels keep the light of the probes. No lighting model reads a lightmap itself.

The mesh drawer has to know where a pixel lies in the atlas. The bake therefore asks for one more value in the G-buffer (`LIGHTMAP_UV`), which the mesh drawer fills from the region of each object (`LIGHTMAP_REGIONS`). Both names are in `helio-bake-api`, the crate that other plugins use.

A reflection capture is a component of the lights plugin. Its row on the graphics card says where it stands, its shape and which cube it shows. The lighting blends the captures that a pixel is inside of, and shows the sky for the rest.

The plugin's crates are in `plugins/vendor/bake`.

| Crate | Folder | Contents |
|---|---|---|
| `helio-bake-api` | `api/` | What other plugins read: the lightmap coordinates, the regions and the visibility grid |
| `helio-bake` | `feature/` | The bake job, the layouts, the bytes of a bake and the two graph nodes |
| `bake_component` | `component/` | The level's component, its file, loading, and the bake of a level |
| `bake_editor` | `editor/` | The Lighting mode |
| `helio-bake-host` | `host/` | Baking from a program, and the store on disk |
| `bake_plugin` | `.` | The registration of the plugin |

The visibility baker is in [Nebula](/docs/engine-dev/foundations/nebula). `helio-bake` reaches it through `pulsar_nebula` and runs it as a job in the GPU lane, so two bakes take turns on the graphics card.

To test a change, run the following commands from the root of Pulsar-Native. The first bakes a small level, saves it and loads it again. The tests in `host/tests` compare baked light with the path tracer's own picture. They need a GPU with ray queries, or Mesa's software Vulkan driver.

```bash
cargo test -p bake_plugin --test level_bake
cargo test -p helio-bake -p helio-bake-host
```

## Known limits

- A bake needs a graphics card that traces rays (ray queries). Showing one does not.
- Bounced light in a lightmap does not follow a light or an object that changes after the bake.
- The Forward pipeline shows no lightmap, because it lights surfaces before the baked light is written.
- Meshes drawn as virtual geometry get no lightmap, and neither do foliage and instanced meshes. They still block and bounce light.
- A lightmap stores no direction. The small bumps of a normal map do not change the baked light.
- All surfaces share one atlas of at most 4096 by 4096 texels, so a large level gets fewer texels a metre.
- At most 64 reflection captures are shown at a time, and their cubes hold the sky as it was at the time of the bake.
- Visibility works on whole cells. A very narrow gap that no segment found can still hide what is behind it.

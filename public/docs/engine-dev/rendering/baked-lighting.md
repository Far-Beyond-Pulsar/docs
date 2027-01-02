---
title: "Baked lighting"
description: "How bounced light, reflections and visibility are computed in advance, how the editor bakes a level and keeps the result, how to bake from code and what a bake cannot do."
order: 53
lastUpdated: "2027-01-02"
---

To **bake** is to compute something about a scene once, before it is shown, so that a frame only reads the result. Pulsar bakes three things: the light that bounces between surfaces, reflections, and which parts of a scene can see each other. Each bake belongs to the plugin whose objects it serves. The lights plugin (`pulsar.lights`) bakes bounced light and reflections, and the meshes plugin (`pulsar.meshes`) bakes visibility. This page explains what each bake does, how to run one from code and where the limits are.

Take a room with one window. Sunlight falls on a patch of the floor, bounces to the ceiling and from there into the corners. To compute this well takes minutes. If neither the room nor the sun moves, the answer is the same in every frame, so it is enough to compute it once and store how bright each spot of the walls is. That is a bake. The price is that the stored light does not know about later changes: open a second window, and the corners stay as dark as before until you bake again.

For bounced light that is computed while the game runs, read [Bounced light and traced reflections](/docs/engine-dev/rendering/bounced-light).

The editor bakes the light of a level and keeps it with the level ([Bake lighting](/docs/guides/game-dev/baked-lighting)). A program that hosts the renderer bakes from code. The cathedral examples of the meshes, GI, decals, post and water plugins do this.

## Two ways to make a light bake

| | The editor's bake | The builders |
|---|---|---|
| Who traces | The renderer's own path tracer | The bakers in [Nebula](/docs/engine-dev/foundations/nebula) |
| What it sees | The frame's materials, lights, sky and fog | Triangles and lights only, with one surface colour of one half |
| Where it runs | On the computer that runs the editor, or on a cluster | On this computer or on a cluster |

Both give the same stored form and are shown by the same two graph nodes. The editor's bake is a builder too (`bake.level.light`), so with a [build cluster](/docs/engine-dev/foundations/nebula) set up it is traced there, as one job.

## What a bake holds

There are three bakes. Each one is separate, so you run only those that you need.

| Bake | What it holds | What reads it |
|---|---|---|
| Lightmap | The bounced light that arrives at each surface, in one large texture (an **atlas**) with a region for each object | The frame's indirect diffuse light |
| Reflection probes | What the scene looks like from chosen points, as cube maps with a blurred copy for each roughness | Reflections on surfaces |
| Visibility (**PVS**, potentially visible set) | A grid over the scene that says which cells can see each other | The occlusion culling of meshes |

### Lightmaps hold bounced light only

Lights stay dynamic. Their direct light and their shadows are computed in every frame, so a light that moves stays right and nothing is counted twice. The `direct` option of the lightmap settings is ignored for this reason. The bounced light is the part that does not follow: it stays as it was when the scene was baked.

A mesh needs a second set of texture coordinates (UV1) for its lightmap, in which no two triangles overlap. The first set often repeats a texture across a surface, so it is never used. A mesh without UV1 still blocks and reflects light in the bake, but it gets no region and keeps the light of the GI probes. If no mesh in the scene has UV1, no lightmap is baked and the log says so.

## How the editor bakes

The light is traced by the renderer's own path tracer, the crate `helio-pass-reference`, which is also behind the path-traced debug view. A **path tracer** follows light from surface to surface at random and averages many paths. Using it means that a bake sees the same materials, lights, sky and fog as the frame does, and that nothing has to be translated for a separate baker.

The path tracer normally starts its paths at the camera. For a bake, the host gives it other starts (`PathStarts`): a point and a direction for each texel of the lightmap, and for each texel of a capture's cube. `BakeJob` in the crate `helio-pass-baked-light` does the following with them:

1. It lays the lightmap regions out in the atlas. If the wanted number of texels a metre does not fit, it takes the largest number that does.
2. It sorts the texels into groups that are close to each other, and gives the tracer one group at a time. The camera of the bake stands in the middle of the group, because meshes far from the camera can have less detail.
3. It reads each group's light back from the graphics card without waiting for it.
4. It removes noise. Each texel is traced in two halves, and the difference between the halves says how noisy it is. A texel is blended with its neighbours only as far as that noise explains their difference, so a real shadow edge stays sharp. Now and then a single path finds a small bright patch, such as a spot of sunlight behind stained glass. Its texel would become a bright dot, although the light belongs to the whole surface. The bake finds such light, because only one of the two halves saw it, and spreads it over the surface around it.

5. It fills the texels around each region from their neighbours, so that no dark seam appears at an edge.

A mirror that throws sunlight onto a wall is an extreme case, because almost no path finds it. A path that has already met a dull surface therefore treats every further surface as at least a little rough. The reflected light arrives in a wider, softer patch, which a bake can compute. What a reflection capture sees directly stays sharp.
Texels that start inside another object are dark for no visible reason. The bake recognises them because most of their paths meet the back of a surface, and fills them from their neighbours. Where a wall runs through a ceiling, the neighbours on one side are in a room and those on the other side are in daylight. The texels between them take the light of the darker side, so that no daylight leaks into the room.

### Lightmap layouts

A lightmap needs a second set of texture coordinates (UV1) in which no two triangles overlap. This is called a **lightmap layout**. The first set often repeats a texture across a surface, so it is never used.

Most meshes have no such layout, including the built-in shapes. The bake makes one for each of them (`helio_pass_baked_light::Layout`): it cuts the mesh where its surface bends, lays the pieces flat and packs them. A mesh that is stretched differently in two places gets two layouts, so that a long wall made from a cube has as many texels a metre as the floor beside it. A mesh with a good layout of its own keeps it.

The made layouts are stored in the bake file, and mesh files are not changed. When the level loads, the meshes get their layouts within a budget of 2 ms a frame.

## How a level keeps its bake

A level has at most one `BakedLightingComponent`. Its `light_asset` property names a `.bakedlight` file, relative to the project. The packager follows properties whose names end in `_asset`, so a packaged game contains the file.

The parts in the crate `lights_bake` do the following:

| Part | What it does |
|---|---|
| `extract` | Reads from the world which surfaces and captures to bake, and computes a hash of everything that the bake depends on |
| `bake` | Runs a bake on a small renderer of its own, frame by frame between the frames of the editor |
| `file` | Reads and writes `.bakedlight` files |
| `loaded` | Reads the file in the background when a level names it, tells each capture its cube, and gives the meshes their layouts |
| `host_part` | Gives each renderer the textures, and tells it which object has which lightmap region |

The file is compressed, and its first bytes carry the version of the format. A file of another version is not read, and the log says so. The hash in the file is how the editor knows that a level changed since it was baked. The bake keeps its surfaces by the ids of their components, so a renamed object keeps its light.

The Lighting mode, its panel and the tools for assistants are in the module `bake` of the crate `lights_editor`. The tools are `level_editor_bake_lighting`, `level_editor_lighting_status` and `level_editor_cancel_lighting_bake`.

## Bake on a cluster

The editor runs a bake as one Nebula job in the GPU lane. Without a cluster the job bakes the level that is open, on the editor's card. With one, the job carries what an agent needs to load the level: the level's file, the files it names (and what those name), the project's settings and the ids its file index has recorded for them. `pulsar_content::needed` finds the files. The agent writes them into a scratch project, loads the level, traces it and sends back the bake file.

The level must be saved first: an agent that loads something other than the open level says so instead of baking it. A file that only a script's code puts a name to is not sent, and a level that needs more than 1 GB of files is refused. The agent's graphics card must trace rays.

## Run a builder bake

Each bake is a [Nebula builder](/docs/engine-dev/foundations/nebula#builders): the scene and the settings go in as bytes, and the result comes out. The two plugins register the builders `bake.lightmap`, `bake.probes` and `bake.visibility`, and builders for the pieces of a bake. On a cluster with several graphics cards, a bake [runs as pieces](/docs/engine-dev/foundations/nebula#splitting-a-bake-across-graphics-cards) with the same result. A program that hosts the renderer runs them on the graphics card of the renderer with the crates `helio-light-host` and `helio-mesh-host`. The features of those crates contain the nodes that show a bake, so a preset made with `helio_mesh_host::presets` needs nothing more.

The code below bakes the scene that is in the world and shows the result from the next frame.

```rust
let scene = helio_mesh_host::bake_scene_from_world(&world);
let store = std::sync::Arc::new(helio_light_host::DirStore::new("bake_cache"));

let light = LightBakeConfig::fast("my_scene").with_store(store.clone());
helio_light_host::bake_lighting(&mut renderer, &scene, &light)?;

let visibility = PvsConfig::default();
helio_mesh_host::bake_visibility(
    &mut renderer, &scene, &visibility, "my_scene", Some(store.as_ref()),
)?;
```

`bake_scene_from_world` collects the meshes and lights of the level. `bake_lighting` bakes the lightmap and gives it to the renderer, and `bake_visibility` does the same for the visible set. `DirStore` is the folder that keeps the results.

Both calls wait until the bake is finished. To install a result yourself, call `run_bake_blocking` of `helio-pass-baked-light` or `helio-pass-baked-visibility`, and pass what it returns to `Renderer::set_feature` as `BakedLighting::new(...)` or `BakedVisibility::new(...)`. The render graph is then built again with the nodes of the bake.

Three presets cover common needs for the light.

| Preset | Lightmap | Probes |
|---|---|---|
| `LightBakeConfig::fast` | 512 by 512, 32 samples per texel, one bounce | none |
| `LightBakeConfig::medium` | 1024 by 1024, 64 samples per texel, two bounces | none |
| `LightBakeConfig::ultra` | The baker's highest settings | one, at 0, 2, 0 |

`with_probes` adds probes to any preset. The single probe of `ultra` is a placeholder, so give the positions that suit your scene. One probe for each room at head height is a good start.

### Keep bakes between runs

A bake is kept only if the program gives it a store (`ByteStore`), which reads and writes bytes by name. `DirStore` keeps one file for each bake, `<scene>_<pass>.bin`, in the folder that you name. A new result replaces the old file, so the folder does not grow when you edit a scene. Without a store, every run bakes again.

Each file records the builder, its version and a hash of the scene and the settings of its bake. When any of them changes, that bake runs again. You do not have to delete old files after an edit.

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

A bake adds nodes to the render graph only while it is installed. `bake_inject` publishes the lightmap regions and the reflection probes once a frame, and does no work on the GPU. `baked_visibility` does the same for the visible set. `baked_irradiance` runs after the GI probes and writes the lightmap's light into the frame's indirect diffuse light, at the pixels that have a lightmap. All other pixels keep the light of the probes. No lighting model reads a lightmap itself.

The mesh drawer has to know where a pixel lies in the atlas. The lightmap bake therefore asks for one more value in the G-buffer (`LIGHTMAP_UV`), which the mesh drawer fills from the region of each object (`LIGHTMAP_REGIONS`). These names, and the visible set (`BAKED_PVS`), are in `helio-mesh-api`, the contract of the meshes plugin that reads them.

| Crate | Folder | Contents |
|---|---|---|
| `helio-pass-baked-light` | `plugins/vendor/lights/feature/baked` | The editor's bake job, the lightmap and probe builders, the stored form and the two graph nodes |
| `lights_bake` | `plugins/vendor/lights/bake` | The level's component, its file, loading, and the bake of a level |
| `lights_editor` | `plugins/vendor/lights/editor` | The Lighting mode |
| `helio-light-host` | `plugins/vendor/lights/host` | Baking the light from a program |
| `helio-pass-baked-visibility` | `plugins/vendor/meshes/feature/baked-visibility` | The visibility builder and its graph node |
| `helio-mesh-host` | `plugins/vendor/meshes/host` | What a bake reads of a world, and baking visibility from a program |

The bakers themselves are in [Nebula](/docs/engine-dev/foundations/nebula). The plugins reach them through `pulsar_nebula`, and each bake that the store does not already answer is a job in the GPU lane. Two bakes therefore take turns on the graphics card.

To test the editor's bake from a level to a game that loads it, run `cargo test -p lights_plugin --test level_bake`. It needs a GPU with ray queries, or Mesa's software Vulkan driver.

To test a change to the builders, run the following command from the root of Pulsar-Native. The tests in `plugins/vendor/meshes/host/tests` draw frames and need a GPU. The implementation libraries are part of the command, because the tests load them.

```bash
cargo build -p helio-mesh-host -p helio-pass-baked-light -p profiling_impl -p scenedb_impl -p pulsar_workspace_hack --features scenedb_impl/gpu --lib
cargo test -p helio-mesh-host -p helio-pass-baked-light -p profiling_impl -p scenedb_impl -p pulsar_workspace_hack --features scenedb_impl/gpu
```

## Known limits

- The editor's bake needs a graphics card that traces rays (ray queries). Showing a bake does not.
- A bake on a cluster is one job, so it uses one graphics card. It is not split into pieces yet.
- The editor does not bake visibility.
- Meshes drawn as virtual geometry get no lightmap from the editor, and neither do foliage and instanced meshes.
- A lightmap stores no direction. The small bumps of a normal map do not change the baked light.
- All surfaces share one atlas of at most 4096 by 4096 texels, so a large level gets fewer texels a metre.
- At most 64 reflection captures are shown at a time, and their cubes hold the sky as it was at the time of the bake.
- Bounced light in a lightmap does not follow a light or an object that moves after the bake.
- The Forward pipeline shows no lightmap, because it lights surfaces before the baked light is written.
- The builders have no denoiser. The `denoise` setting is not read.
- Visibility works on whole cells. A very narrow gap that no segment found can still hide what is behind it.

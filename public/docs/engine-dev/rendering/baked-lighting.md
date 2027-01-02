---
title: "Baked lighting"
description: "How a scene's bounced light, reflections and visibility are computed in advance, what a scene needs for it, how to run a bake and what it cannot do."
order: 53
lastUpdated: "2027-01-01"
---

To **bake** is to compute something about a scene once, before it is shown, so that a frame only reads the result. Pulsar bakes three things: the light that bounces between surfaces, reflections, and which parts of a scene can see each other. Each bake belongs to the plugin whose objects it serves. The lights plugin (`pulsar.lights`) bakes bounced light and reflections, and the meshes plugin (`pulsar.meshes`) bakes visibility. This page explains what each bake does, how to run one from code and where the limits are.

Take a room with one window. Sunlight falls on a patch of the floor, bounces to the ceiling and from there into the corners. To compute this well takes minutes. If neither the room nor the sun moves, the answer is the same in every frame, so it is enough to compute it once and store how bright each spot of the walls is. That is a bake. The price is that the stored light does not know about later changes: open a second window, and the corners stay as dark as before until you bake again.

For bounced light that is computed while the game runs, read [Bounced light and traced reflections](/docs/engine-dev/rendering/bounced-light).

There is no panel or component for baking in the editor. A program that hosts the renderer bakes and installs the result itself. The cathedral examples of the meshes, GI, decals, post and water plugins do this.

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

## Run a bake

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
| `helio-pass-baked-light` | `plugins/vendor/lights/feature/baked` | The lightmap and probe builders, and their two graph nodes |
| `helio-light-host` | `plugins/vendor/lights/host` | Baking the light from a program |
| `helio-pass-baked-visibility` | `plugins/vendor/meshes/feature/baked-visibility` | The visibility builder and its graph node |
| `helio-mesh-host` | `plugins/vendor/meshes/host` | What a bake reads of a world, and baking visibility from a program |

The bakers themselves are in [Nebula](/docs/engine-dev/foundations/nebula). The plugins reach them through `pulsar_nebula`, and each bake that the store does not already answer is a job in the GPU lane. Two bakes therefore take turns on the graphics card.

To test a change, run the following command from the root of Pulsar-Native. The tests in `plugins/vendor/meshes/host/tests` draw frames and need a GPU. The implementation libraries are part of the command, because the tests load them.

```bash
cargo build -p helio-mesh-host -p helio-pass-baked-light -p profiling_impl -p scenedb_impl -p pulsar_workspace_hack --features scenedb_impl/gpu --lib
cargo test -p helio-mesh-host -p helio-pass-baked-light -p profiling_impl -p scenedb_impl -p pulsar_workspace_hack --features scenedb_impl/gpu
```

## Known limits

- The editor cannot bake, and a level does not hold a bake.
- Bounced light in a lightmap does not follow a light or an object that moves after the bake.
- The Forward pipeline shows no lightmap, because it lights surfaces before the baked light is written.
- The baker has no denoiser. The `denoise` setting is not read.
- Visibility works on whole cells. A very narrow gap that no segment found can still hide what is behind it.

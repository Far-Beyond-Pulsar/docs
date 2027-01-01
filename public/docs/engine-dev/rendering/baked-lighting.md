---
title: "Baked lighting"
description: "How a scene's bounced light, reflections and visibility are computed in advance, what a scene needs for it, how to run a bake and what it cannot do."
order: 53
lastUpdated: "2026-12-29"
---

To **bake** is to compute something about a scene once, before it is shown, so that a frame only reads the result. The baked lighting plugin (`pulsar.bake`) bakes three things: the light that bounces between surfaces, reflections, and which parts of a scene can see each other. This page explains what each of them does, how to run a bake from code and where the limits are.

Take a room with one window. Sunlight falls on a patch of the floor, bounces to the ceiling and from there into the corners. To compute this well takes minutes. If neither the room nor the sun moves, the answer is the same in every frame, so it is enough to compute it once and store how bright each spot of the walls is. That is a bake. The price is that the stored light does not know about later changes: open a second window, and the corners stay as dark as before until you bake again.

For bounced light that is computed while the game runs, read [Bounced light and traced reflections](/docs/engine-dev/rendering/bounced-light).

There is no panel or component for baking in the editor. A program that hosts the renderer bakes and installs the result itself. The cathedral examples of the meshes, GI, decals, post and water plugins do this.

## What a bake holds

A bake has up to three parts, called **passes**. Each can be left out.

| Pass | What it holds | What reads it |
|---|---|---|
| Lightmap | The bounced light that arrives at each surface, in one large texture (an **atlas**) with a region for each object | The frame's indirect diffuse light |
| Reflection probes | What the scene looks like from chosen points, as cube maps with a blurred copy for each roughness | Reflections on surfaces |
| Visibility (**PVS**, potentially visible set) | A grid over the scene that says which cells can see each other | The occlusion culling of meshes |

### Lightmaps hold bounced light only

Lights stay dynamic. Their direct light and their shadows are computed in every frame, so a light that moves stays right and nothing is counted twice. The `direct` option of the lightmap settings is ignored for this reason. The bounced light is the part that does not follow: it stays as it was when the scene was baked.

A mesh needs a second set of texture coordinates (UV1) for its lightmap, in which no two triangles overlap. The first set often repeats a texture across a surface, so it is never used. A mesh without UV1 still blocks and reflects light in the bake, but it gets no region and keeps the light of the GI probes. If no mesh in the scene has UV1, no lightmap is baked and the log says so.

## Run a bake

The crate `helio-bake-host` has what a program needs. The frame's features must include `helio_bake_host::features()`, because they contain the nodes that show the bake. The code below bakes the scene that is in the world and shows the result from the next frame.

```rust
let config = BakeConfig::fast("my_scene")
    .with_store(helio_bake_host::disk_store("bake_cache"))
    .with_pvs();
let scene = helio_bake_host::bake_scene_from_world(&world);
helio_bake_host::bake(&mut renderer, scene, config)?;
```

The first lines say what to bake: the quick preset, a folder that keeps the results, and the visibility pass in addition. `bake_scene_from_world` then collects the meshes and lights of the level, and `bake` computes the result and gives it to the renderer.

`bake` waits until the bake is finished. To install a result yourself, call `helio_bake::run_bake_blocking` and pass what it returns to `Renderer::set_feature` as `BakedLighting::new(...)`. The render graph is then built again with the nodes of the bake.

Three presets cover common needs.

| Preset | Lightmap | Probes | Visibility |
|---|---|---|---|
| `BakeConfig::fast` | 512 by 512, 32 samples per texel, one bounce | none | none |
| `BakeConfig::medium` | 1024 by 1024, 64 samples per texel, two bounces | none | none |
| `BakeConfig::ultra` | The baker's highest settings | one, at 0, 2, 0 | default settings |

`with_probes` and `with_pvs` add a pass to any preset. The single probe of `ultra` is a placeholder, so give the positions that suit your scene. One probe for each room at head height is a good start.

### Keep bakes between runs

A bake is kept only if the program gives it a store (`BakeStore`), which reads and writes bytes by name. `disk_store` keeps one file for each pass, `<scene>_<pass>.bin`, in the folder that you name. Without a store, every run bakes again.

Each file begins with a version and a hash of the scene and the settings of its pass. When either changes, that pass is baked again. You do not have to delete old files after an edit.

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

The bake adds two nodes to the render graph. `bake_inject` publishes the lightmap regions, the reflection probes and the visibility once a frame, and does no work on the GPU. `baked_irradiance` runs after the GI probes and writes the lightmap's light into the frame's indirect diffuse light, at the pixels that have a lightmap. All other pixels keep the light of the probes. No lighting model reads a lightmap itself.

The mesh drawer has to know where a pixel lies in the atlas. The bake therefore asks for one more value in the G-buffer (`LIGHTMAP_UV`), which the mesh drawer fills from the region of each object (`LIGHTMAP_REGIONS`). Both names are in `helio-bake-api`, the crate that other plugins use.

The plugin's crates are in `plugins/vendor/bake`.

| Crate | Folder | Contents |
|---|---|---|
| `helio-bake-api` | `api/` | What other plugins read: the lightmap coordinates, the regions and the visibility grid |
| `helio-bake` | `feature/` | The bakes, their stored files and the two graph nodes |
| `helio-bake-host` | `host/` | Baking from a program, and the store on disk |
| `bake_plugin` | `.` | The registration of the plugin |

The bakers themselves are in [Nebula](/docs/engine-dev/foundations/nebula). `helio-bake` reaches them through `pulsar_nebula`, and runs each pass that the store does not already answer as a job in the GPU lane. Two bakes therefore take turns on the graphics card.

To test a change, run the following command from the root of Pulsar-Native. The tests in `host/tests` draw frames and need a GPU.

```bash
cargo test -p helio-bake-api -p bake_plugin -p helio-bake -p helio-bake-host
```

## Known limits

- The editor cannot bake, and a level does not hold a bake.
- Bounced light in a lightmap does not follow a light or an object that moves after the bake.
- The Forward pipeline shows no lightmap, because it lights surfaces before the baked light is written.
- The baker has no denoiser. The `denoise` setting is not read.
- Visibility works on whole cells. A very narrow gap that no segment found can still hide what is behind it.

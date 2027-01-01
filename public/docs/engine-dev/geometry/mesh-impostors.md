---
title: "Mesh impostors: activation, atlases and baking"
description: "How a mesh gets a baked stand-in, where the atlas is stored, how it is baked, and how much memory it uses."
order: 50
lastUpdated: "2026-12-30"
---

A mesh impostor is a small set of pictures of a mesh, taken from many directions, that the renderer draws in place of the mesh once it is small on screen. Drawing a stand-in costs a few operations per pixel, while drawing a tree with two million triangles costs those triangles every time. The feature belongs to the meshes plugin (`pulsar.meshes`, in `plugins/vendor/meshes`). This page covers how it is switched on and how atlases are made and kept. [Drawing impostors](/docs/engine-dev/geometry/impostor-rendering) covers the runtime, and [Impostor shadows](/docs/engine-dev/geometry/impostor-shadows) covers shadows.

The view mapping and the frame crop follow SmartImposter (MIT License, Copyright (c) 2026 SamG-Coder, `https://github.com/SamG-Coder/SmartImposter`). The same notice stands in the source files that adapt it, and it must stay there.

For example, you import a pine with 200,000 triangles and turn its impostor on. The editor takes pictures of it from 144 directions (a grid of 12 by 12), which needs a few seconds, and stores them in a file beside the mesh. From then on, a pine that is far away is drawn from these pictures. The original is drawn only up close. You do nothing else, and if you change the bark texture later, the pictures are taken again.

## Crates

| Crate | What it holds |
|---|---|
| `impostor/format` (`helio-impostor-format`) | The view mapping (hemi-octahedral and octahedral), the cropped frames, the maps with their mip chains, and the stored file |
| `impostor/bake` (`helio-impostor-bake`) | The atlas plan (views and frames), a binned SAH bounding volume hierarchy, coverage-weighted mips with per-level edge dilation, and a CPU reference tracer that the GPU code is tested against |
| `feature/impostor` (`helio-pass-impostor`) | The Helio feature `helio.mesh.impostor`: the compute baker, atlas upload, the march, the cull and G-buffer passes and the settings |
| `api` | The per-view representation contract shared with geometry and virtual geometry |
| `component` | `StaticMeshComponent::impostor`, the host that loads or bakes atlases, the atlas store and the instance rows |

## Switching it on

The feature works the way virtual geometry does. The mesh asset has an impostor setting, which seeds the `impostor` property of each instance when it is placed. The instance's own property then decides.

The `impostor_host` in the component crate follows the `StaticMeshComponent` change journal. For each mesh that wants a stand-in and has no current atlas it runs one background job: it loads the stored atlas if it is still current, and otherwise bakes one. Until the atlas is resident the mesh keeps drawing its triangles. A shipped game loads atlases and never bakes.

The details panel shows one of these states: not baked, queued, baking (with progress), ready, stale, or failed with a reason. Deforming meshes, cut-away meshes, translucent meshes and materials that blend or refract are refused. A refusal or a failure leaves the mesh drawing as before and raises a finding in the Problems panel.

## Where atlases are stored

A mesh with a `.mesh` file keeps its atlas beside it, because every mesh load reads the whole `.mesh` and embedding the atlas would make all loads pay for it.

- `tree.mesh.impostor` holds the atlas for the asset's own materials.
- `tree.mesh.<variant>.impostor` holds one atlas for each set of materials that an instance assigns over them.

These files are part of the project and ship with the mesh. The `.mesh` cook ships them and warns when a mesh asset has impostors on and no atlas.

Generated meshes, source formats and folders that cannot be written use the project cache instead. The cache is capped at 16 GiB and 1024 entries (`engine_fs::disk_budget`), and the newest 16 entries are always kept.

### What makes a stored atlas current

A file records an identity in three parts:

| Part | Covers |
|---|---|
| `shape` | The geometry, its sections, and the baker and format revisions |
| `content` | The shape, the material slots and the file the atlas belongs to |
| `materials` | The material definitions and the bytes of every file they read |

The editor accepts a stored atlas only when `content` and `materials` both match, and it rebakes a resident atlas when a material it was baked from changes. A shipped game has only cooked materials, so it checks `shape` and trusts the editor's bake for the rest. Bake options (texel size, ray counts, occlusion reach and so on) are part of the stored identity, so changing them bakes new files. The old files are then orphans that the cache cap removes.

### File format

A stored atlas begins with a header whose magic is `PIMP` for the raw RGBA8 form or `PIMC` for the block-compressed form. The format version is 4 (`FORMAT_VERSION`); a reader that finds another version has the atlas baked again.

The raw form of a 2 million triangle tree is about 192 MiB, while the GPU needs about 39 MiB. Loading it meant decoding to a second 192 MiB and block-compressing every map on every load, which cost about half a gigabyte of heap and seconds of CPU. The `PIMC` form is the same header followed by exactly what the GPU uploads, so a load is one read and an upload. Compression happens once, when the atlas is baked or when an old raw file is first loaded. After the header it holds a blocks version, then for each map its format (RGBA8, BC7 or BC5), first level, level count and level data, then the per-view frame bounds.

## What an atlas holds

An atlas is a grid of views (12 by 12 by default), each a square orthographic picture of the mesh cropped about the centre of its bounding sphere. By default the views lie on a hemisphere above the mesh (`bake_views_from`), which suits rooted plants. A full sphere is an option for objects that are seen from below.

The maps are:

| Map | Contents |
|---|---|
| Colour | `sqrt(albedo)` and ambient occlusion |
| Depth | Depth and coverage |
| Normal | The averaged normal and its spread |
| Material | Roughness, metallic and transmission |

An atlas of a glowing mesh has a second colour layer that holds emission. The albedo includes the mesh's vertex colours where its material uses them.

The size of a view follows the size of the mesh: a texel is 5.5 cm by default (`bake_texel_cm`), up to 448 texels a side (`bake_max_resolution`). Every mesh changes to its impostor at the same width on screen, though, and not at the same distance. A grass tuft 3.5 m across would get only 64 texels, and would be drawn from them when it is still 680 pixels wide, so that each texel shows as a block about 10 pixels wide. For this reason a mesh gets at least 192 texels a side (`bake_min_resolution`), which is what a tree 10 m across gets.

Three things are baked into the occlusion channel: ambient occlusion rays, the material's own ambient occlusion map, and sky visibility. Sky visibility is applied as `mix(0.3, 1, visibility)` with 12 rays by default (`bake_visibility_rays`). Without it, leaves deep inside a crown are lit as if they were open to the sky and crowns look flat.

Leaf transmission is stored divided by 8. Transmission plus albedo is bounded by energy (`surface_transmission_bound`), so a surface can never pass on more light than it receives.

## Baking

The bake runs on the engine's preparation thread and uses a scene of its own that holds only the one mesh, its materials and its streamed textures. It does not involve any renderer's frames. See [Asset preparation](/docs/engine-dev/rendering/asset-preparation) for the thread itself.

The CPU builds the hierarchy and the view plan. The GPU then traces the views, evaluates the materials with the engine's material evaluator, resolves occlusion and filters each texel. The CPU reads the finished texels back and builds the mips. An earlier design traced on the CPU and used the GPU only to evaluate materials; the round trip for every chunk and every cut-out layer made bakes take minutes, so do not return to it. A bake needs a GPU adapter.

Two details matter for correctness:

- **Cut-outs.** A ray that hits a cut-out hole is traced again, up to 192 layers, adaptively. The deepest layer reached is reported.
- **Streaming textures.** A batch of texels is accepted only if every texture level it reads, and every tile of a tiled texture, was resident both before and after the batch. If nothing becomes resident for 120 seconds the bake fails.

Accepted batches are written to `.pulsar/cache/impostor/<content>.v<format>.partial/` every 2 seconds or 16 MiB, so an interrupted bake carries on after the editor closes, the level changes or the renderer restarts.

## Loading and memory

- **Upload in slices.** `atlas_upload_mb` (4 by default) limits how much is uploaded per 60 Hz frame, scaled by the real frame time. 0 uploads everything at once. An atlas counts as ready only after its last slice.
- **One copy.** The host keeps no copy of the texels, and there is one atlas object per device. A renderer that has no textures for an atlas reloads it from the file.
- **Block compression** (`atlas_compression`, on) applies when the device supports BC: colour and material maps use BC7, depth and normal maps use BC5, and the material map starts at level 1. This is about 3.25 bytes per texel instead of 16.
- **Budget.** `atlas_budget_mb` (0 means no limit) drops the finest levels first. The coarsest tier (64 texels per view or less) always stays resident, so no atlas is ever missing. Demand is measured on the GPU from what views sample. Room is taken first from atlases that no view has drawn for a while, then from levels finer than what is sampled, and only last from sampled levels. A level shrinks after 4 seconds, and the swap replaces the texture in place without a visible pop.

## Settings

All impostor settings are in the `impostors` group (title "Mesh Impostors"). Sizes are in pixels on the display. Settings marked "follows" take their value from the project's overall quality choice unless set by hand. Drawing and shadow settings are listed on the pages that cover them.

| Key | Default | Meaning |
|---|---|---|
| `enabled` | on | Replace distant meshes with stand-ins |
| `bake_views` | 12 | Views per side of the grid (4 to 32) |
| `bake_views_from` | hemisphere | `hemisphere` or `sphere` |
| `bake_resolution` | 256 | Frame size when no texel size is set |
| `bake_texel_cm` | 5.5 | World size of a texel; 0 uses the fixed resolution |
| `bake_max_resolution` | 448 | Largest frame |
| `bake_min_resolution` | 192 | Smallest frame that a texel size may give a mesh |
| `bake_supersample` | 3 | Sub-samples per texel side |
| `bake_occlusion_rays` | 6 | Ambient occlusion rays |
| `bake_occlusion_range` | 0.15 radii | Reach of those rays |
| `bake_visibility_rays` | 12 | Sky visibility rays |
| `bake_batches_per_submission` | 4 | GPU batches per submission |
| `bakes_at_once` | 2 | Parallel bakes |
| `atlas_upload_mb` | 4 | Upload per 60 Hz frame |
| `atlas_compression` | on | Block-compress on upload |
| `atlas_budget_mb` | 0 | Video memory budget for atlases |

## Known problems and limits

- Packaging cannot tell whether a stored atlas is current, because only a renderer knows what materials contain. Packaging never bakes.
- An instance that assigns materials on a mesh whose asset setting is off gets no warning when its atlas is missing.
- Renaming a mesh in the editor leaves its old atlas file behind; the mesh is rebaked.
- A bake runs on the renderer whose host started it. If that renderer stops drawing without being dropped, other renderers that want the atlas wait for it.
- The bake gives a material the first UV set in place of the second (`bake_surface.wgsl`), so an image that a material reads from the second set, which the importer now carries, is drawn right on the mesh and wrong in its atlas.
- Untested: refusal when the texture budget never provides a needed level or tile, a whole bake of a tiled texture, two renderers sharing one bake, and a host dropped in the middle of a bake.
- The bake has its own SAH hierarchy while mesh picking has a second, median-split one. They should become one.

## Testing

```bash
cargo test --release -p helio-impostor-format -p helio-impostor-bake -p helio-pass-impostor
```

`plugins/installed/tests/impostor_acceptance.rs` compares engine frames with impostors on and off. Regression cases `impostor_far`, `impostor_near`, `impostor_shadow` and `impostor_traced_shadow` are listed in the meshes plugin's `regression/cases.toml` and run by `plugins/installed/examples/impostor_regress.rs`. Run render tests that share the project's settings with `--test-threads=1`; in parallel they also run out of GPU memory.

## Not built

A forest regression case with supersampled full-geometry references, layered transmission and shading beyond the shadow distance, scaling to aggregate proxies, impostors in ray tracing and global illumination, and animated meshes are not built.

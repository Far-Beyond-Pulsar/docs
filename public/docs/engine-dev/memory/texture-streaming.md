---
title: "Texture streaming"
description: "How the engine decides how much of each texture to keep in video memory, and how shaders read it."
order: 3
lastUpdated: "2026-12-30"
---

Textures are usually the largest thing in video memory, and most of the time only part of their detail can be seen. *Texture streaming* means keeping in memory only the detail that is needed. This page explains how the engine decides how much of each texture to hold and how a shader reads it. It describes what is built. The settings and their defaults are on the [Settings](/docs/engine-dev/foundations/settings) page (under "Texture Quality" and "Texture streaming settings"), memory in general is on [Memory](/docs/engine-dev/memory/memory) and loading is on [Level loading](/docs/engine-dev/scene-data/level-loading).

## The idea in brief

A texture is *cooked* (converted into its GPU form) once, with all of its *mips*, which are successively half-sized copies of the image. It loads small first. A **feedback pass** during the frame records which mip each visible texture needs, and the host then grows or drops the texture to that level. A **budget** limits how detailed any texture may be. Materials refer to textures through a stable **handle**, so none of these changes touches a material. A group of textures can instead be held as **tiles**, of which only the visible ones are in memory.

For example, a brick wall has a texture of 2048 by 2048 pixels.

- You stand 100 m away. The wall is 80 pixels wide on your screen. The mip with 128 by 128 pixels shows everything that can be seen. In BC7 it takes about 21 KiB with its smaller copies, and the full texture 5.3 MiB.
- You walk towards it. The feedback pass reports that pixels now need the mip with 512 by 512. The engine loads it at once, with one level more to spare, and a little later the wall is sharper.
- You stand in front of it. The full texture is asked for, and it is loaded if the budget allows it.
- You turn round. Nobody asks for the texture any more. It stays for a while, in case you turn back. After that, the engine takes its memory when another texture needs it.

In a level with 1,000 textures only a few are in front of you at any moment. This is why streaming saves so much.

## Rules for this part of the engine

- The kernel knows no kind of object. SceneDB holds textures and ranges of mips and knows nothing about components. The policy lives in `helio_component`, and what reads a texture belongs to the plugin that draws it.
- There is one read function and one path. A kind of object never samples the texture table itself.
- There is no built-in limit on how many textures a scene has, and nothing that works only on powerful devices.
- A setting that does nothing is removed.
- **Ask the owner before making an architectural trade-off** here, such as breaking the layering or the single read path, or reducing what the engine can do. Tuning numbers are chosen from measurements and reported.

## From file to shader

A texture passes through these steps.

| Step | Where |
|---|---|
| **Cook**: BC7 compression with mips; BC5 only for normal maps in groups that ask for it; RGBA8 where the device has no BC support. A shipping package [brings the cooked form](/docs/engine-dev/building/game-build#textures-ready-for-the-gpu). | `helio_component/src/cooked_texture.rs` |
| **Hold**: `TextureStore` gives the texture an id and, while it has video memory, a slot in the bound table. | SceneDB `gpu/assets.rs` and `gpu/shared_textures` |
| **Name**: a row holds a handle made of 24 bits of id and 8 bits of generation. A handle to a released texture reads as white, never as another texture. | SceneDB `scenedb_api/src/gpu/texture_entry.rs` |
| **Publish**: each renderer keeps a buffer with one entry per id (slot, first mip, sampler class and mode), updated from the store's change journal. | The materials plugin, `MaterialTextureTable::sync` |
| **Read**: the `scene_texture_sample*` shader functions look up the entry and sample the texture. | The materials plugin, `api/shaders/scene_texture_table.wgsl` |

- Slot 0 is a white fallback texture. Ids are not scarce, but slots are: at most 4096 on a desktop and 11 on the weakest devices.
- One texture on the device is shared by every scene that shows it.
- A device without binding arrays gets the same shader source with the table statements turned into `switch` statements (`MaterialBindingConfig::lower_scene_texture_table`).
- BC5 takes the same memory as BC7. It is more exact on real normal maps, but has no channel for the spread of roughness, so it is chosen per group (`<group>_normal_format`).
- Changing the handle layout or a store function changes SceneDB's ABI (binary interface), so plugin libraries built before the change are refused until they are rebuilt.

## How much of a texture: budget and demand

The code is in `helio_component/src/{texture_detail,texture_assets,texture_demand}.rs`. Two mechanisms work together.

### The budget sets the most detail anything may hold

One bias for the whole process is applied to the *full* size of all textures, compared against `streaming.texture_vram_budget_mb` (3072 MB, or 0 for no limit). The bias rises when the total passes 100 % of the budget and falls when it drops below 85 %. It uses the full size, not what is currently in memory: otherwise the memory that demand had just freed would make the bias rise again, and the two mechanisms would fight. The budget is rebalanced when a texture is published, when a setting changes and within about 250 ms of textures being released.

![Project Settings, Streaming page, with the texture video memory budget and size limits](/docs/assets/texture-streaming/01-streaming-settings.png)

*The texture settings under **Project Settings > Streaming**.*

### Demand lowers memory below the budget, never above it

The wanted mip is one level finer than the measured one, between the budget's limit and the small first version. A finer level is loaded at once, while a coarser level is applied only after 4 seconds without a request for more detail. A texture that nobody has measured keeps the budget's level, so a project without feedback behaves as if demand did not exist.

- With several scenes, the finest level any of them needs wins.
- Time is counted only while measurements arrive, so a hidden viewport freezes demand instead of blurring the scene.
- A change of range swaps a new texture in under the same handle, and mips already present are copied on the GPU.
- `reconcile_detail` applies a few changes per frame, within the frame's asset and upload budgets.

### Eviction and reloading

A texture that was visible and has then not been seen for `texture_evict_unseen_seconds` gives back its memory and its slot when the budget or the slot table is under pressure, starting with the ones unused longest. Its id stays, so a view that asks for it again gets it back without any material being touched.

A change of size is a reload. Because `max_size` is part of the cook, a changed preset, override or group goes through `texture_groups::StaleCursor` and the normal loading budget.

## Measuring demand: the feedback pass

A shader that writes to a buffer cannot have its hidden pixels rejected early by the hardware, which made measuring demand inside the shading pass cost 1.4 ms. So shading passes record nothing. Instead, each kind of object that shades in a fragment shader has a separate **feedback pass** (`Slot::Feedback`). It draws the same culled objects and materials again at a quarter of the resolution on each axis, with no colour target, and only for surfaces that the frame's depth says are visible. Code that reads textures from compute shaders (ray hits, virtual geometry's shading and the voxel terrain) records directly.

- Each pixel of the feedback pass stands for one texel of its 4×4 block, and the chosen texel moves on every run, so all are covered in 17 runs.
- By default, each run draws a quarter of the visible instances (`share`), so all are measured within 85 runs.
- The buffer has one word per texture id. It is read back a few frames later and never waited for.
- Cut-out materials ask for what they might show, which can be more than needed but never less.
- The contract and helper functions are in the materials plugin's `api` crate (`feedback.rs`, `texture_demand.wgsl` and `texture_feedback.wgsl`).

Some things are deliberately not measured: what only a reflection, a bounced ray or a capture view reads, and frames that contain both eyes in one image. A headset session draws each eye with its own renderer, and both are measured.

**Prediction** (`streaming.texture_demand_prediction`, off by default) asks for finer mips in advance, from the trend of the measured level. The modes that use an extrapolated view have the setting and the function (`submit_predicted`), but nothing feeds them yet, so they currently behave like the trend mode.

**Anisotropy** (extra filtering for surfaces seen at a grazing angle) is applied by one sampler for every texture. The setting `texture_sampling.anisotropy_method = gradient` honours a limit per group (`<group>_anisotropy`), but costs 63 to 83 % more on a pass that does nothing but read textures, so `global` is the default. Demand ignores anisotropy unless `texture_sampling.anisotropic_demand` is on.

## Tiles

The setting `texture_quality.<group>_residency = tiled` holds a group's textures as tiles of 128 texels, so that only the visible parts are in memory. A device without binding arrays holds every texture this way if it can, because on such a device the limit is the number of textures a single draw can bind.

- There is one pool of pages per device (`streaming.texture_tiled_pool_mb`, 64 MB, at most one texture atlas) and one page table. Together they use two slots, however many textures are tiled. The code is in SceneDB's `gpu/tile_pool.rs` and `helio_component/src/texture_tiles.rs`.
- All mip levels of 64 texels and smaller are in one page that is never removed, so a missing tile shows a blurred texture rather than a hole.
- The feedback pass also names the tiles it needs. The texture tile thread (`texture_tile_loader`) reads them from the cooked file by byte range, and the frame uploads whatever has arrived, within its budget.
- The tiled read is compiled into a shader only where a project or device needs it, because merely having it present makes every texture read about 30 % slower. Changing the setting therefore takes effect when the renderer is built again.
- A texture stays whole if its sides are not powers of two or if it is longer than 16 to 1. Anisotropy is limited to 4×, and normal maps are BC7.

## Seeing what it does

- The Textures view of the Memory Explorer lists each texture's mips, bytes, id and slot, and the tile pool's counts.
- The Problems panel reports a full slot table, textures held below full detail, files that cannot be read and override files that are not used.
- The benchmarks `cargo test --release -p materials_plugin --test texture_feedback_bench` and `--test texture_table_read_bench` measure the costs below.

## Measurements

Unless stated otherwise, these were measured on an RTX 4090 with Vulkan at 1080p in December 2026.

| What was measured | Result |
|---|---|
| Feedback pass | About 0.04 to 0.06 ms plus the cost of drawing the geometry again: 12 layers of overdraw cost 0.057 ms (compared with 1.47 ms when recording in the shading pass), and 2.1 million tiny triangles added 0.56 ms before `share` existed. |
| Looking up the table entry, per read | Adds 2.9 % on a pass that only reads textures; the BC5 check adds another 3 to 4 %. |
| Bistro street, 565 textures, feedback on compared with off | 1.3 to 1.4 GB in memory against 2.06 GB. No difference in frame time could be told apart from noise; the worst 1 % of frames were longer. |
| Tiles compared with whole mips, same street, in a model | 48 to 81 % less memory, which is 80 to 100 MB at 1080p and about 170 to 210 MB at 4K. This was one project only. |
| Tiled read compared with whole read | Equal to the exact blend of the two mips, and up to 0.24 away from the driver's own sharper blend between mips. |

## Open questions and limitations

### Known gaps

- The tile pool is not counted in the texture budget.
- No component gives back its claim on a larger texture group when it is removed (`release_texture_claim` has no caller), so the size does not fall back.
- Each plugin library has its own copy of the registry in `helio_component`, so textures bound from inside a library are balanced only by that copy.
- Growing a texture cooks the whole requested range again if its cooked form was dropped.
- Kinds that do not read `FeedbackLayout` measure wrongly when `resolution_divisor` is not 4 (they log this once).
- Surfaces under water or another overlay count as visible, so their textures are finer than needed.
- Opening a tiled texture's cooked file still happens on the frame thread.

### Never run

- A browser, a device without binding arrays, a GPU that is not from NVIDIA, and the benchmark of the default path since tiles were added.
- The memory cost of prediction and of anisotropic demand.

### Decisions for the owner

- Whether tiles should be judged by the results on this one street, or a second scene with 4K and 8K textures should be measured first.
- Whether SceneDB's older tier engine should be removed: the engine configures it and nothing uses it.
- Whether the colour error of tiles (the sRGB curve is applied after filtering, giving up to 0.08 error between two coarse mips) is worth a second view of the atlas.

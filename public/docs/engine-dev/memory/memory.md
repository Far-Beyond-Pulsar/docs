---
title: "Memory: how it is held, bounded and inspected"
description: "How the engine holds and limits memory for assets, and how to find where it is using it."
order: 1
lastUpdated: "2026-12-31"
---

This page explains how Pulsar holds asset data in memory, what limits it and how to find out where memory has gone. It matters to anyone who adds code that loads or keeps large data.

The design exists because of a real failure. A project with a few hundred 4K textures drove the editor to 12 GB, and then 21 GB, of committed memory. The cause was not a leak. Every texture that a material referenced was decoded to full-size RGBA8 (four bytes per pixel, uncompressed) on a loading thread, kept as the asset's data for as long as any component referenced it, and uploaded to the graphics card with no mips (smaller copies of the image) and no size limit. Memory grew with the *number* of assets, not with what was actually in use.

## One photo on its way to the screen

An artist adds a texture, a JPEG of 4096 by 4096 pixels. On disk it might take 5 MB. A graphics card cannot read JPEG, so the picture has to be unpacked. Each pixel then takes 4 bytes, which makes 64 MiB. A hundred such textures need 6.4 GB in main memory and as much again on the graphics card. This is the failure described above.

The way out has three steps:

1. **Compress it for the graphics card.** BC7 needs 1 byte for each pixel, and the card can read it directly. At the default size limit of 2048 pixels the texture takes about 5.3 MiB, its mips included.
2. **Keep the result on disk.** The compression takes time, so it is done once. The next start reads the finished file.
3. **Throw away what can be read again.** When the texture is on the graphics card, the copy in main memory is not needed any more. It stays as long as there is room, and goes when something else needs the space. If it is needed again, it is read from disk.

After this, memory no longer grows with the number of textures in the project. It is limited by numbers that you can set. The table shows the places where the texture can be, from slow and large to fast and small.

## The stages an asset passes through

An asset now exists in up to four stages, called tiers, each with its own owner and budget.

| Tier | Where it is | What holds it | Budget setting |
|---|---|---|---|
| Cold | The source file (for example a JPEG). | The project. | None. |
| Disk | The derived file, `.pulsar/cache/derived/<kind>/<key>.pdd`. | `pulsar_scenedb::derive_cached` | `streaming.derived_cache_mb` |
| RAM | The cooked bytes in the residency cache. | `pulsar_scenedb::Residency<T>` | `streaming.cpu_cache_mb` |
| VRAM | A `wgpu::Texture` in a scene's `TextureStore`, shared per graphics device. | `TextureStore::register_mips` or `register_shared` | `streaming.texture_vram_budget_mb` |

"Cooked" means converted into the form the graphics card uses, and VRAM is the graphics card's own memory. The VRAM budget is applied as a *mip detail bias* (`helio_textures::texture_detail`), which drops the largest levels of textures, and not by SceneDB's tier engine. A value that has been dropped from RAM is rebuilt by reading the Disk tier, which costs one file read. Rebuilding from the Cold tier costs a decode, a resize, a mip chain and an encode.

## The rules

1. **Data that can be rebuilt is a cache, not owned data.** Anything derived from a source file lives in `Residency<T>`, a cache for the whole process with a byte budget that discards the least recently used entries (LRU). Calling `get()` returns the value or rebuilds it. The cache drops only *its own* reference, so a value in use is never pulled away from a caller. A single value larger than the whole budget is still kept while it is the most recently used, so it is not rebuilt over and over. The code is in `SceneDB/src/residency.rs`.
   - How recently each value was used is tracked by a counter indexed through an ordered map, so choosing what to discard, marking a use and inserting each take `O(log n)` time (tested with 100,000 residents against a reference LRU).
   - `get()` is *single flight*: callers that ask at the same time share one rebuild.
   - `prefetch()` starts a rebuild on the asset loader threads and returns a handle. A `get()` or `Prefetch::wait()` that reaches a prefetch still waiting in the queue claims it and runs it itself, so a loader thread can never end up waiting on the queue it is blocking.
2. **Derived data is cached on disk.** `derive_cached(request, build)` returns the file for the combination of kind, source path, source length and modification time, settings and version, or runs `build` and stores the result. Writes go to a temporary file which is then renamed, a header (magic number, version, length and key) is checked when reading, and a bad file counts as a cache miss. `prune_derived_cache(max)` deletes the least recently used files (each hit refreshes the file's modification time). The code is in `SceneDB/src/derived.rs`. The engine points this cache at `<project>/.pulsar/cache/derived` and prunes it on a background thread when a project opens. A write that goes over the limit also prunes, and a write that would leave less than 2 GiB free on the disk is not made.
3. **Textures are cooked** (see `helio_textures/src/cooked_texture.rs`). First a size limit (`streaming.max_texture_size`, 2048 by default, where `0` turns it off) is applied before conversion to RGBA. Then a full chain of mips is built, averaged in linear light, and finally the data is compressed to BC7 (a block compression format, using the Intel ISPC compressor) when the device supports `TEXTURE_COMPRESSION_BC` and the size is a multiple of 4, and otherwise left as RGBA8. There is one block of data per format, in a `PTX2` container, validated when read. For a 2048×2048 image, RGBA8 with one level takes 16 MiB, RGBA8 with mips 21.3 MiB, and BC7 with mips 5.3 MiB.
4. **The upload understands mips and compressed blocks.** `TextureStore::register_mips` checks every level's byte length against the block layout of the format *before* taking a slot, then writes each level (small levels round up to a whole block).
5. **A texture is a device resource.** SceneDB (`gpu::shared_textures`) keeps one upload per graphics device for each asset and variant at one revision, and one slot per texture store, pruned lazily once no store holds it. The owner produces the pixel data: for images that is `texture_assets.rs`, where the variant is the use of the image and the revision is the content version together with the detail bias.
6. **Locking discipline.** The residency cache lock is never taken while holding a value's slot lock. Values are dropped only after every lock has been released, a rebuild never runs under a lock, and `resident_slot` fetches the cooked data before it takes the upload locks.
7. **Bytes that already form a file are mapped, not copied.** Memory *mapping* lets a file appear as memory without reading it all in. `pulsar_scenedb::SharedSlice<T>` holds either heap memory or a range of a mapped file. Clean mapped pages do not count as committed memory, because the operating system can take them back and read them again. What is mapped: a `.mesh` of format 6 (whose vertices and indices are stored in the file in the form the GPU takes them), the picking BVHs (bounding volume hierarchies, built with `derive_mapped`, kind `mesh_bvh`) and cooked textures. `heap_bytes()` is what the residency cache counts, and it is 0 for a mapped value.
   - Reading a mapped page that is not yet in memory waits for the disk. Code that needs the whole file calls `touch()` on a worker first (as mesh upload does) or runs on a worker (as a pick does when its test would read, `RayTest::Deferred`). `content_triangles` takes the list of objects wanted, so nothing else is read.
   - Only files on a local disk are mapped (`open_disk_file`). Network, FUSE, remote and pak files are read into the heap.
   - A `.mesh` in an older format is not rewritten just because a level was opened (a version 1 file, which stores no content id, always was). Its converted geometry is kept in the derived cache and mapped from there (`meshes_component::stored_geometry`, kind `mesh_geometry`, from 1 MiB of geometry upwards), and so is the fallback cut of a virtual-geometry mesh (kind `vg_fallback`). This costs disk space a second time, within `streaming.derived_cache_mb`, and rewriting the file would save it. Where neither is possible, the geometry is held on the heap and the Problems panel offers to rewrite the file.
   - A mapped file must be replaced by renaming, never truncated. Windows refuses the truncation, and on Linux and macOS it would end the process. The engine's own writers follow this rule.
   - **A limit on Linux and macOS:** if another program truncates a mapped file in place, the process is killed with SIGBUS at the next read past the new end, and nothing guards against this. The mapping code for those systems has not been run.
8. **State goes through the runtime.** The residency cache and the derived cache live in `AssetRegistries`, so that every statically linked copy of SceneDB shares one of each (see "Plugin components and the World" on the [Plugin System](/docs/engine-dev/foundations/plugin-system) page). Adding a `static` there fails the test `tests/world_state.rs`, and adding a field requires bumping `ABI_VERSION`.

## Buffers that wait until there is content

Each level viewport is a complete renderer, so anything a render pass allocates in advance is paid once for every view. Foliage's large buffers (the blade arena, the lists of visible and occluded items, and the two box buffers, about 90 MiB plus the arena) are therefore created on the first frame in which the level has foliage, and kept until the renderer goes away (`LazyBuffer` and `foliage_present` in `helio-pass-foliage-place`).

## One static-mesh acceleration structure per device

A *BLAS* (bottom-level acceleration structure) holds the geometry of one mesh for ray tracing, and a *TLAS* (top-level) places instances of those in the world. Every view's ray-traced scene (`meshes_component::ray_scene`) has its own TLAS and its own BLASes for deforming and skinned meshes. A static mesh's BLAS (its geometry and the opacity of its sections) is held once per device (`meshes_component::shared_blas`) and freed when the last scene tracing it releases it. A shared build is submitted from its own command encoder before it is marked as built, so that any view's TLAS is submitted after it. The acceleration statistics of each view include the shared bytes, because that is what the view traces, so do not add them up across views.

## Settings

These are project settings owned by `streaming`. The full list of texture streaming keys (budget, demand, eviction, slots and the advanced ones), each with its default, range, reader and whether it applies while running, is under "Texture streaming settings" on the [Settings](/docs/engine-dev/foundations/settings) page. The table below covers the memory ones.

| Key | Default | What it controls |
|---|---|---|
| `max_texture_size` | 2048 | The largest decoded side in texels. It caps every Texture Quality preset; `0` disables the cap. |
| `coarse_texture_size` | 128 | The largest side of the first, small version a texture loads as; `0` loads in one step. |
| `cpu_cache_mb` | 1024 | The residency cache budget for cooked data in RAM. |
| `load_budget_mb` | 0 | The memory that loads in progress may take together (see "Memory budget for loading" on [Level loading](/docs/engine-dev/scene-data/level-loading)). 0 means a sixteenth of the machine's memory, between 256 MB and 4 GB. |
| `derived_cache_mb` | 32768 | The disk budget for derived files, pruned least recently used first at startup and by any write that passes it. |
| `shared_memory_budget_percent` | 15 | Android only, where CPU and GPU share memory: textures and the asset cache together take at most this percentage of `MemTotal`, split 3 to 1 (`helio_textures::device_memory`). Each low-memory callback halves both, down to 128 MB and 64 MB, for the rest of the run. 0 means no share. |
| `texture_vram_budget_mb` | 3072 | The total cooked texture size before every texture, including bound ones, drops its largest mip levels (0 is unlimited). A change applies within a frame. |
| `texture_budget_restore_percent` and `texture_budget_max_bias` | 85 and 6 | The budget's dead band (detail returns only when textures fit within this percentage) and the most mip levels it may drop. |
| `texture_demand_enabled` and the `texture_demand_*`, `texture_evict_*` and `texture_feedback_max_step_ms` keys | On; 1 level, 4 s, 500 ms; on, 75 %, 60 s | Streaming according to each texture's demand, and giving back the memory of textures no longer seen. |

The default sampler for materials (`filter`, `anisotropy` and `wrap`: trilinear filtering, 8 and repeat) belongs to the materials plugin's `texture_sampling` settings, not to `streaming`.

## Finding where memory is: the Memory Explorer

No single tool covers a process in which half of the "RAM" is actually video memory, so the Memory Explorer (a tab in Mission Control) offers five views.

![The Memory Explorer tab of Mission Control with cache and load budget figures and heap tracking off](/docs/assets/memory/01-memory-explorer.webp)

*The Memory Explorer in Mission Control, opened from the Tools menu. Heap tracking starts off.*

### Heap

This view lists live allocations at or above a threshold (4, 16, 64 or 256 MiB), grouped by call stack with up to 48 frames, and attributes each to the first frame that is not internal plumbing. It is *off by default*, because it captures a backtrace for every large allocation: turn on "Heap tracking" and then load the assets. Allocations made before tracking was enabled are not listed. The code is in `ui_log_viewer/src/utils/large_allocs.rs`. The same view shows the residency cache (resident, budget, evicted, rebuilt, prefetched and joined) and the derived-data cache (hits, cooks and bytes).

### GPU

This view shows the allocator report of wgpu (the graphics library) for every engine device (`device_loss::watched_devices`), by allocation name and by how full each memory block is. Video memory is invisible to the heap tracker.

### Owners

This view shows what each plugin says it owns, item by item, in columns of bytes that the plugin names (`engine_backend::services::memory_owners`). A plugin submits a `MemoryOwnerRegistration` from its root, and the engine names no kind of object. The meshes plugin reports every virtual-geometry asset of every renderer: its full classic geometry on the GPU (zero once only its fallback is resident), its fallback and its resident cluster pages (`meshes_component::virtual_geometry_host::memory_rows`, from `VgRuntime::asset_memory`; see section 2.3 of the [virtual geometry plan](/docs/engine-dev/geometry/virtual-geometry)).

Its "Mesh geometry" table lists what the shared vertex and index pools hold, largest first: the asset each geometry was loaded from, how many rows and leases use it, the objects that show the asset (the first four by name, then a count), and its bytes in each pool (`meshes_component::geometry_memory::memory_rows`, from SceneDB's `InternedVarLenPool::audit`). A mesh whose vertices move has ranges of its own and is not listed, and geometry that no loaded asset named shows its content key.

### Textures

This view lists every GPU texture shared by the scenes, one row per device texture (from `helio_textures::texture_report::snapshot`, which reads SceneDB's shared-texture table): the mip levels held out of the chain, resident and native bytes, format, size, slots and uploads in progress, with the use and format decoded from the variant. Above the table are a summary (resident, native and budget, detail bias, slots used against capacity, vacated and uploading), a bar showing resident bytes by use (colour, data and normal) and filters (over-resident, uploading, fallback or vacated; the checked ones are combined with "or"). The table can be sorted by any column and is *virtualised*, meaning that only the rows on screen are built.

The view costs nothing while closed. While it is visible, an editor task takes a snapshot once per second, locking SceneDB's table once and using `try_read` on each store, and sorting runs in the same task. The exported report lists the textures with the most resident bytes (500 unless Editor Settings > Memory Explorer says another number, with 0 meaning all) and states how many it left out. The demanded mip level and its age come from `texture_assets::demands()`. The refresh period, the report length and the starting sort and filters are editor settings (`editor.memory_explorer`). The code is in `ui_log_viewer/src/utils/texture_view.rs` (order, filters and report text) and `components/panels/memory_explorer.rs`. The view does not use the Owners service, which only has byte columns and is not virtualised.

Clicking a row edits that texture's own entry in `.pulsar/texture_groups.json` (group, maximum size, smallest mip, bias and first version), one value per click. The change is saved through `engine_fs` in a task and applied immediately (`texture_groups::save_override_entry`).

### Process

This view uses the Windows function `VirtualQuery` over the whole address space. Regions marked `PAGE_WRITECOMBINE` are memory visible to the GPU (windows into video memory and upload heaps), never ordinary heap. A 256 MB write-combined block is a device-memory block of the `gpu-allocator` library, and a 64 MB one is a host-memory block.

The same split of the process, including what is resident and the driver's share, is available from the MCP tool `memory_process` (see the [RAM attribution record](/docs/engine-dev/memory/process-memory)). On NVIDIA with DirectX 12, the 32 MiB write-combined resident blocks and the roughly 15.6 MiB heap segments of driver objects are command-allocator memory, one share per wgpu command encoder.

### Exporting

"Export report" writes all of this, including the owners' tables and the textures section, to `<project>/.pulsar/profiling/memory/memory_report_<unix>.md`. To time how long your own images take to cook, use the ignored test `real_texture_cook.rs` (its header explains how).

## Choices already made

Several changes have been made since the original problem.

- **Every engine device asks for BC texture compression** (`render_runtimes::request_engine_device`). Previously only the editor's window asked for it, so a built game's device had none, and every texture cooked and stayed as RGBA8. The Bistro test level's 565 textures took 8.26 GB of video memory in the game and 2.07 GB as BC7 (from the allocator report, `PULSAR_FRAME_STATS` and round 5 of the game performance log). The detail budget did not catch this at the time, because the bias was set as textures were bound, and textures bound before the total crossed the budget stayed at full size. That has been fixed.
- **A texture's use decides its format.** `TextureUse` (Color, Data or Normal) is part of the cook key and of the per-device share key, and the material graph's `texture_uses` assigns it. Data and normal textures are linear BC7 by default; BC5, which is the same size as BC7, can be chosen for a group with `normal_format` (see "BC5 normal maps" below).
- **The default material sampler** (in the materials plugin's `component/src/sampler.rs`) uses trilinear filtering, 8× anisotropy and repeat, taken from the project settings `texture_sampling.filter`, `anisotropy` and `wrap`, and is installed after the renderer is built.
- **How much of a texture is in memory** follows a budget and what the views need, or, for a group that asks for it, tiles. See [Texture streaming](/docs/engine-dev/memory/texture-streaming).
- **The `texture_stream_pool_mb` setting is gone.** It fed SceneDB's tier engine (through `configure_tiers` with no materialisations), which counts pool ranges and column rows that the engine never promotes. No texture was counted there, so it limited nothing. A saved value is skipped on load and not written again.
- **Textures load coarse first** (`streaming.coarse_texture_size`, 128 by default), with the full cook following, nearest first. Both are cooked, cached and budgeted like any texture (the coarse cook is keyed by its size). Binding is budgeted per frame (`streaming.asset_bind_budget_ms` and `asset_bind_max_per_frame`). See "Asset streaming" on [Level loading](/docs/engine-dev/scene-data/level-loading).
- **Prefetching** goes through `warm`. It brings back the forms of a texture that were used before and that the cache has since dropped, so the read is under way before the scene needs the texture.
- **A hang in parallel `gpu_assets` tests** was caused by creating graphics devices concurrently in tests. Every GPU test helper now takes a `DEVICE_CREATION` mutex.
**A freed range waits for the flush.** Handle tables reach the GPU when the scene's mirror is flushed, while pool contents are written at once. A variable-length pool of a `SceneGpuStore` therefore does not hand out a freed range again until the next flush has queued tables that no longer name it (`pulsar_scenedb::gpu::var_len_pool`, "When a freed range can be written again"). A range taken since the last flush is in no uploaded table and is reused at once. Content that changes between two flushes can so occupy its old and new ranges until the second one.

- **Mesh pools are shared by every scene on a device** (SceneDB#90). The vertex, index and skin pools of the static and skeletal mesh components are declared `#[gpu(content_id = ..., shared)]`, so SceneDB keeps one buffer per device and one range for each distinct geometry, counted by the scenes holding it (`pulsar_scenedb::gpu::shared_pool`). The GPU report lists `scenedb-var-len-pool-"builtin_mesh_vertex"` once per device. Each additional scene showing the same meshes saves 36 bytes per vertex, 4 bytes per index and 32 bytes per skinned vertex (about 60 bytes per vertex for a mesh with two triangles per vertex). Views over a single `SceneDb` already shared one mirror and gain nothing. Other pools remain per scene.
- **Virtual-geometry meshes keep only a fallback on the GPU** (#2048). Once a renderer draws a mesh's clusters, its full classic geometry leaves the mesh pools, and an error-bounded simplification taken from its cluster hierarchy stands in for it (for shadows, rays and the instance itself until its pages are resident). The error bound is the one set on the mesh asset (in the mesh viewer), or else the smaller of `project.virtual_geometry.fallback_relative_error` (1 % of the radius) and `fallback_largest_error` (2 cm where the mesh is placed). All these copies together stay within `fallback_budget_mb` (256 MiB); if they exceed it, the length limit doubles until they fit (`meshes_component::copy_budget`). The Owners view shows each asset's classic, fallback and page bytes.
- **The full geometry is never uploaded** for a mesh that stores its cluster data. The asset loads with its fallback, and virtual-geometry instances are bound to it. A renderer that cannot draw clusters swaps them back.
- **Stored cluster data stays on disk** where the file system can stream it (`virtual_fs::open_read_streams`): memory holds each mesh's tables, and holds a page only while it is being uploaded. A pak file streams too (`pulsar_content::pak::PakFile`, one compressed block at a time, with the hash checked when it is read in order to the end). A remote or plugin-mounted file is still held in full.
- **Large GPU buffers grow by a quarter**, not by doubling (`scenedb_api::gpu::dynamic_buffer::grown_capacity`).
- **A bind group over a material texture table is held in a `helio_core::gpu_cache::BindGroupSlot`**, rather than made every frame or kept in the frame cache. On DirectX 12, each one takes the table's whole capacity (about 4100) of the 1,000,000 shader-visible descriptors.

The editor's memory with texture cooking in place has **not yet been measured**; to do so, export a Memory Explorer report on the new build.

### BC5 normal maps

BC5 (code 2 in the same `PTX2` container) is only for normal maps: it stores red and green, with no alpha, and takes 5.3 MiB, the same as BC7. It is turned on per group (`<group>_normal_format = bc5`, the default being bc7). The cooked data is validated when read, so a BC5 entry read as BC7, or the reverse, is a cache miss (`CookedTexture::from_bytes_expecting`). The choice reaches the GPU when a texture is sampled as a normal map in a group set to `bc5`, on a device with `TEXTURE_COMPRESSION_BC`, with a size made of whole blocks: it is uploaded as `Bc5RgUnorm`, and its SceneDB entry carries `TEXTURE_MODE_NORMAL_RG`, written by the owner when it binds (`texture_assets::note_entry_mode`). The one shared read function (`scene_texture_decode`) then rebuilds `z = sqrt(1 - x^2 - y^2)` and returns a texel shaped like BC7, with alpha 1 (the constant spread).

BC5 saves no memory compared with BC7, since the block size is the same; its benefit is that each channel has its own endpoints. A group's `normal_format` is what a texture was loaded with, so changing it reports the source as out of date (like a change of size), and the host loads it again. A texture whose source is used by two groups stays BC7 unless both groups opt in.

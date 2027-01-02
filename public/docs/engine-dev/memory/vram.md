---
title: "Video memory: the VRAM tracker and the VRAM Map"
description: "How every allocation of video memory is tagged with its owner, and how to see the result in the VRAM Map."
order: 2
lastUpdated: "2026-12-30"
---

*VRAM* is the memory on the graphics card. It is usually the scarcest memory a game has, and it is hard to see from ordinary tools. This page explains how Pulsar records who owns every allocation of it, and how to look at the result. It covers GPU memory only; process memory (the heap, the address space and the residency cache) is covered by [Memory](/docs/engine-dev/memory/memory) and the Memory Explorer.

Think of a graphics card with 8 GB of memory, of which 7.5 are in use. The driver can tell you this number and no more. You want to know: is it the textures, the shadows, or something that was forgotten? For this, each piece of memory needs a name on it. The engine writes the name when it asks for the memory, and the VRAM Map draws one rectangle for each piece, as large as its share. If the largest one says "shadow atlas", you know which setting to look at.

## The tracker

The tracker is the module `engine_backend::services::vram`. Calling `vram::snapshot(usage)` returns a `VramSnapshot`. The information is read only when a tool asks for it, and nothing runs every frame.

### What is allocated

The snapshot takes each engine device's allocator report from wgpu (the graphics library): every memory block obtained from the driver and, inside it, each allocation with its label, offset and size (`VramDevice`, `VramBlock` and `VramAllocation`). Helio, SceneDB, the plugins and the user interface all allocate through wgpu, so the total is complete.

### Who owns it

Each allocation is stamped with an owner at the moment it is made, so nothing depends on an owner remembering to report.

The engine's copy of wgpu (our fork, on the branch `helio/v31.0.1`) has *allocation owners* (`wgpu::wgt::allocation_owner`). There is a stack of owner scopes for each thread, and every buffer, texture and acceleration structure that the Vulkan and DirectX 12 backends allocate while a scope is open is named `owner<US>label` in the allocator report. `scope` calls nest (giving a path such as `Helio/shadow`), and `root_scope` starts a new path, for a library that owns what it allocates regardless of who called it.

- **SceneDB** opens a scope called `SceneDB` around every buffer and texture it creates (`pulsar_scenedb::gpu::vram::owner`), through a hook that `request_engine_device` installs, so that SceneDB itself builds against any version of wgpu.
- **Helio** (`helio_core::vram`) opens `Helio/<node kind>` while building a node of the render graph. Each pass remembers the owner it was built under (`RenderGraph::add_pass`) and runs `prepare` and `execute` under it. A scene derivation runs under `Helio/<derivation>`, the graph's render targets are `Helio/graph targets`, and everything else the renderer does (its own targets, uploads, the profiler and building the renderer) is `Helio`. Owner names are stored once, so opening a scope during a frame allocates nothing.
- The renderer host gives each plugin's host part the name `Renderer host/<name>`, and the game window's own target is `Game window`.

Anything allocated outside every scope is labelled `Unscoped`. The VRAM Map's toolbar and the game's `GPU_MEMORY` log line give the total and labels of these, which shows where an owner still needs to be added. On the Bistro level this is 0.5 MB, all of it internal buffers of wgpu.

### How much is used

When asked for usage, the snapshot also gathers *claims* (`VramClaim`). A claim is an owner's statement that `used` of the `capacity` bytes of the allocations with a particular label hold live data (`used` is `None` when the owner cannot tell). `VramSnapshot::name_use` adds up the claims on a label, and a claim's owner also names an unscoped allocation that has its label.

- **SceneDB** reports its own pools. Every variable-length pool that a `SceneGpuStore` creates joins a weak list in `pulsar_scenedb::gpu::vram_use`, with its capacity and its number of live elements taken from the pool's free list. A pool shared across the device (mesh geometry, SceneDB#90) is listed once however many scenes hold it.
- **A plugin** submits a `VramProviderRegistration { origin, owner, claims }` from its root (using `pulsar_plugins::registration!`; the engine names no kind). The `claims` function runs about once a second while a tool is reading, off the user interface and frame threads.

A cache that keeps GPU resources after their renderers are gone submits an `IdleGpuCacheRegistration { origin, name, release }` the same way. `release_idle_gpu_caches` runs them all: the editor before it loads a game library, and the library when the game stops, since nothing draws from that copy afterwards.

Some things do not report usage yet and show only what is allocated, with use "not reported": SceneDB's row buffers (growable and dirty-tracked columns, where the capacity is known but live rows are not reported), Helio's pass buffers and the texture store. Each needs one claim in its owner.

## Replaced buffers

When a scene buffer needs to grow, a new `wgpu::Buffer` is created, and wgpu keeps the old one alive while anything still refers to it. A *bind group* (the object that connects buffers to a shader) refers to its buffers, and a render pass that sits idle keeps referring to whichever buffer it last bound if it only rebuilds its bind group when it runs. On a test slice of 2,012 meshes, the mesh pools had 9 vertex and 9 index buffers still alive after loading, 5.2 GB for 1.2 GB of geometry. That count comes from the allocator; that idle ray-tracing passes were what held them comes from reading the code.

The engine deals with this as follows.

- **The notice.** SceneDB calls every hook registered with `pulsar_scenedb::gpu::on_buffer_replaced` with the old buffer before it lets go of it. The engine passes this to `helio_core::gpu_cache::release_replaced_buffer`, which drops the bind groups over that buffer in every `GpuCache` and `BindGroupSlot` in the process, whether or not their owner is drawing. Nothing is destroyed: work already submitted, and a bind group someone still holds, remain valid.
- **The rule.** A bind group over a scene buffer that lives longer than one frame must be held in a `GpuCache` or a `BindGroupSlot`, never in a field of its own. A cache key that only needs to tell whether a buffer is the same one should hold the buffer's identity, not the buffer itself. For example, `helio_core::acceleration` once kept the vertex and index pool that each ray structure was built from in its key, for as long as the structure lived.
- **The check.** `services::render_runtimes::replaced_pools` counts a pool's live buffers in the allocator report 5 seconds after it grows. More than one is reported as a finding in the Problems panel ("Video memory is held by old buffers of a pool that grew"). The finding names the pool but not the holder, because wgpu does not say who holds a buffer.
- **Fewer growths.** `VarLenGpuPool::expect(n)` says how many elements are still to come, so that the next growth makes room for all of them at once. Saying this allocates nothing. `meshes_component::expected_geometry` says it for a level's meshes, using the headers of their files and of their stored fallback cuts. A fallback that has never been cut has no known size, so the first load of a level still grows in steps.

A renderer thread can look up the old buffer just before another thread grows the pool, and create a bind group over it after the notice has gone out. The notice therefore also notes the buffer's identity, without holding the buffer, and each render graph ends its frame by dropping the bind groups over the buffers replaced since its previous frame. A pass that then goes idle keeps nothing old.

## Work still on the GPU

The engine never destroys a buffer or texture that it has bound. It drops references, and wgpu keeps each resource until the work that names it has finished, whether that work is recorded and waiting to be submitted or already submitted. A pool that grows, a resize, a cache or renderer that goes and a replaced bind group therefore need no wait and no frame counting. `crates/renderer/helio/crates/helio-core/tests/frees_in_flight.rs` grows a pool, drops caches and replaces a target while such work is pending, and checks what the work produced.

A change that calls `destroy` on a resource would break this rule, because `destroy` takes the memory away at once and any later submission that names the resource fails.

## Driver blocks

Resources share memory blocks obtained from the graphics driver. The space that an allocator report reserves but does not allocate is free space inside these blocks. A block is returned to the driver only when nothing is left in it, so things that a load creates and then drops (old pool buffers, staging buffers and textures before the budget applies) can leave large, partly empty blocks behind.

The setting **Video Memory Blocks** (`memory_blocks`, in the Renderer Device settings; it takes effect after a restart) controls how much is taken at a time. The default is Small (16 MiB, doubling up to 64 MiB, with system memory taking half of that), and the alternative is Large (128 to 256 MiB). The environment variable `PULSAR_MEMORY_BLOCKS=small` or `large` chooses for one run of the editor and saves nothing. A resource larger than the block size gets its own memory either way. The MCP tool `memory_heap` with `report` lists, by block size, how many blocks there are and how much of them is unused.

## A limit on ray-tracing structures

A *BLAS* is the structure that lets a ray find the triangles of one mesh. By default every static mesh in the level keeps its BLAS for as long as it is loaded. On the test slice that is 891 MiB, and a larger level takes more. Two project settings on the Ray Tracing page change this, and both apply while the game runs:

| Setting | Key | What it does |
|---|---|---|
| Stream Ray Structures | `ray_tracing.stream_structures` | Drops the BLASes of meshes that the ray-tracing culling leaves out anyway (past `culling_radius`, and smaller than `culling_angle`), and builds them again shortly before they are needed. What rays see stays the same. Off by default. |
| Ray Structures Memory (MiB) | `ray_tracing.structure_memory_mb` | The most memory the BLASes of all static meshes may take together. It turns streaming on as well. 0, the default, means no limit. |

When the meshes within reach need more than the limit, some of them are left out of the ray-traced scene until there is room. They are still drawn, but they are missing from ray-traced reflections, bounced light and ray-traced shadows. `meshes_component::ray_budget` chooses them as follows.

- **By size in the view, not by distance.** Each BLAS counts by the largest angle that one of its instances spans, because a distant mountain matters more to a reflection than a nearby pebble. The largest that fit are kept. One that does not fit is passed over, and smaller ones behind it may still fill the space.
- **One huge mesh against many small ones.** A second choice takes the BLASes that need more than half of the limit last. The choice whose meshes cover more of the view in all is used, measured as the sum of the squares of their angles. The first choice alone would keep one very detailed plant and leave out dozens of walls and columns for it.
- **Once for the device.** Views share their BLASes, so they share one limit too, and a mesh counts by the view it looks largest in.
- **Without flicker.** A BLAS that is kept counts for 1.25 times its angle, so a mesh at the edge does not come and go.
- **When something changed.** The choice is made again after the eye has moved 1.25% of the culling radius (3.75 m by default), after new meshes arrive, and when the exact size of a BLAS becomes known. The exact size is only known once the BLAS has been compacted, so until then it is estimated from the number of triangles.

New BLASes wait to be built while older ones are still being compacted or dropped, so the limit nearly holds while a level loads too. A BLAS takes about three and a half times its final size until it is compacted, and that can take the total over the limit for a short time.

The limit does not cover skinned meshes and meshes that change shape, whose BLASes belong to one view, nor the instances' top-level structure. The nearest instances of mesh instance sets always keep theirs. A view that is no longer drawn keeps what it holds.

If meshes are left out for more than five seconds, the Problems panel says so and gives the memory that is missing. The frame statistics are `rays.blas_bytes`, `meshes.ray_structures_left_out`, `meshes.ray_structures_left_out_bytes` and `meshes.ray_structures_limit_bytes`. The last three are the same for every view of the device.

What the limit costs depends on the level. Two levels were measured on an RTX 4090 at 2560x1440 on Vulkan:

| Level | BLASes without a limit | Half of that | A quarter of that |
|---|---|---|---|
| Jungle Ruins (83 meshes) | 175.7 MiB | No visible change | The pyramid loses the shadows under its ledges |
| Sponza with ivy (114 meshes) | 197.4 MiB | No visible change | Small light leaks along stone joints |

A compacted BLAS took about 19.5 bytes for each triangle on this card. While a level loads without a limit, its BLASes take more than twice their final size, because they are not yet compacted.

## The VRAM Map

The VRAM Map (`crates/editor/ui_vram_map`) is a window of its own, opened from the Tools menu or the status bar under "VRAM Map". It draws the snapshot as a *treemap*, a picture in which each allocation is a box whose area is proportional to its size (using the squarified method of Bruls, Huizing and van Wijk), and refreshes every second.

![The VRAM Map with allocations nested under the render passes that own them](/docs/assets/memory-index/01-vram-map.webp)

*The VRAM Map by owner: each rectangle is sized by the memory it holds.*

It has two arrangements.

- **By owner** groups by device, then owner path (for example `Helio` › `shadow`), then label, and then each allocation when a label has several. A box called "Free in driver blocks" shows memory that the process holds but no allocation covers.
- **By block** shows each driver memory block, with its allocations and free gaps in address order as a strip treemap (following Bederson, Shneiderman and Wattenberg, keeping reading order and nearly square boxes). This shows the physical layout, so fragmentation is visible.

A box's area is its allocated bytes, and its hue comes from the first part of its owner path. In a leaf box, the part filled with full colour, from the bottom up, is the share that its owner reports as live, and the pale remainder is allocated but unused. A box with no report is drawn in full colour, and its hover text says "use not reported". The mouse wheel zooms around the pointer, dragging pans, double-clicking frames a box's group and **Fit** resets the view. Turning "Usage tracking" off reads only the allocator reports.

A built game logs the same snapshot when `PULSAR_FRAME_STATS` is set, as `GPU_MEMORY` lines showing totals by owner, the largest by owner and label, and the unscoped labels (see round 5 of the [game performance log](/docs/engine-dev/gameplay/performance)).

---
title: "The profiler"
description: "Pulsar's single profiler for the editor, games and VR, and how to use Tracy alongside it."
order: 10
lastUpdated: "2026-12-29"
---

A profiler records how long the parts of a program take, so that you can find out what makes it slow. Pulsar has one profiler for every kind of profiling: the editor, a running game and VR. It records events with the `profiling` library (Pulsar-Profiling, in `crates/external/pulsar-profiling`), stores them with `profiling_store` (in the same submodule) and shows them in the `ui_flamegraph` window.

![The profiler window showing a recording of a game, with a frame strip, CPU and GPU lanes and a table of scopes](/docs/assets/profiling-and-problems/08-recording-timeline.png)

*A recording of a game opened in the profiler.*

The design follows an approved mockup of a "combined profiler". It has a strip of frames, lanes of activity, memory counters, arrows that show synchronisation, details for a frame, span or memory, and tabs of analysis.

This page starts with one slow frame and how to find its cause. It then explains how data flows from the code being measured to the screen, what each view shows, the performance budgets the profiler is held to, and what has not yet been verified.

## Find out why a frame was slow

The game runs well, but it stutters when a wave of enemies appears. This is how you find the cause.

1. **Record.** Open the profiler, choose the running game and click **Record**. Let a wave appear, then stop the recording. Ten seconds are enough.
2. **Look at the strip at the top.** Each column is a frame, and its height is the time that the frame took. Most frames took 7 ms. One took 60 ms and stands out. Click it, or click **Next spike**.
3. **Look at the lanes below.** Each lane is a thread or the GPU, and each block is a **scope**, a piece of code with a name and a duration. A block that lies under another was called by it. In the slow frame, the GPU lane is short and the game thread is full, so the cause is not the drawing.
4. **Follow the widest block down.** `tick` is 55 ms wide. Below it, `spawn` takes up nearly all of this, and below that you see `load_sound` forty times.
5. **Conclude.** Each enemy loads its own sound when it appears. Load the sound once before the wave, record again and compare.

Step 3 matters most, and it is the step that people skip. A frame waits for the slower of CPU and GPU. If the GPU takes 6 ms and the game thread 55, then a lower resolution changes nothing.

The guide [Profiling and problems](/docs/guides/game-dev/profiling-and-problems) goes through such a case with screenshots. The rest of this page is for people who work on the profiler, or who want to know exactly what a number means.

## How data flows

Events travel from the code being measured (the **producers**) to a file, and from the file to the screen.

```mermaid
flowchart TB
  producers["<b>producers</b><br/>scopes (ProfileEvent), records (profiling::records)"]
  queue["profiling queue<br/>(bounded, drops counted)"]
  collector["ui_flamegraph::collector<br/>(4 ms)"]
  writer["profiling_store::Writer"]
  pprec[".pprec"]
  rec["profiling_store::Recording<br/>(index + budgeted chunk cache)"]
  view["view<br/>(timeline, strip,<br/>panels, tables)"]
  queries["view::queries<br/>(background jobs)"]
  sql["sql (virtual table)"]
  mcp["MCP profile_* tools"]
  producers --> queue
  queue -->|"in-process, or<br/>shared-memory ring v2"| collector
  collector -->|streams| writer
  writer --> pprec --> rec
  rec --> view
  rec --> queries
  rec --> sql
  sql --> mcp
```

## What is recorded

**Scopes** are `ProfileEvent` values.

![The list of processes the profiler can record, with the recording options of the selected game](/docs/assets/profiling-and-problems/06-profiler-targets.png)

*The processes that can be recorded, and the options for the selected one.*

**Records**, defined in `profiling_api::records`, are everything else:

- `FrameMark` marks the frames of a named stream. `record_frame(stream, ms)` records one, and `record_frame_time` marks the stream called "Frame".
- `MemorySample` records allocated and reserved video memory, the process's private bytes and totals per owner. Fields that could not be read are `None`, never 0.
- `AllocRecord` records a baseline, allocation or free, with an id, owner and label.
- `LinkRecord` draws a link, created with `record_link(from, to, label)`.
- `HeadsetFrame`, `CounterRecord`, `GapRecord`, `ProcessRecord` and `FrameGpuWork` cover headset frames, counters, lost data, processes and the GPU interval of one frame's work (see [Frame boundaries](#frame-boundaries)).

`record_frame` also samples the private committed bytes of the process (`GetProcessMemoryInfo` or `RssAnon`; not available on macOS). This is a different figure from the size of the heap.

The queue between producers and collector holds at most 2^20 events (about 300 MB). Beyond that, events are refused and **counted**. The shared-memory ring used between processes (version 2) carries both events and records, told apart by a tag byte, and counts its drops too. Both kinds of loss become gap records. The viewer can also request memory capture, using `CONTROL_MEMORY` for remote targets.

## The recording format

Recordings are stored by `profiling_store` in `.pprec` files. This format was chosen by measurement over using SQLite as the primary store: it uses about 18.7 bytes per event and writes at about 3 million events per second.

A file is made of append-only blocks, each with a kind, track, time range and length, followed at the end by an index block and a trailer. If these are missing, for example after a crash, the file is re-indexed by walking the blocks. Whatever had been flushed (at most 2 s old) is kept, and the viewer says the recording was not finished.

A **track** is one lane (a process, thread or logical track) at one nesting depth. The spans of a track follow one another, so they are stored in **chunks** of 2048 rows, with delta and varint compressed columns, each covering a tight time range. Every field of `ProfileEvent` is kept (metadata strings stay per chunk), and self time is computed while writing.

Each chunk has an **aggregate block** giving, per name, the number of calls, total and self time, minimum, maximum and the position of the longest call. Aggregating a time range therefore reads totals for whole chunks and individual rows only at the edges.

Each track also has **levels of detail** at 8 µs, 64 µs, 0.5 ms, 4 ms, 33 ms, 0.26 s, 2 s and 17 s. A level merges neighbouring spans up to its width and keeps their count, busy time and longest member. A level that would keep more than 55% of a track's spans is not stored, because the finer data is nearly as small there.

The file also holds frame marks, memory samples, allocation records (with a checkpoint of the live set every 32,000 records), links, gaps, headset frames, counters and histograms of durations per lane and name, in quarter-octave buckets. The writer's memory is bounded by one partial chunk per track, plus the string table and the set of live allocations.

Older `.db` recordings can still be opened. The `import` mode streams them, sorted by end time and spilling to disk, into a cached `.pprec` in a `.cache` folder beside them. Their `__FRAME_MARKER__` rows become one frame stream per marking thread. Without markers, a frame-like scope such as `Game::Frame` creates the stream. These recordings hold no memory, link or headset data, so those lanes are absent.

For queries, `sql::open` presents a `.pprec` file as the old `profile_events` table, with an added `self_ns` column and frame marks as `__FRAME_MARKER__` rows. Constraints on `start_ns`, `name` and `thread_id` skip whole chunks. The SQL of the MCP tools and `profile_query_sql` therefore run unchanged.

## The viewer

The viewer (`ui_flamegraph::view`) stays fast by reading only what it needs.

![The profiler viewer on a slow frame, with the Call tree tab open under the timeline](/docs/assets/profiling-and-problems/09-next-spike-call-tree.png)

*The viewer on one frame, with the call tree below the timeline.*

Opening a recording reads the index, strings, frames, memory totals and gaps, and keeps the coarsest levels pinned in memory. Scope data is read for each visible range into a cache with a budget of 256 MiB, which discards the least recently used data in batches.

A paint never reads the file. Anything missing is drawn from a coarser level, or as a loading line, and requested. One loader task at a time reads batches away from the user interface thread.

The cost of drawing follows the size of the screen. Only visible rows are drawn, the level of detail is chosen to give blocks of about 1.5 pixels, and neighbouring items narrower than 2.5 pixels are merged before drawing. A merged item says how many spans it stands for, and clicking it zooms in.

Details, analysis tables, synchronisation links and the memory at a frame are computed by cancellable background tasks (`view::jobs`), one per panel, and the tables are virtualized. The frame strip uses a max pyramid, so a column that represents many frames shows the worst of them, and clicking it selects that frame. The mouse wheel zooms the strip. Nothing scans all spans on each draw.

### How the timeline is drawn

The lanes, ruler, frame row, memory curves and arrows are drawn in a single instanced draw call into a `WgpuSurfaceHandle` that the window composites (`view::gpu` and `view::timeline_surface`). The code in `view::timeline` draws into a `DrawList` of boxes, text, clips, segments and triangles, and the shader `graph.wgsl` draws them all. Text glyphs use the interface's own coverage masks (`TextSystem::glyph_coverage`) and correction (`TEXT_COVERAGE_WGSL` and `text_coverage_correction`, which our fork of wgpui makes public), so the text matches the rest of the window.

Panning and scrolling redraw only that surface and call `refresh_buffers`, so the window presents its previous interface again without laying out or painting elements. The rest of the view (the status bar and tooltip) is redrawn when the gesture ends. Hovering, selecting and loading still redraw the whole window.

The reason for this design is cost. Drawing through ordinary interface elements took about 22 ms per window frame during a drag, and overlapping shapes are layered one above another, so two memory curves made of two 1-pixel rectangles per column cost 14 ms on their own. The frame strip is still painted by the interface, with its curves as two paths each (`style::step_curve`) and never one rectangle per column.

### Frame boundaries

A frame has a **CPU part**, which is exactly what its producer marked (from `start` to `start + duration`), and, when a renderer reports it, a **GPU part**. The **bounds** of the frame run from the CPU start to whichever part ends last. A frame is never stretched to the start of the next one. Because a pipelined GPU runs one frame while the CPU records later ones, the bounds of neighbouring frames overlap.

The renderer sends `FrameGpuWork { stream, submitted_ns, start_ns, end_ns }` once a frame's timestamps have been read back. The reader joins it to the frame of that stream that was running at `submitted_ns`. Several views, such as the two eyes of a headset, join into one GPU part (`Frame::{gpu, bounds_end_ns, cost_ns}`). Only calibrated times are sent, because an estimated position cannot bound anything. Every GPU frame is published: Helio keeps the last few completed frames (`GpuProfiler::completed_frames`) because a single poll can finish several. Keeping only the newest, as it once did, lost 133 of 920 viewport GPU frames in one editor recording.

The budget is compared against `cost_ns`, the longer of the two parts. The time from start to finish is latency. It is shown beside the cost but not judged, since the latency of a healthy pipeline exceeds the budget.

The frame row draws each frame over its bounds on two alternating tracks, with the CPU part filled and the GPU part as a strip along the foot. GPU frame bars on the lanes are labelled `Frame N`. When you analyse a selection, CPU lanes are measured over the CPU window and GPU lanes over the frames' GPU window (`queries::FrameWindows`). Highlighting on a GPU lane follows which frame owns the work, never whether it overlaps the CPU part in time. A stream without GPU parts (older recordings, uncalibrated devices and the "Editor UI" stream) behaves as CPU only.

What counts as the CPU part depends on the stream. For a "Viewport" frame it is the CPU's rendering of the viewport. For a "VR headset" frame it runs from the return of `xrWaitFrame` to `xrEndFrame`, since the wait is idle time that would otherwise make every frame as long as a display period. "Game" frames are the intervals between redraws. A change in video memory between two frames counts toward the later one.

### Appearance

The screen follows the measurements and colours of the approved draft (`view::style`). Surfaces, borders, the active row and the budget colours are theme tokens: the theme's base `green`, `yellow` and `red`, not `success`, `warning` and `danger`, which are dark background tints in the default dark theme. The span kinds and memory curves use the draft's series palette as named constants, because the theme has no tokens for them. The screen was compared with the draft at 1600 × 980, using the draft's own sample data converted into a recording. The known differences are that Record, Open and Export replace the sample picker; nothing marks which spans are inferred, apart from a GPU lane of unknown position (drawn dashed); lanes show three nesting rows until opened; and the headset refresh lane says "predicted" or "missed", which is what the records contain.

## Where each piece of data comes from

| What is shown | Where it comes from | What happens without it |
|---|---|---|
| Lanes | Threads and logical tracks of the recorded events, grouped by process and domain. | |
| Frame streams | `record_frame`: "Viewport" (per renderer), "Editor UI" (each window draw, through the engine's GPUI scope hook), "Game" and any other producer's. | The strip says the recording has no frames. |
| GPU placement | Calibration: `services::gpu_clock` pairs the GPU and CPU clocks (DX12 `GetClockCalibration`, or Vulkan `VK_EXT_calibrated_timestamps` on engine devices) and Helio keeps the raw ticks. | Only durations are real. Passes are drawn hollow and dashed under "positions unknown, durations only", and no link is guessed from them. |
| Submit arrows | `record_link` from the CPU scope that submitted the work to the GPU frame. | The link is recorded either way. |
| Spawn arrows | A scope whose recorded parent is on another lane. | |
| Inferred arrows (dashed) | A wait that ends when a scope on another lane ends. | |
| Video memory | Memory capture: `services::vram_capture` compares wgpu's allocator report whenever its counters move (see below). | The memory lane is absent, and the panel explains how to capture it. |
| Process memory | Private committed bytes at each frame mark. | Absent on macOS. |
| Display refresh | `HeadsetFrame` records (predicted display times from `xrWaitFrame`). A skipped prediction is drawn as missed. | The lane is absent. |
| Compositor and headset link (encode, network, decode) | **There is no source** (see [Headset](#headset)). | There are no lanes. |
| Scene lock waits and holds | `engine_backend::scene::lock` (see below). | Only the traced call sites appear. |
| GPU mirror flush size | Counters from `SceneRenderer::upload`. | |

## The scene lock

The scene shared by the engine and editor is a plain `parking_lot::RwLock<SceneDb>`. Code takes the lock through the trait `SceneLockExt` (`read_traced`, `write_traced` and so on), which records the caller's file and line so that the profiler can show who is waiting on whom.

| What you see | What it means |
|---|---|
| `scene read wait at <site> (writer <site>)`, category lock wait | Appears on the waiting thread, only when the lock was not free. `queued writer` means a reader was held back by a waiting writer, and `last reader` marks what a writer was waiting for. |
| A thread's "Scene lock" lane | Shows `scene write held at <site>` and `scene read held at <site>` spans. |
| Counters "Scene lock reads / writes / waits / wait / exclusive hold" | Totals since the previous upload of any renderer (with one renderer, per frame), over all scenes. |
| Counters "GPU mirror flush ranges" and "GPU mirror flush" (KiB) | Measured per upload. |
| `SceneDB change tracker lock wait` and `SceneDB change journal lock wait` | Waits on SceneDB's two internal mutexes, recorded only when contended. |
| MCP `show_performance`: `scene_lock` and `scene_lock_sites` | Totals over the window and the ten most costly sites with `blocked_by`. These are counted whether or not the profiler is recording. |

### Turns

Some work needs the scene for a long stretch and locks it many times. Such work takes a **turn** with the scene before taking the lock (`SceneLockExt::turn` and `write_in_turn`). A frame holds a turn from its first look at the scene (`SceneRenderer::begin_frame`) until its upload is finished (`PreparedFrame::turn`), and a game tick holds one for each stretch that runs over a whole kind of object (animation, physics, components, scripts and notifications) or has a budget of time (streaming and loading a level). Scripts include what plugins do in the script phase: NPCs look and decide there. A frame locks the scene about a dozen times in that stretch. Without the turn, the game tick on its own thread got in between those locks and the frame waited for it several times. A turn that ends goes to the thread that waits for one, so a frame waits for one stretch of the tick at most, and not for the next one too.

A stretch that runs over thousands of objects is itself long. The hook that plugins register for the time before the game's systems (`TickPhaseRegistration::before_systems`) therefore returns its work in **pieces**, and the tick calls it once for each piece. Between two pieces the tick lets a waiting frame have the scene (`SceneTurnWriteGuard::give_way`). It does so only after it has held the scene for as long as it waited for it. Without that rule, frames that follow each other without a pause would leave the tick one piece for each frame, and the game would run slowly. A piece must not leave anything half done that a frame can show, and an entity may be gone when the next piece runs.

A wait for a turn is reported as a wait for the lock at the same site. Take a turn before the lock, and never while holding it.

### Cost and coverage

When not recording, an uncontended read costs one `try_read` and two relaxed atomic writes. A write also reads the clock twice (a write in a turn reads it four times) and takes the site table's mutex on release. A plain `read()` or `write()` is not traced. Plugins outside this repository's crates still use them, so a wait that they cause names either the last traced holder or none. A plugin can adopt tracing by importing `engine_backend::scene::lock::SceneLockExt` and using the `_traced` methods.

## Video memory capture

The wgpu fork that Pulsar uses reports no events for allocating or freeing memory. It does expose counters of bytes and objects per device (the wgpu feature `counters`). The function `vram_capture::sample_frame` runs on the frame thread and only reads those counters. When they have moved, it asks a thread named "profiler video memory" to read the allocator report, compare it with the previous one without allocating, and submit allocation and free records together with their owners (from the fork's allocation owners). Requests are at least 8 ms apart, and the first report is the baseline.

This method has limits. An allocation that is made and freed between two reports is not seen. A swap that leaves every counter unchanged is caught at the next resynchronisation, every 240 frame samples. An event can be dated up to one report later than it happened. `vram::snapshot` is never run every frame. An exact hook for every event would require a change to the fork (`Far-Beyond-Pulsar/wgpu`), although the record format would not change.

The measured cost, by number of live allocations, is:

| Where the time is spent | 1,000 | 5,000 | 20,000 |
|---|---|---|---|
| Frame thread, per frame | 0.1 µs | 0.4 µs | 2.5 µs |
| Sampler thread: allocator report | 0.02 ms | 0.18 ms | 1.71 ms |
| Sampler thread: comparison | 0.04 ms | 0.29 ms | 1.48 ms |

The report takes the allocator's lock, so with 20,000 allocations, a thread that allocates while the report is being taken can wait up to 1.7 ms. This has not been measured in a real editor session.

## Peak memory

The GPU memory report in the editor's log, the `GPU_MEMORY` line of a game's frame report and the `memory_process` agent tool give the most memory the process has held (`services/memory_peaks.rs` in `engine_backend`).

The resident peak is the operating system's own high-water mark, so a short spike is not missed. The two GPU peaks, allocated and reserved, are the largest values of the allocator reports that were read, so an allocation made and freed between two reports is not in them. The GPU peaks count what the engine's devices allocate through `wgpu`, not what the driver holds for itself. Metal gives no allocator report. There each report read asks the card how much it holds for the process (`currentAllocatedSize`), and that one figure is both the allocated and the reserved peak. A profiler recording with memory capture follows every frame instead.

## GPU clock calibration

Calibration lets GPU times be placed on the same timeline as CPU times. It was checked on an RTX 4090 through both graphics backends (the ignored tests of `gpu_clock`): a timestamp written on the GPU falls between the CPU's submission and completion readings. The uncertainty was 2.5 to 4 µs on DX12 and about 1.7 µs on Vulkan, and Vulkan drift between readings 250 ms apart was about 12 parts per million. Metal, and Vulkan devices that the engine does not open itself, have no calibration.

Recordings made before DX12 was calibrated (the editor runs on DX12) used an estimate that places the end of a GPU frame where its results were read back. In a 12 s recording, all 602 GPU frames were drawn ending in the viewport frame after the one that submitted them. Such recordings keep those positions.

## How scope names are interpreted

VR is not a special case: the viewer reads all scopes in a generic way. The module `view::interpret` is the one place where the viewer guesses from names. What a producer declares always wins, and anything guessed is labelled "from the name" (or "from scopes" for a frame stream).

- **What a scope is.** A producer can call `profiling::declare(Declaration::Scope { name, category })` with a category of work, idle wait, lock wait, runtime, rendering or interface. Otherwise the category is guessed from words in the name.
- **Frames.** They come from `record_frame(stream, ms)` or `Declaration::FrameScope`. For a thread that marks no frames, the writer creates a stream from the known frame loops (`profiling_store::interpret`: `Game::Frame`, `VR::frame`, `TickLoop::tick` and `PIE::pie_tick`) and marks it as inferred.
- **Budgets.** `Declaration::Stream { stream, budget_ns }` sets one. Otherwise a headset stream takes the runtime's predicted period or its own median, and other streams take 60 frames per second.
- **Views.** `SceneRenderer::set_profiler_view(label)` gives a renderer's GPU passes their own lane, such as `GPU · Left eye` or `GPU · Viewport 2`.
- **Arrows.** They come from recorded links, from parents on another lane (solid) and from inferred wake-ups (dashed).

Declarations are kept for the life of the process and written into each recording. They cost nothing per frame.

## Headset

The VR runtime, `pulsar_vr_runtime` (`session/report.rs`), declares the categories of its `VR::*` scopes, marks "VR headset" frames with the runtime's display period as their budget, samples video memory every frame, and, while recording, sends a `HeadsetFrame` for each `xrWaitFrame`. The predicted display time is converted through `XR_KHR_win32_convert_performance_counter_time`, which is Windows only, and there is no refresh lane where the runtime lacks it. Each eye's renderer is a part of those frames (`HelioRenderer::set_profiler_part`): its GPU lane is `GPU · Left eye` or `GPU · Right eye`, and it marks no frames of its own.

A GPU device created through OpenXR is calibrated too. `helio_xr::create_wgpu_device_for` enables `gpu_clock::vulkan_extensions` where the GPU has them, and `gpu_clock::adopt` registers the device.

The compositor and the headset link have no data source. Numbers from the runtime (the `XR_META_performance_metrics` extension, which has **not been checked**) would be recorded as `Record::Counter` values, with one lane per name.

## GPU timeouts and driver resets

If a frame hangs the GPU, its timestamps never come back, so the profiler cannot name the pass responsible. For this case, turn on **Project Settings > Rendering > Advanced > GPU Pass Stepping (Slow Diagnostic)**, the setting `rendering.gpu_pass_stepping`, which applies live and is off by default. The render graph then submits each pass on its own, in the usual order, and waits for it (`graph/stepping.rs` in `helio-core`). The log file `engine.log` receives lines starting with `GPU pass stepping:`:

- `still running after 500 ms: <pass>` is written while the GPU is still busy. Before a device loss, this is the pass to look at.
- `<n> ms: <pass>` reports work of 200 ms or more.
- `frame <n> ms; slowest: ...` appears at most every 2 s, for frames over 100 ms.

The entry `work submitted outside this graph` covers whatever the queue already held: uploads, scene copies, acceleration structure builds and other renderers. Because this mode stalls every frame, its times are not frame rate measurements, and a hang that needs two passes running at the same time may not appear.

While the setting is on, the Problems panel lists a Performance finding called "GPU pass stepping is on" (`services/renderer_findings.rs` in `engine_backend`), and the viewport's performance overlay marks its Rendering card **Pass stepping on**. Both read `RendererDetails::pass_stepping`, the value that the frame actually applied (`SceneRenderer::pass_stepping`).

## Copies and queue work in the render graph

The render timing snapshot (`Renderer::timing_snapshot`, which the viewport's performance figures and a game's frame report read) lists these beside the passes:

| Entry | Time | What it covers |
|---|---|---|
| `__graph_uploads` | GPU | The copies of the buffer writes that passes hand to `write_buffer`. They run ahead of every pass and are not part of the graph's total. |
| `__graph_finish` | CPU | Finishing the command encoders, including the wait for the threads that finish them. |
| `__graph_submit` | CPU | Handing the command buffers to the queue. |

The two CPU entries are not part of the CPU total, which is the sum over the passes. When a view renders in the middle of a frame, its extra finish and submit count in these entries and also in the CPU time of the pass that asked for it.

Three things are not timed on their own. A copy that a pass records itself is part of that pass's GPU time. Resource transitions are inserted by `wgpu` between and inside passes, and it offers no place to take a timestamp around them, so measuring them needs a graphics vendor's capture tool. On Apple's chips a timestamp can only be taken at the start and end of a pass, so `__graph_uploads` has no time there. The wait for the GPU happens where the host acquires the next image, which the game's frame report lists as `acquire`.

## Occupancy, bandwidth and cache counters

The profiler records times. It records no hardware counters: how busy the shader units are (occupancy), how much memory the GPU moves, or how often its caches hit. Those come from the tool of the card's vendor, which captures the running editor or game from outside.

| Card and system | Tool | Graphics API |
|---|---|---|
| NVIDIA, Windows or Linux | [Nsight Graphics, GPU Trace](https://docs.nvidia.com/nsight-graphics/UserGuide/gpu-trace-ui.html) | Direct3D 12 or Vulkan |
| AMD, Windows or Linux | [Radeon GPU Profiler](https://gpuopen.com/manuals/rgp_manual/), with captures taken from the Radeon Developer Panel | Direct3D 12 or Vulkan |
| Any vendor, Windows | [PIX](https://devblogs.microsoft.com/pix/hardware-counters-in-gpu-captures/), which offers the counters that the card's driver reports | Direct3D 12 only |

To take a capture that can be compared with another:

1. Pick the API with the **Graphics Backend** setting and start the editor again. The automatic choice prefers Vulkan, so PIX needs the setting at Direct3D 12.
2. Use a release build. Open the same level and place the camera the same way, for example with the camera path of `assets/examples/planet_tour`.
3. Start the editor or the game from the vendor's tool, wait until loading and shader compilation have ended, and capture one to three frames.
4. Find the pass you care about by its name, and read its occupancy, memory throughput and cache hit rates there. Note the card, the driver, the resolution and the commit with the numbers.

The same capture shows the resource transitions that `wgpu` inserts (see above). This procedure has not yet been run on a PC for this page.

## Tracy and the interface's own counters

Besides its own profiler, the engine can send its scopes to [Tracy](https://github.com/wolfpld/tracy), an external profiling tool:

```
cargo build --release -p pulsar_engine --features profile-tracy
```

The feature is off by default and then costs nothing. It also turns on the interface framework's `wgpui: ...` scopes. Use a Tracy client that speaks the 0.11 protocol. It connects to `127.0.0.1:8086`, and either side may start first.

Setting `WGPUI_RENDER_STATS=1` prints the interface's timings once a second under names that match those scopes (`frame: layout` corresponds to `wgpui: layout`). If the two disagree, look for extra frames between the printouts first.

The Profiler tab of the Inspector is a separate tool. It records the interface's own frames, with the editor's `pulsar: HelioRenderer::*` scopes on the same timeline and a Diagnostics tab for resizes and invalidations.

## Budgets

The profiler is expected to handle recordings of many gigabytes, so it has explicit limits that were set before the large test runs. They are measured on the development machine (32 threads, 62 GiB of RAM, an NVMe drive and an RTX 4090), and the `bench` example of `profiling_store` reproduces the measurements (see [Benchmarking](#benchmarking-and-running-the-window-alone)).

| What is measured | Budget |
|---|---|
| Writer throughput on one core | At least 2 million events per second |
| Memory used by the recorder, for a recording of any length | At most 200 MiB |
| Cost of one scope on the instrumented thread | No worse than before, and at most 5 ns when recording is off |
| File size | At most 32 bytes per event |
| Time to open a recording of 5 GiB or more, up to the first picture | At most 500 ms, with nothing read on the user interface thread |
| Data work per frame while panning or zooming, from data in memory | At most 4 ms at the 95th percentile |
| Time for a view that needs new data to be complete | At most 100 ms at the 95th percentile, with a coarser picture meanwhile |
| Private memory of the viewer, for any file size | At most 600 MiB, with a cache budget of 256 MiB |
| Time to aggregate the whole recording (the Functions tab) | At most 2 s per 100 million events, and cancellation within 50 ms |
| Number of drawn shapes | Bounded by the number of pixels, never by the number of events |
| Lost data | Counted and drawn, and never shown as a gap or as "no change" |

A **scope** is a timed stretch of code, the basic thing a profiler records.

## Measured results

These measurements were taken on a recording of 300 million events (5.24 GiB) with the operating system's file cache warm. Reading from a cold disk was not measured.

| What | Budget | Measured |
|---|---|---|
| Writer throughput | 2 million events/s | 4.80 million/s, including the event generator |
| Writer private memory | 200 MiB | 49 MiB at peak |
| File size | 32 bytes/event | 18.8 bytes/event |
| Open to first picture | 500 ms | 40 ms plus 13 ms for the overview |
| Pan or zoom from memory, 95th percentile | 4 ms | At most 2.0 ms (maximum 2.5 ms) |
| New view complete, 95th percentile | 100 ms | At most 15 ms |
| Viewer private memory | 600 MiB | 190 MiB at peak |
| Aggregating everything | 6 s at this size | 0.50 to 0.53 s, with cancellation in 0.1 ms |
| Live recording for 10 s on 4 threads | (none) | 2.57 million scopes/s, 0 dropped, 29 MiB, 12.5 bytes/event, 49% of one core |
| Cost of a scope | No worse than before | 5.2 ns when off, 206 ns while recording |

The benchmark measures the data work per frame, not the time GPUI (the user interface framework) spends painting.

### Comparison with the previous profiler

The previous profiler, tested with 2.9 million synthetic events, shows why it was replaced. Its in-editor capture kept only 1,000,000 of 2,949,409 events because of a retention limit, while its counter of dropped events read 0. Publishing the live history on each 100 ms collector tick copied the whole history and took up to 315 ms. Recording used 0.78 GiB of memory beyond the events themselves. Saving at the end of a recording (to SQLite, with everything in memory) took 6.0 s, at 0.49 million events per second and 118 bytes per event. Opening a recording took 11.2 s on the user interface thread and left 4.25 GiB in memory, about 1.5 KB per event, which would be roughly 425 GiB at 300 million events. Rebuilding its levels of detail when you zoomed or scrolled took up to 61 ms. It could not open multi-gigabyte recordings at all.

## Benchmarking and running the window alone

The `bench` example of `profiling_store` has these modes: `generate <file> <millions>`, `view <file>`, `record <file> <seconds>` and `import <old.db>`.

The `profiler_window` example of `ui_flamegraph` opens the real profiler window without the editor. The `PROFILER_SCRIPT` variable drives it and saves pictures (see its documentation). The example and the benchmark load the `profiling_impl` library, which must be built with the same package and feature selection. Do not give `ui_flamegraph` a development dependency on `gpui-ce/test-support`: it makes every input event draw the window immediately, so the standalone window then shows a lag that the editor does not have.

The benchmark covers data work only. It did not reveal what once made the timeline slow on screen, which was the cost of painting it through ordinary user interface elements (see [How the timeline is drawn](#how-the-timeline-is-drawn)).

## Not yet verified

- The timeline drawn by the GPU has only been compiled. Its shader test and the other tests added with it have not been run, and it has not been seen on screen or timed.
- Frame bounds that include GPU parts, GPU labels per frame and the dimming by ownership are unit tested, but no recording containing them has been viewed on screen.
- GPU clock calibration has not been verified on a device created through OpenXR.
- The profiler has not been verified inside the running editor; it was checked in the standalone window.
- Recording a separate game process from the window has not been verified.
- Data from a real headset (frames, eye lanes, the refresh lane and `XrTime` conversion) and video memory capture in a real editor session have not been verified.
- Cold-disk open times, Linux and macOS have not been checked.

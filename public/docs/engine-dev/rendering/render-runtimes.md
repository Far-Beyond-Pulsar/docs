---
title: "Render runtimes"
description: "Who owns each renderer in the engine, when it draws, and how to create one."
order: 2
lastUpdated: "2026-12-30"
---

A **render runtime** is a renderer together with the rules for when it draws. The engine owns every Helio renderer it runs. Helio itself is a library: it builds a renderer, runs a pipeline and draws a frame into a view, and it knows nothing about threads, tasks or plugins. The service `engine_backend::services::render_runtimes` owns the renderers and draws them. It does not depend on GPUI (the editor's user interface library), and it sits behind the `render` feature, so a game build has it too.

One idea explains most of this page: **one thread draws everything**. An editor can have several pictures at once, such as two level viewports, the preview of a render graph and a running game. You could give each of them a thread with a loop that draws as fast as it can. They would then fight over the same graphics card. A preview nobody looks at would take time from the viewport you are working in, and a hidden tab would keep the fan running.

Instead, each picture is registered with one scheduler. The scheduler goes round the list and asks for each: is it visible, does it have something new to show, and is it its turn? Suppose you move the camera in viewport A while viewport B stands still next to it and a render graph preview is in a hidden tab. In one round the scheduler draws A at once, looks at B and finds nothing new, and skips the preview. When you switch to the preview's tab, it draws in the next round.

An owner therefore never writes a render loop. It hands over a renderer, says when it is visible and lets go.

Read this page before you create a renderer. It explains how to ask for a runtime, how runtimes are scheduled, how they use GPU memory and the graphics device, and how a viewport's frame rate is decided.

## Asking for a runtime

```rust
use engine_backend::services::render_runtimes::{self, RuntimeDescription, UpdateMode};

let runtime = render_runtimes::global().create(
    RuntimeDescription {
        label: "Render graph preview".into(),
        origin: pulsar_plugins::origin!(),   // the plugin (or engine crate) that owns it
        scene_label: "preview test scene".into(),
        priority: 0,                        // higher draws first in a pass
        mode: UpdateMode::WhenVisible,
    },
    renderer,                               // Arc<Mutex<R>> where R: RuntimeRenderer
);
runtime.set_output(Arc::new(ui_helio_viewport::SurfaceTarget::new(surface, frames, refresh)));
```

The call returns a `RuntimeHandle`, which is cheap to clone and is how the owner controls the runtime:

| Call | Effect |
|---|---|
| `set_output(target)` | Draws into `target` from now on, for example a new surface or the replacement for a lost device. It is drawn even when nothing in the scene changed |
| `pause()` | Stops drawing; the renderer and its GPU resources stay |
| `stop()` | Stops drawing and frees the renderer's GPU resources; the description stays |
| `resume()` | Draws again (after a stop, the renderer is built again as a task) |
| `set_mode(mode)` | Sets `Always`, `WhenVisible`, `OnDemand(n)` or `Disabled`, which are explained under [Frame policy](#frame-policy-how-often-each-runtime-draws) |
| `request_frames(n)` | Asks an on-demand runtime for `n` more frames |
| `want_frame()` | Asks for one frame unless one is already owed, for an owner that asks faster than frames are drawn |
| `set_visible(bool)` | States whether the output is shown (for example, a tab in front); `WhenVisible` draws only then |
| `set_before_frame(f)` | Sets a function called right before each frame on the scheduler's thread, for late input sampling |
| `reset_history()` | Makes the next frame start its temporal history over |
| `renderer()` | Gives the renderer as an `AnyRenderer`; an owner that drives a `GpuRenderer` (camera, selection, mailbox) keeps its own `Arc` |

Dropping the last handle destroys the runtime, and its renderer is freed once any frame in flight has finished. A runtime whose origin's plugin is no longer enabled is destroyed when the set of plugins changes. `RenderRuntimes::shutdown` stops the scheduler and joins its thread.

## The scheduler

### One thread draws everything

A single persistent task called **Helio runtimes** (with the role Render) draws every runtime. On each pass it takes the runtimes in priority order and draws each one that is running, wants frames (according to its mode and visibility), is due (see "Frame policy" below) and has a ready output. It then sleeps until the next runtime is due or until something wakes it: a new output, a mode change, a frame request or the GPU finishing a frame. It never waits for a window to show a frame.

While it runs, the scheduler holds the system timer at 1 ms (`timeBeginPeriod` on Windows). Without this, its sleeps would wake on Windows' 15.6 ms tick, which capped every viewport at 64 Hz. For each frame it gives the renderer a frame budget: the interval of the rate limit, or the output's interval when there is no limit (`GpuRenderer::set_frame_budget`, which Helio exposes as `PassContext::frame_budget_ms`). Passes that stream work in use the budget to keep the display's pace.

Pulsar deliberately has no render loop per viewport. Loops on one device would contend for the same queue and submit lock and would gain no parallelism. The file `architecture/raw-threads-allowed.txt` therefore lists no render loop. Drawing all viewports from a single render thread is also what other engines do.

### Building and rebuilding

A renderer's first build can take seconds because pipelines are compiled, so it runs as a pooled task, **one build at a time**, so that the other runtimes keep drawing. Building one at a time also avoids contention in the graphics driver, which would occur if the viewports of a split layout built together. A pipeline swap rebuilds at the runtime's next frame boundary. A settings change that affects the render graph keeps the renderer (its host parts, derivations and loaded content) and rebuilds only the graph (`helio::Renderer::reconfigure`), off the frame where the host builds its pipelines in the background (the editor viewport and the game window), while the old graph keeps drawing. Each `SceneRenderer` records the settings its graph was built from and compares them at the start of a frame (`SceneRenderer::prepare_frame`), so the editor viewport, Play, a game's window, an embedded host and each eye of a headset follow a change.

### Locked renderers

A renderer that another thread is holding is **not** an idle runtime. The scheduler looks at it again after `LOCKED_CHECK` (1 ms), except during that runtime's own build, which wakes the scheduler when it is done. Treating a locked renderer as idle would mean sleeping for `IDLE_WAIT` (250 ms). In a shared editing session the user interface thread locks the renderer every window frame (for the camera and remote selections), and doing that once froze viewports for about a quarter of a second every few seconds (39 gaps of over 100 ms were counted in a 75 second idle recording). In a profiler recording, the scheduler's sleep appears as the scope `render scheduler: idle wait` and a skipped turn as `render scheduler: renderer locked elsewhere`.

## Frame policy: how often each runtime draws

One module decides the frame rate of every runtime (`render_runtimes/pacing.rs`, `PacingPolicy::pace`), so no viewport carries a timer or a rate of its own. The pace of an `UpdateMode::WhenVisible` runtime depends on three facts: whether its output is shown (`RuntimeHandle::set_visible`, the tab in front), where its window stands (`RuntimeHandle::set_presence(Presence { focused, minimized })`) and what its last frame was for (`GpuRenderer::frame_kind`, a `FrameKind`).

| State | What it draws |
|---|---|
| Hidden tab or collapsed panel | Nothing. The runtime is quiet, its task idle and it has no timer. |
| Window minimized | Nothing, in the same way. |
| Window not focused, with nothing being measured | At `editor.viewport.unfocused_fps` (default 8; 0 pauses). |
| Shown, `Measured` (a camera flight is running, `render::camera_flight`), focused or not | At full rate, because the unfocused rate would measure the policy instead of the frame. |
| Focused, `Interactive` | At full rate. A frame is interactive when the camera moved, the scene's revision changed, an editor command is pending, content is streaming in, the temporal resolve is settling, or there was a resize. |
| Focused, `Ambient` (only content that moves on its own, such as wind, water and particles) | At `editor.viewport.ambient_fps` (default 15; 0 means full rate). |
| Focused, `Idle` (the renderer found nothing to draw and skipped the frame) | A 60 Hz poll for the next change, with no GPU work and no published frame. |
| Focused, `Waiting` (a status screen stands in for the scene, because the render pipeline is still building or the level has none) | At most 60 frames a second, so that the build keeps the processor. |

**Full rate** is `editor.viewport.max_fps`. The default, 0, sets no limit, and the profiler's `uncap_frame_rate` option lifts any limit. With no limit, the frames in flight pace the runtime, so it draws as fast as the GPU does. The display is not a limit: the window presents without waiting (see [UI compositor thread](/docs/engine-dev/editor/ui-compositor)) and shows the newest frame. Frames above the refresh rate cost GPU time and power, and they shorten the time from an input to the picture that shows it.

A limited frame is timed from when the previous one was due and not from when the scheduler woke for it (`pacing::Cadence`). Late wakes therefore do not add up, and a limit of 60 gives 60 frames per second.

When `editor.viewport.hidden_release_seconds` is above 0 (the default, 0, turns it off), a tab that has been hidden for that long also frees its renderer's GPU resources (the state becomes `Stopped`; see `scheduler::hidden_step`). A tab that starts hidden builds its renderer only when shown, and showing a released tab builds the renderer again.

While a game plays in the editor, hidden viewports are released after one second whatever that setting says (`render_runtimes/play.rs`), because the game has a renderer of its own and two copies of a large level do not fit on a small card. `editor.viewport.free_hidden_while_playing` (default on) turns this off. When a game is about to load, hidden viewports are freed at once and the load waits for them (`frees_pending`, at most five seconds), so that the two copies are not both held. For a game library, which has its own copy of every cache, the editor also empties its idle GPU caches first (`release_idle_gpu_caches`). A viewport counts as hidden when its owner calls `set_visible(false)`. A dock tells only the panels of its own tabs, so an editor that keeps a viewport in a dock of its own passes its `set_active` on to that viewport, as the level editor and the Blueprint editor do. A viewport that is shown beside the game keeps drawing. A released viewport builds again when it is shown, or in the background once the game has stopped, and shows the loading card until that build ends.

A game that Play runs in a window of its own (see [Building a game](/docs/engine-dev/building/game-build)) has a copy of the scene in another process. While it runs (`hold_for_external_game`), a viewport in a window that is not focused is released too, even though it is shown. It builds again when you focus its window. The same setting turns this off.

### How a runtime learns that its tab is hidden

The dock tells it. `TabPanel` (from `wgpui-component`) tells every panel whether it is the displayed tab, with one reconcile per frame based on what it last told each panel (`schedule_active_sync`, `reconcile_active`). A panel that has never been told anything is told its first state, true or false. This matters because a layout restore adds every tab and then sets the active index directly. A level viewport believes it is shown until told otherwise (`HelioViewport::editor_tab_active` starts as true), so without the reconcile the last tab of a group could draw at the unfocused rate behind another tab.

Owners tell the service about the window with `ui_helio_viewport::follow_window` (used by the level viewport and the render graph preview). It sets the presence immediately and on every change of activation, and a change wakes the scheduler. A window that is focused again therefore draws on the next pass with its renderer and pipelines exactly as they were, with nothing to rebuild and no hitch on the first frame.

The modes other than `WhenVisible` (`Always`, `OnDemand`) and the game runtimes follow the owner's pace and not this policy. `PacingPolicy` is a pure function with tests (`pacing::tests`), and its settings are described in [Settings](/docs/engine-dev/foundations/settings). The renderer already knew whether it had anything new to draw (`detect_activity` looks at the SceneDB `World::revision`, the camera's velocity, pending editor commands, the temporal resolve's budget and the registered animated content). It now reports which kind of frame it drew, and the scheduler reads this after each draw.

### Heavy background views

Because one thread draws every runtime, a slow viewport could delay the one you are using. A frame longer than `pacing::HEAVY_FRAME` (30 ms, measured by the scheduler) from a viewport that is not being used therefore stands aside while another runtime is being used (`pacing::heavy_turn`). A runtime counts as used (`Runtime::is_interactive`) when it is shown, its window is focused and its last frame was interactive. For example, a 70 ms forest frame under wind does not delay a 4 ms preview that is being dragged.

Once a heavy runtime has stood aside for `BACKGROUND_STARVE_LIMIT` (1 second), it is overdue. A pass draws at most one overdue frame, the one that has waited longest, after every other frame of the pass (`pacing::Overdue`). So with `n` heavy background viewports, each draws within 1 second plus `n` passes, and between two frames of the interactive viewport there is at most one of theirs. Captures (`OnDemand`, `Always`), a headset's mirror and Play (on demand, or driven) never stand aside, and when nothing is in use nothing does. A renderer that its owner holds at the moment of drawing keeps its turn.

The trade-off of the 1 second floor is that a heavy background view updates about once a second while another is in use, and each update holds up the interactive view for that one frame, a visible hitch as long as the heavy frame, once a second for each heavy view. A longer limit would hitch less but look more frozen.

### Measuring at full rate

To measure GPU time at full rate without changing the shared setting, start the editor with the environment variable `PULSAR_VIEWPORT_AMBIENT_FPS=0`. Any rate is accepted. It is read once at startup, applies to that process only and is never saved (`pacing::ambient_fps_override`).

## What a runtime draws

The scheduler draws anything that implements the `RuntimeRenderer` trait. `GpuRenderer`, the editor-style renderer with a scene, a camera and a mailbox, is one. `pulsar_game::game_view::GameView`, the picture of a Play-in-Editor game, is another. Only `render_frame_to_surface` has to be written; the other methods (building, freeing GPU resources, statistics) have defaults that do nothing.

## States

A runtime is always in one of these states:

| State | Meaning |
|---|---|
| `Starting` | It has no output yet, or its renderer is being built |
| `Running` | It is drawing |
| `Paused` | It is not drawing, and its GPU resources are kept |
| `Stopped` | Its GPU resources are freed, and its description is kept |
| `Lost` | Its output's device was lost; it builds again on the next output given to `set_output` |
| `Failed(reason)` | It failed, for the given reason |

## Outputs

A runtime draws into an output that implements the `FrameTarget` trait. There are two outputs today:

| Output | Where | What it is |
|---|---|---|
| `ui_helio_viewport::SurfaceTarget` | Editor | wgpui's triple buffer (`WgpuSurfaceHandle`) |
| `render_runtimes::OffscreenTarget` | Engine | A texture on the engine's device with an asynchronous readback (`take_image`), used for thumbnails and captures; it never blocks |

`SurfaceTarget` draws under the surface's submit permission, publishes silently, and increments the view's `frames_published` counter so that the view's frame pump repaints only that view. It is always ready: a new frame replaces one that the window has not shown, so neither waits for the other. Its `frame_interval` is the display's refresh interval, which is the time a frame is meant to take when nothing limits the rate.

A new kind of output implements `FrameTarget`: `device`, `queue`, `format`, `size`, `is_lost`, `ready`, `frame_interval` and `draw`.

## Limits and failures

A runtime starts a frame only while the GPU still has fewer than two of that runtime's frames in flight (`render_runtimes/in_flight.rs`). A texture output has no swapchain to push back, and frames queued beyond that limit hold upload staging buffers, command memory, replaced bind groups and buffers. Without the limit, a heavy level ran the process out of memory, and DirectX 12 out of descriptors, while it loaded.

### Video memory

`render_runtimes/memory.rs` manages video memory. The scheduler frees the GPU resources of a destroyed runtime's renderer even while something else still holds the renderer. A runtime whose output's device is lost frees its renderer and drops that output immediately, whether it is visible or not. Every 30 seconds, and after freeing, `engine.log` receives a `GPU memory:` line that lists the memory allocated and reserved on the live devices, the number of renderers, the runtimes and the largest owners. A lost device is not included, so compare with the total for the process in Task Manager.

While a headset is drawing (`claim_for_headset`, `render_runtimes/headset.rs`), the viewport from which it was entered shows a copy of one eye at about 30 frames a second, and every other runtime waits and builds nothing (see [VR editor](/docs/engine-dev/editor/vr-editor)).

### Panics

A panic while drawing or building one runtime does not stop the others. The scheduler catches it, clears the renderer's poisoned lock, frees its GPU resources and leaves the runtime in the failed state until it receives a new output. This matters because a single "Out of Memory" error from a failing GPU would otherwise end every viewport for good. For that error, the reason of the failed state and the runtime's task say that the graphics card ran out of memory and what helps (`device_loss::OUT_OF_GPU_MEMORY`).

## The engine's device

There is one graphics device for work that has no output of its own, such as thumbnails and tools. `RenderRuntimes::device` returns the device that was offered through `RenderRuntimes::offer_device` (the first `SurfaceTarget` offers the window's device), or otherwise a headless one made for the process. Nothing else creates a device.

Every device is made by `render_runtimes::request_engine_device`. It takes an `engine_state::settings::DevicePolicy` (graphics backend, adapter preference, hardware ray queries, static BLAS build and frame latency) as an argument instead of reading one. The editor passes `DevicePolicy::editor()` (from `editor.renderer`, the settings for this machine), and a game passes `DevicePolicy::project()` (from `project.renderer_device`, which ships with its content and is loaded before the device). A host that makes its device another way, such as OpenXR, uses `engine_device_descriptor` for the same purpose. The section "In a built game" of [Settings](/docs/engine-dev/foundations/settings) explains the two mounts.

## The Tasks window

Each runtime appears in the Tasks window as a persistent task without a thread of its own (`editor_task_queue::PersistentTask`, category `render.runtime`). Its log holds what its renderer logs while drawing (the scheduler enters the task's span). Its phase is its state, and its heartbeat is one beat per frame drawn (idle while it deliberately draws nothing). Its details (`TaskContext::set_details`: owner, scene, size, mode, state, visibility, frame time and frame count) are what the Tasks window's **Renderers** view lists.

## The Render Graph window

The Render Graph window (status bar or Tools menu) shows what each built runtime's graph does. It lists the passes in execution order with their CPU and GPU milliseconds. Selecting a pass shows what it reads and writes and which earlier passes it waits for, and marks the passes that wait for it. Below, each texture the graph allocates has a bar over the passes it is live in. A texture kept for the next frame is live over all of them. The buffers the graph lent in the last recorded frame are listed the same way, with the number of the allocation each one got: buffers with the same number share memory. Buffers that a pass makes for itself are not the graph's and are not listed.

The window shows one snapshot, taken when it opens and on Refresh. A runtime with no built renderer is not listed. The data is `helio::Renderer::graph_timeline`, read through `RenderRuntimes::graph_timelines`, which waits for a renderer that is drawing and so runs off the UI thread.

## Play in Editor

A game that runs in the editor lives on a thread of its own, called `pie-game` (`game_viewport/game_thread.rs` in `ui_level_editor`). It starts, ticks, takes input and shuts down there, so a slow tick does not freeze the editor and a busy editor does not hold the game up. An in-editor game (one whose gameplay is scripts only) ticks on that thread and is drawn on the scheduler's thread, straight into the Game tab's surface. The tick steps the simulation and the scene's subsystems, then leaves `FrameOrders` for the next frame (game time passed, the view target, whether the player is ejected, a level's pipeline change) and calls `want_frame()`. The runtime is `OnDemand`, so at most one frame is owed however fast the game ticks, and orders that nobody has drawn yet accumulate: a slow renderer draws the newest state once. The next tick can run while a frame is still being drawn, because the frame holds its turn with the scene while it prepares and uploads (`SceneLockExt::turn`). Ending the game waits for the frame in flight before the world is restored.

A game library (native gameplay) has its own copy of the engine, so it draws inside its tick with a `DrivenRuntime`, and the game's thread copies its texture into the surface. An editor built on shared libraries, which is the default build, runs such a project in a window of its own instead (see [Building a game](/docs/engine-dev/building/game-build)).

![The Renderers tab of the Editor Tasks window listing two level viewport runtimes](/docs/assets/render-runtimes/01-renderers-tab.png)

*The **Renderers** tab of the Tasks window, one row per render runtime.*

## Host-driven runtimes

A game draws its frame as the last step of its tick: it simulates, then draws what was simulated. This happens on the window's event loop in a standalone game, or on the play-in-editor (PIE) tick of a game library. Such a renderer is a `DrivenRuntime`. The service lists it in the Renderers view (a persistent task with a heartbeat, its CPU time per frame and its size), and the controls still reach it: `begin_frame()` returns `None` while the runtime is paused, and the host then draws nothing.

### Pacing in Play-in-Editor

The game's thread calls the game once for each refresh of the display, at 60 times a second where the window names no refresh rate. The Game tab (`game_viewport` in `ui_level_editor`) never ticks the game. Once per window frame, from `Window::on_next_frame` (`game_viewport/pump.rs`), it sends the thread what changed (input, the surface's size, whether the tab is on screen, class edits, pause and step) and reads back how the game is doing (script problems, pause, a quit, a draw that failed, the events overlay's snapshot). It waits for the thread only to stop the game, and the editor's world is restored after that. The thread only ever tries the shared play state's lock, so this wait cannot deadlock, and it stops ticking as soon as a Stop is asked for.

The pump renders no view. It calls `Window::refresh_buffers` when a frame was published, so cached views are replayed, and notifies only when something the tab shows as elements changed: whether a game is starting or running, the events overlay or the window's size, and every 2.5 seconds so that the surface element notices a new size. It does not use `request_animation_frame`, which notifies the tab and so re-renders every view above it on every frame. While the tab is hidden (the dock's `set_active` for it and for the level editor's tab) the pump stops, and after 50 ms a timer on the user interface thread does its part (`drive_unpainted`). A minimized window runs no frame callbacks, so the timer takes over there too.
A running game changes the world every frame. The World Settings panel, which watches the world for edits, does not rebuild for those changes while a game plays, because a rebuild of a docked panel rebuilds every view above it. It shows your own edits, and reads the world again once the editor is back in edit mode (see [Inspector](/docs/engine-dev/editor/inspector)).

How often the host calls does not set the game's speed. `PieSession::tick_due` runs the fixed simulation steps that the wall clock owes (`pulsar_game::host_pacing`: none, one or several per call, making up at most 250 ms after a stall, with no catching up when a step takes longer than the time it simulates). A game that nobody sees does not draw: its thread sends `control::SET_DRAWING` 0. The exception is the roughly 90 ticks that a requested screenshot takes (`viewport_screenshot` with `camera` set to `play`; see `game_viewport/screenshot.rs`). An in-editor game draws those into its own picture on its own thread (`InEditorGame::draw_offscreen`), since nobody composites the surface.

### Measuring Play

The Game tab's badge shows the frame rate and the mean tick time of the last second. When a game stops, the editor writes three lines to its log, each starting with `PiE frame times:`, with the count, mean, median, 95th and 99th percentile, maximum and number of samples over 50 ms: the time between the game's published frames, the time between the editor window's frames beside it, and the time each tick took (`game_viewport/frame_times.rs`). Comparing two builds with these lines needs the same machine, level, window size and settings.

## Who uses runtimes

| Owner | Runtime |
|---|---|
| `HelioViewport` in `ui_level_editor` | "Level viewport" (priority 10) and each "Split viewport" (priority 5), in `WhenVisible` mode; visibility comes from the level editor's tab and the view's dock tab |
| `PipelinePreview` in `render_bps` | "Render graph preview", `WhenVisible` on its panel |
| `EmbeddedGame` in `pulsar_game` (PIE) | "Play in Editor": in-editor games on the scheduler, game libraries driven by the PIE tick |
| The windowed app of `pulsar_game` | "Game window N", driven by the window's event loop |

A level editor tab has one "Level viewport", so there are as many of these as there are level tabs. The editor starts with one tab (the project's default level), and opening another level adds a tab. Opening a level that already has a tab activates it, even while it is still loading (`SceneDomain::tab_file` names the level from the request onwards, while `current_scene` names it only once it is loaded). The "Render graph preview" belongs to a render graph's editor tab and not to a level. When a layout is restored, the startup level's live editor is given to the saved tab that names its level (`may_claim`), even when another level tab was saved ahead of it. The other level tabs sleep, with no runtime, until they are shown.

Some things that draw are deliberately not runtimes:

- The `render_snapshot` and `SnapshotBatch` tools of `helio-snapshot` are standalone examples that own their device like any host. The editor's asset thumbnails use its CPU function `render_preview`.
- The preview of the materials graph editor, the viewport of the SKM (skeletal mesh) editor and Matter's canvas draw with their own wgpu code on the window's device. The first two draw content that exists only in the editor (a graph's preview program over a backdrop; bones, onion skins and gizmos). To become runtimes, they would need those overlays as Helio content and a transient material made from an unsaved graph. Matter's canvas is a 2D painting surface and not a scene, so it stays separate.

## Camera captures

A `CameraCaptureComponent` on a camera object (from the plugin `pulsar.post`) draws what that camera sees into a texture, inside the game's own renderer. There is no second runtime and no second frame (issue #2465).

- **Names.** A widget image or a texture read in a material graph names the picture `live:<texture_name>`. `helio_component::live_textures` reserves one slot of the scene's texture store for the name, and a producer puts its texture under the same handle. The system knows no object kind, so any producer can use it.
- **Component.** The component has a size (16 to 2048, default 256), an update mode (every frame, every N frames, or on demand through the script method `capture`) and an exposure in stops. The lens and rig come from the object's camera component. Turn off that component's `enabled` switch when the camera must not become the game's view.
- **Rendering.** The render host part of the plugin publishes the captures as a scene payload. `CameraCapturePass` (in the display slot, once per frame) renders each capture that is due as a capture view (`helio_core::view`) and resolves it into the picture. A capture shares the frame's shadows, object batches and probes, and owns an HDR colour target and a depth target of its own size. The resources of view passes are allocated at that size.
- **Cost.** A capture costs nothing without a consumer. While texture demand feedback arrives, a picture that the frame has not sampled for 2 seconds is not drawn and frees its targets (the view graph stays). The view budget of 16 views per frame is shared with reflections.
- **Not built.** You cannot choose which objects a capture draws, request a transparent background or a reduced pipeline, or use the frame's exposure and tone curve (a fixed filmic curve is used). `live:` names do not appear in the editor's texture pickers or material preview. A camera far from the view does not get sharp shadows, because the shadow cascades fit the view.

## Editor selection guides

In editor builds, the lights plugin registers a persistent `EditorLinesRegistration` layer. It reads SceneDB's full selection, works out the world poses of the selected lights, and feeds Helio's existing debug pass with range spheres, spot cones, direction markers and the authored source dimensions. Editing a property, a transform or the selection refreshes the layer when its geometry changes, and clearing the selection removes the layer.

## After a device loss

A lost device says nothing about which pass it was running, because a frame's passes are a single submission and its GPU timestamps never arrive. The editor viewport renderer that is built to replace one on a lost device therefore draws its first 120 frames with GPU pass stepping, whatever `gpu_pass_stepping` says (`SceneRenderer::step_after_device_loss`). Each pass is submitted and waited for, so those frames are slow, and a pass that hangs is named in the log (`GPU pass stepping: still running after 500 ms: ...`). A hang that requires two passes to be in flight together does not show this way.

A standalone game replaces a lost device itself (`pulsar_game::windowed_app`, `recovery.rs`). It drops everything on the old device, asks for a new one at once and then every half second, and builds its windows on it. The scene's GPU copy is filled again from SceneDB. The game closes with an error in its log when no device comes within 20 seconds, or at the sixth loss within two minutes. GPU work in the event loop goes through `GpuWork::run`, because some wgpu calls panic on a lost device instead of returning the loss.

A late swapchain image is not a lost device. On Windows with Vulkan and vertical sync, our copy of wgpu waits up to one second for the window system to hand over the next image. When the image does not come in that time, `get_current_texture` answers `Timeout`, and the caller skips the frame and tries again. Five timeouts in a row on the same image do lose the device, so that an image that never comes starts the recovery instead of leaving the window frozen. Releasing the swapchain, for example in a resize, waits for such an image for at most one second.

## Very heavy frames and the system's GPU timeout

The setting `split_gpu_submissions` (Renderer, Advanced; off by default, and changeable while running) sends the command buffers of each pass in a submission of their own, without waiting (`RenderGraph::set_split_submissions`; a fused chain stays whole, and views follow their graph). The image and GPU time are the same, but no single piece of work is as long, at the cost of one submit per pass on the CPU. It does not split a single pass, so a G-buffer pass over thousands of separate objects is still one piece.

Other sources of long work are already bounded elsewhere: shadow redraws (`updates_per_frame`, `update_texels_per_frame`, `static_triangles_per_frame`), BLAS (ray tracing acceleration structure) builds (a triangle budget per frame), texture uploads (`streaming.texture_upload_budget_*`) and the impostor bake (`impostors.bake_batches_per_submission`). Whether splitting submissions avoids the device resets of issues #2142 and #2233 has not been measured.

## Known issues

### A setting change can leave the viewport on the loading card

A setting change could leave the viewport showing "Building the render pipeline" until a debug view was changed. It was found on 2026-12-10 and is still recorded as not fixed.

To reproduce it as observed, use a release linked editor with the benchmark forest project and the `forest_showcase.level` viewport, started with `PULSAR_VIEWPORT_AMBIENT_FPS=0` and `HELIO_SHADER_HOT_RELOAD=0`, with the window not focused (driven over MCP, the engine's tool server). Set `ambient_occlusion.intensity` to `0.0` with `level_editor_set_session_setting`, and then take `viewport_screenshot` captures for a minute or more. Every capture shows the loading card ("Building the render pipeline", `Deferred.rendergraph`).

- Setting the value back does not clear it. Neither does turning `ambient_occlusion.quality` off and then to medium, or changing `rendering.motion_blur_quality`, `rendering.tsr_quality` or `ray_tracing.canopy_return_model` (the last of these starts the same stall from a good state).
- Setting the debug view to any mode and back to 0 with `level_editor_set_debug_view` clears it, and the next capture shows the lit view.
- It is not known whether a focused editor driven by a user (with default pacing) shows the problem, why the build took over a minute, or why changing the debug view appeared to end it.

Reading the code since then (without running the reproduction again) suggests the following. A setting that affected the graph used to drop the whole renderer, and its replacement drew the loading card until its first build ended, with every further change starting that over. Now the renderer stays and only rebuilds the graph, and the card is drawn only while a renderer with no working pipeline is building one. So a setting change on a lit viewport should no longer show it, and a build that never ends would now appear as a setting that never takes effect. The problem is not a finished build that was left unapplied, because a capture always draws, and every drawn frame first installs a build that has ended (`helio::Renderer::advance_pipeline`). A superseded build does start again (`supersede_build`).

If it returns, the `helio::pipeline` log lines show the cause: `built in N ms` means the build was slow, `its configuration changed` repeating means it was superseded every time, and neither line means it never ran or never ended. One source of superseded rebuilds has been removed: with "Automatic" TSR (temporal super resolution) quality, each capture tile chose a preset from its own size, so each capture asked for a rebuild and the next viewport frame asked for one back. "Automatic" now selects a single preset for any scene and size (`helio::TsrQuality::of`). It is not known whether the forest run hit this.

Two tests cover this area, both in `plugins/installed/tests/render_acceptance.rs`: `a_graph_setting_applies_to_a_viewport_at_rest` (the renderer) and `a_graph_setting_applies_to_an_unfocused_runtime_at_rest` (through the scheduler with the window not focused). The images from the investigation are in `bench/results/showcase/vnan2/` in the fab-forest benchmark, outside the repository.

## Related pages

- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)
- [Camera lens](/docs/engine-dev/rendering/lens)
- [Quiet launch](/docs/engine-dev/building/quiet-launch)

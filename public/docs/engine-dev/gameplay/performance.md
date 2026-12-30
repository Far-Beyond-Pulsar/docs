---
title: "Performance of a built game"
description: "Where a packaged game spends its frame, how to measure it, what was fixed and why, and what is still open."
order: 50
lastUpdated: "2026-12-29"
---

This page collects what was measured in packaged games in November and December 2026, what was changed because of it and what remains open. The figures come from one machine (an RTX 4090 with a 165 Hz or 144 Hz display) and the game has changed since, so measure again before relying on a number. Input latency and the raw input thread are described in [Gameplay](/docs/engine-dev/gameplay/gameplay), "Input latency"; how to use the profiler is in [Profiler](/docs/engine-dev/editor/profiler) and [MCP server](/docs/engine-dev/building/mcp).

The page has two uses. If your game is slow, "How to measure" shows how to find out where the time goes, and the later sections show what the answer looked like in past cases. If you are about to optimise something in the engine, look here first whether somebody has measured it already.

A short guide to reading the numbers: at 60 frames per second a frame may take 16.7 ms, at 144 it may take 6.9 ms. The CPU and the GPU work side by side, so the slower of the two sets the pace. Making the faster one faster changes nothing. A game with a good average can still stutter, and then the worst frame matters more than the mean.

## How to measure

- Profiler MCP tools: `profile_start`, `profile_gpu`, `profile_top_scopes`, `profile_threads`, `profile_frame_times`, `profile_latency`, `profile_query_sql`.
- `PULSAR_FRAME_STATS=<seconds>` (`pulsar_game::frame_stats`) prints the frame rate, a whole frame and each CPU stage of it (mean and worst), the render graph's CPU and GPU pass times and, every fifth report, wgpu's allocations by name. A second line, `TICK_STATS`, gives the same for the simulation's tick: a tick can stall while the frames stay on time. Each report is followed by `PASS_STATS` lines, what the render passes say of themselves.
- `HELIO_FINISH_BREAKDOWN=1` splits the cost of `CommandEncoder::finish` by pass.
- `RUST_LOG=pulsar_game::latency=debug` shows the input latency probe.
- The profiler's `uncap_frame_rate` does nothing to a game; set `window.present_mode` to `immediate` to turn vsync off.

![The profiler listing a running game that can be recorded](/docs/assets/profiling-and-problems/06-profiler-targets.png)

*A running game listed in the profiler, ready to record.*

Comparison rules that were learned the hard way:

- Use a fixed scripted scenario, at least two runs of each build, and count a change only when it beats the spread between two runs of the same build (0.05 to 0.3 ms of GPU mean).
- Compare the same level role setup. A "walking regression" turned out to be that one build had no player character at all, so the camera and view differed. A build's executable, not its content, decides this.
- A pass's GPU time changes with how loaded the frame is, because a lighter frame lets the GPU clock up.
- The editor restores the level tab it had open and its viewport uses much of the GPU; delete `.pulsar/layout.json` before capturing if the editor is running.

## Where a frame goes now

After the fixes below, at 1280x720 with vsync off the game took about 2.5 ms of GPU and about 3 ms of CPU per frame. GPU time was spread over deferred lighting (0.37 ms), shadows (0.28), ObjectBatch (0.24), atmosphere (0.23) and virtual-geometry BVH (0.22); CPU time was mostly `encoder.finish` (2.6 ms spread over four worker threads) and `queue.submit`.

At 3440x1440 the game is GPU bound at about 6.1 ms (about 145 fps). Deferred lighting with the atmosphere composite is the largest part (about 2 ms, scaling with pixels); direct lighting and its shadows are about 1.8 ms of that, of which shadow sampling is about 0.65 ms. Reaching a 165 Hz refresh there needs roughly a third less lighting cost. Two cheap attempts (skipping cloud taps for near geometry and skipping the glass transmittance lookup) were measured and showed no gain. The next design would be clustered or tiled shading by light class.

Comparing windowed and fullscreen at the same code: at 0.9 megapixels the game is CPU bound at about 3.3 ms per frame and reaches a 165 Hz refresh with a 1% low of 123 to 129 fps; at 4.95 megapixels it holds 144 to 146 fps with a 1% low of about 98.

## Frame order and presentation

The frame used to be recorded after acquiring the swapchain image. With a present queue of one, `acquire` waits for the previous GPU frame, so the frame time was the CPU time plus the GPU time. `GameWindow::render` now records and submits into its own texture (`SceneTarget`), acquires afterwards and copies the scene into the image (`Game::copy_to_surface`, about 0.19 ms CPU at 1280x720). The frame period with vsync off fell from 6.2 to 3.3 ms.

A game's `window.fullscreen` setting is used: it asks for borderless fullscreen. Always check which you measured, since the fullscreen GPU cost is about 2.4 times the windowed one.

The graphics device for a game comes from the `project.renderer_device` setting, which ships with the game, while the editor uses `editor.renderer`. Before this, a packaged game always ran the schema defaults.

## Loading a level

Streaming used to take the frame thread for seconds: in the first 14 seconds the worst frame fell from 1,713 ms to 76 ms after these changes.

- The loader cooks a texture for its real use and keeps it pinned until it uploads, instead of cooking roughness and normal maps as colour and again on the frame thread.
- Loads in flight count what has loaded but not yet been bound, a pump binds only as many assets as its time budget holds, only a render loop pumps, and loader threads are half the cores.
- A static mesh's geometry is held once per asset: `LoadedMesh` and `StaticMeshComponent` share `Arc<[T]>` slices, so binding a mesh shared by thousands of entities no longer copies it.
- Texture GPU copies are staged and written under a per-frame budget (`streaming.texture_upload_budget_kb`, default 4096, and `_ms`, default 1), nearest first and weighted toward the view cone.
- Cooked forms go in the derived cache at `<project>/.pulsar/cache/derived`, limited by `streaming.derived_cache_mb` (default 32768). A packaged game's project path is its extracted asset cache, which persists between launches.
- Block compression (BC) is requested for every engine device, so a game no longer holds every texture as RGBA8, which used four times the video memory.
- A generated game's default log filter is `info,psgc=warn` (`RUST_LOG` wins), because most of the launch log was noise.

What still costs time: `create_window_renderer` builds device-side state on the frame thread before the first frame, the first seconds have scene-mirror flush hitches (10 to 21 ms), and a single texture creation once took 118 ms. Level hydration stays within its 4 ms budget except for one object's indivisible `attach_records`; a component class whose hydrate does real work must move it into its prepare step. Anything over 8 ms is named in a warning.

## Render pipeline building

A material or pipeline compiled on first use caused hitches of 60 to 140 ms. Material variants now compile on the task system and draw with the default material until ready. The render graph is built off the frame thread (`Renderer::set_pipeline`); while it builds, the renderer either keeps drawing the previous pipeline or shows "Building the render pipeline". The windowed game and the editor viewport use `PipelineBuildMode::Background`; tools and tests block, because they read the first frame.

![A game window showing the progress of building its render pipeline](/docs/assets/build-and-package/07-game-loading.png)

*A game reports the progress of the pipeline build before it draws the scene.*

The editor used to take 11 to 13 seconds to build the deferred pipeline where a game took under 2 seconds. The cause was the graphics backend: the editor on that machine ran on **Direct3D 12** (a setting in the user's `renderer.toml`, offered because of intermittent Vulkan render-target write losses), and the game on **Vulkan**. Direct3D 12 compiles each pipeline through DXC one after another and wgpu has no pipeline cache there. The engine now logs the adapter and backend. What helped:

- A build whose inputs changed is abandoned at its next node instead of finished and rebuilt (`Renderer::supersede_build`), which matters because the upscaler preset picked from the scene arrives shortly after the first build starts.
- Pipelines compile side by side during a build (`helio_core::shader::create_*_pipeline_deferred`). Many `create_*_pipeline` sites still compile one at a time; a pass that uses its pipeline during construction makes the build wait for it.
- Voxel pipelines compile while the graph builds (`BuildHints`), so the first chunk no longer waits for them.
- The task pools are sized to the machine (`editor_task_queue::default_worker_counts`), because a long task holds its worker and queued compiles waited behind it.
- The UI reads the level editor's tab decoration with `try_read`, so a long renderer lock no longer stalls the sidebar.
- The pipeline cache (`PULSAR_PIPELINE_CACHE`) is keyed by device identity. Direct3D 12 had none when these numbers were taken. Our copy of wgpu now has one there too, which keeps the bytecode that DXC compiles, and each graphics API has a file of its own (`helio::driver_cache_file`). On a laptop, the pipelines of the voxel planet level then build in 1.7 seconds instead of 12.6.

The viewport also stopped rendering at full rate when idle; see [Render runtimes](/docs/engine-dev/rendering/render-runtimes), "Frame policy". `ambient_fps = 0` restores free running.

## Renderer costs that were fixed

These are worth knowing before changing the same passes.

- **wgpu validates every texture view of a bound group once per render pass.** With a 4,096-entry material texture table, the shadow pass's `finish` cost 3.3 ms of CPU. Devices with partially bound binding arrays now bind only the table's live prefix (`MaterialTextureTable::set_live_slots`), and slot 0 is reserved with a white fallback so that an unassigned texture index cannot read an unbound element. The shadow pass opens no pass when no face needs work.
- **Sun shadow cascades were redrawn most frames** because their matrices differed in the last bits, which the change detection hashes. The axes now come from the light direction alone and the centre moves on a fixed lattice (Shadow went from 0.62 to about 0.2 ms of GPU).
- **The atmosphere rebuilt its lookup tables whenever any transform moved.** The GPU now hashes each atmosphere row and writes indirect dispatch arguments of zero when nothing changed (atmosphere went from 1.8 to 0.23 ms).
- **Moving objects rebuilt the virtual-geometry instances every frame**, which caused a full object-batch re-sort. The instances now key on the rows' structure only, and the transform-dependent cone-culling check moved to the cull shader.
- **A latency log line written on the frame thread** was the suspected cause of an occasional 150 to 650 ms stall; it is now a debug message. The cause was found later: a game wrote its log from the threads that logged, so a full pipe or a busy disk stopped the frame, the tick and physics. With nobody reading its output for 5 seconds, a packaged game stood still for 3.2 to 4.9 seconds. A game's log now has a writer thread (`pulsar_game::log`), and the threads that log only hand their lines over. When the writer is 16,384 lines behind, lines are dropped, and the log says how many when the game ends.

## Input and physics

Physics runs on its own registered thread at a fixed 1/60 s. A stall where walking stopped while the mouse moved was not a lock: rotating the character wrote its transform, the physics driver treated that as an external move, and it discarded its in-flight results every frame. A rotation-only change to an object with a character controller is no longer treated as a move (`turned_character` in the physics plugin's `runtime.rs`); the capsule is symmetric about its vertical axis. The lesson for gameplay code is that writing a transform physics owns has consequences.

## Open problems

- A `RowJoin` (`helio-scene-join`) reruns and moves its output's content generation whenever any input buffer changes, including any transform, so passes that key work on it (light culling, the lights' records, the virtual-geometry BVH) redo work every frame while anything moves. A fix belongs in the join or SceneDB and changes the contract for every consumer.
- `encoder.finish` costs about 2.2 ms per frame on worker threads, spread over many small passes (about 30 µs each). Fewer, fuller passes are the lever.
- The hierarchical depth build copies the depth twice; a single-pass downsampler reading depth directly would remove the copies.
- The texture detail budget does not shrink textures that were bound before the total crossed it.
- Keys and mouse buttons still wait for the event loop (a mean of 3.7 ms) and the tick.

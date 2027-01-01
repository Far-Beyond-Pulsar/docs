---
title: "MCP server"
description: "How the editor serves tools to external AI clients, and how to connect one."
order: 7
lastUpdated: "2026-12-31"
---

The editor hosts a server for the **Model Context Protocol** (MCP), a standard way for AI applications to call tools in another program. An external AI client, such as Claude Code or an IDE, connects to the running editor and calls its tools. It can build and run the game, read the engine's log, list tasks, threads, problems and plugins, and drive the open level through the same tools that the editor's chat panel uses. This page explains the protocol and its security, how to connect a client, how tools are registered, and what the available tools do.

The code is split in three. `crates/core/pulsar_mcp` is the mechanism and contains no tool. `crates/editor/ui_mcp` is the editor's host: it manages the server's lifecycle and offers the existing AI tools and tools that describe the editor. The other tools live in the crates that own the systems they touch (`ui_build`, `ui_log_viewer` and `ui_core`).

## Ask the editor a question

You work with an AI client in a terminal, and the editor is open beside it. You type: "The game stutters when I open the gate. Find out why." Without a connection the client can only read your code and guess. With one, it does what you would do yourself:

1. It calls `build_start`. The editor builds the game and starts it, with its usual window and progress bar.
2. It calls `build_status` until the game runs.
3. It calls `profile_start` for the game with 20 seconds, and asks you to open the gate.
4. It calls `profile_top_scopes` and `profile_frame_times`. One frame took 180 ms, and most of this time was spent in loading a sound.
5. It reads the script of the gate, finds the line and suggests a change.

Each call is a small message to a web server that runs inside the editor and answers only to programs on your own computer. "Call `build_status`" looks like this:

```json
{ "jsonrpc": "2.0", "id": 1, "method": "tools/call",
  "params": { "name": "build_status", "arguments": {} } }
```

The answer is text or JSON. You can send the same message from a script, without any AI.

To try it, turn on **Enable MCP Server** in Editor Settings and follow [Connecting a client](#connecting-a-client). The list of everything that can be asked is under [Tool catalogue](#tool-catalogue).

## Connecting a client

Start the editor with the server on, and then read the editor's endpoint file (`endpoint-<pid>.json`, one for each editor process):

```json
{ "url": "http://127.0.0.1:47832/mcp", "token": "<64 hex>", "pid": 1234,
  "project": "D:/projects/forest",
  "client_config": { "mcpServers": { "pulsar": { "type": "http", "url": "http://127.0.0.1:47832/mcp",
                     "headers": { "Authorization": "Bearer <64 hex>" } } } } }
```

When several editors are running, the `mcp` directory holds one file for each. Pick the one whose `project` is the editor you mean, or list them all with `pulsar_mcp::list_endpoints()`, which reads the directory. A file left behind by an editor that died stays until its process id is reused.

Copy `client_config` into the project's (or your user's) `.mcp.json`. The token changes every time the server starts, so refresh it then. In Claude Code you can instead run `claude mcp add --transport http pulsar <url> --header "Authorization: Bearer <token>"`. Without an MCP client, any HTTP tool works:

```powershell
$mcp = "$env:APPDATA\Pulsar\Pulsar_Engine\data\mcp"
$e = Get-ChildItem $mcp -Filter 'endpoint-*.json' |
  ForEach-Object { Get-Content $_.FullName | ConvertFrom-Json } |
  Where-Object { $_.project -like '*forest*' } | Select-Object -First 1
Invoke-RestMethod $e.url -Method Post -Headers @{ Authorization = "Bearer $($e.token)" } `
  -ContentType application/json `
  -Body '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"build_status","arguments":{}}}'
```

## Protocol and transport

The server uses the request and response half of MCP's **Streamable HTTP** transport. A client sends one JSON-RPC message (or a batch) with `POST` to `http://127.0.0.1:<port>/mcp` and reads the JSON answer, or receives status `202` for a notification. `GET` and `DELETE` on `/mcp` answer `405`, because the server has no stream to offer and no session to end. The server is stateless (there is no `Mcp-Session-Id`), speaks protocol revisions 2025-06-18, 2025-03-26 and 2024-11-05, and implements `initialize`, `ping`, `tools/list` and `tools/call`. `tools/list` is not paginated and `listChanged` is false, so ask again if you need a fresh list.

There is no stdio transport. A client that only speaks stdio can use an HTTP bridge such as `mcp-remote`. There are also no push notifications. Instead, watching is done with a **cursor-based tool**, `logs_wait` (described below), which works with every client.

A tool result carries text, `structuredContent` (the JSON) and images (`type: "image"`, in base64). A failure of the tool itself is reported with `isError: true` and says what to do instead, while a malformed call is a JSON-RPC error. A missing required argument is reported by name before the tool runs.

## Security

- The server binds only to `127.0.0.1`, never to all network interfaces.
- It requires a **bearer token** of 256 random bits, generated each time the server starts. The token is written, together with the URL, the process id and the path of the open project, to the editor's endpoint file `<app data>/mcp/endpoint-<pid>.json` (on Windows, `%APPDATA%\Pulsar\Pulsar_Engine\data\mcp\endpoint-<pid>.json`). It is not written into the project, because projects are under version control. There is one file per editor process, so a second editor started with MCP on does not hide the first; `pulsar_mcp::list_endpoints()` reads them all and a client picks the project it wants. The file also contains a ready-made `.mcp.json` entry. It is deleted when its server stops, or, after a crash, when the next server starts. If the configured port is taken, the server binds a free one and the file records the port it got. The token is compared in constant time, and a wrong one gets status `401`.
- As a defence against DNS rebinding, the `Host` header must be `127.0.0.1`, `localhost` or `[::1]` with the server's own port, and an `Origin` header, when sent, must be a loopback origin. Otherwise the server answers `403`.
- Tools carry **annotations** (`readOnlyHint`, `destructiveHint` and `idempotentHint`; `openWorldHint` is always false). `build_stop`, deleting objects, saving and the Blueprint `remove_*` tools are destructive. The AI tools that were written without annotations get them from the verb in their name (`ui_mcp/src/ai_tools.rs`): list, get, query and describe read; delete, remove, and save write destructively; and anything else writes.
- The server is **off by default**. In Editor Settings under MCP Server, set `Enable MCP Server` and `Port` (default 47832). A change of the setting (`editor / mcp`, `pulsar_settings::editor::mcp`) takes effect at once. The environment variable `PULSAR_MCP=1` turns the server on for one editor session and `PULSAR_MCP_PORT` chooses the port, which is useful for headless runs and CI.
- The server runs as editor services with heartbeats (`MCP server` and four `MCP worker N` entries in the Tasks window and Threads view), with no raw threads.

## How a tool is registered

Each tool is described by one registration, `pulsar_mcp::McpToolRegistration` (category `mcp.tools`). It carries `origin`, `name`, `title`, `description`, `input_schema` (JSON as text), `annotations` and `call: fn(&str) -> ToolResult`, which takes the arguments as JSON text and returns a `ToolResult` of strings. Everything that crosses the boundary is plain standard data, so that a plugin library built with different `serde_json` features cannot disagree about a memory layout.

- **The engine's crates** submit a tool with `pulsar_plugins::inventory::submit!` and `origin: pulsar_plugins::engine_origin!()`.
- **A plugin** adds a tool from its root crate's `build` function with `p.add(McpToolRegistration { origin: pulsar_plugins::origin!(), .. })`. The tool then crosses the library boundary like every other contribution (through the `pulsar_plugins` attach step and the layout fingerprint), is available only when the plugin is enabled, and appears in `tools/list` with no code in the server. Name it with its kind as a prefix, such as `voxel_bake`.
- **Tools that exist only while something is running**, such as the editor's existing AI tools, come from a `pulsar_mcp::ToolProvider`. `ui_mcp` adds one that lists `PluginManager::build_tool_bridge()` (the `ai_tools()` of every loaded plugin and of every built-in provider, including the level editor's `level_editor_*`, the Blueprint editor's `blueprint_*` and the code editor's `code_editor_*`) and runs a call through the bridge, so that the chat panel and an external client share one set of tools. Each of these gets an optional `file_path` argument saying which open editor the call is for, as a full path or one relative to the project (a path that leaves the project is refused); if it is omitted, the open editor is used.
- A tool runs on a server worker thread, never on the user interface thread. A tool that needs the user interface thread (for example to start a build with its window and notifications, or to open an editor tab) moves there with `ui_common::ui_call::call(timeout, |cx: &mut App| ..)`.
- The layer gate holds: `pulsar_mcp` and `ui_mcp` are kernel crates and name no plugin or kind. The log tools sit in `ui_log_viewer`, a tool-layer crate, because the log store is there.

## Tool catalogue

### Building, logs and inspection

| Tool | Source | What it does |
|---|---|---|
| `build_configurations`, `build_set_mode`, `build_start`, `build_stop`, `build_status`, `build_output` | `ui_build/src/mcp.rs` | The toolbar's Build menu. Selects a configuration or sets its profile (debug, release, shipping); starts a build (`run` true builds and launches the game, false only builds); cancels it and stops the game; reports status (outcome, step, percent, task id and failures from the Problems panel); and reads the build task's or game's output with a cursor. |
| `logs_query`, `logs_wait` | `ui_log_viewer/src/mcp.rs` | Reads the live log (the last 20,000 lines, the Mission Control buffer). Filters by minimum level, target, text, excluded text, editor task id or title, `since` and `until`, and `since_seconds_ago`; supports `tail`, `after_cursor` and `next_cursor`. `logs_wait` returns when a matching line arrives after the cursor, or after `timeout_seconds`. |
| `memory_heap` | `ui_log_viewer/src/mcp.rs` | Shows where the process's memory is. `start` tracks the Rust allocator's live blocks of at least `min_kib` (default 64; `all_sizes` also counts call sites of every size, which slows loading a lot). `report` lists the `top` groups by call stack and the GPU allocator's report by resource name, and `stop` ends tracking. Memory from other allocators (shared engine libraries built separately and the graphics driver) is not included. |
| `memory_process` | `ui_log_viewer/src/mcp.rs` | The whole process's memory by what backs it and how much is in RAM (heap; GPU memory the driver put in system RAM, by allocation size; VRAM windows, which cost no RAM; mapped files; executables), DXGI local and non-local usage and budget, and each engine device's wgpu counters (command encoders, buffers, textures and allocator totals). Read-only and takes a few hundred milliseconds; see [Where the process's memory goes](/docs/engine-dev/memory/process-memory). |
| `tasks_list`, `threads_list`, `problems_list`, `plugins_list` | `ui_mcp/src/inspect.rs` | The tasks and threads of the Tasks window, the findings of the Problems panel, and every installed plugin: whether its library loaded, whether the project enables it, what it contributes, the plugin directory in use, and for each library file what loading did (loaded, or failed with the exact reason, and which needed its imports renamed for a shared library of another build). |
| `show_performance` | `ui_mcp/src/performance.rs` | Frame rate, frame time, CPU time per frame, GPU time, the renderer's named frame statistics (draw calls, vertices, instances and pass statistics), and the internal and output resolution with the upscaling preset in effect, for every render runtime (`engine_backend::services::render_runtimes::RenderRuntimes::performance`, which reads the feeds that the runtimes and renderers publish and counts nothing new). Rates are measured over `window_ms` (default 500) of real frames. A value the renderer does not report is null or `n/a`, never zero. |

To follow a build while it runs, call `build_start`, then `build_status` and `logs_wait` with `task_title: "Build"`, and with `"Game"` for the launched game, whose standard output and error are the log of the `Game: Run` task.

The rows returned by `tasks_list` carry `details`, which are key and value pairs that a task publishes about itself. For a render runtime these are its size, state, window (focused, in the background or minimized), the kind of its last frame and its frame count. Two reads a few seconds apart give the frames per second that a viewport publishes (`title: "Helio runtime"`).

### Editor, project and content

| Tool | Source | What it does |
|---|---|---|
| `editor_open_file` | `ui_core/src/app/mcp_tools.rs` | Opens a file or class folder in its editor tab, as double-clicking in the Content browser does. A file that already has a tab gets that tab activated instead of a second editor. |
| `editor_hand_over` | `ui_core/src/app/hand_over.rs` | Ends the editor and leaves the open levels, including unsaved changes, in a folder for the next one, which finds it in `PULSAR_CONTINUE_FROM`. Refused while another tab has unsaved changes. `tools/live_edit` calls it (see [Live edits](/docs/engine-dev/building/live-edit)). |
| `editor_redraw` | `ui_core/src/app/mcp_tools.rs` | Redraws every editor window. `tools/live_edit` calls it after it has changed the editor's code. |
| `session_status`, `session_host`, `session_join`, `session_leave`, `session_sync_mode`, `session_resolve` | `project_session/src/tools.rs` | The project-wide editing session: host (port and token), join (address, token and sync mode), leave, status (link, people, sync progress and join preview), choose the sync mode, settle conflicts and accept a join plan. See section 7.3 of [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions). |
| `viewport_screenshot` | `ui_level_editor/src/ai/screenshot_tool.rs` | Saves a still of the level viewport, or of the running game, as a PNG or JPEG file. See "Screenshots" below. |
| `viewport_flight` | `ui_level_editor/src/ai/camera_flight.rs` | Flies the level viewport's camera, or the running game's, along a path and measures what a user would see: the times and GPU passes of every frame, and pictures taken in motion beside the same views at rest. See "Camera flights" below. |
| `asset_import_options`, `asset_import_source` | `ui_file_manager/src/mcp.rs` | The import window without the window: reports a source file's importer, option fields (with ranges or choices) and companions, and imports it (linking or converting in place) as an editor task. |
| `level_editor_*`, `blueprint_*`, `code_editor_*` | The existing AI tools, through the provider | Objects, components, hierarchy, selection, transforms, spawning and deleting, undo and redo, saving, play control, Blueprint graph editing and code editing. |
| `level_editor_set_camera`, `level_editor_get_camera` | `ui_level_editor/src/ai/tools/inspect.rs` | The viewport camera's pose: eye position in metres, and yaw and pitch in radians. The viewport applies a set and answers a get on its next frame (`BuildDomain::pending_camera`, `pending_camera_query` and `apply_tool_requests`), so a script can place the camera and then call `viewport_screenshot`. |

### Plugin tools and profiling

| Tool | Source | What it does |
|---|---|---|
| `npc_list`, `npc_why`, `nav_test_path`, `behavior_format`, `behavior_read`, `behavior_write` | `pulsar.npcs` (`plugins/vendor/npcs/editor/src/ai_tools.rs`), through the provider | Lists the level's NPCs and what each is doing, explains why one does it (its cards, memory and last decisions), finds the route between two places for a body, writes a behavior to the project and reports its problems, and says what the cards take. |
| `clade_report`, `clade_why`, `clade_frame_report` | `pulsar.meshes` (`plugins/vendor/meshes/src/clade_tools.rs`) | Read-only. What a plant's Clade draws at given distances, why one piece takes its level, and what the last frame of each running renderer drew. |
| `mesh_asset`, `mesh_asset_set` | `pulsar.meshes` (`plugins/vendor/meshes/src/mesh_tools.rs`) | Reads and changes a `.mesh`'s default material for each slot, virtual geometry, its fallback error and impostors. The geometry is not touched. |
| `widget_inspect`, `widget_animation_edit`, `widget_animation_sample`, `widget_animation_export` | `pulsar.ui` (`plugins/vendor/ui_editor/src/editor/mcp.rs`) | The animations of the widget that is open in the widget editor. They read its nodes, parameters and animations; change an animation; read the values of its tracks at any time; and export it as a picture, frames or a video. See [Widget animations](#widget-animations). |
| `profile_status`, `profile_start`, `profile_stop`, `profile_list_recordings`, `profile_query_sql`, `profile_top_scopes`, `profile_frame_times`, `profile_frame_breakdown`, `profile_threads`, `profile_gpu`, `profile_latency`, `profile_gaps`, `profile_compare`, `profile_export`, `profile_memory` | `ui_flamegraph/src/mcp.rs` | The profiler: records the running game or this editor with the Profiler window's recorder, and reads recordings through prepared read-only queries. See "Profiling" below. |

## Widget animations

The `widget_*` tools work on a widget that is open in the widget editor, through the operations that its panels use. A change therefore shows at once and is one step of the editor's undo history. Open the file first with `editor_open_file`.

`widget_animation_edit` takes a list of `steps`. All of them are one undo step, and if one cannot be done, the widget stays as it was and the answer names that step. This makes a title come in letter by letter:

```json
{ "steps": [
  { "create": { "name": "Show", "seconds": 1.5 } },
  { "key": { "target": { "node": 4, "prop": "opacity" }, "seconds": 0, "value": 0, "easing": "ease_out" } },
  { "key": { "target": { "node": 4, "prop": "opacity" }, "seconds": 0.4 } },
  { "parts": { "track": 1, "part": "letter", "delay_seconds": 0.05 } }
] }
```

A target is a property of a node, a value of its place in the parent (`slot`) or a parameter (`param`). `widget_inspect` with a `node` lists what can be animated and what each property holds at rest, which is also the value of a key that names none. Ids of tracks and keys are in every answer.

To see a result, call `widget_animation_export` with a `path`. Without a `format` it draws one PNG at the time `from`, and the answer contains the picture. The tool saves the widget first, because the export reads the file, and it does not replace a file unless `overwrite` is set. Exports are described in [Movie rendering](/docs/engine-dev/rendering/movie-rendering).

## Profiling

The tools in `ui_flamegraph/src/mcp.rs` are a thin layer over the engine's profiler (the crate `profiling` in `crates/external/pulsar-profiling`), not a second profiler.

### Recording

Every instrumented scope (`profiling::profile_scope!`) costs one atomic load while nothing is being recorded. A process can be recorded when it publishes itself (`profiling::remote`). The editor does so once a project is open, and so does a game launched by Build & Run, because the editor sets `PULSAR_PROFILE=1`. A game started by hand needs that variable or the `--pulsar-profile` flag. Publishing maps a file `<temp>/.../<pid>.pprof` that holds a 32 MiB event ring. The viewer claims the ring, the process starts streaming and the viewer drains it.

The module `ui_flamegraph::recorder` is that viewer, both for the Profiler window's Record button and for `profile_start` and `profile_stop`. There is one recording at a time per editor, whoever started it. A recorder thread streams either this editor's own queue, or another process through the ring, into `<project>/.pulsar/profiling/flamegraph/flamegraph_<YYYY-MM-DD_HH-MM-SS>.pprec` as events arrive (`profiling_store`; see [Profiler](/docs/engine-dev/editor/profiler)). Nothing is capped, and whatever a full queue or ring refuses is counted and stored as a gap. Earlier `.db` recordings can also be opened.

### The data schema

`profile_query_sql` without the `sql` argument returns the schema. A `.pprec` file answers queries through a read-only virtual table with an extra `self_ns` column. Constraints on `start_ns`, `name` and `thread_id` let it skip chunks, and a query without one of them reads the whole recording.

```sql
profile_events(id INTEGER PRIMARY KEY, scope_id INTEGER, parent_scope_id INTEGER, name TEXT,
  thread_id INTEGER, thread_name TEXT, process_id INTEGER, parent_name TEXT,
  start_ns INTEGER,      -- wall clock, ns since the Unix epoch: comparable across threads and processes
  duration_ns INTEGER, depth INTEGER,  -- depth: nesting on its thread, 0 = outermost
  location TEXT, metadata TEXT, track_name TEXT)
session_metadata(key TEXT PRIMARY KEY, value TEXT)   -- timestamp, version
-- .db indexes: (thread_id, start_ns), (start_ns)
```

- There is one row for each finished scope. `parent_scope_id` is the scope it ran inside; because it is an identity, it also links work that continued on another thread. A scope's own ("self") time is its `duration_ns` minus the durations of the rows whose `parent_scope_id` is its `scope_id`.
- A `name` that starts with `__` is a marker. For `__FRAME_MARKER__`, `start_ns` is when the frame **ended** and `duration_ns` is the frame time.
- **Frames.** A frame is a row of the frame scope: `Game::Frame` (the packaged game's render frame, in `windowed_app`), or else `helio_frame` (the editor viewport), or else the marker. `TickLoop::tick` is the simulation tick. A frame's *cost* is its duration, and its *period* is the distance to the next frame's start.
- **GPU.** GPU rows have `thread_id = 0` and `thread_name` or `track_name` `GPU`. There is a root row, `helio_frame (estimated GPU placement)` (depth 0; just `helio_frame` where the Vulkan device's clock was calibrated, so that passes are placed by their own timestamps), and one child per pass, taken from Helio's timestamp queries, which are read back a frame or two late and never waited for. The `metadata` column carries `placement=calibrated` or `readback_estimate`, `lag_frames`, `readback_drops` and `query_overflows`. The editor viewport and the packaged game (`SceneRenderer::render`) publish these while a recording runs.
- **Input latency.** The game publishes each input it follows as scopes on the `Input latency` track: a root `Latency::input_to_present` with children `Latency::<stage>` (the stages and stamps are in `pulsar_game::latency`). The first stamp of the chain is the operating system (the raw input thread). The time raw input waited for the event loop has its own root, `Latency::os_to_handler`. The mouse look that a frame applies ahead of the tick (the "late look") has its own root, `Latency::look_to_present`, running from the operating system to the `present` of the first frame that showed the motion, with no tick stages.
- Names containing wait, lock, fence, present, acquire, sleep, idle, park, block, recv or vsync are counted as waits by `profile_threads`.

### The profiling tools

Every tool that reads a recording takes a `recording` argument: `latest` (the default), a file stem, a file name or an absolute path. It opens the recording read-only.

| Tool | What it answers |
|---|---|
| `profile_status` | Whether a recording is running (and from where), which processes can be recorded, and the recordings folder |
| `profile_start` `{target: game|editor|auto|pid, duration_seconds, wait, uncap_frame_rate, capture_memory}` | Starts the recorder, which stops itself after the duration (a registered timer thread). `uncap_frame_rate` lifts the limits on the rate of the editor's viewports while the recording runs. It does nothing to a game. |
| `profile_stop` | Stops the recording, whoever started it, saves it and returns the overview and top scopes |
| `profile_list_recordings` | The project's recordings, with their events, span, frame scope and frame count |
| `profile_query_sql` `{sql, limit}` | Runs one read-only statement, returning at most 5,000 rows. Without `sql`, returns the schema, column meanings and examples. |
| `profile_top_scopes` | Self and total time, calls and per-frame figures, the p50, p95, p99 and maximum per call, the worst frames and what ran in them; by scope, or by thread and scope |
| `profile_frame_times` | Period and cost percentiles, frames per second and the 1% low, a histogram, a series, hitches with what ran, and the other frame streams (tick next to render) |
| `profile_frame_breakdown` | One frame's tree of scopes, its critical path (with waits flagged) and what other threads did |
| `profile_threads` | Busy, idle, utilisation and waiting time per thread, with waits ranked |
| `profile_gpu` | GPU time per pass, or why there is none |
| `profile_latency` | The input-to-present chain per stage: mean, p50, p95, p99, worst and share |
| `profile_gaps` | Scopes that consist mostly of their own time, showing where to add inner scopes |
| `profile_compare` `{a, b}` | Own time per scope per frame before and after, ranked by change |
| `profile_export` | A Chrome trace of the recording, written under `<recordings>/exports/` |
| `profile_memory` `{stream, frame}` | Video and process memory over the recording and at a frame, by owner, with the changes around it |

For per-scope detail, set `HELIO_FINISH_BREAKDOWN=1` in the editor's environment. The render graph then finishes its command buffers in line and names each one (`encoder.finish: <passes>` scopes), which shows which pass the CPU spends in wgpu's validation. This serialises the frame, so use it to attribute time and not to measure it.

A typical profiling loop is:

1. `build_start {run: true}`.
2. `profile_start {target: "game", duration_seconds: 20}`, then drive the game (walk, turn, jump).
3. `profile_top_scopes`, `profile_frame_times`, `profile_threads` and `profile_latency`.
4. Change code, record again and call `profile_compare`.

The tests are in `ui_flamegraph/src/profile_db.rs` (every query over a recording written with `profiling::database`, including the read-only guarantees) and `mcp.rs` (the tools over a file).

### Recording size

A recording is written to its file while it runs, and no event is dropped because the recording is long. What a full queue or ring could not take is counted and stored as a gap. The file of a long recording is large, so record a short window around what you want to see, about 20 seconds. The log lines `helio::pipeline: graph ... node(s) built` and `node ... built N pass(es) in X ms: ...` are the pipeline build's own account of where its time went.

## Screenshots

`viewport_screenshot` is the editor's "High res screenshot" tool (under Tools) without its save dialog. The call runs on an MCP worker thread. It validates the arguments, leaves a `McpScreenshotRequest` (`state::build`) in the build state of the open level editor under one short write lock, and waits on a channel with a timeout. It never holds a scene lock and never reads the scene, which avoids a deadlock from a nested `SceneDomain::world()` that was fixed in commit 77379692b. The level viewport takes the request on its next frame (`start_pending_screenshot`, `mcp_screenshot.rs`) and renders it on an editor task named "Viewport screenshot (MCP)" in the Tasks window. It uses the same `capture_viewport_png_tiled` as the window, and then copies the result to the destination or encodes a JPEG. The grid, gizmo and overlay lines are left out, only for the capture's frames, through `GpuRenderer::set_capture_view` (`CaptureView`), and restored before the renderer is released. Helio's `DebugDrawState` carries the grid and overlay switches (`Renderer::set_editor_overlay_visibility`).

| Argument | Meaning |
|---|---|
| `camera` | `editor` (default) for the level viewport, or `play` for the running game (see below) |
| `path` | The file to write (`.png`, `.jpg` or `.jpeg`, which picks the format), absolute or relative to the project. Parent folders are created. The default is `<project>/.pulsar/screenshots/shot-<ms>-<n>.png`. The server has no policy limiting where it may write. |
| `width`, `height` | Pixels, 2560 by 1440 by default, clamped to 16 to 16384 per side and to the device's 2D texture limit. The result says what was used (`clamped`). A very wide frame can still fail inside a Helio pass (for example a post-process texture over 2048 at 16384 by 100 on the test GPU); this returns a tile error and does not hang. |
| `viewport` | Which open level (its `.level` path); if omitted, the only open one |
| `hide_grid`, `hide_gizmos`, `hide_overlays` | Default true. They hide the grid, the gizmo and the editor's overlay lines (spline curves and volume bounds). |
| `jpeg_quality` | 1 to 100, default 90. A JPEG over 64 megapixels is refused. |
| `timeout_seconds` | Default 120, at most 1800 |

The call returns the path, size, format, number of bytes, number of tiles and time in milliseconds. The frame is tiled and frozen in scene time. Errors name their cause: no level open or several open, the viewport has not drawn yet, a screenshot is already running, the viewport is not drawing (for example because it is minimised) within the timeout, the device was lost or a tile failed, or encoding or writing failed. A request needs a viewport that is drawing, because it is served on a frame. While Play runs, the Game tab opens in front of the level viewport, which then draws nothing. A request that no viewport has taken within 10 seconds (`PLAY_PICKUP`) is therefore withdrawn, and the error says to ask for the play camera or to stop Play. A viewport that stays on screen beside the game takes it as usual. The tests of the argument rules and the hand-over (with a thread playing the viewport) are in `screenshot_tool.rs`.

### The play camera

`viewport_screenshot {"camera": "play"}` writes the frame of the game that Play is running (`ui_level_editor/src/ai/game_screenshot.rs`), whether the Game tab is in front, behind another tab or in a minimized window. It is the game's own picture, without the tab's status and Events chips, at the size at which the tab shows the game. `width` and `height` are therefore refused, and the `hide_*` flags do nothing. `path`, `jpeg_quality`, `viewport` (which level's game) and `timeout_seconds` work as above.

The call leaves a `GameScreenshotRequest` in the play state (`PieControl::pending_screenshot`), and the game's thread takes it (`game_viewport/screenshot.rs`), drawing even when nothing is showing the game. That thread only submits a copy of the game's texture, under the surface's submit guard. An editor task named "Game screenshot (MCP)" waits for the GPU, encodes and writes. The texture is sRGB, so its bytes go into the file as they are. A frame larger than 256 MiB is refused. The call fails at once when no game is running or it is still being built, and also when the game stops first.

The picture is a single frame, so right after pressing Play it can still show the game loading. A game that nobody is looking at first draws 90 frames (`SETTLING_FRAMES`), so that its exposure and temporal effects settle, at the size its tab last had on screen (1280 by 720 if it never had one). The hand-over is tested in `game_screenshot.rs`; the settling, row layout and size limit are tested in `game_viewport/screenshot.rs`.

### Capturing images for a blog

The call is `viewport_screenshot {"path": "D:/shots/a.png", "width": 2560, "height": 1440, "viewport": "<.level path when several are open>"}` over `tools/call`. A 2560 by 1440 frame of a sample level took about 0.8 seconds, and a 1920 by 1080 frame about 0.6 seconds with the editor window minimised. The grid, axis lines and gizmo are off by default (`hide_grid: false` brings them back, which makes a before and after pair). The light billboard icons are scene icons, not overlays, and stay visible. This was verified end to end on a private copy of the voxel reference project (`Ocean.level`) with `PULSAR_MCP=1`, `PULSAR_MCP_PORT`, and plugin libraries built with `cargo run -p plugin_builder -- --release --out <dir>` and `PULSAR_INSTALL_DIR=<dir>`.

To compare graphics backends, set `backend_preference` in the editor's `renderer.toml`. The editor does not read `WGPU_BACKEND` (`DevicePolicy::backends`). The line "Engine device: ... through Dx12" or "... through Vulkan" in `engine.log` says which one a run used.

## Camera flights

A **camera flight** moves the level viewport's camera along a path and measures every frame on the way. Use it to compare the speed or the picture of two builds, because a moving camera shows costs and faults that a still view hides. `viewport_flight` moves the camera as a continuous step, so the temporal history is kept, and draws through the renderer that the user sees: the shared device, the editor's settings, its surface and its pacing. The flight itself is in `engine_backend::subsystems::render::camera_flight`: a `FlightRun` poses the camera, times the frames and records them for whichever host draws (`HelioRenderer::fly` for the viewport, `pulsar_game`'s `InEditorGame::fly` for a game in Play). The tool reads the path and writes the files.

| Argument | Meaning |
|---|---|
| `folder` | The folder for the results |
| `keys` | The path: `{seconds, x, y, z, yaw, pitch}` for each key, the first at 0. The camera moves smoothly between keys and never past one. |
| `relative` | The keys are offsets from where the camera is now (`z` forward, `x` right and `y` up, turned with its yaw), so one path flies any level |
| `captures` | The seconds at which to keep the picture, at most 64 |
| `step_seconds` | A fixed step per frame instead of the clock. It gives the same frames on any machine, for comparing pictures. Without it, the path keeps its time, for measuring speed. |
| `animate` | Lets scene time run (wind, water and clouds). Otherwise scene time is held, so that only the camera changes the picture. |
| `limit_ms` | A frame whose interval is longer than this many milliseconds is a spike. The default is 16.7. |
| `camera` | `editor` (default) for the level viewport, or `play` for the running game (see below) |

For each leg between two keys, the call returns the frame rate, the mean, median, 95th percentile and longest frame interval, the CPU and GPU time, and the GPU passes by cost. The file `flight.json` has every frame. After the timed flight, the camera goes to each captured pose again and waits until the picture is at rest. `moving_NN.png` and `settled_NN.png` therefore show the same view, and their difference is what motion does to it: noise, ghosting, and detail or shadows that arrive late. `render_regress flight <folder>` measures the pairs (see [Render regression](/docs/engine-dev/rendering/render-regression)).

The answer and `flight.json` also report `spikes`: the limit, the longest interval and every frame over the limit, with its number, time, altitude, interval, CPU and GPU time, render scale, whether something compiled or a picture was taken in it (a picture stalls its frame), and its dearest CPU phases and GPU passes. For the 64 longest of them, `threads` also holds what the CPU profiler recorded on every thread during the frame: up to 12 scope names per thread, by their own time without the scopes inside them.

Profiling is on while the path is flown, so that these scopes exist, and is off again afterwards. Recording scopes has a small cost, which the frame times include. If a profiler recording is already running, or starts during the flight, the flight leaves the events to it and `scopes_missing` says so. A viewer that attaches from another process during a flight is not detected, and the two then share the events, so do not record a flight that way.

The result also records what decides whether two flights can be compared:

| Field | Meaning |
|---|---|
| `environment` | What the flight was measured on: the graphics card, its backend and driver, the operating system and processor architecture, whether the editor is a debug or release build, and the frame generation in use, which is `none` because the engine has none. |
| `resolution` | The internal size, output size and upscaling preset when the path began |
| `render_scale` | For each frame, the share of the output's width and height the scene was drawn at, and for each leg its minimum and maximum. Under dynamic resolution it changes, and two runs with different scales drew different pixel counts. |
| `present_mode` | How the editor's window presents (`fifo`, `mailbox`, `immediate` or `other`), or `uncapped` while a profiling recording lifts the frame-rate cap |
| `fps_limit` | The `viewport.max_fps` setting when the path began, or `null` for no limit |
| `compiling` | For each frame, whether shaders or pipelines were compiling in the process; each leg counts these frames in `compiling_frames` |
| `other_cpu` | The share of the processor, from 0 to 1, that other programs used while the path was flown, or `null` where the system does not say |
| `suspect` | The reasons not to trust the times: a frame-rate limit is set, something compiled during the flight, or other programs used more than 15% of the processor. An empty list means none of these happened. |

An empty `suspect` list does not rule out other programs competing for the graphics card, which is not measured, or a display that paces the frames. `editor_flight` prints a `WARNING` line for each reason.

At the end, the camera, scene time and settings are as they were before. One flight runs at a time. The viewport must be shown, but its window does not have to be focused.

### Flying the running game

`viewport_flight {"camera": "play"}` flies the free camera of the game that Play is running, with the same stages, records and files. Start Play first (`level_editor_play_control`) and keep the Game tab on screen. The player is ejected for the flight (as with F8), so level streaming and everything else that follows the player's view follows the path; the character stays where it is, and the camera and the player are put back afterwards. `relative` keys are offsets from where the editor camera was when Play started. A view is at rest when no level is loading and the renderer has no picture pending, which includes voxel worlds that are still building. The game's simulation goes on during the flight; `animate` holds only the renderer's scene time (wind, water and shader time).

The game draws one frame for each tick, and it ticks once for each display refresh. No frame interval is therefore shorter than one refresh, which the answer says in `paced_hz` and `suspect`. Only a game that runs in the editor's process can be flown: one whose gameplay is scripts. A game with native gameplay code is loaded as a library, and the call fails with that reason. Packaged games cannot be flown.

Play also marks its frames for the profiler, as a packaged game does (the `Game` frame stream and the `Game::Frame` scope).

`tools/editor_flight` (`just editor-flight --project <dir> --out <dir>`) runs flights from a script. It prints each flight's longest frame, the number of frames over the limit (`--limit-ms`) and one line for each of the 20 longest. With `--play`, it starts Play on each level, waits until the game runs, flies the game's camera and stops Play. With `--smooth`, it flies the smoothness routes instead of the others: fast turns and a 300 m dash on any level, and on `voxel_planet` a 1 km cruise, a descent from 3000 m, three swings between 20 m and 500 m and a 4 km crossing. They run on the clock and keep no pictures. `--flight <name>` flies any one of them. It starts the editor on a project with its windows behind the others, flies the stored paths (`flights/walk.json` near the ground, and `flights/climb.json` up to 1500 m and back) and prints every number on its own line. To fly other levels than the default one, give `--level <path in the project>` once for each; each level gets an editor of its own. A level that needs its own path has it in a folder of `flights/`, named for its levels in `STORED` (`src/routes.rs`).

## The command line client

The tool catalogue is also the engine's **command registry** for people. The terminal plugin (`plugins/vendor/terminal`; see its README) treats a command line whose first word is exactly `pulsar` as an engine command, never as a program, and runs it through `pulsar_mcp::catalog` (`list` for help and completion, and `call` to run). For example, `pulsar show performance` calls `show_performance`, and `pulsar help` lists every tool grouped by the first word of its name.

Arguments come from the tool's `input_schema`: you can write `--name value`, `name=value`, or bare words for the required arguments. A tool registered by any crate or plugin becomes a command with no code in the terminal. The exit statuses are:

| Status | Meaning |
|---|---|
| 0 | Done |
| 1 | The tool reported an error (`isError`) |
| 2 | Bad arguments |
| 127 | No such command |

Tools from a `ToolProvider` (the editor's AI tools) exist only in the host's copy of `pulsar_mcp`. They can be reached when the plugin is linked into the editor (`--features link-plugins`), but not from a plugin loaded as its own library.

A tool result with structured content (or JSON text) is printed as aligned tables and key and value rows by default. The options `--json`, `--format table|json|plain` and `--wide` work on every command, and the dispatcher implements them, so no tool needs its own code. JSON is never the default. Colour is only used when a person is reading; pipes, redirects and the grid get plain text.

## Not built yet

- Focusing on an object (framing it in the viewport). This is tracked in the issues section of [Gameplay](/docs/engine-dev/gameplay/gameplay).
- Injecting input into the game; use input at the operating system level for now.
- `tools/list` pagination, resources and prompts, and notifications initiated by the server.

## Tests

- `pulsar_mcp`: unit tests of the protocol; `tests/integration/http.rs` over a real socket (initialize, list a registered tool, call it, a missing argument, a missing, wrong or wrongly formed token giving 401, a foreign Host or Origin giving 403, `GET` giving 405, and the endpoint file); and `tests/integration/endpoints.rs` (one file per editor process, where two servers keep their own and each names its project, a taken port falls back to a free one, and the listing skips what it cannot read).
- `ui_log_viewer`: log filters and cursors, and `logs_wait` (it returns when a line arrives and times out when none does).
- `editor_task_queue`: a multi-line message produces one log row per line.
- For a tool registered by a plugin, see `plugins/installed/tests` (the fixture plugin).

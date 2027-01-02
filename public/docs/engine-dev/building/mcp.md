---
title: "MCP server"
description: "How the editor serves tools to external AI clients, and how to connect one."
order: 7
lastUpdated: "2027-01-01"
---

The editor hosts a server for the **Model Context Protocol** (MCP), a standard way for AI applications to call tools in another program. An external AI client, such as Claude Code or an IDE, connects to the running editor and calls its tools. It can build and run the game, read the engine's log, list tasks, threads, problems and plugins, and drive the open level through the same tools that the editor's chat panel uses. This page explains the protocol and its security, how to connect a client, how tools are registered, and what the available tools do.

The code is split in three. `crates/core/pulsar_mcp` is the mechanism and contains no tool. `crates/editor/ui_mcp` is the editor's host: it manages the server's lifecycle and offers the existing AI tools and tools that describe the editor. The other tools live in the crates that own the systems they touch, for example `ui_build`, `ui_log_viewer`, `ui_core` and the plugins.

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
- Tools carry **annotations** (`readOnlyHint`, `destructiveHint` and `idempotentHint`; `openWorldHint` is always false). `build_stop`, deleting objects, saving and the Blueprint `remove_*` tools are destructive. Each AI tool declares its own **effect** where it is defined. The effect says that the tool only reads, that it writes, or that it is destructive. A tool can also declare that it writes and that the same call again changes nothing more. `ui_mcp` turns the effect into the annotations. A tool that declares no effect is labelled destructive, so that a client treats it as able to delete work. Nothing is read from a tool's name.
- The server is **off by default**. In Editor Settings under MCP Server, set `Enable MCP Server` and `Port` (default 47832). A change of the setting (`editor / mcp`, `pulsar_settings::editor::mcp`) takes effect at once. The environment variable `PULSAR_MCP=1` turns the server on for one editor session and `PULSAR_MCP_PORT` chooses the port, which is useful for headless runs and CI.
- The server runs as editor services with heartbeats (`MCP server` and four `MCP worker N` entries in the Tasks window and Threads view), with no raw threads.

## How a tool is registered

Each tool is described by one registration, `pulsar_mcp::McpToolRegistration` (category `mcp.tools`). It carries `origin`, `name`, `title`, `description`, `input_schema` (JSON as text), `annotations` and `call: fn(&str) -> ToolResult`, which takes the arguments as JSON text and returns a `ToolResult` of strings. Everything that crosses the boundary is plain standard data, so that a plugin library built with different `serde_json` features cannot disagree about a memory layout.

- **The engine's crates** submit a tool with `pulsar_plugins::inventory::submit!` and `origin: pulsar_plugins::engine_origin!()`.
- **A plugin** adds a tool from its root crate's `build` function with `p.add(McpToolRegistration { origin: pulsar_plugins::origin!(), .. })`. The tool then crosses the library boundary like every other contribution (through the `pulsar_plugins` attach step and the layout fingerprint), is available only when the plugin is enabled, and appears in `tools/list` with no code in the server. Name it with its kind as a prefix, such as `voxel_bake`.
- **Tools that exist only while something is running**, such as the editor's existing AI tools, come from a `pulsar_mcp::ToolProvider`. `ui_mcp` adds one that lists `PluginManager::build_tool_bridge()` (the `ai_tools()` of every loaded plugin and of every built-in provider, including the level editor's `level_editor_*`, the Blueprint editor's `blueprint_*`, the material editor's `material_graph_*` and the code editor's `code_editor_*`) and runs a call through the bridge, so that the chat panel and an external client share one set of tools. Each of these gets an optional `file_path` argument saying which open editor the call is for, as a full path or one relative to the project (a path that leaves the project is refused); if it is omitted, the open editor is used. When a call names a level, a level tool acts only on that level. If no level editor shows it, the call is refused and changes nothing, because acting on another open level would change the wrong one. A call that names no level takes the only open level, and is refused when several different levels are open.
- A tool runs on a server worker thread, never on the user interface thread. A tool that needs the user interface thread (for example to start a build with its window and notifications, or to open an editor tab) moves there with `ui_common::ui_call::call(timeout, |cx: &mut App| ..)`.
- The layer gate holds: `pulsar_mcp` and `ui_mcp` are kernel crates and name no plugin or kind. The log tools sit in `ui_log_viewer`, a tool-layer crate, because the log store is there.

## Tool catalogue

This catalogue names every tool that the engine and the plugins in `plugins/vendor` offer, grouped by what the tool works on. A tool that a plugin contributes is in the list only while that plugin is enabled, so ask `tools/list` for what a running editor offers. The **Source** column says which file defines the tools.

### Building, logs and inspection

| Tool | Source | What it does |
|---|---|---|
| `build_configurations`, `build_set_mode`, `build_start`, `build_stop`, `build_status`, `build_output` | `ui_build/src/mcp.rs` | The toolbar's Build menu. Selects a configuration or sets its profile (debug, release, shipping); starts a build (`run` true builds and launches the game, false only builds); cancels it and stops the game; reports status (outcome, step, percent, task id and failures from the Problems panel); and reads the build task's or game's output with a cursor. |
| `logs_query`, `logs_wait` | `ui_log_viewer/src/mcp.rs` | Reads the live log (the last 20,000 lines, the Mission Control buffer). Filters by minimum level, target, text, excluded text, editor task id or title, `since` and `until`, and `since_seconds_ago`; supports `tail`, `after_cursor` and `next_cursor`. `logs_wait` returns when a matching line arrives after the cursor, or after `timeout_seconds`. |
| `memory_heap` | `ui_log_viewer/src/mcp.rs` | Shows where the process's memory is. `start` tracks the Rust allocator's live blocks of at least `min_kib` (default 1024, at least 64; `all_sizes` also counts call sites of every size, which slows loading a lot). `report` lists the `top` groups by call stack and the GPU allocator's report by resource name, and `stop` ends tracking. Memory from other allocators (shared engine libraries built separately and the graphics driver) is not included. |
| `memory_process` | `ui_log_viewer/src/mcp.rs` | The whole process's memory by what backs it and how much is in RAM (heap; GPU memory the driver put in system RAM, by allocation size; VRAM windows, which cost no RAM; mapped files; executables), DXGI local and non-local usage and budget, and each engine device's wgpu counters (command encoders, buffers, textures and allocator totals). Read-only and takes a few hundred milliseconds; see [Where the process's memory goes](/docs/engine-dev/memory/process-memory). |
| `tasks_timeline` | `ui_mcp/src/inspect.rs` | The editor's tasks in the order in which they were submitted. For each it gives the task that submitted it, how long it waited to start, how long it ran and which tasks ran while it waited. Use it to find out why work was slow to start (see [Editor tasks](/docs/engine-dev/foundations/editor-tasks)). |
| `tasks_list`, `threads_list`, `problems_list`, `plugins_list` | `ui_mcp/src/inspect.rs` | The tasks and threads of the Tasks window, the findings of the Problems panel (dismissed ones marked), and every installed plugin: whether its library loaded, whether the project enables it, what it contributes, the plugin directory in use, and for each library file what loading did (loaded, or failed with the exact reason, and which needed its imports renamed for a shared library of another build). |
| `tasks_cancel` | `ui_mcp/src/inspect.rs` | Cancels one editor task and the tasks that it started, as the **Cancel** button of the Tasks window does. A task that is queued never runs. A running task stops only when its work checks for the request, and what it already wrote stays. |
| `problems_dismiss` | `ui_problems/src/tools.rs` | Dismisses a finding of the Problems panel for this project, or restores one. A dismissal hides the finding in the panel and fixes nothing, so `problems_list` still lists it. |
| `show_performance` | `ui_mcp/src/performance.rs` | Frame rate, frame time, CPU time per frame, GPU time, the renderer's named frame statistics (draw calls, vertices, instances and pass statistics), and the internal and output resolution with the upscaling preset in effect, for every render runtime (`engine_backend::services::render_runtimes::RenderRuntimes::performance`, which reads the feeds that the runtimes and renderers publish and counts nothing new). Rates are measured over `window_ms` (default 500) of real frames. A value the renderer does not report is null or `n/a`, never zero. |

To follow a build while it runs, call `build_start`, then `build_status` and `logs_wait` with `task_title: "Build"`, and with `"Game"` for the launched game, whose standard output and error are the log of the `Game: Run` task.

The rows returned by `tasks_list` carry `details`, which are key and value pairs that a task publishes about itself. For a render runtime these are its size, state, window (focused, in the background or minimized), the kind of its last frame and its frame count. Two reads a few seconds apart give the frames per second that a viewport publishes (`title: "Helio runtime"`).

### Editor, project and content

| Tool | Source | What it does |
|---|---|---|
| `editor_open_file` | `ui_core/src/app/mcp_tools.rs` | Opens a file or class folder in its editor tab, as double-clicking in the Content browser does. A file that already has a tab gets that tab activated instead of a second editor. |
| `query_open_editors`, `activate_open_editor` | `ui_core/src/app/mcp_tools.rs` | Lists the editor tabs in the centre of the main window, each with its index and file path, and shows the tab with a given index. An index is a position, so list the tabs just before you switch. |
| `query_available_file_types`, `create_file_of_type` | `ui_core/src/app/mcp_tools.rs` | Lists the file types that the editor and its plugins registered, and makes a new file of one in the open project, as the **New** menu of the Content browser does. It never replaces a file: if the name is taken, a number is added. `name` and `folder` choose the file's name and where it goes. A type that has a directory of its own ignores `folder`. To make a Blueprint class, give the file type id `class`, and then open the result with `editor_open_file`. |
| `editor_undo`, `editor_redo` | `ui_core/src/app/mcp_tools.rs` | Undoes or redoes one step in a file that is open in an editor. The Blueprint editor is the editor that offers this to tools. For a level, use `level_editor_undo`. See [Undo and redo in an open file](#undo-and-redo-in-an-open-file). |
| `asset_content_types`, `asset_content_describe`, `asset_content_read`, `asset_content_write` | `ui_file_manager/src/asset_contents.rs` | Reads and replaces the text of the asset files whose plugin supports it: structs, enums, traits, input actions and input mappings. See [Asset file contents](#asset-file-contents). |
| `editor_hand_over` | `ui_core/src/app/hand_over.rs` | Ends the editor and leaves the open levels, including unsaved changes, in a folder for the next one, which finds it in `PULSAR_CONTINUE_FROM`. Refused while another tab has unsaved changes. `tools/live_edit` calls it (see [Live edits](/docs/engine-dev/building/live-edit)). |
| `editor_redraw` | `ui_core/src/app/mcp_tools.rs` | Redraws every editor window. `tools/live_edit` calls it after it has changed the editor's code. |
| `plugins_set_enabled` | `ui_mcp/src/plugin_switch.rs` | Turns an installed plugin on or off for the open project, in the `[plugins]` list of its `Pulsar.toml`. The running editor keeps the plugins it has until the project is opened again. With `check_only`, it writes nothing and says which other plugins would go on or off. It does not allow a project's own plugins to run. |
| `session_status`, `session_host`, `session_join`, `session_leave`, `session_sync_mode`, `session_resolve` | `project_session/src/tools.rs` | The project-wide editing session: host (port and token), join (address, token and sync mode), leave, status (link, people, sync progress and join preview), choose the sync mode, settle conflicts and accept a join plan. See [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions). |
| `viewport_screenshot` | `ui_level_editor/src/ai/screenshot_tool.rs` | Saves a still of the level viewport, or of the running game, as a PNG or JPEG file. See "Screenshots" below. |
| `viewport_flight` | `ui_level_editor/src/ai/camera_flight.rs` | Flies the level viewport's camera, or the running game's, along a path and measures what a user would see: the times and GPU passes of every frame, and pictures taken in motion beside the same views at rest. See "Camera flights" below. |
| `asset_import_options`, `asset_import_source` | `ui_file_manager/src/mcp.rs` | The import window without the window: reports a source file's importer, option fields (with ranges or choices) and companions, and imports it (linking or converting in place) as an editor task. The options list the import presets of the format, and an import can apply one. |
| `asset_list`, `asset_references` | `ui_file_manager/src/asset_search.rs` | `asset_list` lists and searches the assets of the project. `asset_references` says which saved files use a file or folder, and which files it names. Unsaved edits are not searched. |
| `asset_move` | `ui_file_manager/src/asset_changes.rs` | Renames or moves a file or folder, and gives the saved files that name it the new path. With `check_only`, it only says what would change. Rewriting closed files cannot be undone. |
| `asset_delete` | `ui_file_manager/src/asset_changes.rs` | Moves files or folders to the trash of the project, `.pulsar/trash`. Without `force`, it refuses while other saved files use them. With `check_only`, it only says what would be deleted and what uses it. |
| `settings_list`, `settings_set` | `ui_settings/src/tools.rs` | Lists the settings of the editor, the open project and its plugins. `settings_set` changes and saves one setting that the list marks `writable`. There is no undo step, so set the old value again to go back. |
| `keybindings_list`, `keybindings_set` | `ui_keybindings/src/tools.rs` | Lists the actions of the editor with their shortcuts, and changes one shortcut of the open project. The change is saved in `.pulsar/keybindings.json` and takes effect at once. |

### Level editor tools

These tools act on the level that is open in the level editor, as you see it, and not on the level file. An edit goes into the editor's undo history. A call that moves, hides, deletes, creates or copies several objects is one undo step. Such a call checks every object first, so a call that fails changes nothing. The level file does not change until the level is saved, by `level_editor_save_scene` or by hand. While the game plays inside the editor, the tools that change or save the level are refused, because stopping the game restores the level as it was. A game that plays in a window of its own does not block them. These tools are also refused while you move something in a viewport, make a brush stroke or hold the mouse button on a viewport tool. Your release records the move as one undo step, so an edit in between would be mixed into it. Call again after you let go. Tools that only read, and the camera and screenshot tools, still work. They reach the server through the provider for the existing AI tools. Their source files are in `ui_level_editor/src/ai/tools/`, except for the spline and geometry tools, which their plugins contribute.

To begin, call `level_editor_query_scene`. Before you set a property of a component, call `level_editor_describe_component_class`, because its answer contains the exact field paths that the other component tools take.

| Tool | Source | What it does |
|---|---|---|
| `level_editor_query_scene` | `scene.rs` | Gives an overview of the open level: the number of objects of each kind, the selection, unsaved changes, undo and redo, and the state of Play. |
| `level_editor_save_scene`, `level_editor_undo`, `level_editor_redo` | `scene.rs` | Saves the level to its file, and undoes or redoes a number of edits, including those made by hand. |
| `level_editor_save_scene_as` | `scene.rs` | Saves the level under a new name, as **Save As** does. From then on, the open level is the new file. A level file that exists is never replaced. |
| `level_editor_play_control` | `scene.rs` | Starts, stops, pauses, resumes or steps the game in the editor. Starting takes time, so call `level_editor_query_scene` to follow it. |
| `level_editor_play_input` | `play_input.rs` | Presses keys and mouse buttons, moves the mouse and types text in the game that runs in the level viewport. Give up to 256 `steps`, each with its time in seconds (30 at most). Every key and button that the steps hold is let go when the call ends. A game in its own window takes no input from it. |
| `level_editor_list_objects`, `level_editor_get_object`, `level_editor_get_hierarchy` | `objects.rs` | Lists the objects that match a filter, reads everything about one object, and reads the hierarchy as a tree. |
| `level_editor_spawn_object`, `level_editor_spawn_objects`, `level_editor_duplicate_object`, `level_editor_delete_objects` | `objects.rs` | Creates one object with its components, creates many in one call, copies an object with an offset between copies, and deletes objects with everything under them. |
| `level_editor_copy_objects` | `objects.rs` | Copies objects, with everything under them, from one open level into another or within one level. It is one undo step in the level that receives them. |
| `level_editor_list_create_entries`, `level_editor_create_entry` | `create.rs` | Lists what the **Create** menu and the add buttons of World Settings offer, and runs one of them. A starter setup can make several undo steps, and the answer says how many. |
| `level_editor_find_surface` | `surface.rs` | Finds the surface below points of the level, or along another direction, and measures objects. Use it to stand an object on the ground. It changes nothing. |
| `level_editor_set_transform`, `level_editor_move_objects` | `objects.rs` | Sets the position, rotation and scale of one object, or moves, rotates and scales several objects relative to where they are. |
| `level_editor_select_object`, `level_editor_rename_object`, `level_editor_set_object_flags` | `objects.rs` | Selects an object or clears the selection, renames an object, and shows, hides, locks or unlocks objects. |
| `level_editor_reparent_object`, `level_editor_reorder_object` | `objects.rs` | Moves an object under another parent, or changes its order among its siblings. |
| `level_editor_list_component_classes`, `level_editor_describe_component_class`, `level_editor_get_components` | `components.rs` | Lists the component classes, lists the fields of one class with their defaults, and reads the components of an object. |
| `level_editor_add_component`, `level_editor_remove_component`, `level_editor_duplicate_component`, `level_editor_move_component` | `components.rs` | Adds, removes and copies a component, and moves it in the list or under another component. |
| `level_editor_set_component_properties`, `level_editor_revert_component_property`, `level_editor_set_component_enabled` | `components.rs` | Changes the fields you name, resets one field to its default, and turns a component on or off. |
| `level_editor_list_classes`, `level_editor_place_class`, `level_editor_get_class_instance` | `classes.rs` | Lists the project's classes that can be placed, places an instance of one, and reads the variables, component slots and conflicts of an instance. |
| `level_editor_set_class_variable`, `level_editor_revert_class_slot`, `level_editor_move_class_override` | `classes.rs` | Sets or reverts a variable of an instance, reverts a component slot to the class, and gives an override that no longer fits the class to another variable or component. |
| `level_editor_set_camera`, `level_editor_get_camera` | `inspect.rs` | The viewport camera's pose: eye position in metres, and yaw and pitch in radians. The viewport applies a set and answers a get on its next frame (`BuildDomain::pending_camera`, `pending_camera_query` and `apply_tool_requests`), so a script can place the camera and then call `viewport_screenshot`. |
| `level_editor_frame_object` | `inspect.rs` | Flies the viewport camera to frame an object, as **Focus** (the F key) does. Without `id`, it frames the selected object. |
| `level_editor_set_view_options` | `view.rs` | Sets the transform tool, the camera mode, the grid and the speed of the camera. Its answer contains every setting, including those you did not change. |
| `level_editor_set_debug_view` | `inspect.rs` | Switches the viewport to one of the render graph's debug views, given by its debug mode number. The number 0 is the lit view. |
| `level_editor_set_keep_rendering` | `inspect.rs` | Keeps the viewport drawing every frame, or lets it rest again. A resting viewport shows one frame, so a measurement of noise needs this. |
| `level_editor_set_session_setting` | `inspect.rs` | Changes one project setting in memory for this editor session, without writing to the project's files. Renderer settings apply at once. If another setting decides the result, the answer has `in_effect: false` and a `note` that names it. |
| `level_editor_collab_status` | `collab.rs` | Says whether a shared session is open, whether it has caught up, who is in it, and whether undo and redo are available. |
| `level_editor_list_splines`, `level_editor_create_spline`, `level_editor_edit_spline` | `plugins/vendor/splines/editor/src/level_editor/ai_tools.rs` | Lists the level's splines with their points and settings, creates one, and edits one: replaces or adds points, changes settings, or runs `auto_tangents`, `reverse`, `smooth` or `resample`. |
| `level_editor_list_geometry`, `level_editor_get_geometry`, `level_editor_create_geometry`, `level_editor_edit_geometry` | `plugins/vendor/geometry/editor/src/ai_tools.rs` | Lists the level's geometry objects, and reads the corners, faces and materials of one. Adds a shape (block, stairs, ramp, cylinder, arch or prism), and changes one with an operation such as `move_faces`, `hollow` or `opening`. |
| `level_editor_combine_geometry`, `level_editor_dress_geometry` | `plugins/vendor/geometry/editor/src/ai_tools.rs` | Joins, splits, detaches or sweeps whole geometry objects, and gives faces their materials and textures. Each call is one undo step. |
| `level_editor_bake_geometry` | `plugins/vendor/geometry/editor/src/ai_tools.rs` | Writes geometry as mesh files under `assets/geometry/`. It does not change the level. A file of the same name is replaced, which cannot be undone. |
| `level_editor_play_inspect` | `ui_level_editor/src/ai/play_inspect.rs` | Reads the objects of the game that Play runs in the level viewport, with their script variables and component fields, and can wait until a value meets a condition. See [The running game](#the-running-game). |
| `level_editor_play_call` | `ui_level_editor/src/ai/play_call.rs` | Lists the methods that the components of a running object offer to scripts, and calls one of them. See [The running game](#the-running-game). |

### Blueprint and material graph tools

These tools edit a graph that is open in its editor, and the change shows there at once. Open the class or the material first with `editor_open_file`. The exception is `blueprint_search_node_definitions`, which also works with no Blueprint open.

A tool waits up to 10 seconds for the editor to answer. If the editor has not begun the request by then, the tool takes it back, so that it does not run later, and you can call it again. A request that has already begun cannot be taken back, and the error then says so.

| Tool | Source | What it does |
|---|---|---|
| `blueprint_search_node_definitions` | `plugins/vendor/blueprint_editor/src/ai_tools.rs` | Finds the ids of the nodes that `blueprint_add_node` can add. With a Blueprint open and at least one word in `query`, it also finds that Blueprint's own nodes, and lists them first: the get and set nodes of its variables, its events and the calls that send them, its macros and its components. |
| `blueprint_query_graph`, `blueprint_list_nodes`, `blueprint_get_node`, `blueprint_list_connections`, `blueprint_get_subgraph` | The same file | Counts what is in the graph, lists nodes and connections, and reads one node or a chosen set of nodes. |
| `blueprint_inspect`, `blueprint_edit` | `plugins/vendor/blueprint_editor/src/ai_tools/class_tools.rs` | Reads and changes what a class has beside its graphs: variables, components, custom events, traits, macros and collapsed nodes. See [Blueprint classes](#blueprint-classes). |
| `blueprint_compile` | `plugins/vendor/blueprint_editor/src/ai_tools/compile.rs` | Compiles the open class as the **Compile** button does, and returns the errors with their graph and node. |
| `blueprint_breakpoints`, `blueprint_debug_state`, `blueprint_debug_step` | `plugins/vendor/blueprint_editor/src/ai_tools/debug.rs` | Sets breakpoints, reads where a running game is stopped and steps it. See [Stop a game at a node](#stop-a-game-at-a-node). |
| `blueprint_add_node`, `blueprint_update_node`, `blueprint_remove_node` | `plugins/vendor/blueprint_editor/src/ai_tools.rs` | Adds a node by its definition id, changes its position and properties, and removes it with its connections. |
| `blueprint_add_connection`, `blueprint_remove_connection` | The same file | Connects two pins, and removes a connection. |
| `blueprint_list_comments`, `blueprint_nodes_in_comment`, `blueprint_add_comment`, `blueprint_update_comment`, `blueprint_remove_comment` | `plugins/vendor/blueprint_editor/src/ai_tools.rs` | Lists the comment boxes, lists the nodes inside one, adds or removes one, and changes the text or colour of one. |
| `blueprint_find_uses` | The same file | Finds where the project's classes use a node type, a variable or an asset. It searches what is saved on disk, and needs one Blueprint of the project to be open. |
| `blueprint_save` | The same file | Saves the open Blueprint to its class folder, as the editor's Save button does. An editor task writes the files, and the call waits up to 60 seconds for it. The answer says whether the files were written, and whether the graph was changed again while they were. A save that takes longer is reported as still running. |
| `material_graph_query_graph`, `material_graph_list_nodes`, `material_graph_get_node`, `material_graph_list_connections`, `material_graph_get_subgraph` | `plugins/vendor/materials/graph_editor/src/ai_tools.rs` | Reads a material's graph, as the Blueprint tools with the same endings do. |
| `material_graph_search_node_definitions` | The same file | Finds the ids of the nodes that `material_graph_add_node` can add. It needs no open material. |
| `material_graph_compile` | The same file | Compiles the graph of the open material, as the **Compile** button does, and returns the error of the compiler if it fails. It does not save. |
| `material_graph_add_node`, `material_graph_update_node`, `material_graph_remove_node`, `material_graph_add_connection`, `material_graph_remove_connection` | The same file | Changes the nodes and connections of a material's graph. |
| `material_graph_list_comments`, `material_graph_nodes_in_comment`, `material_graph_add_comment`, `material_graph_remove_comment` | The same file | Reads and changes the comment boxes of a material's graph. |
| `material_graph_save` | The same file | Saves the open material, as the editor's Save button does. It waits and answers as `blueprint_save` does. |

### Code editor tools

These tools are in `plugins/vendor/code_editor/src/script_editor/ai/tools.rs`. They never edit a file directly. An edit appears in the code editor as a proposal, and the person at the editor accepts or rejects it. To write an open file to disk, call `code_editor_save` (see [AI in the code editor](/docs/engine-dev/editor/code-editor-ai)).

| Tool | What it does |
|---|---|
| `code_editor_list_open_files` | Lists the files that are open in the code editor, and says which have unsaved edits. |
| `code_editor_read` | Reads a file with numbered lines, including unsaved edits, and at most 2,000 lines at a time. It reads a file that is not open from disk. |
| `code_editor_get_selection` | Reads the selected text, its lines and the position of the caret. |
| `code_editor_get_diagnostics` | Lists the errors and warnings of an open file. |
| `code_editor_propose_edit` | Proposes a replacement for a range of lines. A file can have one pending proposal at a time. |
| `code_editor_replace_file` | Proposes new content for a whole file, or a new file. |
| `code_editor_go_to` | Scrolls to a line and puts the caret there. |
| `code_editor_save` | Writes one open file to disk as the editor shows it, including what you typed and did not save. It refuses while a proposal is under review or when the file changed on disk. It cannot be undone. |

### Sequencer tools

The sequencer plugin (`pulsar.sequencer`) contributes these tools from `plugins/vendor/sequencer/editor/src/panel/mcp.rs` and the `mcp/` folder beside it. Apart from `sequencer_list` and `sequencer_new`, they act on a sequence that is open in the sequencer. Their edits to the sequence go into its undo history, and one call is one undo step, even when it changes several things, such as the length and the settings. The render queue is a file of its own, and its edits cannot be undone. When several sequences are open, name one with the `sequence` argument. All times are in seconds.

To begin, call `sequencer_inspect`, because the other tools take the ids that it returns.

| Tool | What it does |
|---|---|
| `sequencer_list`, `sequencer_new` | Lists the open sequences, and writes a new empty `.sequence` file. Open the file with `editor_open_file`. |
| `sequencer_inspect` | Reads everything in a sequence: settings, folders, objects and roles with their tracks and keys, camera cuts, markers, sub-sequences and the selection. |
| `sequencer_save` | Writes the sequence to its file. The write is queued, and `unsaved` in the answer of `sequencer_inspect` says whether edits are left. |
| `sequencer_settings` | Sets the length, the level and how the game plays the sequence. The level can be set only while the sequence is empty. |
| `sequencer_object`, `sequencer_track` | Adds, binds, renames and removes objects and roles, and adds, mutes, locks and removes their tracks. |
| `sequencer_key`, `sequencer_curve` | Sets, moves, offsets and deletes keys, and reads and shapes the curves between them. |
| `sequencer_cut` | Edits the camera cuts, including a dissolve from one camera to the next. |
| `sequencer_clip`, `sequencer_subtitle` | Edits clips of sound, animation and effects, and edits subtitles. |
| `sequencer_marker` | Edits markers, including those that jump, loop or offer a choice. |
| `sequencer_world` | Edits the tracks that belong to no object: the fade and the speed of game time. |
| `sequencer_subsequence` | Adds, moves and trims sub-sequences, and creates and switches their takes. |
| `sequencer_folder`, `sequencer_select`, `sequencer_clipboard`, `sequencer_history` | Organises tracks in folders, sets the selection, copies, pastes and retimes what is selected, and undoes or redoes a step. |
| `sequencer_transport`, `sequencer_view` | Plays, pauses and seeks the preview, and sets view options that are never saved. The preview advances only while the sequencer's tab is shown. |
| `sequencer_record` | Sets keys automatically as objects are edited, and records takes of the objects you arm. |
| `sequencer_screenshot` | Draws what the sequence's camera sees at a time, as a PNG. |
| `sequencer_render` | Edits the render queue, and starts, follows or cancels a render to pictures, WAV and MP4. Save the sequence before you start one. |

### Plugin tools and profiling

| Tool | Source | What it does |
|---|---|---|
| `npc_list`, `npc_why`, `npc_plan_try`, `nav_test_path`, `behavior_format`, `behavior_read`, `behavior_write` | `pulsar.npcs` (`plugins/vendor/npcs/editor/src/ai_tools.rs`), through the provider | Lists the level's NPCs and what each is doing, explains why one does it (its cards, memory and last decisions), plans from values you give without playing the level, finds the route between two places for a body, writes a behavior to the project and reports its problems, and says what the cards take. |
| `behavior_task_read`, `behavior_task_edit` | `pulsar.npcs` (`plugins/vendor/npcs/editor/src/ai_tools/task_tools.rs`) | Reads and changes the graph of a task or condition of a behavior. All the steps of one edit are applied, or none. An edit of a file that is not open is written to disk and cannot be undone. |
| `npc_debug` | `pulsar.npcs` (`plugins/vendor/npcs/editor/src/ai_tools/debug_tools.rs`) | Holds an NPC of a played level before cards of its behavior, steps it, lets it go on, or writes its memory. Nothing is saved. |
| `clade_report`, `clade_why`, `clade_frame_report` | `pulsar.meshes` (`plugins/vendor/meshes/src/clade_tools.rs`) | Read-only. What a plant's Clade draws at given distances, why one piece takes its level, and what the last frame of each running renderer drew. |
| `clade_rebuild` | `pulsar.meshes` (`plugins/vendor/meshes/src/clade_rebuild.rs`) | Builds the Clade of a plant again from its `.plantsrc` file. It answers at once, and `clade_report` with `parts: true` says how the build goes on. |
| `mesh_asset`, `mesh_asset_set` | `pulsar.meshes` (`plugins/vendor/meshes/src/mesh_tools.rs`) | Reads and changes a `.mesh`'s default material for each slot, virtual geometry, its fallback error and impostors. The geometry is not touched. |
| `widget_inspect`, `widget_edit`, `widget_animation_edit`, `widget_animation_sample`, `widget_animation_export` | `pulsar.ui` (`plugins/vendor/ui_editor/src/editor/mcp.rs`) | The widget that is open in the widget editor. They read its nodes, parameters, animations and problems, change its nodes and parameters, change an animation, read the values of its tracks at any time, and export a picture, frames or a video. See [Editing widgets](#editing-widgets) and [Widget animations](#widget-animations). |
| `widget_save` | `pulsar.ui` (`plugins/vendor/ui_editor/src/editor/mcp.rs`) | Writes the open widget to its file, as **Save** does. A written file cannot be undone. |
| `profile_status`, `profile_start`, `profile_stop`, `profile_list_recordings`, `profile_query_sql`, `profile_top_scopes`, `profile_frame_times`, `profile_frame_breakdown`, `profile_threads`, `profile_gpu`, `profile_latency`, `profile_gaps`, `profile_compare`, `profile_export`, `profile_memory` | `ui_flamegraph/src/mcp.rs` | The profiler: records the running game or this editor with the Profiler window's recorder, and reads recordings through prepared read-only queries. See "Profiling" below. |

## Undo and redo in an open file

A client needs a way to take back an edit that it, or you, made in an open editor. `editor_undo` and `editor_redo` do what the editor's Undo and Redo do, one step for each call. The step is the last one in the whole file, wherever in the file it was made.

Both tools refuse to act unless `revision` is the current revision of the file, so that a client cannot take back an edit that it has not seen. Call the tool without `revision` first. The answer is a refusal that gives the revision and names what would be undone or redone. Then call again with that number. `file_path` names the file when several can be stepped, and `editor` picks one when the same file is open in several editors.

A step does not save the file. The exception is what the editor writes to disk at once: a step that changes a Blueprint variable is written right away.

## Asset file contents

Some assets are small text files whose rules only their plugin knows. The `asset_content_*` tools let a client read and replace such a file without breaking those rules. Use them in this order:

1. Call `asset_content_types` to see which file types the tools take.
2. Call `asset_content_describe` with a `type` to learn the format.
3. Call `asset_content_read` with a `path`. The answer holds the text and its `revision`. A long file comes in parts of at most 64 KiB, and `next_offset` says where to go on.
4. Call `asset_content_write` with the `path`, that `revision` and the whole new `contents`.

The plugin checks the new contents before anything changes. The write is also refused when the file no longer matches `revision`. A file that is open in an editor is read and changed in the editor, without being saved, and you can usually undo the change there. The answer says `undoable: false` when you cannot. A file that is not open is saved to disk, and that cannot be undone. The path is kept inside the project, and the tools take files of at most 4 MiB.

## Blueprint classes

The node tools work on graphs. A class also has variables, components, custom events and traits, which `blueprint_inspect` lists. Call it before `blueprint_edit`, because its answer holds the ids, the variable types and the traits that you can add. With `component`, it lists the properties of one component.

`blueprint_edit` takes up to 200 `steps`, and each step is an object with one key. Every step is checked first, so a wrong step changes nothing and the answer names it. This call adds a custom event and two variables, one of which runs the event when it changes:

```json
{ "steps": [
  { "create_event": { "name": "OpenChanged" } },
  { "add_variable": { "name": "is_open", "type": "bool", "replicated": "everyone", "on_change": "OpenChanged" } },
  { "add_variable": { "name": "open_speed", "type": "f32", "default": 2.5 } }
] }
```

The steps are these:

| What changes | Steps |
|---|---|
| Variables | `add_variable`, `set_variable`, `remove_variable` |
| Components | `add_component`, `set_component`, `remove_component` |
| Custom events | `create_event`, `rename_event`, `set_event`, `remove_event` |
| Fields of an event | `add_field`, `rename_field`, `set_field`, `move_field`, `remove_field` |
| Traits | `add_trait`, `remove_trait` |
| Macros and collapsed nodes | `create_macro`, `rename_macro`, `delete_macro`, `add_macro_pin`, `set_macro_pin`, `remove_macro_pin`, `collapse_nodes`, `expand_node` |

All the steps of one call are one undo step. Steps for macros and collapsed nodes are the exception: give them in a call of their own, where each one is its own undo step.

A changed variable is written to the class's `vars_save.json` at once. Components, traits and the rest of the class reach disk only when you call `blueprint_save`.

The graphs follow a change of an event. A new event gets its event node in the main graph. A wire on a field that you rename or remove is removed. The nodes that send a deleted event stay in the graph, broken, and the answer names them. Other classes that send the event are not changed.

The node and comment tools work in the main graph unless you give `graph`, the id or name of a macro or collapsed node. `blueprint_query_graph` lists them. A macro from a library can be read but not changed.

`blueprint_compile` compiles what the editor holds, saved or not, and does not save the graph. It uses the target that the editor is set to, script or Rust, and writes the output of that target to disk, which cannot be undone. It waits 30 seconds unless `wait_seconds` says otherwise, at most 60. A compile that takes longer goes on, and `last_result: true` reads its result later.

### Stop a game at a node

A **breakpoint** marks a node at which a running game stops, so that you can read its variables and follow what it does next. A game runs what was compiled, so compile after an edit. The node ids come from `blueprint_list_nodes`, and `print_1` below stands for one of them. These calls, each written as a tool name and its arguments, compile the class, stop the game at the node and go on by one node:

```text
blueprint_compile          {}
blueprint_breakpoints      {"set": ["print_1"]}
level_editor_play_control  {"action": "play"}
blueprint_debug_state      {"wait_seconds": 20}
blueprint_debug_step       {"action": "over"}
```

`blueprint_breakpoints` says for each breakpoint whether the compiled class can stop there (`can_stop`), and why not. Called without arguments, it lists all breakpoints, including those that you set by hand.

`blueprint_debug_state` answers with the object that stopped, the node, the values of its wired inputs and of the variables, and the calls that led there. `blueprint_debug_step` takes `continue`, `into`, `over` or `out` as `action`, then waits 2 seconds for the next stop unless `wait_seconds` says otherwise. If the game runs on, the answer says `running`. Both tools wait at most 20 seconds, so call again to wait longer. `object` limits the breakpoints to one running object, and `game` names the game to step when several are stopped. These tools also work with a game in its own window.

Breakpoints belong to the editor and not to the class. They are not saved, and they go when the editor closes. A breakpoint on a macro call or collapsed node never stops a game, so set it on a node inside, with `graph`.

## The running game

A screenshot shows what the game draws, but not what it holds. `level_editor_play_inspect` and `level_editor_play_call` reach the objects of the game that Play runs in the level viewport, between two of its frames. Neither reaches a game in its own window.

`level_editor_play_inspect` changes nothing. Without `objects`, it lists objects with their id, name, class, position and rotation, 100 for each call unless `limit` asks for up to 200. With `objects` (ids or names, at most 16), it returns their script variables and component fields. With `wait_for`, it waits until a variable or a component field of one object compares with `value` as `op` says. This is how a script waits for a door to open instead of guessing a delay. The wait lasts 10 seconds unless `wait_seconds` says otherwise, at most 60.

`level_editor_play_call` takes an `object`. Without `method`, it lists the object's components and the methods that scripts can call, with their parameters. With `component`, `method` and `args`, it calls the method as a script would and returns what the method returned. A wrong object, component, method or argument is refused before anything runs. The tool is marked destructive, because the effect of a method is not known. A paused game, also one stopped at a breakpoint, runs the call at once. Stopping Play restores the level, and the saved level is not changed.

Both tools cut long lists and strings and leave out values that are too big, and the answer says so. A method that answers through one of its arguments is not in the list. Components that are not in the object's component list are not reached either, and an object's transform is one of those.

## Editing widgets

`widget_edit` changes the layout of the widget that is open in the widget editor: its nodes and its parameters. Read the widget first with `widget_inspect`, which returns the tree of nodes with their ids, the parameters, the animations and the problems found. With `kinds`, it lists the kinds of node that you can add, and with `kind`, the properties of one kind. Neither of those two needs an open widget. With `node`, it returns the tree under that node and what is set on it. A long answer is cut, and `from` and `issues_from` return the rest.

`widget_edit` takes a list of `steps`. All of them are one undo step, and if one cannot be done, nothing changes. Each step is an object with one key. A node is named by its id or its name, so a later step can use a node that an earlier step added. The tool is refused while you drag in the editor, and while the editor asks what to do about a file that changed on disk. It does not save the widget, so call `widget_save` for that.

The steps are these:

| What the step does | Steps |
|---|---|
| Adds, removes, moves, changes or copies a node | `add`, `remove`, `move`, `change`, `duplicate` |
| Puts properties of a node back to their defaults | `reset` |
| Adds, changes or removes a parameter | `add_param`, `change_param`, `remove_param` |
| Binds a property to a parameter, or ends the binding | `link`, `unlink` |
| Makes a parameter from the value of a property and binds it | `make_parameter` |
| Sets the design size or the description of the widget | `set_widget` |
| Does the repair that a problem offers | `fix` |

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

To see a result, call `widget_animation_export` with a `path`. Without a `format` it draws one PNG at the time `from`, and the answer contains the picture. The tool saves the widget first, because the export reads the file, and it does not replace a file unless `overwrite` is set. A widget without animations can be drawn as it is with this still format. The other formats need an animation. Exports are described in [Movie rendering](/docs/engine-dev/rendering/movie-rendering).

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

- No tool compiles a single class of a language other than Blueprint.
- Sending input to a game that runs in its own window. Play starts such a game for a multiplayer session, and for a project whose code the editor cannot load. `level_editor_play_input` reaches only the game in the level viewport.
- `tools/list` pagination, resources and prompts, and notifications initiated by the server.

## Tests

- `pulsar_mcp`: unit tests of the protocol; `tests/integration/http.rs` over a real socket (initialize, list a registered tool, call it, a missing argument, a missing, wrong or wrongly formed token giving 401, a foreign Host or Origin giving 403, `GET` giving 405, and the endpoint file); and `tests/integration/endpoints.rs` (one file per editor process, where two servers keep their own and each names its project, a taken port falls back to a free one, and the listing skips what it cannot read).
- `ui_log_viewer`: log filters and cursors, and `logs_wait` (it returns when a line arrives and times out when none does).
- `editor_task_queue`: a multi-line message produces one log row per line.
- For a tool registered by a plugin, see `plugins/installed/tests` (the fixture plugin).

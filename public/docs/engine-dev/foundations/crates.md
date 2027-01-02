---
title: "Crate layout"
description: "This page is a map of the engine's crates and plugins, the layering rules between them, and how submodule versions are pinned."
order: 2
lastUpdated: "2027-01-01"
---

Pulsar is written in Rust and is split into many *crates*, which are Rust's unit of compilation and packaging. This page explains how those crates are organised, which of them may depend on which, and what each one does. Use it as a map when you need to find where something lives, or decide where new code belongs.

## How to find the right place

You have an idea or a bug and more than a hundred crates in front of you. Four questions lead to the right one.

1. **Is it about one kind of thing**, such as lights, water, vehicles or sound? Then it belongs to that plugin, in `plugins/vendor/`. This is the answer in most cases. A lamp that flickers wrongly is in `plugins/vendor/lights`, not in the renderer.
2. **Is it about drawing, whatever the thing is?** The order of the passes, the camera, the way to the screen: this is Helio, in `crates/renderer/helio`.
3. **Is it something that the user of the editor sees**, such as a panel or a window? Then look in `crates/editor/`. Each panel has a crate of its own whose name begins with `ui_`.
4. **Would it also run in a finished game without an editor**, for example loading a level, running a script or saving? Then it is in `crates/core/`.

An example: "when I save a game with 10,000 trees, the game stops for a moment". Saving happens in the finished game and has nothing to do with one kind, so the answer to question 4 applies: `crates/core/pulsar_game`, folder `save`.

New code follows the same questions. If the answer to the first is yes and no plugin fits, you are looking at a new plugin.

## The top-level directories

All of the engine's own crates live under `crates/`, in directories by category. The root `Cargo.toml` defines a flat *workspace*, Cargo's term for a set of crates that are built together. Every crate is a peer in that workspace, even though they are organised into subdirectories.

```
crates/
  core/              Engine platform — everything that makes the engine tick
  editor/            GPUI-based editor panels — the workspace chrome
  subsystems/        Integration crates — physics, rendering, scene graph
  agent-providers/   AI provider backends — one crate per LLM provider
  ui/                Vendored GPUI repos (submodules with path deps)
  third-party/       Vendored smaller deps (graphy, pulsar-config)
  external/          Shared Far-Beyond-Pulsar crates Helio and SceneDB also pin
                     by git (submodules, patched onto by the root manifest):
                     pulsar-reflection, pulsar-profiling (which also holds
                     pulsar_boundary), scenedb
```

Two names appear throughout this page. **Helio** is the engine's renderer. **SceneDB** is the database that holds the scene. GPUI is the user interface framework the editor is built with.

## The layers

The central design rule is that the core and the editor know nothing about any particular kind of object, subsystem or tool. To enforce this, every crate belongs to a layer determined by its directory. The layers are declared in `architecture/layers.toml` and checked by `just arch`.

| Layer | What belongs to it |
|---|---|
| Kernel | `crates/core`, `crates/editor`, `crates/subsystems`, and the chat's `agent_chat_core` and `agent_chat_tools` |
| Tool | The optional editor tools: `ui_git_manager`, `ui_live_edit`, `ui_flamegraph`, `ui_nebula`, `ui_log_viewer`, `ui_fab_search` |
| Plugin | `plugins/vendor` |
| Host | The `engine` binary, `plugins/installed`, `plugins/linked` (what the editor links: `render_bps`, and every installed plugin with `--features link-plugins`), `pulsar_package`, `level_migrate`, `scene_inventory` |
| Foundation | The UI crates, vendored and external crates, and Helio |

A kernel crate may depend only on kernel and foundation crates, and this includes development dependencies. A test that needs plugins therefore belongs to a host, in `plugins/installed/tests`. Tools make themselves known by registering through `ui_common::editor_tools` and `agent_chat_core::AgentProviderRegistration`, and the editor binary links them.

The check is carried out by Helio's checker, together with two lists of exceptions that may only shrink: `architecture/layer-violations.txt`, and `architecture/kind-names.txt`, which records, with a reason for each, where kernel code still uses words that belong to a plugin.

## The core crates

The crates in `crates/core/` form the heart of the engine. They are grouped below by the area they serve.

### Startup, windows and state

| Crate | What it does |
|---|---|
| `engine` | The program's entry point, the startup graph and creation of the GPUI application |
| `engine_backend` | The window and rendering backend, and the points where plugins hook into the engine (render features, scene rows, game hooks, level rules) |
| `helio_textures` | Textures: decoding, cooking, texture assets and their residency, texture groups and streaming tiles. It depends on `helio_component`, which does not depend on it, so a texture change does not rebuild what only wants the basic component types |
| `engine_state` | The typed resource system: `StateStore`, `ResourceHandle` and `EngineContext` (see [engine lifecycle](/docs/engine-dev/foundations/engine-lifecycle)) |
| `window_manager` | Management of multiple windows and window definitions |
| `editor_task_queue` | The editor's [task system](/docs/engine-dev/foundations/editor-tasks) |
| `pulsar_findings` | What the [Problems panel](/docs/engine-dev/foundations/problems) lists besides code errors |
| `pulsar_mcp` | The [MCP server](/docs/engine-dev/building/mcp): the registration of tools and the transport |
| `pulsar_nebula` | The one way to [Nebula](/docs/engine-dev/foundations/nebula), the build system: jobs in CPU and GPU lanes, their events and their recordings |
| `pulsar_crash` | Catching a native crash and naming the code it happened in, without a memory dump (see [crash reports](/docs/engine-dev/building/crash-reports)) |
| `pulsar_secrets` | A user's secrets, kept in the operating system's own store |
| `pulsar_dialog_embed` | The dialog helper program that the engine carries inside itself |
| `pulsar_settings` | The [settings](/docs/engine-dev/foundations/settings) store, wrapping `pulsar-config` |
| `pulsar_events` | The event bus |
| `pulsar_core` | Core types, mathematics and utilities |

`editor_task_queue` provides asynchronous, blocking and inline tasks, each with its own log (through `TaskLogLayer`), progress, phases, cancellation and diagnosis of stalls. Creating an editor tab and initialising Helio are required to go through it.

### Files and assets

| Crate | What it does |
|---|---|
| `engine_fs` | The [filesystem library](/docs/engine-dev/foundations/filesystem) that every file goes through |
| `asset_import` | Import of source assets such as FBX and OBJ (see [Asset import](#asset-import)) |
| `asset_export` | Writing native assets as standard files (see [Asset export](#asset-export)) |
| `pulsar_download` | The single HTTPS downloader for things the engine installs on request, such as language servers and platform tools, checking each against a pinned size and SHA-256 hash |
| `asset_preparation` | Making what an asset needs before it can be used, such as impostors (see [Preparing assets](/docs/engine-dev/rendering/asset-preparation)) |
| `level_files` | A level as one file or as one file for each object (see [level files](/docs/engine-dev/scene-data/level-files)) |
| `pulsar_fuzz` | Damaged copies of a valid file, for tests that a reader refuses them without crashing; a dev-dependency only |
| `pulsar_content` | The content of a packaged game: pak files, the provider that serves them and the project settings that a game reads |
| `pulsar_localization` | A game's translation files, its language, and the fonts of its languages (see [Translated games](/docs/engine-dev/gameplay/localization)) |
| `pulsar_project` | Every file that the engine generates in a game project (see [Building a game](/docs/engine-dev/building/game-build)) |
| `pulsar_install_layout` | Where the Hub puts an engine's files and where the engine looks for them |
| `pulsar_project_trust` | Which projects' own native code the user allowed on this machine: their plugins and their native extension crates (see [plugins in a project](/docs/engine-dev/foundations/plugin-system)) |
| `package_manager` | The [packages](/docs/engine-dev/foundations/packages) a project adds from GitHub: its files, choosing versions, fetching, and add, remove, update and restore |
| `package_interface` | The data and operations of `package_manager` that `pulsar_project` uses without depending on it; `package_manager` submits the operations. A program that does not link it reports an error for a project with a `Pulsar.lock` |
| `disk_locations` | Every folder the engine writes to, with [what bounds it](/docs/engine-dev/foundations/disk-usage). Only the program's top level depends on it |

`engine_fs` provides `virtual_fs`, with local, remote and peer-to-peer providers and the plugin folders layered over them (`plugins/<display name>/`, with the plugin ID as a legacy alias, provided and changed only by their owner), as well as the project file index and its watcher. Using `std::fs` directly is disallowed elsewhere by the root `clippy.toml`.

### Plugins, reflection and types

*Reflection* is the ability of a program to inspect its own types while it runs.

| Crate | What it does |
|---|---|
| `plugin_manager` | The plugin host: loading dynamic libraries, registries and the tool bridge |
| `plugin_editor_api` | The plugin software development kit |
| `pulsar_library_image` | Reads the imports and exports of a Windows library from its bytes |
| `pulsar_reflection` | The runtime type system: `Reflectable`, `RuntimeTypeInfo`, `EngineClass` |
| `pulsar_reflection_derive` | The `#[derive(Reflectable)]` macro |
| `engine_class_derive` | The `#[derive(EngineClass)]` macro |
| `pulsar_macros` | Various other derive macros |
| `pulsar_docs` | Generates documentation from reflected types |
| `pulsar_traits` | Traits and gameplay roles |
| `ui_gen_macros` | Macros that reduce repetitive user interface code |

In `plugin_editor_api`, the contracts for cooking and scripting at run time are enabled by default and contain no user interface code; editor panels and editor services require the `editor` feature.

`pulsar_library_image` has a `diagnose` function that names the libraries, symbols and crates that another build of the engine lacks. `plugin_manager` (for plugin libraries) and the Play in Editor host in `engine_backend` (for game libraries) use it to word their load errors.

`pulsar_traits` holds the trait records and their database, the single trait index over every source of implementers (`TraitImplementerSource`, `NativeTraitImpl`), conformance checking, the role registry (`RoleRegistration`), and the engine's own trait files (its `plugins/pulsar/` folder) and roles. See [traits](/docs/engine-dev/gameplay/traits).

### Scenes and the world

| Crate | What it does |
|---|---|
| `pulsar_scene_model` | The components of scene objects (`StableId`, `Name`, `Transform`, `Visibility`, hierarchy), component-instance entities (`attachments`) and sublevel placements (`sublevels`) |
| `pulsar_component_lifecycle` | The registry of component lifecycles |
| `pulsar_world_registry` | Typed component classes in SceneDB's `World`: registration, decoding at boundaries, object feeds, change watches and component lifecycles |
| `pulsar_places` | Boxes, placements, openings that lead elsewhere (passages) and the ground that is on its way |
| `pulsar_solids` | What is solid in a scene |
| `pulsar_gravity` | Which way is down, and how strongly things are pulled |
| `pulsar_liquids` | Whether a point is in a liquid, how deep, and how the liquid flows there |
| `pulsar_air` | The level's wind, and how much water its clouds hold, take, give and rain |
| `pulsar_treads` | What comes down on the ground, such as feet and wheels, and how deep it sinks into soft ground |
| `pulsar_timeline` | Clips on a timeline: plugins play, scrub and bake their assets at the time a sequence says |
| `pulsar_keyframes` | Keys on a timeline: their file format, the value between them, their easing and the edits of a list of keys. Sequences and widget animations use it |
| `pulsar_movie` | Offline movie rendering without the renderer: the job, the driver a plugin registers, the image files and the progress lines |

`pulsar_component_lifecycle` defines the `Actor` and `WorldActor` traits (`construct`, `begin_play`, `tick`, `end_play`), `ActorTable`, `ActorRegistration` (category `component.lifecycle`) and `ActorIndex`. It depends only on SceneDB, events and the plugin gate, never on reflection or the script virtual machine, so no lifecycle function can be reached from Blueprints. Its `crate_edges` test enforces this, because `just arch` checks layers and not individual pairs of crates.

#### `pulsar_places`

This crate holds the parts of `pulsar_solids` that the scene code of `engine_backend` needs: `Region`, `Placement`, `ChangeLog`, the passages with their `legs`, and the ground that level streaming is still reading (`coming`). It is separate so that a change to what is solid does not rebuild `engine_backend`. `pulsar_solids` re-exports the types, and plugins take them from there. It also gives the coming ground to readers as one of its sources.

#### `pulsar_solids`

This crate answers the question of what a simulation can rest on. A plugin registers its solid things with a `SolidsRegistration`. A reader combines every `SolidSource` into open height intervals for each vertical column, and is told which regions have changed, from any thread.

Different readers ask for different things:

- Things that walk, such as NPCs (non-player characters), ask for the footing. This counts what stands on the ground and names what is still loading.
- Things that collide, as in physics, take a source's surface instead, as blocks of triangles around their bodies, in the source's own frame of reference. A source that moves, such as a planet, therefore keeps its bodies.
- Solid things that move together with an object, such as doors and lifts, appear in neither of these. A reader that asks for them, such as sound, receives them as boxes.
- What wants to know a whole planet at once, such as the simulated weather, asks for its map (`SolidSource::round_map`): the height and the material of the natural ground, smoothed over the width of a place on the map.
- What lies on a planet, such as its sea, asks whether the ground there was drawn yet (`SolidSource::undrawn`). A large planet takes a while to build and to draw for the first time, and its sea alone would look like a ball of water. The water plugin therefore shows a planet's sea and lakes together with its ground. Swimming and floating do not wait.
- Things that are still, upright and thinner than a reader's columns, such as a pane of glass or a fence, are given as flat panels (`SolidSource::panels`).

Each may name the surface type it is made of (a collider names the one from its `.physmat`, and a voxel terrain says what stands in each column), and code that hits a source's blocks asks for the surface type at that place with `SolidSource::surface_at`. A source also says which object it belongs to (`PlacedSource::of`), so a body that lands on it hits that object, and whatever stands on a moving one is carried with it. Things that lead elsewhere instantly, such as portals, register their `Passage`s (`PassagesRegistration`). A planet declares itself a ball and answers for columns extending from its centre all the way round, in its own frame (`round`). What physics moves without there being an object, such as the rocks of an asteroid field or debris that fell off a terrain, is handled by the `loose` module: physics takes in the bodies near things that move and bodies that are falling, and reports where they went.

#### `pulsar_timeline`

This crate is where a sequence meets the assets on its tracks. A plugin adds a `DriverRegistration` from its root for each kind of asset it can play on a timeline: a name a saved sequence stores, the file endings it takes, and a `TimelineDriver`. Whoever runs a sequence finds the driver by name (`driver`) or by the asset (`driver_for`), so neither side names the other.

The runner gives the driver every clip under the playhead in one call, each with a `ClipKey`, the object its track is bound to, the time into the asset, a weight, a rate and a mode (playing, scrubbing or baking). A key stays live until the runner releases it. The driver keeps what it needs for a live key in a `World` extension. It also answers, without blocking, how long an asset is, whether it is ready and what its waveform looks like. The crate's own documentation states the rules both sides keep to.

The audio plugin's driver (`audio`) plays `.wav`, `.ogg`, `.mp3` and `.flac` files. In a played world the clips go through the session's mixer, pause with the game, and a clip on an object comes from where the object is, with the bus and distances of its Audio Source component. In the editor's unplayed world the driver has an engine of its own and plays them centred. A voice that drifts from the timeline is bent slightly or started again, and scrubbing, reverse and speeds outside 0.05 to 4 are heard as short grains, because the mixer can neither move a playing voice nor play it backwards. Walls and reverberation are not applied to clips.

#### `pulsar_gravity` and `pulsar_liquids`

`pulsar_gravity` provides the level's single direction of gravity (set in World Settings) and *wells*, which pull towards their own centre as far as they reach (`Well`) and are registered by a plugin with `GravityRegistration`. Whatever falls, stands or looks for the way up calls `Gravity::at` or `up`.

`pulsar_liquids` covers level surfaces, whether flat or wrapped around a planet, and simulated surfaces (`LiveLiquid`), registered by a plugin with `LiquidsRegistration`. Whatever floats or swims calls `Liquids::at`. Physics, which moves the bodies, tells a simulated liquid what is standing in it, and the liquid makes room (`LiveLiquid::make_room`).

#### `pulsar_air`

A level has one wind and one set of clouds, and several plugins need them. The plugin that owns the wind registers a `WindRegistration`, and the one that owns the clouds registers a `CloudsRegistration`. In the shipped set these are foliage and sky. The sun is in the same crate: the lights plugin registers a `SunRegistration`, and whatever follows the hour of the day calls `sun::toward`. Whatever the wind moves calls `wind`, or `wind_at` for the wind at a place with its [gusts](/docs/engine-dev/rendering/wind), and whatever takes water from the clouds or gives them some calls `clouds::take` or `clouds::give`, which return what really moved. See [fluids](/docs/engine-dev/gameplay/fluids).

#### `pulsar_treads`

A **tread** is one thing that presses the ground: a foot, a wheel or a body, with its place, its size and its load. Whoever moves something over the ground calls `press`, and whoever wants to know of it reads the treads of the step with `of`. In the shipped set the character controller, the footsteps of characters without one, and the vehicles press, and footstep sounds, grass and [loose ground](/docs/engine-dev/gameplay/loose-ground) read. The module `soft` is the other direction: a plugin whose ground gives way registers it with a `SoftGroundRegistration`, and `SoftGrounds::at` tells characters and wheels how deep they sink there and how much grip they have.

### Game runtime

| Crate | What it does |
|---|---|
| `pulsar_game` | The game runtime |
| `pulsar_world_store` | Where a dedicated server keeps its world |
| `pulsar_pie_abi` | The contract between the editor and the game library that it loads for Play in Editor |
| `pulsar_hot_code` | The replaced functions of a game whose code changed while it runs |
| `pulsar_hot_reload` | The messages the editor and a running game exchange for hot reload |
| `pulsar_game_link` | The connection between the editor and a game it started |
| `live_edit_link` | The messages between `tools/live_edit` and the editor it started |
| `pulsar_platforms` | The contract for build target platforms |

`pulsar_game` contains the tick loop, scripting, native script actors on the component lifecycle (`lifecycle::NativeActor`, `register_native_actor`; `placed_actors` starts the ones a level places), possession (plugins join through `game_hooks::GameSessionRegistration`), cameras and view targets, the network session (`net`), a dedicated server (`server`) and a single world spread over several servers (`zones`; see "One world on several servers" on the [multiplayer page](/docs/engine-dev/multiplayer/multiplayer-game)).

`pulsar_world_store` defines the trait `Store` (keys and values, batches written as a whole, a single writer), with a SQLite implementation and, under the feature `postgres`, a Postgres one. It knows nothing about the engine; the meaning of the values belongs to `pulsar_game::save` (see "A server that keeps its world" on the [save games page](/docs/engine-dev/gameplay/save-games)).

For [hot reload](/docs/engine-dev/building/hot-reload), `pulsar_hot_code` provides `current(function)`, which every engine call into game code goes through. `pulsar_game_link` is a loopback TCP connection with a token in the game's environment and one JSON value per line; hot reload and `engine_backend::services::game_line` (what the editor asks a game) communicate over it. `pulsar_hot_reload` has a `game` feature that contains the game's end and the patch loader. `live_edit_link` carries the messages behind the Reload Code button (see [live edit](/docs/engine-dev/building/live-edit)).

`pulsar_platforms` is implemented by platform plugins through `PlatformSupport`. It covers requirement checks, build settings, entry points, packaging (desktop folders in `folder`), device discovery, shipping and running. It owns the entry package that a game is built from (`entry`, `pmain.rs`), running a game on this machine (`ship_here`), the device model and the editor's device list, the check for Rust targets and bounded runs of external tools. It contains no user interface and no platform's tools, which belong to the platform plugins. See "Target platforms and devices" on the [gameplay page](/docs/engine-dev/gameplay/gameplay).

### Scripting and languages

| Crate | What it does |
|---|---|
| `pulsar_script_module` | The script module format (JSON and binary), `Type`, the verifier and the errors |
| `pulsar_script_vm` | The language-neutral script bytecode and virtual machine |
| `pulsar_script_runtime` | Runs script classes on entities |
| `pulsar_script_object_model` | The handles through which a script reaches objects and components (`ActorRef`, `ComponentRef`), checked at each use |
| `pulsar_script_math` | Math types from the `glam` library (`Vec2`, `Vec3`, `Vec4`, `DVec3`, `Quat`, `Mat4`) as script value types with native functions |
| `pulsar_script_codegen` | Export of scripts to Rust |
| `pulsar_script_conformance` | Checks that interpreted and compiled scripts behave identically (`just conformance`) |
| `pulsar_std` | The Blueprint standard library |
| `pulsar_language` | The registry of scripting languages |
| `pulsar_lsp` | The language-server layer |

`pulsar_script_module` does not include the virtual machine and links no shared library, so build scripts can use it. `pulsar_script_vm` re-exports it and adds the linker, the VM, native functions, shared execution semantics (`exec`), the contract for compiled code (`compiled`), a migration planner (`migrate`) and `module_builder`. The builder (`ModuleBuilder` and `FunctionBuilder`) is what a text language emits code through: it offers typed registers, labels and loops, constants and imports, native calls checked against the registry, variables with stable IDs, events and debug information.

`pulsar_script_runtime` handles the lifecycle, events, transactional hot reload with migration of state, and saved state. `pulsar_script_codegen` generates compiled step functions, together with the `pulsar_game::lifecycle::NativeActor` wrapper, from a script module. The domains in `pulsar_std` are neutral with respect to object kinds: a kind's script API is made of its component methods.

#### `pulsar_language`

This kernel crate has no dependency on GPUI. It holds the `Language` registration that a plugin makes once per language (ID, display name, file extensions, `class_markers`, an optional `ScriptLanguage` compiler and an optional `LanguageServerSpec`) and the `LanguageRegistry`. The registry's `current()` result is cached against `pulsar_plugins::generation()` and offers `for_path`, `class_languages`, `is_class_dir`, `compilers` and `with_servers`. The language, markers and server of a disabled plugin are absent. The rule of one language per class is in `pulsar_class::language`, and a standard settings group for the server is derived from each `Language` that has one. See [script languages](/docs/engine-dev/gameplay/script-languages).

#### `pulsar_lsp`

A *language server* is a separate program that provides code intelligence such as completion and errors. `LanguageServers`, a service in `EditorServices`, routes each file to its `LanguageServer`, of which there is one per server and project root. Each is a generic client with its own service thread; it answers requests from the server, counts references to documents and synchronises them incrementally, and judges readiness by the specification's rule, using no timers.

The routing goes through the `LanguageServerSpec` of the `Language` that owns the file (`pulsar_language::LanguageRegistry`). The layer itself names no server: each server's plugin brings its specification, and rust-analyzer's comes from `pulsar.rust`.

`DiagnosticsStore` holds diagnostics by file and source, and `edit` applies a `WorkspaceEdit` to open buffers and files. Editors attach to the service and never start a server themselves. The service also runs the live compiler checks (`check_source`), which are debounced per file, run as an editor task with one in flight at a time, always using the latest text, under the source name `Compiler`. It performs a specification's managed install when the person asks (`install`), and its `testing` module scripts a fake server over a pipe for tests.

### Accounts, multiplayer and VR

| Crate | What it does |
|---|---|
| `pulsar_auth` | Authentication |
| `friends_engine` | The backend for multiplayer friends |
| `pulsar-multiplayer-core` | The multiplayer protocol and state |
| `pulsar-relay` | The relay server for editing sessions |
| `pulsar_studio_client` | The connection to the studio relay for sessions of several users |
| `pulsar_sessions` | [Session services](/docs/engine-dev/multiplayer/multiplayer-game#session-services): the contract through which a plugin brings a game's players together |
| `pulsar_net` | Networking that the editor's sessions and games share: encryption, TCP, and the UDP transport of a game |
| `pulsar_state_sync` | Replication of what changes in every tick: compact values, differences, interpolation and prediction |
| `pulsar_vr` | The rules of virtual reality: poses, hands, panels, the hand dock, pointers, a game's gamepad and seat |
| `pulsar_vr_overlay` | What VR draws in the scene, and the Helio pass that draws it |
| `pulsar_vr_runtime` | The headset support |

`pulsar_vr` depends only on `glam` unless its `openxr` feature is enabled to read the controllers and head. `pulsar_vr_runtime` creates the GPU device through OpenXR, detects the runtime, and runs the session that draws both eyes and reads the controllers. See the [VR editor page](/docs/engine-dev/editor/vr-editor).

### Checks

`scene_inventory` keeps a ledger showing that all scene data is accounted for (the engine's rows are here, and each plugin's are in its `ledger.toml`) and runs architecture checks with `cargo test -p scene_inventory`. It counts as a host crate.

## Asset export

The file manager offers "Export as <format>..." on an asset whose file type is handled by a registered `asset_export::Exporter`. An exporter turns one asset into the bytes of one self-contained file and lists whatever the format cannot carry. `submit_export` runs it as an editor task and writes the file in a single step. An existing destination file is replaced only if the save dialog asked about it.

The registered exporters convert `.mesh` files to binary glTF (in `pulsar.meshes`) and image files to PNG (in `pulsar.materials`). The glTF exporter learns how a surface asset looks through the materials plugin's `SurfaceReader`, so neither plugin links the other. Exporting skeletal meshes and animations is not yet supported.

## Asset import

A project can hold raw source files next to the native assets built from them. The `asset_import` crate handles this with the following modules.

- **`scan`** finds importable sources that have no record, linked sources whose file has changed, and records whose source is gone. The file manager runs it as a task when a drawer opens, and again, debounced, when an importable file changes. Each source is offered to the user once per session, whether a scan found it or it was dropped in (`OfferedOnce::mark`). Sample files belonging to plugins (`engine_fs::virtual_fs::is_plugin_examples_path`) are not offered.
- **`db`** is the import database, `.pulsar/import_db.json`. It has one record per *linked* source, holding its path relative to the project, its content hash and size, the native asset it produced and the ID of the importer. Sources that the user declined are listed as ignored.
- **`importer`** performs the conversion for each format, chosen by file extension.
- **`options`** describes, as plain data, what a format's importer lets the user set (`ImportField`: group, label, help, kind and default). `ImportField::check` is the only place where a value is checked and brought into its stored form, and both the import window and the MCP tools use it. An importer lists only options that it actually acts on.
- **`presets`** keeps settings for each format in `.pulsar/import_presets.json`: named presets, the settings of the last import, and those that new files receive without asking. `ImportPresets::split_automatic` decides what is imported without asking, which is always a linked import and never overwrites an existing asset.
- **`model_class`** writes the class of a model whose source has lamps ([below](#models-with-lamps)).
- **`service`** runs every conversion as an `editor_task_queue` task. `submit` takes an `ImportRequest` and tells its caller how each source ended (`ImportOutcome`: the files written, a failure, or cancellation).

A rename or a move in the Files drawer is written into the records too (`asset_import::follow_moves`): the source, its assets and its other outputs, and the ignored sources. The next import of a source therefore finds it under its new name and updates its assets where they are now. For a source that became one asset file, that is the recorded asset, unless the file is gone or another record names it; the asset then gets its usual name. A file that is renamed or moved outside the editor is not followed.

There are two import modes. With `ImportMode::Link`, the source stays in place and receives a record, so that later edits are detected and the source is imported again with the same options. With `ImportMode::ConvertInPlace`, the native asset replaces the source, which is moved to `.pulsar/trash/<timestamp>/`, and no record is kept.

An option whose meaning depends on an earlier import is fixed by `Importer::settle_options` before the import runs, so the record holds what was used. The mesh importer's `file_units` (apply the unit an FBX or USD file states) turns `auto` into `file` for a new import and into what the earlier import did otherwise, where a record without the option counts as `ignore`.

Linked imports store their importer options on the corresponding record in `.pulsar/import_db.json`. Existing linked records take over their options from the older `.pulsar/import_options.json` when loaded. Older entries for assets converted in place remain available as a fallback, because those assets have no link record.

### The import window

The window is `ui_file_manager::configurator`. There is one per project for all formats, with a checkbox for each file, the settings for each format and then the results. It opens when files are dropped in or picked, or from the Assets menu. Opening a project only shows a message: files found by a scan are announced (`utils::import_scan::announce_new_files`), and the message's button opens the window.

The current limits are that presets are not shared in an editing session, the MCP tools know nothing about presets, and a mesh's Up axis, Import animations and Max texture size are not offered because they have no effect yet (issue #2662).

### Default materials on meshes

A native `.mesh` has one `MeshMaterialSlot` for each material slot (`helio_component::mesh_cache`). The slot's `material_asset` is its default material, chosen in the mesh viewer with `mesh_cache::set_default_materials`. A reimport keeps it, matching slots first by the source material index and then by name. A slot on a placed `StaticMeshComponent` inherits the default unless it assigns its own material (`StaticMeshMaterialSlot::effective_material_asset`). The component resolves this before anything reaches Helio, so Helio's passes only ever see the effective material, never whether it was a default or an assignment.

### Models with lamps

A `.mesh` cannot hold a lamp. When an import companion makes components of the source's lamps, the import therefore also writes a **class** beside the mesh, `<model>.class`, whose prefab holds the components that show the model and one component for each lamp. Placing the class places them all. A source without lamps gives no class.

You can edit the class like any other, so importing the source again must not undo your work. The class keeps what the last import gave it in the `imported` section of its `class.json`. `asset_import::model_class` compares that with the prefab to find your changes, and then applies these rules:

| Since the last import | The next import |
|---|---|
| The source changed a value that you did not | Takes the source's value |
| You changed a value, moved a lamp or turned it | Keeps your value |
| You removed a lamp | Leaves it out |
| The source has another lamp | Adds it |
| The source lost a lamp | Removes it, unless you changed it |

A lamp is recognised by the names of the nodes above it and its own. It keeps its component slot, so what a placed instance overrides stays with the right lamp. The class is found again by its ID when you move or rename it, and placed instances are rebuilt when it changes.

The class has these limits:

- Renaming a lamp's node in the source makes it another lamp.
- An FBX file states no physical unit. The reader divides its intensity by 100 and the lights plugin takes the result as candela, so you may have to adjust the strength.
- A source that contains lamps and no mesh fails to import, as it did before.
- The class of a source that is kept as a list of mesh instances holds the lamps alone, because no level can place that list.
- A source that was linked before the lights plugin offered this gets its lamps when you import it again from the import window. A re-import runs only the companions in its record.
- Moving a single lamp within one placed instance is not saved with the level. Move it in the class instead.

### Rigged models

A model with skinned mesh nodes is imported as one linked set of assets for each skin (`asset_import::rig`): a `.skeleton`, a `.skmesh` skinned to it, and one `.animseq` per animation. Each asset has a fresh ID and refers to the others by ID, never by path. The formats, IDs, math and CPU skinning are in the `skeletal_assets` crate, which lives inside the `skm_editor` plugin repository, so the plugin edits the same files.

`ImportRecord::asset` is the first `.skmesh`, and the optional `outputs` list records every file (path, kind, ID, source skin index and, for sequences, the source animation name). A reimport reads these back, so each file keeps its ID. An output that was moved or renamed is found by its ID and rewritten where it now is, a deleted one is recreated with the same ID, and material slots and preview meshes chosen since are kept. A static source is imported exactly as it was before rigs were supported.

A static source with several meshes becomes one `.mesh` for each, and `outputs` records every one of them, the first too, with the mesh's name in the source. A reimport writes a mesh of the same name to the path its record holds, and meshes that share a name are paired in the source's order. A new mesh is named `<source>_<mesh>.mesh`. A file that another source's record names is not written.

`helio_asset_compat::extract_rigs` reads the skeletons, weights and animations from the loaded scene (`ConvertedScene::rigs`). Meshes shared by nodes that use the same skin reuse their geometry, while different skins keep separate joint palettes and inverse bind matrices. Node instances without a skin still produce static `.mesh` outputs. The glTF decoder combines duplicate joints, keeps the strongest four influences across all `JOINTS_n` and `WEIGHTS_n` pairs, and normalizes them again. A warning for each source mesh counts the vertices that lost positive influences.

### Animation assets

The rest of the animation family (`.blendspace`, `.montage`, `.animgraph`, `.animretarget`, `.ikrig`, `.ikretarget`, `.posedb`) is defined in the same `skeletal_assets` crate, with typed `pulsar_reflection::AssetRef` markers. `engine_fs::ProjectFileIndex` records the references between them (`asset_deps`) to answer "Used By" queries. The runtime in `skeletal_assets::runtime` (graphs, Montages, the notify playback tracker and root motion) runs without any user interface. `helio_component::SkeletalMeshComponent` owns the state for each entity, delivers notifies and Montage events, applies root motion and recompiles graphs when a file they depend on changes. See [animation](/docs/engine-dev/gameplay/animation).

The animation editors are in `skm_editor/editor`: `src/studio/` holds the frame, transport, GPU canvas and 3D stage that they all share, `src/editors/` has one thin view per kind of asset, and `src/anim_editors/` holds the headless `*_model.rs` files that the views edit through. Shared pieces elsewhere are `ui_common::asset_ref_editor` (typed pickers for Skeletal Mesh and Animation Graph, registered through the reflected property editor registry), `pulsar_reflection::asset_refs` (JSON codecs for optional references), `graphy::authored` (the conversion between authored data and the canvas, used by the Blueprint and Animation Graph editors) and the properties of `SkeletalMeshComponent`.

Named bone masks are stored on the Skeleton asset (`skeletal_assets::bone_mask::NamedBoneMask`, with migration in `skeletal_assets::mask_library`). State machine events, whole-skeleton physics blending and root-motion authority are features of `helio_component` and `SkeletalMeshComponent`. The Helio branch for this work is `animation-phase4-clean`, which contains the animation commits and the user's `helio-graph-asset` zip-tie commit on top of Helio's `main`, with no water changes.

## The editor crates

The crates in `crates/editor/` (formerly `ui-crates/`) each provide one panel or subsystem of the GPUI-based editor.

### The shell and shared pieces

| Crate | What it provides |
|---|---|
| `ui_core` | The editor shell: tabs, plugin wiring, the status bar (with tool buttons from `ui_common::editor_tools`) and saving of the [layout](/docs/engine-dev/editor/layout) (`app/layout/`, `app/chrome.rs`) |
| `ui_common` | Shared widgets, translation, styling, the generic asset picker, the typed asset-reference editor and the registration points for editor tools (`editor_tools`) |
| `ui_asset_editor` | What the editors of asset files in plugins share, so that none of them keeps a copy: the dock layout of the panels (`panel`), the document of one asset file with its undo history and saving (`document`), its toolbar controls, status tag and banners (`toolbar`), and the row of an Issues panel (`issue`). A plugin implements `document::Kind` on a type of its own to say what differs. It knows no kind of asset. A document with nothing unsaved reads its file again when it changes on disk. One with unsaved changes asks, as soon as it sees the change, whether to keep the editor's version or take the file's, and a save over a file that no longer holds what was read or written writes nothing until that is answered. A file that cannot be read is read-only until the person starts over, and one of a newer format stays read-only. |
| `ui_types_common` | Data-only types shared between editor and runtime (asset kinds, window requests, drag payloads), with no dependency on GPUI |
| `ui_shell` | What every Pulsar window uses, shared with the Hub: opening a window, the account menu and the theme picker |
| `ui_auth` | Signing in |
| `ui_loading_screen` | The splash screen and loading progress |

### Panels and windows

| Crate | What it provides |
|---|---|
| `ui_level_editor` | The level and scene editor |
| `ui_helio_viewport` | Shared Helio frame pacing and repainting driven by publishing |
| `ui_file_manager` | The file tree and project browser |
| `ui_problems` | The [Problems panel](/docs/engine-dev/foundations/problems) |
| `ui_settings` | The Project Settings and Editor Settings windows (see [settings](/docs/engine-dev/foundations/settings)) |
| `ui_plugin_manager` | The plugin browser |
| `ui_build` | Build configurations, the Build button and the Build Dashboard |
| `ui_keybindings` | The keyboard shortcuts window (see [keybindings](/docs/engine-dev/editor/keybindings)) |
| `ui_scene_inspector` | The SceneDB Inspector: what is in a live scene |
| `ui_session_sync` | The review of file differences when somebody joins an editing session |
| `ui_mcp` | The editor's side of the [MCP server](/docs/engine-dev/building/mcp) |
| `ui_vram_map` | The map of video memory (see [video memory](/docs/engine-dev/memory/vram)) |
| `ui_documentation` | The documentation viewer inside the editor |
| `ui_type_debugger` | The inspector for runtime types |
| `ui_vr` | VR in the editors: any panel as a VR panel, the desktop preview, the editor side of the headset and the toolbar controls |
| `ui_about` | The About and credits dialog |

### Tools

| Crate | What it provides |
|---|---|
| `ui_git_manager` | Git integration: a status bar button, sync state in the title bar, Git Settings and syncing of hooks on load |
| `ui_live_edit` | The Reload Code button for `just live` |
| `ui_flamegraph` | The [profiler](/docs/engine-dev/editor/profiler): recorder, session screen and MCP tools |
| `ui_nebula` | The [Nebula window](/docs/engine-dev/foundations/nebula#the-nebula-window): the recorder of the editor's builds and the view of their recordings |
| `ui_log_viewer` | Mission Control, the editor's log and memory tracking, the Tasks window (`components/task_panel.rs`) and `LogDrawer::for_task` |
| `ui_fab_search` | The Sketchfab viewer for discovery and the account's library |

### Collaboration and hot reload

| Crate | What it provides |
|---|---|
| `ui_friends` | The friends list |
| `ui_multiplayer` | The Multiplayer window, which hosts and joins the project session directly or through a relay |
| `ui_multiuser_status` | Indicators of who is present |
| `project_session` | The project-wide editing session: transport, people, levels, the file replica and MCP tools ([project editing sessions](/docs/engine-dev/multiplayer/project-sessions)) |
| `engine_collaboration` | Shared editing of a level, with the scene as a `collab` document (`SceneAdapter`, operations, tags, diff). The bridge to the live world is `ui_level_editor::core::collab` ([Live shared editing](/docs/engine-dev/multiplayer/shared-editing)) |
| `hot_patch` | The editor's side of hot reloading a running game, without user interface |
| `source_changes` | Compares two versions of Rust source and says whether a running program can take the edit |

`hot_patch` decides between patching and starting anew (`changes`, using `source_changes`), builds a patch (`Program`) and follows a game (`Session`). `source_changes` serves both `hot_patch` and `tools/live_edit` and depends on nothing in the engine.

### Asset thumbnails

`ui_common::thumbnails` renders and caches the thumbnails shown in the file browser, with one renderer for each file extension. `ui_common::asset_thumbnails::register_thumbnail_renderers` installs the renderer of every enabled plugin. `ui_common` cannot depend on the crates that know the formats, so a plugin contributes its renderer from its root crate, in `build`, where `p` is the `PluginBuilder`:

```rust
p.add(ui_common::asset_thumbnails::ThumbnailRendererRegistration {
    origin: p.origin(),
    extension: "mesh", // lower-case, no dot
    render: render_thumbnail, // fn(&Path) -> Option<image::RgbaImage>
});
```

A disabled plugin's renderers are left out. The reference implementation is the meshes plugin, which registers `render_mesh_thumbnail` for `.mesh` files in `plugins/vendor/meshes/src/editor.rs`.

## Subsystem, agent and vendored crates

### subsystems

These are kernel crates for scene management. There is no subsystem registry any more (`engine_subsystems` has been removed), and whatever an object kind simulates, such as physics, input or animation, belongs to its plugin. The one crate here is `pulsar_scene`, the scene graph, which handles transforms, prefab instantiation and the object hierarchy.

### The agent chat

`agent_chat_core` (the contract for AI providers: `ProviderCrate`, `ChatProvider`, `AgentProviderRegistration`) and `agent_chat_tools` (tool execution) belong to the editor's kernel. The chat panel is built in and names no provider.

The providers come from the `pulsar.ai` plugin (`plugins/vendor/ai`), which has one crate for each provider under `providers/`, all registered by the root `ai_plugin`. An editor without this plugin, because its library was not built or it is disabled, offers no providers. The providers are anthropic, demo_random, docker_model_runner, gemini, github_copilot, openai and opencode. `providers/openai_wire` (`agent_openai_wire`) is not a provider: it holds the OpenAI message format, the event stream and the HTTP client, which the providers that speak that format share.

### The user interface framework

The `ui/` directory contains two git submodules (other repositories embedded in this one) that are referenced as path dependencies.

| Submodule | Provides | Purpose |
|---|---|---|
| `wgpui/` | The `gpui-ce` crate | The GPU-accelerated user interface framework (a fork of Zed's) |
| `wgpui-component/` | The `ui` and `ui-macros` crates | Richer interface components built on GPUI |

Changes to these submodules are committed in their own repositories and pinned here (see [Submodule pins](#submodule-pins)). Because Cargo does not allow nested workspaces, they are not members of this workspace.

### Third-party dependencies

| Submodule | Path dependency? | Notes |
|---|---|---|
| `graphy/` | Yes | The graph library, in its own Cargo workspace (excluded from the root one) |
| `pulsar-config/` | Yes | Configuration management |
| `toolbelt/` | No | A tool registry and macros, with its own workspace |
| `psgc/` | No | The Shader Graph Compiler, with its own workspace |

`graphy` consists of several headless crates that are used as path dependencies. `graphy` itself holds the graph's intermediate representation, the `authored` bridge to the `graphy-blueprint` schema, stable IDs, invariants, the type resolver, edit commands, diagnostics, and analysis and code generation. `graphy-blueprint` holds the schema of authored Blueprint assets, codecs, readers for older formats, and libraries and prefabs. `graphy-reflection` is the only one that knows about Pulsar; it provides a `TypeResolver` and node metadata over `pulsar_reflection`. For drawing graphs there are also `graphy-render` (a headless model of the canvas), `graphy-render-wgpu` (a shared GPU renderer) and `graphy-gpui` (the interaction engine, `GraphProfile` and the GPUI canvas behind the `gpui` feature, in its own workspace). See the [graph canvas page](/docs/engine-dev/editor/graph-canvas).

## Plugins

Every plugin that ships with the engine lives in `plugins/vendor/<dir>/` and describes itself in a `pulsar-plugin.toml` file (its ID, what it requires and its root crate). The **root crate**, the package at the plugin's directory, is the one place where the plugin registers what it contributes; its editor registrations are behind its `editor` feature. The installed set (`plugins/installed`, generated from these descriptor files) links the root crates, and a project enables or disables each plugin in its `Pulsar.toml`. The [plugin system page](/docs/engine-dev/foundations/plugin-system) explains all of this.

Each *object kind* (a sort of thing that can exist in a scene, such as a light or a mesh) is a plugin that owns:

- its SceneDB components and methods;
- its contracts (`api`);
- the Helio feature that renders it (`feature`);
- its editor crate (`editor`, named `<kind>_editor`);
- its root crate (`<kind>_plugin`);
- its demos (`examples`);
- the rows of the scene-data closure ledger for what it ships (`ledger.toml`, checked by `scene_inventory`).

Helio knows nothing about any kind (see Helio's `docs/architecture/plugin-migration.md`).

### The example plugin

`plugins/examples/tint` is the plugin to copy when you start your own. It is in this repository, the workspace builds it, and the test host links it, but it is not in the installed set, so no editor or game has it. A test also gives a copy of it to a project as the project's own plugin.

`plugins/examples/example_scene` is the scene setup that plugins' standalone Helio examples share: a SceneDB world with its GPU mirror, a renderer for a preset, meshes, materials, objects, lights and an offscreen capture. A plugin's `examples/common.rs` adds the columns, features and preset of its own kinds. The fog examples use it; the other plugins' examples still have their own copies.

### Repositories and the workspace

Every plugin except two editor tools is its own repository, embedded as a git submodule at the same path. The plugins' crates are still members of this workspace, using `workspace = true` dependencies. The root `Cargo.toml` names each one by path and never by a glob pattern, so they can only be built inside a Pulsar-Native checkout. The crates of [Nebula](/docs/engine-dev/foundations/nebula), in `crates/external/nebula`, are members as well, so that its bakers build with the engine's `wgpu`. Clone with `--recursive`, or run `just submodule-init`, because Cargo cannot load the workspace without the submodules.

### Rendering and world plugins

| Path | Plugin | What it provides |
|---|---|---|
| [`materials`](https://github.com/Far-Beyond-Pulsar/Plugin_Materials) | `pulsar.materials` | Material assets and instances, the material table, templates, the graph compiler and graph editor |
| [`meshes`](https://github.com/Far-Beyond-Pulsar/Plugin_Meshes) | `pulsar.meshes` | Static, skeletal and virtual-geometry meshes, their drawers, culling, baked visibility, import and levels of detail |
| [`lights`](https://github.com/Far-Beyond-Pulsar/Plugin_Lights) | `pulsar.lights` | Lights and reflection captures, the light list, shadows, lighting models and baked lightmaps and probes ([Shadows](/docs/engine-dev/rendering/shadows), [Baked lighting](/docs/engine-dev/rendering/baked-lighting)) |
| [`sky`](https://github.com/Far-Beyond-Pulsar/Plugin_Sky) | `pulsar.sky` | The atmosphere, clouds and the sky's lighting inputs (see [sky](/docs/engine-dev/rendering/sky)) |
| [`gi`](https://github.com/Far-Beyond-Pulsar/Plugin_GI) | `pulsar.gi` | Global illumination: the probe clipmap and the frame's radiance cache (publishing Helio's `rays::radiance_cache`), traced through the frame's ray streams ([Bounced light](/docs/engine-dev/rendering/bounced-light)) |
| [`fog`](https://github.com/Far-Beyond-Pulsar/Plugin_Fog) | `pulsar.fog` | Global and local fog, volumetric fog, and the smoke and flames that other plugins simulate (`helio-fog-api`) |
| [`water`](https://github.com/Far-Beyond-Pulsar/Plugin_Water) | `pulsar.water` | Water volumes, their simulation and caustics |
| [`fluids`](https://github.com/Far-Beyond-Pulsar/Plugin_Fluids) | `pulsar.fluids` | Water, lava, smoke and fire in one fluid world with exact amounts, its components and the `.fluid` editor (`fluids_editor`) (see [fluids](/docs/engine-dev/gameplay/fluids)) |
| [`post`](https://github.com/Far-Beyond-Pulsar/Plugin_Post) | `pulsar.post` | Post-processing volumes and camera baselines |
| [`lens`](https://github.com/Far-Beyond-Pulsar/Plugin_Lens) | `pulsar.lens` | The camera lens and lens flare (see [lens](/docs/engine-dev/rendering/lens)) |
| [`foliage`](https://github.com/Far-Beyond-Pulsar/Plugin_Foliage) | `pulsar.foliage` | Foliage and the level's wind |
| [`loose_ground`](https://github.com/Far-Beyond-Pulsar/Plugin_LooseGround) | `pulsar.loose_ground` | Snow, mud and sand that keep footprints and tracks ([Loose ground](/docs/engine-dev/gameplay/loose-ground)) |
| [`voxel`](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel) | `pulsar.voxel` | Destructible voxel worlds ([Voxel terrain](/docs/engine-dev/geometry/voxel-terrain), and its `docs/voxel-system.md`) |
| [`decals`](https://github.com/Far-Beyond-Pulsar/Plugin_Decals) | `pulsar.decals` | Projected decals |
| [`particles`](https://github.com/Far-Beyond-Pulsar/Plugin_Particles) | `pulsar.particles` | GPU particles (Corona): effect files (`.particles`), their editor and the emitter component |
| [`portals`](https://github.com/Far-Beyond-Pulsar/Plugin_Portals) | `pulsar.portals` | Portals, their pairing, projection and drawing |
| [`cables`](https://github.com/Far-Beyond-Pulsar/Plugin_Cables) | `pulsar.cables` | Cables and their connectors |
| [`neural_fluids`](https://github.com/Far-Beyond-Pulsar/Plugin_NeuralFluids) | `pulsar.neural_fluids` | Volumes of smoke and other fluids that are solved on the GPU |
| [`splines`](https://github.com/Far-Beyond-Pulsar/Plugin_Splines) | `pulsar.splines` | Authored curves, objects that follow them and their editor lines |
| [`sequencer`](https://github.com/Far-Beyond-Pulsar/Plugin_Sequencer) | `pulsar.sequencer` | Timelines that animate component properties, call component methods and cut between cameras, with their editor |
| `geometry` (no repository of its own yet) | `pulsar.geometry` | Level geometry: rooms, walls, stairs and openings built in the level editor |
| [`view_icons`](https://github.com/Far-Beyond-Pulsar/Plugin_ViewIcons) | `pulsar.view_icons` | The editor viewport's icons, drawn for any plugin that registers an image |
| [`default_pipelines`](https://github.com/Far-Beyond-Pulsar/Plugin_DefaultPipelines) | `pulsar.default_pipelines` | The render pipelines the engine ships, as `.rendergraph` assets in its folder, made for the enabled plugins |

The fluids simulation (`fluids_sim`) uses no engine types and works on whatever `pulsar_solids` says is solid.

### Gameplay and simulation plugins

| Path | Plugin | What it provides |
|---|---|---|
| [`physics_plugin`](https://github.com/Far-Beyond-Pulsar/Plugin_Physics) | `pulsar.physics` | Physics components and the Rapier simulation |
| [`physics2d`](https://github.com/Far-Beyond-Pulsar/Plugin_Physics2D) | `pulsar.physics2d` | 2D rigid body and collider components and their Rapier 2D simulation, with no render pass (see [2D](/docs/engine-dev/gameplay/2d)) |
| [`vehicles`](https://github.com/Far-Beyond-Pulsar/Plugin_Vehicles) | `pulsar.vehicles` | Vehicles built on the physics plugin's extension points, with wheel, engine and hull assets and editors |
| [`character`](https://github.com/Far-Beyond-Pulsar/Plugin_Character) | `pulsar.character` | A character as one component over a skeletal mesh, animator, character controller and the player's input |
| [`gameplay`](https://github.com/Far-Beyond-Pulsar/Plugin_Gameplay) | `pulsar.gameplay` | The four gameplay roles as scene defaults and a default player character |
| [`npcs`](https://github.com/Far-Beyond-Pulsar/Plugin_NPCs) | `pulsar.npcs` | Navigation meshes and paths, behavior trees, tasks and senses |
| [`skm_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_SKM) | Animation | Skeletal assets, the animator (`animation_component`) and its editors |
| [`input_plugin`](https://github.com/Far-Beyond-Pulsar/Plugin_Input) | Input | Input actions and mappings, their editors and runtime |
| [`mocap`](https://github.com/Far-Beyond-Pulsar/Plugin_Mocap) | `pulsar.mocap` | [Motion capture](/docs/engine-dev/gameplay/mocap): camera and sensor sources, body tracking, multi-camera calibration, the fused scene and the `.mocap` take editor |
| [`sprites`](https://github.com/Far-Beyond-Pulsar/Plugin_Sprites) | `pulsar.sprites` | 2D sprites drawn over the scene |
| [`light2d`](https://github.com/Far-Beyond-Pulsar/Plugin_Light2D) | `pulsar.light2d` | 2D light and occluder components, their rows, and the radiance cascades pass (`feature/radiance-cascades-2d`, which moved there from the sprites plugin) |
| `join_codes` (in this repository, not yet a submodule) | `pulsar.join_codes` | A session service that lets players [join a game by a code](/docs/engine-dev/multiplayer/multiplayer-game#joining-by-a-code), and the relay server for it |
| `sprite_editor` (in this repository, not yet a submodule) | `pulsar.sprite_editor` | The `.sprite` file type, the pixel and sprite editor and `SpriteAnimatorComponent` (see [sprite editor](/docs/engine-dev/gameplay/sprite-editor)) |

The physics plugin also contains the components of the first component model (`legacy`), the interface others use (`api`, `physics_api`: the simulated scene, collider shapes, and driving of bodies and character controllers) and the `.physasset` schema. In the sprites plugin, `api` (`sprites_api`) defines the picture a sprite shows, for plugins that play one. In the character plugin, `api` (`character_api`) is how other code makes a character walk, and the component includes its movement system.

The gameplay plugin mounts a read-only default player character class (`PlayerCharacter.class`, selectable in World Settings) with the `IA_` and `IMC_` input assets that its Blueprint handles. It requires the input and character class contracts.

### The audio plugin

[`audio`](https://github.com/Far-Beyond-Pulsar/Plugin_Audio) (`pulsar.audio`) provides:

- sound source components and the nodes that play sounds, with an optional Doppler effect (the `doppler` project setting, `0` by default);
- the mixer (from Quasar's `quasar-audio`) with the project's buses, saved mixes and ducking (`.mixer` files), and the Audio Mixer window;
- sound graphs (`.sound` files), which say what recordings a sound is made of according to chance, surface, speed or any value in the game, and their editor;
- music that follows the game (`.music` files), with sections and layers that change on the beat, and its editor;
- sound around walls and the reverberation of places (Quasar's `quasar-space`);
- the way noises spread for characters that listen (`api`, `audio_api`);
- the sound tab and speaker icons.

### Editor tool plugins

| Path | Plugin | What it provides |
|---|---|---|
| [`ui_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_UI) | UI | Widget assets and the visual (what-you-see-is-what-you-get) widget editor |
| [`blueprint_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_Blueprints) | Blueprints | Blueprint visual scripting and its `compiler/` crate |
| [`code_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_CodeEditor) | Code editor | The script and code editor |
| [`table_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_DBTable) | Table editor | A database table editor |
| [`matter_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_Matter) | Matter | Texture painting in the Pulsar Image Format (`.pif`) |
| [`asset_viewer`](https://github.com/Far-Beyond-Pulsar/Plugin_AssetViewer) | Asset viewer | Viewers for model files, meshes and images |
| [`render_bps`](https://github.com/Far-Beyond-Pulsar/Plugin_RenderGraph) | Render graph editor | The [render graph](/docs/engine-dev/rendering/render-graph) editor (`.rendergraph`) on the Graphy canvas, with no Blueprint code |
| [`terminal`](https://github.com/Far-Beyond-Pulsar/Plugin_Terminal) | Terminal | A terminal in the editor |
| [`trait_editor`](https://github.com/Far-Beyond-Pulsar/Plugin_TraitEditor) | `pulsar.trait_editor` | The editor for trait definitions (`.trait.json`) |
| `plant_species_plugin` (`plugins/vendor/plant_species`, repository `Plugin_PlantSpecies`) | `pulsar.plant_species` | Editor only: the species panel over the plant generator, saving Clade plant sources ([Clade: close-range plants built from repeated parts](/docs/engine-dev/geometry/clade), M1.C) |

The code editor hosts Mockaco (`WgpuiEditorView`), and `text_editor/lsp.rs` answers Mockaco's requests through the language server of the open file (`LanguageServers::server_for`).

### Language plugins

**TypeScript** ([`typescript`](https://github.com/Far-Beyond-Pulsar/Plugin_TypeScript), `pulsar.typescript`) makes TypeScript a scripting language, in which `class.ts` compiles to script modules, and supplies its language server. It registers one `Language` consisting of:

- The compiler and the specification of `typescript-language-server`. The server is located by setting, the project's `node_modules`, `PATH`, and then the approved managed install (`locate.rs`), and is launched through Node's entry point rather than the `.cmd` shim.
- Installation with pinned versions and digests (`install.rs`), offered in the footer and never performed silently.
- Server setup (`server.rs`): the project roots, `tsconfig` and `Pulsar/types/pulsar.d.ts` are written before the server starts, and it is considered ready at `Initializing JS/TS language features`.
- The live compiler check (`ScriptLanguage::check_source`, source name `Pulsar`) and the plugin setting `compiler_diagnostics`.

The package `typescript/compiler` is `pulsar_script_ts`, which compiles a subset of TypeScript to script modules. It uses the oxc parser, checks types against the native function registry and lowers code through `pulsar_script_vm::module_builder`. It is tested byte for byte against reference output, generates `.d.ts` files and handles field identity. It was moved there from `crates/core`.

**Rust** ([`rust`](https://github.com/Far-Beyond-Pulsar/Plugin_Rust), `pulsar.rust`, root crate `rust_plugin`) is enabled by default and is editor only. It provides the Rust `Language` (`.rs`, `Cargo.toml`, `rust-project.json`) and rust-analyzer's `LanguageServerSpec`: discovery and installation, initialization options, readiness from `serverStatus`, progress wording, quick fixes and the commands Go to Parent Module, Open Cargo.toml, Expand Macro and Reload Workspace. Its server settings were moved here from `engine.pulsar_lsp` (`SettingsMove`). Rust is not a script language here, so it has no compiler and no class markers. The servers start with `RUSTUP_AUTO_INSTALL=0`, so opening a project never makes rustup download a toolchain. A pinned toolchain that is missing makes the server or its cargo report an error, and Build offers to install it.

### Platform and publishing plugins

All of these are marked `editor_only`.

| Path | Plugin | What it provides |
|---|---|---|
| [`platform_windows`](https://github.com/Far-Beyond-Pulsar/Plugin_Windows) | `pulsar.platform_windows` | Checks for the Visual Studio C++ tools, Windows SDK and MinGW; a package carrying the C++ runtime; the `project.windows` console and signing settings |
| [`platform_linux`](https://github.com/Far-Beyond-Pulsar/Plugin_Linux) | `pulsar.platform_linux` | Compiler and linker checks and the link flags a game needs |
| [`platform_macos`](https://github.com/Far-Beyond-Pulsar/Plugin_MacOS) | `pulsar.platform_macos` | macOS as a target, with the `project.macos` signing and notarisation settings. Its `api` crate (`platform_macos_api`) has the Mac and Xcode checks and makes and signs `.app` bundles |
| [`platform_ios`](https://github.com/Far-Beyond-Pulsar/Plugin_IOS) | `pulsar.platform_ios` | iPhones, iPads and simulators, packaging and installing an `.app`, and the `project.ios` signing settings, built on `platform_macos_api` |
| [`platform_android`](https://github.com/Far-Beyond-Pulsar/Plugin_Android) | `pulsar.platform_android` | Android as a target. Its `api` crate (`platform_android_api`) has the SDK, NDK, JDK and `cargo-apk` checks, NDK build settings, the `android_main` entry point, APK packaging, the `project.android` settings, and `adb` devices and installation |
| [`platform_quest`](https://github.com/Far-Beyond-Pulsar/Plugin_Quest) | `pulsar.platform_quest` | Meta Quest headsets, built on `platform_android_api` |
| [`platform_web`](https://github.com/Far-Beyond-Pulsar/Plugin_Web) | `pulsar.platform_web` | The web (WebAssembly) target; it reports that web games cannot be built yet |
| [`publisher_steam`](https://github.com/Far-Beyond-Pulsar/Plugin_Steam) | `pulsar.publisher_steam` | Steam in a running game (the `steam::` functions for achievements, stats and the overlay, and saves in Steam Cloud) through Valve's library, which is loaded at run time and never in a repository. In the editor it publishes packaged builds through SteamCMD. The settings are in Project Settings > Plugins > Steam |

### The installed set and continuous integration

`plugins/installed`, the generated installed set, is part of this repository. Its tests are the editor's and the game's tests run with every plugin. The editor-tool plugins (the asset viewer, the render graph, trait and Blueprint editors, the code, matter and table editors, and TypeScript) remain plugins of their own. The optional editor tools under `crates/` (git, flamegraph, Nebula, Mission Control, the Sketchfab viewer and the chat's providers) are tools that the editor binary links, as described under [The layers](#the-layers).

A change to a plugin is committed in its own repository and then pinned here, like any submodule. The plugin repository's CI (continuous integration) checks it inside a Pulsar-Native checkout, running rustfmt, clippy and nextest's `ci` profile. Pulsar's CI does not check the formatting of submodules (`scripts/fmt-check.sh`) but still lints and tests them as workspace members. The rules for object kinds come from Helio's `helio-architecture` skill (`AGENTS.md`). The one-owner check (`crates/core/one_owner`), the installed set, `absent_plugins` and the `scene_inventory` ledger all read the checked-out plugins at these paths.

## Submodule pins

A *pin* is the exact commit of a submodule that this repository records. Every submodule (Helio, the `third-party/` and `ui/` repositories, Pulsar-Reflection and the plugins) must pin a commit that is on its upstream default branch. The CI job "submodule pins are on upstream main" (`just check-submodule-pins`) fails otherwise.

A change that spans a dependency and Pulsar-Native is merged in this order:

1. Merge the dependency's pull request into the dependency's default branch.
2. Update the pin of the submodule here to that commit on the default branch.
3. Merge the Pulsar-Native pull request.

Pinning a dependency's feature branch is acceptable while a pull request is in review, but not on `main`. Pins that are still waiting for an upstream pull request are listed, with that pull request, in `.github/submodule-pin-exceptions.txt`. The check marks a line as stale once its pin has landed upstream, and the line should then be deleted.

On the release branches `staging` and `prod`, a pin may also be on a branch `release/<version>` of the submodule, which holds a fix for that version only (see "Release branches" in [Continuous integration](/docs/engine-dev/building/ci)).

## Mesh bounds

The native mesh format, PMSH, from version 5 onwards stores a validated axis-aligned bounding box (AABB) in local space, computed from the final converted vertex data. The geometry content ID still hashes only the vertex and index bytes. Version 6 lays out vertices and indices as the GPU reads them, so the file is memory-mapped instead of copied (see rule 7 on the [memory page](/docs/engine-dev/memory/memory)). Versions 1 to 5 remain readable, and versions 1 to 4 derive the same bounding box while decoding. The component's GPU culling sphere is derived from the box. The level editor picks objects in the viewport using resident CPU geometry and a bounding volume hierarchy keyed by content ID, which is exact to the triangle; the bounds serve only as a first coarse test.

---
title: "Engine lifecycle"
description: "This page explains how the editor starts up and how engine-wide state is shared once it is running."
order: 3
lastUpdated: "2026-12-29"
---

This page follows the editor from the moment the program is launched until its user interface is on screen. It also introduces `EngineContext`, the object through which the rest of the engine reaches shared state. You will want this information when you add something that has to be set up at startup, or when you need to find out where a piece of global state lives.

The engine starts in `crates/core/engine/src/main.rs`, which holds the startup graph and the event loop. The setup of the GPUI application (GPUI is the user interface framework the editor is built on) lives in `startup.rs`. Instead of running a fixed, linear sequence of calls, startup is driven by an explicit dependency graph called `InitGraph`.

For example, you want to load a list of recent projects at startup. It needs the settings folder, so it must run after the folder exists. It does not matter whether it runs before or after Discord is connected. If startup were a list of calls, you would look for a line that is late enough and hope that nobody moves it. Here you say what you need instead:

```rust
init_task!(graph, RECENT, "Recent projects", [APPDATA], steps::recent::run);
```

The graph puts the task somewhere after `APPDATA`. If somebody later removes `APPDATA`, startup stops with a message that names your task, and not with a strange error in your code.

## InitGraph

An `InitGraph` is a directed acyclic graph of `InitTask` nodes. Each task has an ID, a human-readable name, a list of the task IDs it depends on, and an executor closure that does the work. Before anything runs, the graph is sorted topologically using Kahn's algorithm, so that every task comes after its dependencies. It is also checked for cycles, missing dependencies and duplicate tasks. Of the tasks that are ready at the same time, the first by ID runs first, so every launch runs them in one order, and a dependency that nobody declared cannot work on one start and fail on the next.

```rust
// From engine/src/init/graph.rs
pub struct InitTask {
    pub id: TaskId,
    pub name: &'static str,
    pub dependencies: Vec<TaskId>,
    pub executor: Box<dyn FnOnce(&mut InitContext)>,
}
```

Tasks are registered with the `init_task!` macro:

```rust
init_task!(graph, LOGGING, "Logging", [], steps::logging::run);
init_task!(graph, BACKEND, "Engine Backend", [RUNTIME], steps::backend::run);
```

### Why a graph

The graph exists because some startup tasks are expensive and could run in parallel. For example, the `BACKEND` task depends only on `RUNTIME`, while the `SETTINGS` task depends only on `APPDATA`, so the two chains are independent. At present the tasks still run one after another, because the graph uses `FnOnce` closures. The infrastructure nevertheless supports dispatching independent dependency chains in parallel.

## Startup sequence

The outline below shows the whole startup from `main()` to the running application.

```mermaid
flowchart TB
  main["main()"]
  boot["dev_bootstrap::run_if_requested()<br/>developer bootstrap commands exit here"]
  subgraph prep["prepare_process()"]
    direction TB
    p1["Rustls crypto provider"] --> p2["dialog helper placement"] --> p3["DXC requirement (Windows ARM64)"]
  end
  thread["Register the main thread; route wgpui frame scopes to the flamegraph<br/>(profiling itself stays off until the Flamegraph panel records)"]
  args["Parse args (dotenv, pipeline cache path, clap)"]
  subgraph init["InitGraph execution (ordered by deps)"]
    direction TB
    s1["1. LOGGING<br/>Tracy + tracing-subscriber setup"]
    s2["2. APPDATA<br/>Config directory creation (~/.pulsar/)"]
    s3["3. ENGINE_CONTEXT<br/>EngineContext::new()<br/>Creates StateStore, KeyedStore, handles URI project paths"]
    s4["4. DEV_DETECT<br/>Auto-detect source build (check if binary is in target/debug/ or target/release/)<br/>Stash embedded default.level for editor scenarios"]
    s5["5. RUNTIME<br/>Tokio async runtime (multi-threaded)"]
    s6["6. BACKEND<br/>EngineBackend::init(), set as the global<br/>Plugin components arrive later through inject_plugin_components"]
    s7["7. SET_GLOBAL<br/>EngineContext::set_global() (stores in OnceLock)"]
    s8["8. DISCORD<br/>Discord Rich Presence init"]
    s9["9. SETTINGS<br/>Load engine config from PulsarConfig"]
    s10["10. URI_REGISTRATION<br/>Register pulsar:// URL scheme"]
    s1 --> s2 --> s3 --> s4 --> s5 --> s6 --> s7 --> s8 --> s9 --> s10
  end
  ax["Ask for the Accessibility permission (macOS)<br/>(after logging, so it can log)"]
  gpu["GPU policy check<br/>(discrete GPU enforcement; after logging, so it can log)"]
  app["startup::build_gpui_application()"]
  subgraph run["app.run(move |cx| ...)"]
    direction TB
    subgraph ui["startup::init_ui_stack(cx)"]
      direction TB
      u1["WindowManager / WindowRegistry globals"]
      u2["ui::init(cx)<br/>UI system bootstrap"]
      u3["ui::themes::init(cx)<br/>Theme system (load .json themes)"]
      u4["ui_core::init(cx)<br/>Core editor shell: keybindings, undo keys,<br/>file manager, editor tools"]
      u5["window_manager::register_all_windows(cx)<br/>Process inventory::submit! registrations"]
      u1 --> u2 --> u3 --> u4 --> u5
    end
    open["startup::open_startup_project<br/>the loading screen of the project given by<br/>--project-path or a pulsar:// link; without one it quits"]
    ui --> open
  end
  main --> boot --> prep --> thread --> args --> init --> ax --> gpu --> app --> run
```

In words, the process first handles developer bootstrap commands and prepares itself (the cryptography provider, the dialog helper and the DXC shader compiler requirement on Windows ARM64). It then parses its arguments and runs the `InitGraph`. On macOS it then asks for the Accessibility permission if that is missing, without waiting for the answer. After that it enforces the GPU policy, which requires a discrete GPU, and finally builds the GPUI application and opens the project. The project comes from the `--project-path` argument or from a `pulsar://` link. If neither is given, the editor quits.

## Dynamic plugin libraries

A plugin is a package that adds features to the engine, and it is often shipped as a dynamic library that the editor loads at run time. Note that `ui_core::init` does not load these libraries. Loading goes through `plugin_manager::startup` in three steps:

1. The loading screen's plugin task calls `plugin_manager::prewarm_plugins("plugins/editor")`. This loads each library and checks its integrity on worker threads, using `PluginManager::prepare_plugin`. No plugin code runs at this stage.
2. The loading screen then installs the prepared libraries with `install_prepared_plugin` and hands the plugin manager over with `stage_manager`.
3. `ui_core` takes the staged manager in `create_plugin_manager`. If no manager was staged, it creates a new one and prepares the libraries itself, calling `prepare_plugins_in_dir` and then `install_prepared_plugin`.

`PluginManager::load_plugins_from_dir` and `load_plugin` have no callers in the workspace, and you should not add startup code that uses them.

By default every plugin except `render_bps` is loaded this way. A build with the `link-plugins` feature has the plugins inside the executable and loads only whatever else is in the folder. See [linked mode](/docs/engine-dev/foundations/plugin-system) on the plugin system page.

## EngineBackend

`EngineBackend` is the global handle to the engine's backend, reached with `EngineBackend::global()`. It holds the component factories that plugins provide, which are the functions that create component instances.

```rust
// From crates/core/engine_backend/src/lib.rs
pub struct EngineBackend {
    plugin_components: component_registry::PluginComponentRegistry,
}
```

`EngineBackend` has no registry of subsystems. One existed in the past and was removed because nothing implemented or ticked it. Background work instead runs as a thread in the engine's thread registry, started with `editor_task_queue::spawn_service` (see [editor tasks](/docs/engine-dev/foundations/editor-tasks)). A plugin that needs to take part in each frame does so through a SceneDB scene subsystem (`SceneSubsystemRegistration`) or a class `System`, both described under component classes on the [plugin system page](/docs/engine-dev/foundations/plugin-system). SceneDB is the database that holds the scene.

## EngineContext

`EngineContext` is the central point for global state. Once startup has finished building it, it is stored in a `OnceLock`, a cell that can be written only once.

```rust
// From crates/core/engine_state/src/context.rs
pub struct EngineContext {
    pub windows: Arc<DashMap<WindowId, WindowContext>>,
    pub multiuser: ResourceHandle<Option<MultiuserContext>>,
    pub store: StateStore,                     // TypeId-keyed resources
    pub window_state: KeyedStore<WindowId>,    // Per-window resources
}
```

Code reaches a shared resource in this way:

```rust
let ctx = EngineContext::global().expect("engine initialized");
let handle = ctx.store.get_or_init::<MyResource>();
```

### StateStore and ResourceHandle

`StateStore` is a table of resource handles keyed by Rust's `TypeId`, so each type `T` has at most one entry. Nothing needs to be registered in advance: any type that implements `Default` can be inserted the first time it is requested, through `get_or_init`.

Each entry is a `ResourceHandle<T>`, a handle backed by an `Arc` that is cheap to clone. It offers four operations:

- `.read()` returns a `parking_lot` read guard (`RwLockReadGuard`).
- `.write()` returns a write guard that increases a version counter when it is dropped.
- `.update(f)` modifies the value through a closure.
- `.changed()` waits asynchronously for the next modification.

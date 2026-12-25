---
title: "Engine lifecycle"
description: "This page explains how the editor starts up and how engine-wide state is shared once it is running."
order: 3
source: ".agents/ENGINE_LIFECYCLE.md"
sourceCommit: "90f65749d"
---

This page follows the editor from the moment the program is launched until its user interface is on screen. It also introduces `EngineContext`, the object through which the rest of the engine reaches shared state. You will want this information when you add something that has to be set up at startup, or when you need to find out where a piece of global state lives.

The engine starts in `crates/core/engine/src/main.rs`, which holds the startup graph and the event loop. The setup of the GPUI application (GPUI is the user interface framework the editor is built on) lives in `startup.rs`. Instead of running a fixed, linear sequence of calls, startup is driven by an explicit dependency graph called `InitGraph`.

## InitGraph

An `InitGraph` is a directed acyclic graph of `InitTask` nodes. Each task has an ID, a human-readable name, a list of the task IDs it depends on, and an executor closure that does the work. Before anything runs, the graph is sorted topologically using Kahn's algorithm, so that every task comes after its dependencies. It is also checked for cycles, missing dependencies and duplicate tasks.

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

```
main()
├── dev_bootstrap::run_if_requested()  — developer bootstrap commands exit here
├── prepare_process()
│   ├── Rustls crypto provider
│   ├── dialog helper placement
│   ├── DXC requirement (Windows ARM64)
│   └── macOS accessibility permission
├── Register the main thread; route wgpui frame scopes to the flamegraph
│   (profiling itself stays off until the Flamegraph panel records)
├── Parse args (dotenv, pipeline cache path, clap)
└── InitGraph execution (ordered by deps):

    1. LOGGING           — Tracy + tracing-subscriber setup
    2. APPDATA           — Config directory creation (~/.pulsar/)
    3. SETTINGS          — Load engine config from PulsarConfig
    4. RUNTIME           — Tokio async runtime (multi-threaded)
    5. BACKEND           — EngineBackend::init(), set as the global
                          Plugin components arrive later through `inject_plugin_components`
    6. ENGINE_CONTEXT    — EngineContext::new() (no dependencies: it may run
                          before any of 1-5 in the topological order)
                          Creates StateStore, KeyedStore, handles URI project paths
    7. DEV_DETECT        — Auto-detect source build (check if binary is in target/debug/ or target/release/)
                          Stash embedded default.level for editor scenarios
    8. SET_GLOBAL        — EngineContext::set_global() (stores in OnceLock)
    9. DISCORD           — Discord Rich Presence init
    10. URI_REGISTRATION — Register pulsar:// URL scheme

└── GPU policy check (discrete GPU enforcement; after logging, so it can log)
└── startup::build_gpui_application()
    └── app.run(move |cx| {
        ├── startup::init_ui_stack(cx)
        │   ├── WindowManager / WindowRegistry globals
        │   ├── ui::init(cx)                — UI system bootstrap
        │   ├── ui::themes::init(cx)        — Theme system (load .json themes)
        │   ├── ui_core::init(cx)           — Core editor shell: keybindings, undo keys,
        │   │                                 file manager, editor tools
        │   └── window_manager::register_all_windows(cx)
        │                                   — Process inventory::submit! registrations
        └── startup::open_startup_project — the loading screen of the project given by
                                            `--project-path` or a `pulsar://` link; without one it quits
    })
```

In words, the process first handles developer bootstrap commands and prepares itself (the cryptography provider, the dialog helper, the DXC shader compiler requirement on Windows ARM64, and the macOS accessibility permission). It then parses its arguments and runs the `InitGraph`. After that it enforces the GPU policy, which requires a discrete GPU, and finally builds the GPUI application and opens the project. The project comes from the `--project-path` argument or from a `pulsar://` link. If neither is given, the editor quits.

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

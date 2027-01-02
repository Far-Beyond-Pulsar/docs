---
title: "Architecture"
description: "How the engine, the renderer and the plugins fit together."
order: 1
icon: "Network"
---

Pulsar is a game engine written in Rust, and its editor is the program that runs your game while you make it. This page explains the main parts of the engine and how they connect, and it assumes you have never opened the code. It is the best place to start, because every other developer page builds on the ideas introduced here. Each section names the crates (Rust's unit of a library or program) that you would open, and links the page that owns the details. All of the developer pages are listed by topic on the [Engine Development](/docs/engine-dev) front page.

- [The picture](#the-picture)
- [Repositories](#repositories)
- [Layers: who may know whom](#layers-who-may-know-whom)
- [Plugins](#plugins)
- [The scene: one world](#the-scene-one-world)
- [A rendered frame](#a-rendered-frame)
- [Game code and scripts](#game-code-and-scripts)
- [From the editor to a running game](#from-the-editor-to-a-running-game)
- [Two kinds of "multiplayer"](#two-kinds-of-multiplayer)
- [How the editor starts](#how-the-editor-starts)
- [Rules every part follows](#rules-every-part-follows)
- [One edit, followed through the code](#one-edit-followed-through-the-code)
- [Tests and gates](#tests-and-gates)

## The picture

The diagram below shows the major pieces of a running editor. The open level lives in a single in-memory database called the SceneDB World. The editor's interface is built on the GPUI framework, and the renderer is called Helio. Plugins supply almost everything that is specific to a kind of content, and the project's game is a separate Rust program.

![The level editor, the program that runs a game while it is being made](/docs/assets/editor-tour/01-overview.webp)

*The level editor.*

```mermaid
flowchart TD
    subgraph editor[Editor process]
        ui[Editor UI: crates/editor on GPUI]
        world[(SceneDB World: the open level)]
        helio[Helio: the renderer]
    end
    plugins[Plugins: plugins/vendor]
    files[Project files, through engine_fs]
    game[The project's game: a Rust program made by pulsar_project]

    files -- load, save --> world
    ui -- typed edits --> world
    world -- changes --> ui
    world -- changed GPU rows --> helio
    helio -- frames --> ui
    plugins -- components, features, editors, assets --> editor
    plugins -- the enabled ones, linked in --> game
    files -- Play in Editor, Build & Run --> game
```

Four ideas explain most of the code.

1. **The scene is one SceneDB `World`.** The editor, the renderer, scripts and physics all read and write the same typed components. JSON is only a file format used to store them.
2. **Everything that is a kind of thing is a plugin.** Meshes, lights, sky, terrain, physics, audio, NPCs and Blueprints are all plugins. The engine and the renderer know none of them by name.
3. **A game is its own program.** The engine generates a Rust crate for the project and links only the plugins that the project enables. The editor is not part of that program.
4. **Work costs what changed or what is visible,** never everything that exists.

## Repositories

The main repository, Pulsar-Native, is a Cargo workspace. Nearly everything else is a git submodule mounted inside it. Cargo cannot load the workspace without those submodules, so you should clone with `--recursive`, or run `just submodule-init` afterwards.

| Repository | Where it is mounted | What it is |
|---|---|---|
| Pulsar-Native | the root | The engine, the editor, the tools and the tests that need several plugins. |
| [Helio](https://github.com/Far-Beyond-Pulsar/Helio) | `crates/renderer/helio` | The renderer: the frame, the render graph, GPU uploads and shaders. |
| [SceneDB](https://github.com/Far-Beyond-Pulsar/SceneDB) | `crates/external/scenedb` | The world: an archetype ECS (entity component system) with change journals, a GPU mirror and asset residency. |
| [Pulsar-Reflection](https://github.com/Far-Beyond-Pulsar/Pulsar-Reflection) and [Pulsar-Profiling](https://github.com/Far-Beyond-Pulsar/Pulsar-Profiling) | `crates/external/` | Runtime type information and profiling scopes. |
| [WGPUI](https://github.com/Far-Beyond-Pulsar/WGPUI) and [WGPUI-Component](https://github.com/Far-Beyond-Pulsar/WGPUI-Component) | `crates/ui/` | The UI framework (`gpui`) and its widgets (`ui`). |
| [Graphy](https://github.com/Far-Beyond-Pulsar/Graphy) and smaller ones | `crates/third-party/` | Node graphs, configuration and helpers. |
| `Plugin_*` | `plugins/vendor/<dir>` | One repository for each plugin. |

A change that spans several repositories merges the dependency first: you merge the submodule's pull request, and only then update the pin (the commit the workspace points to) in Pulsar-Native. The [Crates](/docs/engine-dev/foundations/crates) page describes this under "Submodule pins", and also says what each crate does.

## Layers: who may know whom

Pulsar limits which crates may depend on which, so that the core of the engine stays independent of any particular feature. A crate's layer is decided by the directory it lives in, as recorded in `architecture/layers.toml`.

| Layer | Where | May use |
|---|---|---|
| foundation | `crates/ui`, `crates/third-party`, `crates/external`, `crates/renderer` | foundation |
| kernel | `crates/core`, `crates/editor`, `crates/subsystems`, and the two `agent_chat_*` crates | kernel and foundation |
| tool | optional editor tools in `crates/editor` (git, profiler, log viewer, VRAM map and so on) | tool and the layers below |
| plugin | `plugins/vendor/*` | plugin and the layers below |
| host | the `pulsar_engine` binary, `plugins/installed`, `plugins/linked`, `pulsar_package`, `tools/` | everything |

The most important rule is that **the kernel names no plugin, tool or kind of object**, whether in its dependencies, its identifiers or its strings. Instead, the kernel declares a registration point, and plugins fill it. The command `just arch` checks this rule. The exceptions that still exist are listed in `architecture/layer-violations.txt` and `architecture/kind-names.txt`, and those lists may only shrink. A consequence is that a test which needs a plugin has to live in a host crate, namely `plugins/installed/tests`.

Helio has layers of its own and follows the same rule: it knows no kind of object either.

## Plugins

A plugin is a folder with a `pulsar-plugin.toml` file, which records the plugin's id, what it provides, what it requires and where its root crate is. Inside the folder are up to five crates, each present only when it is needed.

| Crate | What it holds |
|---|---|
| `api` | What other plugins may use of this one: GPU row layouts, keys, shader snippets and traits. |
| `component` | Its SceneDB components, with the methods that scripts and the editor call. |
| `feature` | Its Helio feature, meaning the render passes that draw it. |
| `editor` | Its panels, tools and property editors. |
| the root, `<kind>_plugin` | A `build(p)` function, which is the only place where the plugin registers anything. |

The registry types that a plugin fills in (`ClassSpec`, `RenderFeatureRegistration`, `Language`, `PlatformSupport` and so on) belong to the kernel. A project can turn a plugin off in its `Pulsar.toml` file, and a plugin that is off is treated as absent: every registry skips it.

How a plugin gets into a program depends on which program it is.

| Program | How plugins are included |
|---|---|
| The editor, by default | Each plugin is its own dynamic library in `plugins/editor/`, built by `tools/plugin_builder` (`just plugins`), loaded at startup and never unloaded. Only `render_bps` is linked in. |
| The editor with `--features link-plugins` (`just run-linked`) | All plugins are linked into the executable, and there are no libraries. |
| A game | The enabled plugins are linked in, without their editor parts. |
| Tests | All plugins are linked in, through `plugins/installed`. |

A project can also bring plugins of its own in its `extensions/` folder. The [Plugin System](/docs/engine-dev/foundations/plugin-system) page covers everything about plugins, and [Add a Plugin](/docs/engine-dev/how-to/add-plugin) (the `/add-plugin` skill) explains how to write one.

## The scene: one world

All parts of the engine share one scene. The type `engine_backend::scene::SharedScene` is an `Arc<RwLock<SceneDb>>`, which means a single database that many parts can hold, protected by a lock. An object in the scene is an entity that has a name, a transform, a visibility flag and a parent (these come from the `pulsar_scene_model` crate). Each component attached to an object is an entity of its own that points back at its owner, which is why one object can carry two components of the same kind.

Data flows in one direction.

1. An edit, a script, physics or a loaded file writes a typed value into the `World`.
2. Fields marked `#[gpu]` mark their GPU row as changed as part of that same write.
3. Once per frame the renderer uploads the changed rows and draws from them. It never walks the whole scene.

Anything else that needs to know about changes asks the `World`. Views such as the properties panel subscribe to a single object, and readers that process changes incrementally follow a change journal, which is a record of what changed.

A component class is registered with a `ClassSpec`. A class can have a lifecycle made of the calls `construct`, `begin_play`, `tick` and `end_play`. These run only while a game is playing, with the exception of `construct`, which also runs in the editor.

For details, see [Scene Data](/docs/engine-dev/scene-data/scene-data) (how Pulsar stores a scene), [The ECS](/docs/engine-dev/scene-data/ecs) (the `World` and lifecycles) and [Reflection](/docs/engine-dev/scene-data/reflection) (how the editor and files see a type).

## A rendered frame

Helio owns the frame as a whole and the render passes that do not belong to any particular kind of object. A **feature**, which comes from a plugin, registers **nodes**, and each node sits at a **slot** or **draw phase** of the frame. A level chooses a **render pipeline**, which is a `.rendergraph` file saying which nodes run. There is no hidden default pipeline: a level without one shows a status screen.

A frame is built in the following order.

1. **Before the graph runs**, `SceneRenderer::upload` (in `engine_backend`) starts loading nearby assets, runs pending `construct` calls, uploads the changed rows and lets plugins publish whatever they derive from them.
2. **Prepare, shadows and visibility.** Each kind of object batches its instances, draws them into the shadow maps and culls on the GPU whatever the camera cannot see.
3. **The G-buffer.** Every kind draws its surfaces into the same G-buffer, which is the set of screen-sized images that record surface properties before lighting.
4. **Lighting inputs and lighting.** Bounced light, reflections and sky light are gathered, and then the frame is lit. Anything that traces rays queries the frame's ray streams, which every kind that can be hit answers.
5. **Fog and transparency,** followed by temporal upscaling, lens effects, tone mapping and overlays.

Different kinds never call each other's passes. They communicate through **contracts**, which are named, typed data that one side publishes and the other side reads. Contracts live in Helio's `helio-frame-api` crate and in the plugins' `api` crates. If the producer of a contract is absent, the consumer receives a neutral stand-in value.

The editor's viewports, a shipped game and Play in Editor all build the renderer in the same way, through `helio_renderer::SceneRenderer`. The engine owns every renderer it runs and decides when each one draws.

For details, see [Helio's README](https://github.com/Far-Beyond-Pulsar/Helio#readme) (slots, contracts and writing a pass), [Render Graph](/docs/engine-dev/rendering/render-graph) (pipelines) and [Render Runtimes](/docs/engine-dev/rendering/render-runtimes) (who draws when). Any change to rendering must first load the `helio-architecture` skill.

## Game code and scripts

A project's behaviour is written as **classes**. A class can be a Blueprint (a visual node graph), a TypeScript file or Rust code. All three are listed, placed, spawned and called in the same way.

- **Blueprints and TypeScript** compile to one shared bytecode (`pulsar_script_module`) and run in one virtual machine (`pulsar_script_vm`). A scripting language is itself a plugin that registers a `Language`, which describes its files, its compiler and its language server.
- **Rust** code lives in the project's `src/` folder and compiles into the game.

Both kinds of code reach the engine through the same doors: component methods, nodes from the `pulsar_std` library and events. What a class *is* within a game, such as the player or the game mode, comes from **traits**, and the World Settings choose which class fills each role.

For details, see [Script Languages](/docs/engine-dev/gameplay/script-languages), the [Rust game code guide](/docs/guides/rust-game-code), [Traits](/docs/engine-dev/gameplay/traits), [Gameplay](/docs/engine-dev/gameplay/gameplay) and the [Blueprint System](/docs/engine-dev/how-to/blueprint-system) (the `/blueprint-system` skill).

## From the editor to a running game

The function `pulsar_project::sync` writes everything the engine generates for a project: a copy of the engine sources the project needs in `.pulsar/sdk/`, and the generated crates in `.pulsar/build/`. The files that belong to the user are `Pulsar.toml`, `src/`, `scripts/` and the assets.

There are two ways to run the game, and they differ as follows.

| | Play in Editor | Build & Run and packaging |
|---|---|---|
| What is built | The game as a library. | The game as a program, built by the target's platform plugin. |
| Where it runs | **Inside the editor process**, drawing into the viewport. | In its own process, on this machine or on a device. |
| Content | The project's files. | Content that is cooked and packed (`pulsar_package`). |
| Afterwards | The level is put back as it was before Play. | There is nothing to undo. |
| Code | `ui_level_editor` (`pie.rs`) and `engine_backend::services::pie_host`. | `ui_build`, `pulsar_package` and `pulsar_platforms`. |

In both cases, `pulsar_game::TickLoop` runs the game. It processes input, animation, systems (physics among them), component lifecycles and then scripts. The world is locked for one phase at a time, so the renderer never has to wait for a whole tick to finish.

There are also three different ways to change code while something is running, and they are easy to confuse.

| | What it changes | Page |
|---|---|---|
| Play in Editor | The project's game. Scripts are loaded again while it plays, and Rust code takes effect at the next Play. | [Game Build](/docs/engine-dev/building/game-build) |
| Hot reload | A built game's Rust code, while the game runs. | [Hot Reload](/docs/engine-dev/building/hot-reload) |
| Live edit (`just live`) | The engine's own code, while the editor runs. | [Live Edit](/docs/engine-dev/building/live-edit) |

## Two kinds of "multiplayer"

The word "multiplayer" refers to two separate systems. They share the network transport crate (`pulsar_net`) and nothing else.

- **A multiplayer game** means players connected to a server that has the final word on the game state (`pulsar_game::net`, `server` and `zones`). See [Multiplayer Game](/docs/engine-dev/multiplayer/multiplayer-game).
- **Editing together** means several people working in one project in the editor (`project_session` and `engine_collaboration`). See the [project session plan](/docs/engine-dev/multiplayer/project-sessions).

## How the editor starts

The entry point, `crates/core/engine/src/main.rs`, runs a graph of initialisation tasks (logging, settings, the async runtime, the backend and the global `EngineContext`), checks the GPU and then starts the user interface. A project named by the `--project-path` argument, or by a `pulsar://` link, opens through the loading screen, which also loads the plugin libraries. If neither is given, the editor quits, because the separate Pulsar Hub application is what offers a list of projects.

Services that live as long as the program are stored in `EngineContext`. There is no subsystem registry. For details, see [Engine Lifecycle](/docs/engine-dev/foundations/engine-lifecycle).

## Rules every part follows

Several rules apply to every part of the engine. Each has its own page that explains the reasoning.

| Rule | Where it is explained |
|---|---|
| A thread that draws or takes input never reads a file, waits for an asset or compiles. That kind of work is an **editor task**. | [Editor Tasks](/docs/engine-dev/foundations/editor-tasks), [Level Loading](/docs/engine-dev/scene-data/level-loading) |
| Files go through `engine_fs::virtual_fs`, not `std::fs`, because a project may be on another machine. The files allowed to do otherwise are listed in `architecture/std-fs-allowed.txt`. | [Filesystem](/docs/engine-dev/foundations/filesystem) |
| Everything written to disk has a size limit. | [Disk Usage](/docs/engine-dev/foundations/disk-usage) |
| A setting is declared once, and the settings windows are generated from that declaration. | [Settings](/docs/engine-dev/foundations/settings) |
| A problem the user can act on appears as a **finding** in the Problems panel, not only as a log line. | [Problems](/docs/engine-dev/foundations/problems) |
| Memory is held by whatever uses it and freed when nothing does. | [Memory](/docs/engine-dev/memory/memory) |

## One edit, followed through the code

To see how the pieces fit together, follow what happens when someone types a new X position in the properties panel and then saves. Unless stated otherwise, the paths below are inside `crates/editor/ui_level_editor/src`.

1. **The field.** The file `ui/properties/transform_section.rs` creates a `SceneCommand::SetTransform` that carries only the changed axis.
2. **The command.** The function `execute_command` (in `core/commands/executor.rs`) remembers the object for undo, applies the command and keeps the undo step only if something actually changed. In a shared editing session it also records the change for the other participants.
3. **The write.** The file `core/commands/object.rs` calls `scene_edit::objects::set_transform`, which writes only the named fields of the object's `Transform`. This is a shared write made under the read lock, so typing never waits for the frame. The level is then marked as unsaved.
4. **The frame.** The next frame calls `SceneRenderer::upload` (in `crates/core/engine_backend/src/subsystems/render/helio_renderer/scene_renderer.rs`), which sends the changed row to the GPU and draws. The object has now moved on screen.
5. **The save.** The menu's `SaveScene` action reaches `ui::save::save_level`, which works on a background task. It takes a snapshot of the level under a read lock (`core/scene_edit/level_io.rs`), then writes the JSON with no lock held, in a single step, through `engine_fs::virtual_fs`.
6. **The disk.** `virtual_fs` sends the write to whatever provides the project: the local disk, a remote studio or a peer.

## Tests and gates

A *gate* is an automated check that fails the build when a rule is broken. These are the commands you will use.

| Command | What it checks |
|---|---|
| `just check`, `just clippy`, `just test` | The whole workspace. |
| `just test-crate <name>` | One crate, together with the libraries its tests load. |
| `just arch` | Layers, names of kinds, access to the disk, the look of editor panels and the layout of the structs that shaders read (see [Structs shared with shaders](/docs/engine-dev/rendering/render-graph#structs-shared-with-shaders)). |
| `cargo test -p one_owner` | That no shader function or key has been copied, so every concept has exactly one owner. |
| `cargo test -p installed_plugins` | The plugins working together, and each one in turn being absent. |
| `just render-regress` | Rendered frames against stored pictures; this needs a GPU (see [Render Regression](/docs/engine-dev/rendering/render-regression)). |
| `just check-submodule-pins` | That every submodule is pinned to a commit on its main branch. |

The [CI](/docs/engine-dev/building/ci) page says what continuous integration runs and when. Before you change linking, Cargo features or a CI build, read [Build Lessons](/docs/engine-dev/building/build-lessons).

---
title: "Blueprint System Architecture"
description: "How a Blueprint goes from the editor graph to code the game runs."
order: 6
lastUpdated: "2026-12-31"
---

A *Blueprint* is a class written visually, as a graph of connected nodes, instead of as text. This page follows one from the editor graph all the way to code that a running game executes. It is useful if you work on the Blueprint editor or compiler, or if you want to understand why a Blueprint behaves the way it does.

As an example, take a graph with two nodes. `begin_play` is wired to `Print`, and the text is "Hello". Here is what becomes of it.

1. **Saving** writes the two nodes, the wire and the text into a JSON file. This file is what you own and commit.
2. **Compiling** follows the wire from the event. The result is a module with one function, which says: "when the game begins, call the engine function `print` with the text Hello". The positions of the boxes are gone, since the game does not need them.
3. **Running** loads the module. When the object begins to play, the virtual machine runs the function, and the log shows Hello.

So a mistake can be in one of three places. The graph is wrong, which the validation tells you. The compiler made the wrong module, which you can check in `module.json`. Or the engine calls it at another time than you think, which the section about `begin_play` explains.

## The pipeline

```mermaid
flowchart TB
  graphed["editor graph"]
  json["graph_save.json"]
  val["validation"]
  comp["blueprint_compiler::compile"]
  mod["pulsar_script_vm::Module"]
  store["#lt;project#gt;/target/pulsar/scripts/#lt;class id#gt;/module.json<br/>(pulsar_class::ModuleStore)"]
  rt["loaded by the ScriptRuntime<br/>(packaged: Pulsar/modules/#lt;id#gt;.pvm)"]
  rust["pulsar_project::sync writes the game's<br/>.pulsar/build/game/src/classes/#lt;name#gt;.rs"]
  graphed -->|save| json
  json -->|"Compile (F7)"| val --> comp --> mod --> store
  store -->|always| rt
  store -->|"class set to #quot;Rust#quot;"| rust
```

![A Blueprint graph with two wired nodes in the Blueprint editor](/docs/assets/blueprint-basics/08-wired.webp)

*The graph that is saved and compiled.*

The file `graph_save.json` is the *source of truth*, meaning that it is the authoritative definition of the class. The compiled module is build output and is never stored in the class folder. In this page, paths belonging to the plugin are relative to `plugins/vendor/blueprint_editor/` (the `Plugin_Blueprints` submodule).

## 1. Saving: `graph_save.json`

A class is a directory containing `graph_save.json` (see `src/io/save_load.rs`). It is either `<project>/src/classes/<Name>/` or a `<Name>.class/` folder anywhere in the project (see `src/features/class_dirs.rs`).

```
<ClassName>.class/  (anywhere in the project, or src/classes/<ClassName>/)
├── graph_save.json               the graph: source of truth
├── prefab.json                   component classes only
└── vars_save.json                the variables
```

The graph file consists of a `//` comment header followed by a `graphy_blueprint::BlueprintAsset` written as JSON (defined in `crates/third-party/graphy/crates/graphy-blueprint/src/lib.rs`). It contains `format_version` (see `FORMAT_VERSION` in the neighbouring `codec.rs`; version 1 files are upgraded when loaded), `main_graph`, `subgraphs` (also accepted under the name `local_macros`), `local_events`, `variables`, `editor_state` and `blueprint_metadata`. A component class also has a `prefab.json` file beside it.

## 2. Validation

Before every compile, the function `run_validation_stage` (in `src/features/compilation/compiler.rs`) runs, and it stops the compile if it finds errors.

1. The editor graph is converted to a `graphy_blueprint::GraphDescription` and checked for dangling connections and empty node types.
2. `blueprint_compiler::authored::expand_graph` lowers it to a `graphy::GraphDescription` and expands local and library macros in place.
3. `graphy::DataResolver::build` analyses the flow of data against the catalogue of `pulsar_std` nodes (`src/std_nodes.rs`, built from `pulsar_std::get_all_nodes()`).

## 3. Compiling to a script module

The compiler lives in `compiler/`, in the crate `blueprint_compiler`. The function `blueprint_compiler::compile(&ClassSource, &NativeRegistry)` turns the graph into a `pulsar_script_vm::Module`. The documentation comment at the top of `compiler/src/lib.rs` is the full reference; in summary, nodes are translated as follows.

- **Events** become exported functions: `on_construct`, which becomes `construct`; `begin_play`; `on_tick`, which becomes `tick(delta_time)`; `on_end_play`, which becomes `end_play`; `on_return`, which becomes `on_return(away_seconds)`; `main`; input events; and custom events (`on_<uid>`).
- **Built-in flow nodes** are *intrinsics*, meaning the compiler generates their code itself, with real jumps (in the function `flow()`). These are `branch`, the switches, `multi_branch`, `sequence`, `for_loop`, `while_loop`, `gate`, `multi_gate`, `flip_flop`, `do_once`, `do_n`, `delay` and `retriggerable_delay`. The stateful ones keep hidden variables for each instance, and delays suspend the call until that much game time has passed.
- **Other control-flow nodes** run their own `pulsar_std` function through a *selector* native (`std::<node>` with an `exec_outputs` attribute, generated by the `#[blueprint]` attribute in `crates/core/pulsar_macros`), which reports which `exec_output!` fired.
- **All other nodes** call `std::<node_type>`. Nodes of the form `native::<name>` call any registered native function, which includes component and value-type methods and accessors. The return value of a `native::` node is on its `result` pin, unless the function names its outputs in an `outputs` attribute. A function that returns a tuple with a name for each element, such as `physics::raycast`, has a pin for each of them. A graph saved with the older `result` pin still compiles. The crate documentation covers variables, component property and method nodes and the engine events (`event::on`, `send`, `broadcast` and `to_class::<Event>`).

### When the enabled plugins change

The functions a graph can call come from the engine and from the enabled plugins, so both change when a plugin is enabled or disabled, or when a project with other plugins is opened. The Blueprint editor therefore makes its `NativeRegistry` and its node definitions again whenever `pulsar_plugins::generation()` has advanced. A set of plugins that was enabled together before gets what was made for it then, so each distinct set is built only once.

The script types of components follow the plugins in the same way. `NativeRegistry::with_engine_natives` collects them again, so that code which never starts a script runtime, such as the editor's compilers, checks and language servers, also sees the current set. One type registry is kept for each distinct set of component types. This part has not been compiled or run.

## 4. The compiled module

Compiling writes the class's module into the project's store, `<project>/target/pulsar/scripts/<class id>/`. The store holds `module.json`, a `language` file (which language produced it) and `source.json` (which source it came from); see `crates/core/pulsar_class/src/modules.rs`. A module left in a class's `events/.build/` folder by an older editor is moved there.

A packaged game reads the binary form, `Pulsar/modules/<id>.pvm`, and `module_file` picks the cooked file when the content has one. `pulsar_game::scripting` loads the module into `pulsar_script_runtime::ScriptRuntime` (the `ScriptDriver`), and the `TickLoop` drives it once the game calls `enable_project_scripting()`.

## Construction

A class whose module exports `construct` (the **On Construct** event) shapes its components each time an instance is built: in the level editor, in a game and on a spawn. The instance has the class defaults and its own variable values when the hook runs.

The hook is a `ConstructionHook` (`crates/core/pulsar_class/src/construction.rs`), because that crate runs no scripts. The script side is in `crates/core/pulsar_game/src/scripting/construction.rs`. It keeps each class's module in memory, so building an instance reads no file, and reads it again when it changes.

What the hook sets belongs to the class and is not an edit of the instance. The values that each component has after the hook are kept on the root of the instance (`Baseline`), and the instance's own overrides are written on top. Saving compares the live values with the baseline, so only edits made by hand are saved.

A hook that fails is reported in the log, and the instance is still built.

## The Viewport tab

The Viewport tab (`src/editor/viewport_panel.rs`) shows one instance of the class at the origin, lit by a sun, in a scene of its own. The scene (`src/features/viewport/scene.rs`) is built from the components in the editor, saved or not, by the same `pulsar_class` functions that place a class in a level. It is built again when a component changes and after a compile, and it runs the construction hook. Moving a component in the view edits the class and can be undone.

## Classes set to Rust

A class can be generated as Rust in two places, and they are not joined yet.

The picker on the toolbar (Rust or VM) says what the **Compile** button makes while the editor is open. With Rust, the button writes the class's module as Rust source into the class's folder (`events/events.rs`). The choice is not saved with the class.

A graph file whose top level holds `"compile_target": "rust"` asks for the class in the generated game crate. The editor never writes that key, and saving the class removes it. For such a class, `pulsar_project::sync` generates Rust source from the stored module, using `pulsar_script_codegen::actor::generate_actor`. The generated code is a `#[derive(EngineClass)]` struct wrapping `pulsar_game::scripting::export::ExportedScript`, with an `impl pulsar_game::lifecycle::NativeActor`.

**Note that the game compiles this code but still runs the module,** because nothing yet binds a placed object to the compiled form (see "Rust classes" on the [Game Build](/docs/engine-dev/building/game-build) page). The graph needs at least one event node, and classes that subscribe to events scoped to a component are refused with the message "Use the VM compile target for this class". In both cases the class runs as a script, with a warning in the build log.

## How a class instance gets `begin_play`, `tick` and `end_play`

A Blueprint class attached to an object is a `ClassInstance` component, whose lifecycle is the engine's ordinary component lifecycle (`crates/core/pulsar_class/src/lifecycle.rs`, a `WorldActor` table submitted as an `EngineActor`). See "Scripts: a class instance is a component" on the [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) page. Its callbacks run no script. Instead they post `ClassEvent::{Begin, Construct, End}` to a `ClassInbox` held by the `ScriptDriver` in the session scope, and the driver applies these at the start of the script phase. At the end of a session every instance is ended before the host restores its snapshot.

A script can also be put away and brought back, which ends nothing and begins nothing (see "Scripts that are put away" on the [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) page). The optional `on_return` event is for that case.

Lifecycle events cannot be called from a Blueprint. A component's `begin_play`, `tick`, `end_play` and `construct` live in the lifecycle registry and are never reflected methods, and an audit fails any class that names a reflected method like one of them (see [Add a Component](/docs/engine-dev/how-to/add-component)).

## Adding nodes

To add a node implemented in `pulsar_std`, see [Add a Blueprint Node](/docs/engine-dev/how-to/add-blueprint-node). Control-flow nodes need no change to the compiler, because they run through their selector native. To add a new *intrinsic* flow node, mark it `intrinsic: true` in `pulsar_std` and implement it in `flow()` in `compiler/src/lib.rs`.

## Tests

- `cargo test -p blueprint_compiler` runs `compiler/tests/compile.rs` and `compiler/tests/authored.rs`.
- `cargo test -p blueprint_editor_plugin --tests` checks the save formats and the `pulsar_std` catalogue.
- `cargo test -p pulsar_game --lib blueprint_codegen_drift` checks that exported actors compile against the current crates, and `cargo test -p pulsar_game --test random_world_blueprint` is a further test.

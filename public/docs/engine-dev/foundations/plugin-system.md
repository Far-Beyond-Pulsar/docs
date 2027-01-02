---
title: "Plugin system"
description: "This page explains how plugins are identified, written, connected to one another and to the engine, built into libraries, and loaded."
order: 4
lastUpdated: "2027-01-01"
---

Almost everything that makes Pulsar useful is a plugin: every kind of object in a scene, physics, animation, input, and the editor tools. This page explains how the plugin system works. It starts with how a plugin is described and written, goes on to how plugins use one another and meet the core of the engine, and ends with how plugins are built into libraries and loaded at run time. To follow a concrete recipe for creating one, see [add a plugin](/docs/engine-dev/how-to/add-plugin).

## The problem that plugins solve

Think of an engine in which fog is built in. The renderer has a fog pass, the level format has a fog section, the editor has a fog menu and the packager knows how to pack fog. A game on the moon carries all of it. Somebody who wants a different fog has to change four places in the engine, and somebody who removes it breaks a fifth.

In Pulsar, everything about fog is in one folder, `plugins/vendor/fog`. The engine offers **places where something can be registered**: component classes, render passes, menu entries, settings pages. When the engine starts, the fog plugin puts its things there. The engine draws "all registered passes" and shows "all registered menu entries", and never contains the word fog.

This is the whole of a small plugin, reduced to its bones:

```rust
// pulsar-plugin.toml says: id = "pulsar.fog", root = "fog_plugin"
pulsar_plugins::installed!("pulsar-plugin.toml", build);

pub fn build(p: &mut pulsar_plugins::PluginBuilder) {
    p.components().class::<GlobalFogComponent>(ClassSpec::default()); // it can be placed in a level
    p.add(fog_feature());                                             // and it is drawn
}
```

Follow what happens to it:

1. **The project** says in `Pulsar.toml` which plugins it wants. If fog is turned off, `build` is never listened to, and for the rest of the engine the plugin does not exist.
2. **The engine** calls `build` once and keeps everything in one list. Each entry remembers that it came from `pulsar.fog`.
3. **The editor** asks the list for component classes and finds the fog. You can add it to an object.
4. **The renderer** asks the list for render features and finds the fog. It is drawn.
5. **A game** that you build links the same plugin, and the same `build` runs there.

Two questions remain, and most of this page answers them. The first: fog should be lit by lamps, but lamps belong to another plugin. How can one plugin use another without knowing it? The answer is a **contract**, a named promise such as "rows of lights with this layout", which the lights plugin gives and the fog plugin asks for ([Contracts](#contracts)). The second: the engine is a finished program, and the plugin is a library that was built on its own. How do they fit together safely? See [Plugin libraries](#plugin-libraries).

If you only want to write a plugin, read up to "Component classes" and then follow [add a plugin](/docs/engine-dev/how-to/add-plugin). The later sections are for people who change how plugins are built and loaded.

## The two kinds of plugin

Pulsar has two kinds of plugin, which share one notion of identity and one catalog.

![Project Settings with a Plugins group that has one page for each plugin, showing the NPCs page](/docs/assets/project-settings/07-plugin-page.png)

*Plugins contribute their own pages to Project Settings.*

**Project plugins** are all the plugins under `plugins/vendor/<dir>` that have a `pulsar-plugin.toml` file: every object kind, animation, physics, input and the editor tools. Games link them statically (through `plugins/installed`, except for editor tools). The editor loads each of them, except `render_bps`, from a library of its own, built by `tools/plugin_builder` (see [Plugin libraries](#plugin-libraries)). It links `render_bps` directly (through `plugins/linked`). A project enables some of these plugins in its `Pulsar.toml`.

**Dynamic editor plugins** are native dynamic libraries (Rust `cdylib`s) that are loaded at startup and never unloaded, following the permanent library pattern described [further down](#the-permanent-library-pattern). A library that exports its plugins' build functions (with `pulsar_plugins::export_library!`) joins the installed set and the catalog just like a linked plugin.

## Project plugins

### Identity and enablement

The crate `pulsar_plugins` handles plugin identity. Each plugin has a descriptor file, `pulsar-plugin.toml`, beside its crates:

```toml
id = "pulsar.fog"                 # the one stable identity
name = "Fog"
description = "Global and local fog media ..."
enabled_by_default = true
root = "fog_plugin"               # its root crate: the package in this directory
# contributes = { extensions = ["fog"] }  # file types, for readers of this file alone
# editor_only = true              # an editor tool: a game never links it
# client_only = true              # it only draws or plays sound: a game links it, the game's
                                  # dedicated server does not. It defines no component class.
provides = [                      # contracts other plugins may require
    { id = "pulsar.fog.rows", kind = "buffer", members = ["global_fog_media", "local_fog_media"] },
]
requires = [                      # contracts it uses: never another plugin's id
    { id = "pulsar.lights.rows", optional = true },
]
```

The optional `contributes` table says which file types the plugin handles, without a dot. The engine learns that from the plugin's registrations. The table is for readers that cannot run the plugin, such as the workflow that fills in the [list of packages](/docs/engine-dev/foundations/packages), so keep the two equal. An engine from before this key refuses a descriptor that has it. A package that uses it should say which `engine` it needs.

A project lists what it turns on or off in its `Pulsar.toml`, for example `[plugins] "pulsar.fog" = false`. The function `pulsar_plugins::resolve` combines that list with the descriptors to produce the set of enabled plugins (see [Contracts](#contracts)), and `activate_project` makes it the set used by the running process.

A mistake in `Pulsar.toml` makes the whole file unreadable, and with it the list. Without the list, a plugin that the project turned off would come on, and could change the level or the project's files. The editor therefore reads what it still can, line by line (`pulsar_plugins::UnreadableList`). A plugin follows its own line if that line is still clear. It stays off if the file names it in any other way, and follows its default if the file does not name it. If the file cannot be read at all, every plugin stays off. The Problems panel shows the line with the mistake, and a build stops with the same message.

Every registration names the plugin it came from, which is called its **origin**, using `pulsar_plugins::origin!()` (the submitting package). Registries are read with `pulsar_plugins::registered::<T>()`, which skips any registration whose origin is the root crate of a disabled plugin. A disabled plugin is therefore absent: its classes, features, settings and editors are not registered.

### What a dedicated server leaves out

A game's dedicated server has no renderer. A plugin with component classes keeps those classes on the server and puts whatever draws them behind a feature called `gpu` on its component and root crates, which is on by default. `src/runtime.rs` registers what every game needs, and `src/rendering.rs`, behind `gpu`, registers the rest. A plugin that consists entirely of drawing declares `client_only = true` instead.

The same care applies to a plugin's own `api` crate when it has a `gpu` feature. The component crate must depend on it with default features off and turn that feature on from its own `gpu` feature. A dependency that takes the default features brings the renderer into every server that has the plugin. The water plugin is arranged this way, so a dedicated server simulates its water without the water renderer.

A generated game turns both on through its own feature `client` (`pulsar_project`, `render/game.rs`), which the server's build leaves off. The test `crates/core/pulsar_project/tests/integration/server_build.rs` enforces this: a server with every plugin contains no `helio`, `wgpu`, `naga` or `winit`, and it compiles.

To check one plugin while you work on it, run `cargo check -p <kind>_plugin --no-default-features`. A line that uses what only the `gpu` feature brings in compiles in the plugin's normal build, and fails here.

### The root crate

Each plugin has one **root crate**, the package at the plugin's directory. It is the **one place where the plugin registers what it contributes**, through one function, `pub fn build(p: &mut pulsar_plugins::PluginBuilder)`. That function makes every registration and registers every component class, and (through the `installed!` macro) supplies the descriptor. The plugin's other crates hold the code and register nothing.

| Crate | What it holds | What it depends on |
|---|---|---|
| `api` (`helio-<kind>-api`) | Contracts that other plugins read: keys, row layouts (ABIs), shader code (WGSL) | Helio core |
| `feature` (`helio-pass-*`) | The Helio rendering feature and passes | Core, and other kinds' `api` crates |
| `component` (`<kind>_component`) | SceneDB components, methods, runtime logic, file formats | Engine crates, `api`, `feature` |
| `editor` (`<kind>_editor`) | Level editor interface, tools, thumbnails | `component`, editor crates |
| **root** (`<kind>_plugin`) | **The registrations**: `src/lib.rs`, `src/runtime.rs`, `src/editor.rs` | All of the above, with the editor parts behind `editor` |

SceneDB, mentioned above, is the database that holds the scene, and Helio is the renderer.

#### Rules for the root crate

- The root is a leaf of the dependency graph. No crate depends on it except `plugins/installed` (which is generated) and a generated game. Other plugins depend only on a plugin's `api` crate.
- The editor crate and other editor-only dependencies are optional, behind the root's `editor` feature. A game links the root without it, while the editor (`installed_plugins` with `editor`) links it with it.
- A plugin's component classes use `#[world_component(...)]` on the type, and the root registers them in `build` with `p.components().class::<T>(ClassSpec { .. })` (see [Component classes](#component-classes)). The alternative `#[register_world_component]` registers at the type and is for the engine's own components. `submit_world_component!` is only for a component crate's own unit tests.
- A runtime plugin root may use `plugin_editor_api` for cook handlers, asset kinds and headless script compilation. The crate's default features are safe for runtime use and do not link GPUI, `ui`, the editor window manager or the language server. Editor hosts enable its `editor` feature explicitly, and mixed plugin roots forward their own `editor` feature to it. Keep editor widgets in editor crates or behind that feature, so that generated games do not inherit the editor framework through a registration API meant for runtime.
- `installed!("pulsar-plugin.toml", build)` carries the descriptor and the build function into whatever links the root. The first time any registry is read, every linked plugin's `build` runs once (plugins that provide contracts before those that require them) into a single store. `registered::<T>()` reads that store together with the engine's own registrations made at link time (`inventory::submit!` with `engine_origin!()`). A `build` function only adds registrations; it never reads a registry. `p.add(x)` refuses a registration that names an origin other than the root.
- Attachments that belong to a type stay with the type: SceneDB's `GpuMirrorRegistration`, `GpuClearRegistration` and `HandleLedgerRegistration`, reflection's method tables and property hints, and derive output. They name no origin and act only on entities of their type, which a disabled plugin's unregistered class never has. An `api` crate holds none of these, because it holds no statics, so its attachments move to the root.
- An editor tool (`editor_only = true`) is a single crate that is its own root. Physics and input are single crates whose registrations are in `src/registrations.rs`.
- The test `plugins/installed/tests/plugin_contracts/installed_set.rs` fails when a plugin registers outside its root, when a linked contribution comes from a plugin crate that is not a root, or when a plugin's registration is linked at compile time instead of being added by its `build`.

Having one root has three advantages. One file lists everything a plugin brings. Every registration's origin is the root, so the mapping from origin to plugin is exact. And the host receives the plugin's registrations as one batch, which is the same batch whether the root is linked or loaded as a library. The design takes the shape of Bevy's `Plugin::build` over a descriptor-and-modules model: the descriptor says what the plugin is and whether a project has it, and the root says what it contributes.

### A complete example

[Plugin_Fog](https://github.com/Far-Beyond-Pulsar/Plugin_Fog) (`plugins/vendor/fog`) is a small plugin that is a good one to copy. The steps for creating a new one are in the `/add-plugin` skill.

| File | What it holds |
|---|---|
| `component/src/` | The classes, defined on their types (`#[engine_class]`, `#[world_component]`), and what the root registers, exposed as plain public items: `register_columns`, `derivation`, `render_features` |
| `feature/` | The Helio feature and its passes |
| `editor/` | The editor's user interface code |
| `Cargo.toml` | The root crate `fog_plugin`, with three features: `gpu` (default; what draws the components, left out of a dedicated server), `editor` and `dll` (the plugin as a library of its own). Its library is both `cdylib` and `rlib` |
| `src/lib.rs` | `installed!("pulsar-plugin.toml", build)`, the single `build` function, and `export_library_plugin!()` behind `dll` |
| `src/runtime.rs` | What a game links: the classes and settings |
| `src/rendering.rs` | Behind `gpu`: the source rows (`SceneRowsRegistration`) and the feature (`RenderFeatureRegistration`) |
| `src/editor.rs` | Behind `editor`: `CreateEntry`, `EnvironmentListing`, viewport lines |

The kind's integration tests (`<kind>/tests/`) belong to the root: they test the plugin as a game links it (`use fog_plugin as _;` links its descriptor and build function).

### Contracts

Plugins often need one another: a fog effect may want to know about lights. A plugin, however, depends on **contracts**, never on another plugin by its ID. A contract is a named promise of something that a plugin offers.

The `provides` list declares what a plugin offers to others, as `{ id, kind, members, version }` entries whose IDs are namespaced by the plugin (for example `pulsar.lights.rows`). There are four kinds of contract.

| Kind | Members | Reached through |
|---|---|---|
| `buffer` | Keys of the Helio scene buffers that its components publish | The provider's `api` crate (a Cargo dependency) |
| `api` | Packages that other plugins link (keys, row layouts, WGSL, data types) | A Cargo dependency |
| `class` | Component classes that others place or require | The class name (no Cargo dependency) |
| `trait` | Gameplay trait IDs (`<plugin id>.<Trait>`) | The trait ID (no Cargo dependency) |

The `requires` list declares what a plugin uses, as `{ id, optional, version }` entries.

#### How requirements are resolved

`pulsar_plugins::resolve` enables a provider of each required contract that the project does not turn off. If a requirement cannot be met, it disables the plugin and reports a problem naming the consumer, the contract and the provider (`pulsar_plugins::Problem`). A typical message reads: `plugin pulsar.asset_viewer needs contract pulsar.meshes.api, provided by pulsar.meshes, which the project disables; pulsar.asset_viewer is disabled`.

When the provider is itself disabled for a requirement of its own, that direct link does not say what to change. `Resolution::explain` follows the chain down to its cause, as in `plugin a needs contract b.api, provided by b, which needs contract c.api, which no installed plugin provides; a is disabled`. The log, the Problems panel and the Extensions window all show this text.

A game is not built when a plugin it needs is absent or does not fit. Play, Build & Run and packaging stop with the whole chain in the error (`SyncReport::ready_to_build`) in these cases:

- The project turns on a plugin that is not installed.
- A plugin needs a contract that no installed plugin provides, or a version that no provider has.
- The project turns on a plugin and also turns off what it needs.

Turning off a provider also turns off the plugins that are on by default and need it. That is the project's choice, so it is reported and the game is built. An editor tool stops no game. Neither does a project or package plugin that is [left out](#in-a-game). Generating the project files succeeds in every case, so the project can still be opened and repaired.

An optional contract that no enabled plugin provides is recorded in `Resolution::absent_optional`, and the plugin runs without it, using the frame's stand-ins. A `version` pins one exact contract version (there are no version ranges), and a mismatch is reported as `Incompatible`. Two enabled providers of the same contract are a `Conflict`. To replace a plugin, a replacement provides the same contract IDs and the project disables the original; there is no `replaces =` setting.

#### What keeps descriptors accurate

The test `plugins/installed/tests/projects/contracts.rs` checks that descriptors match the code:

- The providers of a plugin's linked (`buffer` and `api`) requirements are exactly the plugins that its crates depend on through normal Cargo dependencies.
- An `api` contract names its provider's packages.
- Every scene buffer that a feature reads is covered by a `buffer` contract from a provider that the reader requires, or is a frame buffer (`helio_frame_api::FRAME_BUFFERS`). Every feature declares each buffer its passes read with `FeatureRegistrar::consumes`.
- A use of another plugin's trait (a role or a native implementer) is a requirement of its `trait` contract.
- A class requirement (`ClassSpec::requires`) is a requirement of its `class` contract.

### Using another plugin

A plugin uses another only through a contract that its descriptor requires. Doing so should cost a frame about what the owner itself would pay, whether there are ten objects or ten thousand. Which mechanism to use depends on what you want to do.

| To do this | Use | What the owner provides |
|---|---|---|
| Read or write another plugin's component during a frame | Its `component_api!` | A structure in its `api` crate listing the properties others may use, with their types |
| Ask it something (what is there, how far, how loud) | A trait in its `api` crate, found in the `World` | Answers from what it has ready; lists are written into the caller's buffer or requested rarely |
| Offer something of your own to whoever wants it | A neutral contract crate in `crates/core` (`pulsar_solids`, `pulsar_liquids`, `pulsar_treads`) | A registration with a batch interface: regions, cursors over what changed, and buffers that are kept |
| Hand rows of data to the GPU | A `buffer` contract | The row layout, in the consumer's `api` crate |
| Place it, load it, edit it or call it from a script | Its class by name, through JSON | A `class` contract |

Voxel terrain and physics are an example of the third row. The terrain states what is solid through `pulsar_solids`, and physics bodies stand on it. Neither names the other, and anything else that is solid, or that stands on something, fits in as well.

#### `component_api!`

The macro `component_api!` (in `pulsar_world_registry::class_access`) is how a component is used by code that does not link its crate:

```rust
// physics_api, the owner's api crate.
pulsar_world_registry::component_api! {
    /// The character controllers of a level, one object at a time.
    pub struct CharacterController for "CharacterControllerComponent" {
        pub desired_velocity: [f32; 3],
        pub grounded: bool,
    }
}

// Another plugin's system.
let Some(controllers) = CharacterController::resolve() else { return }; // physics is absent
for object in walking {
    let Some(at) = controllers.on(world, object) else { continue };
    controllers.desired_velocity.set(world, at, velocity);
}
```

Call `resolve` once per frame to look the names up. After that, `get` borrows the live value and `set` writes it, with no memory allocation. SceneDB's hooks and the class's `property_written` run as for any other write, and writing a value that the property already has does nothing, so nobody is told of a change that did not happen. Only properties whose types other crates can name are offered. The owner tests that its `api` resolves.

#### How the rules are enforced

- `cargo repo-check plugins` (part of `just arch` and of CI, continuous integration) fails in four cases: a crate links another plugin's crate that is in no required `api` contract; a plugin names a class whose `class` contract it does not require; code that a game runs uses components by name (`get_component_property`, `call_component_method`, `to_json`); or an `api` is declared for another plugin's class. `architecture/plugin-access-allowed.txt` lists the permitted exceptions, with reasons, and may only shrink.
- `plugins/installed/tests/plugin_api_costs.rs` calls each API for ten thousand objects and fails when a call allocates memory or, in an optimized build, when others pay several times what the owner pays. A new `api` contract needs a case there, or a stated reason why not. CI runs this test unoptimized on every pull request (`plugin-costs`), so timing is checked only where you run it with `--release`. Do that when you change an API.

## Component classes

A *component class* is a type of data that can be attached to an object in a scene. A plugin registers each class with `p.components().class::<T>(ClassSpec { requires, systems, actor, gpu, streams, solid, one_server, presentation })` (`engine_backend::scene::class_spec`). The main fields are as follows.

**`requires`** lists classes that are placed together with this one. Placing the class (`pulsar_world_registry::place_component`, used by the editor's Add Component and Create entries and by a script's `attach_class`) attaches each required class that the object lacks, as its own component instance nested under it. Loading a level never places components. The loader accepts a requirement only for a class whose plugin provides it in a `class` contract that the requiring plugin's descriptor requires (`required_class`). An optional one whose plugin is absent is skipped. Refusals appear in `class_problems()`.

**`systems`** declares work done every frame, written as `System::new(label, run).after(&[..]).before(&[..])`. Systems are ordered around the engine's component lifecycles (`systems::COMPONENTS`) every frame by `tick_live_components`, and they run while the class is registered. A label that no registered system has orders nothing, which covers an optional plugin's system. A cycle is reported. Systems run only while a game plays. One that also has something to show before Play, such as the weather that a game begins with, adds `.while_editing(waits)`. The editor then runs it when the world was written or the view moved. While `waits` returns true for the world, for example because a thread has not answered yet, it runs in every frame that a viewport draws. When nothing changes and nothing waits, no system runs and the viewport can rest. `ctx.runtime.kind()` tells the system that nobody plays, and `delta_seconds` is then the real time since the last frame.

**`actor`** gives the class a lifecycle (`construct`, `begin_play`, `tick`, `end_play`), as `Some(ActorTable::of::<T>())` or `of_world::<T>()`. This is a registry of its own and never consists of reflected methods (see [Component lifecycle registrations](#component-lifecycle-registrations) and the [ECS page](/docs/engine-dev/scene-data/ecs)).

**`gpu`** declares the class's source rows and their join (a `SceneRowsRegistration`).

**`streams`** set to `Some(reach)` lets a streaming level remove an object carrying the class from the world while it is far away. `reach` is how far the component matters around its object; `None` means this is not known, and the object stays. Leave the field out for a class with state or behaviour that must continue while unseen ([Level streaming: ordinary objects by distance](/docs/engine-dev/scene-data/level-streaming)).

**`solid`** takes the place of `streams` for a class that bodies stand on or run into. Its reach is in metres, whatever the object's scale, and a streaming level keeps such an object in the world wherever a body is or is going. A plugin that moves falling or walking objects itself, without the physics plugin, registers them with a `StreamingBodiesRegistration`, and holds them still where ground is still to come (`SolidSource::all_coming`, see [Ground under bodies](/docs/engine-dev/scene-data/level-streaming#ground-under-bodies)).

**`presentation`** controls how the class appears in the editor. `Facade` shows one card in the inspector and one entry in the component tree for the class and its nested members, with each member's properties forming a section of the card. The members remain real components of their own plugins, and the script interface consists of the facade's properties and methods. `Internal` is for a class that the plugin creates itself on objects of its own, which the editor does not offer (such as the saved state of `pulsar.fluids`).

The classes of a disabled plugin load as `UnresolvedComponent`s. Their data is kept, and they are saved back unchanged. A working example of these features is `plugins/vendor/character` (`pulsar.character`), a facade over a skeletal mesh, an animator, a character controller and the player's input, whose system `pulsar.character.move` drives the controller after input and before physics. It is tested in `plugins/installed/tests/integration/character.rs`.

## Where a plugin meets the kernel

The core and editor crates, together called the *kernel*, know nothing about any particular object kind, subsystem or tool (this is checked by `just arch`; see the [crate layout](/docs/engine-dev/foundations/crates)). Everything a plugin adds therefore goes through a registration that its root submits. Besides the rendering, scene and editor registrations above, the kernel offers the following extension points (seams) for things that it once named directly.

### Game sessions and input

- **`ControlRotationRegistration`** (`engine_backend::scene::game_hooks`) says who owns a pawn's control rotation (a *pawn* is the object a player controls): the input action that turns it (`look_action`) and how far a value of that action turns the view and between which pitch limits (`turn` to `ViewTurn`). These come from the same state that the tick's own look processing reads. The character plugin uses it (`add_look`, `look_degrees_per_unit`, class contract 3). The frame's late look update combines it with `LookSourceRegistration` (`game_hooks::pending_view_turn`).
- **`LookSourceRegistration`** (same module) says what value a pawn's input action takes for pointer motion alone, when this can be told ahead of the tick that evaluates it (linear modifiers, no trigger and no other device). The input plugin uses it (`InputSystem::pointer_value`).
- **`GameQuestionRegistration`** (`engine_backend::services::game_line`) defines what a running game can answer about its world to the editor that started it with Build & Run. `answer` receives the world between two ticks, whether or not the game is paused. A panel lists the `games()` and calls `ask`. Only a run started by the editor gives a game such a line.
- **`GameSessionRegistration`** (`engine_backend::scene::game_hooks`) is a plugin's part in a game session (`begin`, before classes link, and `end`) and in the local player's possession of a pawn (`possess` returns the instance it attached, and the driver detaches it). The input plugin uses it for its mapping.
- **`GameProcessRegistration`** (`engine_backend::scene::game_process`) is for something that lives as long as the game's process, such as a store's connection. `start` runs in a game with a window of its own, before the window and the renderer exist, because a store's overlay has to be there before the renderer is made. It can answer `GameStart::Leave`, and the process then ends. `stop` runs after the last save is written. Play In Editor, a headless run and a dedicated server do not call it. The Steam plugin uses it.
- **`SaveFilesRegistration`** (same module) is told when the game has `written` or `deleted` a save file of its own, with the folder and the file's name. The call comes on the thread that writes saves, after the file is on disk. The Steam plugin uses it to copy saves to Steam Cloud.
- **`SessionServiceRegistration`** (`pulsar_sessions`) is a service that brings the players of a game together: it announces a hosted game, finds and joins those of others, brings invitations and may carry the traffic. The Join Codes plugin uses it, and a store's plugin offers its lobbies through it. See [session services](/docs/engine-dev/multiplayer/multiplayer-game#session-services).

### Scene, files and assets

- **`ViewModifierRegistration`** (`engine_backend::scene::view_modifier`) changes the view a game frame is drawn from, after the camera has been chosen (a pushed camera, the view target's, or the world's). `apply` reads the world and changes the pose and field of view only, so no `Transform` is written and gameplay still sees the chosen camera. The camera rigs plugin uses it for camera shake. It applies to the game windows, the headset and Play In Editor, not to the editor viewport.
- **`SceneRowsRegistration { derivation: None }`** (`engine_backend::scene`) declares source rows that another kind's join reads, such as physics' water hitboxes.
- **`FileProvider`** (`engine_fs`) lets the plugin provide files to every project at `plugins/<display name>/` (the engine's own are at `plugins/Pulsar/`, and the plugin ID still resolves as a legacy alias). The files can come from any source, and the plugin changes them at run time through the `PluginFolder` capability it is given. Nothing else writes there. See "Plugin folders" on the [filesystem page](/docs/engine-dev/foundations/filesystem).
- **`AssetChangeKind`** (`engine_fs::watchers`) says which files changed on disk count as an asset update of which kind, such as the animation plugin's files or the materials' images.
- **`RecordMigrationRegistration::retired_fields`** (`pulsar_class::records`) lists fields that a plugin's classes no longer use, which are removed from saved data. For your own component, mark the change on the class instead. See [component versions](/docs/engine-dev/scene-data/component-versions).
- **`WorldSettingField`** (`plugin_editor_api::world_settings`) is a setting that the plugin keeps in each level's `world_settings`, edited by kind in World Settings (the input mapping and gravity are examples). The kinds are `Toggle`, `Switch`, `Number`, `Choice`, `Presets`, `Vector3`, `Text` and `AssetPath`. `Choice` shows a button for each of a few numbers. `Presets` shows buttons that each set several other fields at once. A preset stores nothing itself, and its button is lit only while those fields have its values.

### Traits, roles and scripts

- **`RoleRegistration`** (`pulsar_traits::roles`) declares a gameplay role: its trait, its World Settings key and its spawn order. See "Roles" on the [traits page](/docs/engine-dev/gameplay/traits).
- **`TraitImplementerSource`** (`pulsar_traits::sources`) is a kind of trait implementer: which files it reads and what they declare, or the implementers it lists (as Blueprints do).
- **`NativeTraitImpl`** (`pulsar_traits::implements!`, in `pulsar_traits::sources`) says that a component class implements a trait through its registered methods.
- **`ScriptFunctionsRegistration`** (`pulsar_world_registry`) adds functions for scripts and Blueprints that belong to no component, such as physics' `physics::raycast`, as `NativeFn`s under the plugin's namespace. A disabled plugin's functions are absent. To give a function several outputs, return a tuple and name each element in the `outputs` attribute, such as `"hit,object,point"`. The Blueprint node then has one output pin for each name. A component's own functions are its `#[component_methods]`.
- **`Language`** (`pulsar_language`) registers a language once: its ID and display name, file extensions, the marker files of its classes (`class_markers`, which make a directory a class of this language), an optional `ScriptLanguage` compiler and an optional `LanguageServerSpec`. The host routes files, classes, compilers and servers through `LanguageRegistry` and names no language. The rule of one language per class is `pulsar_class::language`, and a standard server settings group is derived from the registration. A disabled plugin's language, markers and server are absent. This registration replaces `LinkedScriptLanguage`, `EditorPluginScripting` and a no-editor provider. To write a language plugin, including the `ScriptLanguage` contract and `ModuleBuilder`, see [script languages](/docs/engine-dev/gameplay/script-languages) and the `/add-language` skill.

### Editor tools, AI and platforms

- **`EditorToolRegistration`, `TitleBarItemRegistration`, `AccountMenuItemRegistration` and `ProjectOpenedRegistration`** (`ui_common::editor_tools`) give an optional editor tool its status-bar button and Tools menu entry, title-bar item, account-menu entry and loading-screen step. The engine's own tools use them with `engine_origin!()`.
- **`AgentProviderRegistration`** (`agent_chat_core`) registers a chat provider.
- **`PlatformSupport`** (`pulsar_platforms`) is implemented by the `platform_*` plugins for a build target platform. It states which targets it handles; what a build of them needs (a requirement may offer an `Install`, which the build window runs only when the user clicks it); the settings Cargo needs; the package Cargo builds in place of the project's, with the platform's entry point (`prepare`, through `pulsar_platforms::entry`); how a finished build is packaged into what a device installs (`package`, such as an APK, an `.app` or a desktop folder); how devices are discovered; and how the result is installed, started and watched (`ship`, `RunningGame`). See "Target platforms and devices" on the [gameplay page](/docs/engine-dev/gameplay/gameplay).
- **`Publisher`** (`pulsar_platforms`) is a store or host that a build can be uploaded to, chosen from the button at the right end of the editor's title bar. It has an ID (also the owner of its project settings), the platforms it accepts, what is still missing (`requirements`; the entry stays greyed until nothing is), where it would upload (`destination`, shown in the confirmation) and the upload itself (`publish`). Publishing runs the selected build configuration, which must build and pack content, then passes the packages to the publisher on an editor task with its own log. It is configured in Project Settings > Plugins, and the `publisher_*` plugins implement it.
- **`ShippedFilesRegistration`** (`pulsar_platforms`) adds files beside the program of a packaged game, for a platform. It is for files that depend on the project's settings, such as a store's library from the developer's own SDK. Files that every game with the plugin needs belong in the descriptor instead.
- **`engine_state::NewProjectContent`** is supplied by the host and says what a new project starts with (the editor binary's default level and its assets).

A plugin also owns the closure-ledger rows for what it ships (`plugins/vendor/<dir>/ledger.toml`), and `cargo test -p scene_inventory` checks every installed plugin's ledger together with the engine's.

### Render graph nodes

A *render graph* describes the passes that draw a frame and how data flows between them. A plugin's passes reach render graph assets through its `RenderFeatureRegistration`. Each pass is a node that its feature registers, so a `.rendergraph` file can contain it, with pins that are the ports the feature declares (see "Plugin nodes" on the [render graph page](/docs/engine-dev/rendering/render-graph)). The nodes of a disabled plugin are absent, and a graph that names one reports `missing node `<kind>` (plugin <id> disabled)`. The node registry follows `pulsar_plugins::generation()`.

### Starter content

A plugin that offers downloadable content, such as a pack of assets, registers a `ui_level_editor::extend::StarterContent` from its root's `editor.rs`. This is not a Create entry, since Create adds one object to the level. The registration declares:

- its pinned files (`files`: a URL and SHA-256 hash for each, either one archive or the images themselves) and a limit for all of them (`max_bytes`);
- the licence shown to the author (`license`, `license_url`);
- the `destination`, relative to the project;
- `install`, a function that turns the verified downloads into files written under the destination (through `engine_fs::virtual_fs`).

The editor shell handles the rest: downloading on a worker thread with progress and cancellation, verifying the checksum, reporting the phase (`Downloading`, `Verifying`, `Installing`, `Done`, `Failed` or `Cancelled`) read by the Tools > Starter Content menu and the final notification, and reporting failures. The content is listed in the catalog as `editor.starter_content`. The shell knows about no particular pack; the first user is the sky plugin's public-domain (CC0) panoramas (see [sky](/docs/engine-dev/rendering/sky)). Tests are in `extend/starter_content.rs` (checksum, cancel, limit, failure and success against a loopback server) and `plugins/vendor/sky/tests/starter_content.rs`.

### The catalog

The engine can list everything that every plugin contributes. To make this possible, every registration type can summarize itself with `pulsar_plugins::Contribution` (a category such as `render.features` or `editor.create_entry`, a stable ID, a label and its origin). Each type is declared with `pulsar_plugins::registration!(T)`, which also lists it as a `ContributionSource`. The catalog can therefore read every registration type linked into the binary without depending on any of their crates, and the summaries come from the registrations themselves.

`plugin_manager::CatalogSnapshot::snapshot()` (or `PluginManager::catalog()`, which includes the loaded plugin libraries) combines:

- each installed plugin's descriptor, whether the project enables it, its root crate and its contributions (a render feature registration carries each feature, the nodes it registered in `CatalogPlugin::feature_nodes`, and the scene buffers it reads in `render.reads`); each requirement with the plugin meeting it, or the named activation problem; who requires the plugin; and each read linked to its provider (`ContractLink`);
- `engine`: the engine's own registrations (with `engine:<package>` origins), labelled as the engine's;
- `unknown`: registrations with any other origin, each of which is a problem;
- `problems`: unknown origins, duplicate IDs, reads of a buffer that nobody provides or that the reader does not require, and undeclared trait uses and definitions;
- `activation`: the project's resolution, with its problems and absent optional contracts.

The Extensions window (`ui_plugin_manager`) reads only this snapshot, through its model that has no GPUI dependency (`ui_plugin_manager::model::Extensions`), so its list, counts, filters, dependencies and enabled states cannot disagree with one another.

Each row of the list says what the plugin does, with the first sentence of its description. A row has a mark only when the state matters: the plugin is off, has an update or needs attention. The list has three groups, and you can close each one:

- **Needs attention** holds every entry with a problem.
- **Installed** holds the packages, the project's own plugins and the loaded plugin libraries.
- **Comes with Pulsar** holds the other plugins and the engine.

A search shows one list without groups, so that the best match is first. A match in the name comes first, then a file type, then the description, then anything else. A language adds its file types to the catalog, so a search for `.json` finds the plugin of that language.

The page of a plugin with settings has a **Settings** button, which opens the plugin's page in the settings. If the plugin has settings in both windows, the button asks whether to open **Editor Settings** or **Project Settings**.

`pulsar_plugins::contributions()` lists every linked registration, and `active_contributions()` lists those that the registries currently hand out (none from a disabled plugin). A new registration type implements `Contribution` next to its definition and uses `registration!`; `Registration` is never implemented by hand.

## Component lifecycle registrations

A class's lifecycle is registered separately and never consists of reflected methods. Setting `ClassSpec::actor` makes `Components::class` add an `ActorRegistration` (category `component.lifecycle`, with the plugin root as origin). It is switched on and off with the class (`class_enabled`: a disabled plugin's table is not handed out or driven), and the world runtime carries it across plugin libraries (`ABI_VERSION` 9, with the fingerprint covering `ActorRegistration` and `ActorTable`).

A class that uses `#[register_component_runtime]` gets its table from the macro instead (`EngineActor`, registered at link time and still gated by the class name). The raw `inventory` tick registration no longer exists. An audit, `pulsar_world_registry::find_lifecycle_problems`, is run over every installed class in `plugins/installed/tests/projects/lifecycle.rs` and fails when a reflected method or script native is named `construct`, `begin_play`, `tick` or `end_play`.

## Plugin libraries

A plugin built as a library exports its root's `build` function, the same function that a static build links. The crate built as a `cdylib` (a plugin's root, or a bundle crate linking several roots) calls `pulsar_plugins::export_library!()` once. The library then exports, as plain data (`pulsar_plugins::library::FfiLibrary`), every linked root's descriptor and the registrations that its build added in the library's copy of the code.

The plugin loader imports this data after attaching the library's world crates (`plugin_manager::attach::import_plugins`). Each descriptor joins the installed set and each registration joins the store. A registration is taken as the host's type for its category only when both copies agree on the type's **layout fingerprint** (`library::fingerprint`: type name, size, alignment, category and the type's contract `VERSION`). A registration with another layout, or of a category that the host does not have, is refused by name. This is tested by `plugin_manager/tests/world_component_plugins.rs` (`a_library_registers_through_its_root_build`, built both together and separately).

Libraries have known limits:

- They are never unloaded.
- The host and the library must come from the same compiler, which is checked with a hash of the `rustc` version.
- The fingerprint sees only size, alignment and name. A change that keeps all three, such as reordering fields of the same size, must therefore raise the type's `VERSION`.
- A library links its own copy of every crate, and only the world crates and Helio share their process-wide state with the host (through their runtimes and `helio_core::runtime`).

### Shared libraries: one copy of each framework per process

Rather than embedding a copy of each framework in every plugin, the editor and every plugin library link the frameworks as **shared Rust dynamic libraries** (with `-C prefer-dynamic` in `.cargo/config.toml`). The standard library is shared too, so `std-<hash>.dll` ships beside the executable. Each shared library lives in, and is built and released from, the repository that owns its contents. In dependency order they are:

| Library | Repository (path) | Contains |
|---|---|---|
| `wgpui_dylib` | WGPUI (`crates/ui/wgpui/dylib`) | `gpui-ce`, wgpu, zlib |
| `ui_dylib` | WGPUI-Component (`crates/ui/wgpui-component/crates/ui_dylib`) | `ui`, tree-sitter |
| `profiling_api` | Pulsar-Profiling (`crates/external/pulsar-profiling/crates/profiling_api`) | The profiler's public API (dependents name it `profiling`), SQLite |
| `reflection_dylib` | Pulsar-Reflection (`crates/external/pulsar-reflection/crates/reflection_dylib`) | `pulsar_reflection`; with `gpui`, on top of `ui_dylib` |
| `scenedb_api` | SceneDB (`crates/scenedb_api`; on the `shared-dylib` branch until pushed) | `pulsar_scenedb` |
| `helio_dylib` | Helio (`crates/renderer/helio/crates/helio_dylib`) | Helio's kernel crates |

#### A game links no user interface framework

`reflection_dylib` always sits on top of `profiling_api`, because both contain serde, once_cell and other crates that must come from one library. The two user interface libraries enter below `reflection_dylib` only through its `gpui` feature (GPUI property editors, `pulsar_reflection/prims-gpui`). Editor-side crates turn that feature on: `ui_common`, `plugin_editor_api/shared-dylibs`, `helio_dylib` (which links `wgpui_dylib` itself) and `sdk_roots`. Never turn it on in `[workspace.dependencies]` or in a crate that a game links, because Cargo features only add up, and games inherit the workspace's features.

`scenedb_api` names no wgpu library. In the editor its `wgpu` is the one in `wgpui_dylib`, reached through reflection. In a game it is linked into `scenedb_api`, so its manifest lists the same wgpu features. A build that contains no editor crate therefore produces shared libraries without any user interface under the same file names. In a single target directory, switching between such a build and the editor rebuilds `reflection_dylib` and everything above it, and two toolchains sharing the directory break each other (error E0514; a project outside this repository does not pick up `rust-toolchain.toml`). A dependency graph that puts wgpu into two libraries fails to compile with "only shows up once". To check a game, run `cargo tree --target <triple> -e normal,build -i gpui-ce`, which must match nothing.

#### `profiling_api` and `profiling_impl`

`profiling_api` is a **native module**: it holds only the public types, signatures and function tables. The function bodies and the profiler's state are in `profiling_impl` (`crates/profiling_impl`), a `cdylib` that nothing depends on. The first call loads it from beside the executable, or from one folder up (see `crates/external/pulsar-profiling/crates/pulsar_boundary`), so every program that links `profiling_api` needs it there. Build it in the same Cargo invocation as the programs that load it (`plugin_builder`, `IMPLEMENTATION_LIBRARIES`); `cargo test` does not build it. A change to a function body rebuilds only `profiling_impl`, but after a change to a shared type you must rebuild both.

#### Rules for shared libraries

A library depends on the libraries below it (as git dependencies, which this workspace redirects to the local checkouts) and links them in code (`use x as _;`), so that each crate is in exactly one library. In addition:

- A library pins the set of features that every consumer builds with. Features are additive, so a consumer that needs one more builds a different crate.
- The editor and the plugin libraries are built in one Cargo invocation (`tools/plugin_builder`).
- A native C library inside a shared library has its API exported with `/EXPORT` directives (`build.rs`, `native_exports/*.txt`), because callers outside the library could not otherwise link it (the symptom is `unresolved external symbol`).
- A crate that links a shared library must not be a `cdylib`, unless it is a plugin root built with `--features dll`. The `shared-dylibs` feature of `plugin_editor_api` links them for a plugin library.
- A library's list of exported native symbols is generated from the native crate's bindings. Remove any name that the linker reports as undefined (a compile-time feature that is turned off), and regenerate the list when the crate's version changes.

### One library per plugin

The editor loads every first-party plugin except `render_bps` from a library of its own, so that a plugin's memory, including any leaks, can be attributed to its library. The library is the plugin's **root crate** built with its `dll` feature, so each plugin's own repository builds and releases it:

```toml
[lib]
crate-type = ["cdylib", "rlib"]
[features]
dll = ["editor", "dep:plugin_editor_api", "plugin_editor_api/editor"]
```

```rust
#[cfg(feature = "dll")]
plugin_editor_api::export_library_plugin!();   // or export_plugin_build!() beside the root's own export_plugin!
```

The command `cargo build -p <root> --release --features dll` writes the library. Without `dll` (as in a game or the installed set), the root exports no symbols, so many roots can link into one binary. The macro exports the root's descriptor and registrations (`pulsar_plugins::export_library!`), an empty editor plugin named after the descriptor (because the loader requires an entry point) and the attach entry points described below.

#### The plugin builder

`cargo run -p plugin_builder` builds the editor and every plugin root with `--features <root>/dll` in a single Cargo invocation, so that features are resolved once, which the loader's layout checks need. Its flags are `--release`, `--only <id>,..`, `--out <dir>`, `--no-host` and `--check`. It warns about a plugin whose root `Cargo.toml` does not set `repository` (see [Present a Plugin to Its Users](/docs/engine-dev/how-to/plugin-page)).

It copies each library to `<install>/plugins/editor/<root>.<ext>`, registers it in `plugin_integrity.json` and `plugins.lock.json` (through `pulsar_install_layout`, with records `local:<plugin id>`) and checks each one again against the manifest. `<install>` is the `--out` folder, or else `PULSAR_INSTALL_DIR` (which the engine honours first), or else the folder of the editor executable. `plugins/linked` is what the editor links (`render_bps`), while `plugins/installed` still links every plugin for games and tests.

#### State a library shares with the host

Because a library links its own copy of every crate, each `static` variable exists once per copy. State that must be unique in the process is attached to the host's copy before the library runs any code (the loader calls each `_plugin_attach_*` entry point first):

- **The parking lot** (`parking_lot_core`, vendored in `crates/third-party/parking_lot_core` and patched), which tracks threads waiting on locks. A thread parked in a library's own table was never woken when the host unlocked a lock that they shared (the settings database or the world registries), which hung the editor when the Extensions window opened. The table of parked threads and the thread count are now the host's (`_plugin_attach_parking_lot`; a library built from other sources is refused with `ParkingLotRefused`).
- **Helio** (`helio_core::runtime::Shared`: the shader hot-reload registry and watcher, the driver pipeline caches, and the compile and upload counters) and the host's task host, so that the library's threads and jobs are [editor tasks](/docs/engine-dev/foundations/editor-tasks) rather than raw threads (`_plugin_attach_helio`, `HelioRuntimeRefused`). `helio-core/tests/runtime_statics.rs` fails on a Helio `static` that is not in `runtime_statics_allowed.txt`.
- **The settings database** (`engine_state::settings::global_config()` resolves to the host's manager once bound), the world crates, the profiler and the event bus.
- **WGPUI's ID sequences** (images, surfaces and invalid entities), in its shared runtime. A counter in each copy once handed the host and a library the same image ID, and the renderer showed one picture in place of the other.
- **`engine_state`'s `EngineContext`** (`_plugin_attach_engine_state`). A service with state for the whole editor keeps it there: `EngineContext::shared::<T>()` is the one `T` of the process, whereas a `static` would be empty in every library. Examples are `scene_directory` (the open levels that a panel can look into) and `game_line` (the running games).

Some per-copy state is known not to be shared yet: `engine_state`'s `PLAYBACK_HOST` and plugin-settings `STATE`, and the write lock of the settings file. Audit a library's reads of `engine_state` before relying on them.

### Linked mode

Linked mode builds an editor with every plugin inside its executable instead of loading `plugins/editor/*.dll`. It is optional; the default build is the library setup described above. Build it with `cargo build --release -p pulsar_engine --features link-plugins` (`just build-linked`), or run it from the repository root with `cargo run --release -p pulsar_engine --features link-plugins -- --project-path <project>` (`just run-linked --project-path <project>`). It links the same set that the plugin builder turns into libraries (`plugins/installed` with its `editor` feature, generated from the descriptors), plus `render_bps`.

**How it works.** `pulsar_engine`'s `link-plugins` feature is `linked_plugins/all`. `plugins/linked`, the host that always links `render_bps`, then also depends on `installed_plugins` with `editor`. Core and editor crates still depend on no plugin; only this application crate does, through `linked_plugins`. Each root registers through its `build` (`pulsar_plugins::installed!`) exactly as a game links it. The editor providers of roots that have an `export_plugin!` register through their `builtin` feature (set in the workspace dependency features in `Cargo.toml`), which also drops the loader symbols so that many roots can share one binary.

**One copy of everything.** The framework libraries (`wgpui`, `ui`, `profiling`, `reflection`, SceneDB and Helio) remain shared dynamic libraries beside the executable, so a linked plugin and the editor use the same copy of each. Since every plugin is in the executable, there is also only one copy of each plugin's own statics, so no `attach_*` hand-over is needed for a linked plugin, and none runs.

**The loader.** `plugin_manager` knows what the executable links (`linked_plugins()`, the `installed!` registrations in the binary) and does not load a library for a linked plugin, so a `plugins/editor` folder left behind by `just plugins` is harmless:

- Before loading, a library is matched to a linked plugin by the install's lock file (`plugins.lock.json`, `local:<plugin id>`) or by its name (`<root crate>.<ext>`), and a match never reaches the operating system's loader.
- After loading, any linked plugins named in a library's exported descriptors are dropped from the import (matched by descriptor ID, whatever the file is called). A library with nothing left is not installed (`PluginManagerError::AlreadyLinked`).
- A plugin that exists only as a library (installed from the hub or from a third party) matches neither and loads as usual. The default editor links only `render_bps`, so nothing else changes for it.

The log reports this with lines such as `plugins linked into the executable: ...`, `not loading <file>: its plugin <id> is linked into the executable` and `<n> plugin librar(ies) to load ..., <m> skipped because their plugins are linked`. The load report shows `LibraryOutcome::Linked`, the `plugins_list` MCP tool shows `plugins_linked`, a `linked` flag for each plugin and the skipped libraries, and the loading screen's Plugins step reads `<n> plugin librar(ies), <m> linked`.

**The same libraries work either way.** Plugin libraries built for the default editor load in a linked editor (the shared libraries have the same file names and hashes), and the reverse, because both builds resolve the shared crates through `tools/workspace_hack`, which pins them for the union of the plugin builder's build and the linked build (`hack_gen` includes `pulsar_engine/link-plugins`). After adding a plugin, regenerate it with `cargo run -p hack_gen`.

**Running it.** `just run-linked --project-path <project>` is the easy way, because `cargo run` puts Rust's `std` and the shared libraries on the `PATH`. A direct launch of `target/release/pulsar_engine.exe` needs `std-<hash>.dll` beside it (`just build-linked` copies it from the toolchain, as `plugin_builder` does), the six `*_dylib` libraries and `DirectML.dll` (Cargo puts those there), and the repository root as the working directory (or `PULSAR_INSTALL_DIR`). Without `std-<hash>.dll`, Windows reports it as not found (exit code `0xC0000135`). This has been verified on Windows: the editor starts, the loading screen reads `0 plugin librar(ies), 35 linked`, the project opens, the level editor lists its scene and component classes, the viewport renders, and Build & Run packs (including the linked languages and record migrations), builds and runs the game.

**Tests.** `cargo test -p linked_plugins --features all` checks that the linked set equals the installed set. `cargo test -p plugin_manager --test linked_libraries --lib linked` checks that the linked plugin wins, that the library with the same ID is skipped and that an unknown library still loads.

**Costs.** There is one binary and no plugin libraries to build or keep in step with the editor. On the other hand, a plugin's memory can no longer be attributed to it separately, and the editor relinks whenever any plugin changes. The nightly build keeps testing the library setup.

### A library built against another SceneDB

A plugin library built against a different SceneDB `runtime::ABI_VERSION` from the editor's is refused when loaded (`scenedb_impl/src/runtime.rs`) rather than run. Rebuild every plugin with `cargo run -p plugin_builder`. Linked mode has no library to refuse. Note also that a material row's texture field is a handle (an ID and a generation), not a position in a table, so read it through `scene_texture_*` (in the materials API's WGSL; see the [texture streaming page](/docs/engine-dev/memory/texture-streaming)).

## A project's own plugins

A project can add to the engine without changing it, by placing a plugin folder in the project at `<project>/extensions/<folder>/`, containing `pulsar-plugin.toml` and the root crate's `Cargo.toml`. It is written like an engine plugin (see [The root crate](#the-root-crate)), and `plugins/examples/tint/README.md` says how to start from a copy of the example plugin. The module `pulsar_project::local_plugins` handles discovery and consent. The folder is deliberately not named `plugins/`, which in every project is the virtual folder of files provided by plugins.

### Consent

A plugin is native code: building it runs its build script, and the game runs it with the user's rights. For this reason the user must allow it. `TrustStore` (in the application data folder, in `project_plugin_trust.json`, keyed by the canonical project folder; nothing inside the project counts) records which projects the user has allowed. Until a project is allowed, the generated game does not name its plugins, so Cargo never reads them. Permission is given once per project folder, and later changes to the plugins are not asked about again. You allow or stop it in the Extensions window. `pulsar package` refuses to build without permission unless it is given `--allow-project-plugins`.

The same permission covers the libraries of a project's native extension crates (`native/<crate>/`). A game that runs from the project loads them only once the project is allowed, and its log says when it left some out. The list itself is in the crate `pulsar_project_trust`, so that the editor and the game read the same one.

### In a game

`sync` adds each usable, enabled plugin to the game crate as a path dependency (`use root as _;`), so Play, Build & Run and packaging link it, using the project's own target directory. `Pulsar.toml` `[plugins]` turns one off, and `requires` pulls in the engine providers it needs. Take engine crates with `{ workspace = true }`.

A plugin is considered broken if it has a bad descriptor or manifest, uses an engine plugin's ID or crate name, depends on an engine crate that the software development kit (SDK) does not give to games, or declares a `[workspace]` or inherited package fields. A broken plugin is left out and reported as a problem (in the build log, the Problems panel and the Extensions window), and the project opens and builds without it. A compile error in a plugin fails the game build, just as one in `src/` does.

Without the editor support described next (that is, in an installed editor, or when the plugin is not set up as a library), the plugin's components cannot be placed. In either case, code in `src/` gets no `crate::plugins` re-export of them.

### Loading them into the editor

This is handled by `pulsar_project::local_plugins::editor` and `ui_core::app::project_plugins`.

**Opening a project never builds anything.** After the editor's plugins are installed (and after Allow or Refresh in the Extensions window), an editor task loads each enabled plugin whose library was already built from the same key: the files in its folder, the engine version, the toolchain and the profile (`library_key`; the key is stored in a file beside the library). Any other plugin shows "needs building" in the Extensions window and the Problems panel.

**Building** happens only through "Build for the editor" in the Extensions window, because it temporarily edits the checkout's `Cargo.toml` and `Cargo.lock`. The window names the plugins that the button would build. A plugin that cannot be built is listed apart, with the reason and the step that helps. An unchanged plugin is not built again. Building is refused while either file has uncommitted changes or while a Cargo build holds a lock on the target directory (a different target directory is not seen).

**If a build is killed**, the files are safe: the builder keeps copies of both in a journal in the application data folder (`engine_fs::edit_journal`), and the next editor start or build restores them. A manifest that someone else has changed since is left alone and reported.

**Permission** is the same as for the game (`TrustStore`). Without it nothing is built or loaded, and it is checked again after the build.

**A source checkout is required.** A library's symbols carry hashes that depend on the Cargo workspace it was built in, so it must be built in the workspace that the running editor's shared libraries came from. That is the checkout the editor was compiled from (found by the path it was compiled at), with its toolchain, and the editor's target directory and profile (taken from the executable's path). An **installed editor cannot do this**, because it ships no engine workspace (`Cargo.toml`, `Cargo.lock` and the crates at their paths), and the exported SDK is a different workspace with different hashes. It says so and loads nothing, as does a static-bundle editor, which has no shared libraries to link.

**The build command** is `cargo run -p plugin_builder -- [--release] --plugin-dir <folder> --out <app data>/project_plugins/<project>/<root crate>`. The folder is copied to `plugins/.project/`, listed among the root `Cargo.toml`'s members, and built with the plugin builder's selection, without the editor. Afterwards the added lines, the copy and the changes to `Cargo.lock` are undone. A plugin that would change the features of a package used by the shared libraries is refused before anything is built, since building it would rebuild those libraries under the running editor. The plugin's folder must contain all of its crates.

**The plugin must be set up as a library**, like an engine plugin (see [One library per plugin](#one-library-per-plugin)): `[lib] crate-type = ["cdylib", "rlib"]`, a `dll` feature (`dll = ["dep:plugin_editor_api", "plugin_editor_api/editor", "plugin_editor_api/shared-dylibs"]`, with `plugin_editor_api = { workspace = true, optional = true }`) and `#[cfg(feature = "dll")] plugin_editor_api::export_library_plugin!();` in its `src/lib.rs`.

**Loading** is done by the plugin loader (which checks the integrity manifest and the engine and compiler versions), with stricter rules: the library is refused as a whole if it exports another plugin, or a registration that this engine reads differently (`PluginManager::install_project_plugin`). A loaded library is never unloaded, and `pulsar_plugins::restrict_to_project` turns it off in every other project opened by the same process. Restart the editor to load changed plugin code.

**Levels** that use a component from a plugin that is not (yet) loaded load it unresolved and save it unchanged. A level opened before the plugin loaded is opened again to make those components live.

Progress and problems are **shown** in the Tasks window (with Cargo's output in the task's log), the Problems panel and the Extensions window.

**Not supported** are editor tools. Plugins marked `editor_only` are still refused, and an `editor` feature that needs editor crates that the SDK does not give to games fails the game build.

## A vendor's files

A plugin that needs files it may not carry, such as a vendor's SDK under the vendor's own licence, lists them as `[[external]]` entries in its `pulsar-plugin.toml`. The repository never holds the files themselves.

```toml
[[external]]
id = "sdk"
name = "Example SDK"
vendor = "Example Corporation"
version = "1.2.3"
url = "https://example.com/sdk/1.2.3"      # the vendor's own https address of this version
license = { path = "LICENSE.txt", size = 1200, sha256 = "..." }
files = [
    { path = "include/example.h", size = 900, sha256 = "..." },
    { path = "bin/example.dll", size = 5000, sha256 = "...", os = "windows", ship = true },
]
notices = "NOTICES.txt"                    # optional, in the plugin's folder
```

**Licence first.** The plugin's entry in the Extensions window has a "Files from its vendor" part. Its button opens the licence, read from the vendor, with a notice that Pulsar is not affiliated with them. The files are downloaded only after the user ticks the box and presses the button (`pulsar_project::external`, `ui_plugin_manager::license_window`). A new licence text or version is asked about again.

**Pinned files.** A file whose size or SHA-256 differs from the descriptor is not kept.

**Plugins from packages.** A plugin that comes with a package shows the same part in the package's details, once you have allowed its code ([Packages](/docs/engine-dev/foundations/packages)).

**Location.** Files go to `<app data>/external/<plugin>/<id>/<version>/` (`pulsar_install_layout::external_dir`), never into a project. The plugin's build script finds them there. Until they are there, the plugin is left out of the game with a problem that says so, and the project builds without it.

**In a shipped game.** A file with `ship = true` is copied beside the program of a packaged game, with the licence as `Licenses/<plugin>-<id>.txt`. When the entry names `notices` (a text in the plugin's folder holding what the vendor requires a program shipped with its files to say), that is copied too (`pulsar_project::external::beside_game`, placed by `pulsar_platforms::folder::assemble`). A dedicated server gets none of these files.

## Credits

A `[[credits]]` entry (`name`, with optional `text` and an optional `logo`, which is a PNG, JPEG, WebP or SVG file in the plugin's folder) is shown in the About window and on the project's loading screen while the plugin is in the project (`pulsar_project::credits`, drawn by `ui_about::credits`). An engine plugin, or one that a game is to credit itself, also compiles the image in from its root `build` function (`pulsar_plugins::CreditLogo`). A project plugin's image is read from its folder, so the loading screen has it before any of the project's libraries are loaded.

A vendor's logo is the vendor's property and is not covered by the repository's licence. The plugin's repository says so beside the file, and a logo is added only where the vendor's terms allow it.

## Translations

A plugin ships its own text. The crate that draws the text (the root or its editor crate) has:

- `locales/<locale>.yml`, with flat `Key: text` lines, `%{name}` placeholders, and dotted PascalCase keys under the plugin's own group (`Mocap.Recorder.Start`);
- `rust-i18n.workspace = true` in its `Cargo.toml`;
- `rust_i18n::i18n!("locales", fallback = "en");` in its `lib.rs`;
- `rust_i18n::t!("Key")` where the text is drawn. `t!` gives a `Cow<str>`; call it while drawing, so that a change of language applies without a restart.

The files are compiled into the crate, so nothing is read from disk or installed beside a library. A locale with a region falls back to its language (`fr-CA` to `fr`), and a key that a locale lacks falls back to English, so a plugin need not ship every language that the editor offers.

The current locale is the Interface Language setting, which `ui_common::appearance` passes to `ui::set_locale`. It is a single static belonging to `rust-i18n`. A linked plugin shares it because it is in the executable. A plugin library sees it because both take `rust-i18n` from the shared libraries, which is why `dll` includes `plugin_editor_api/shared-dylibs`.

Identifiers are not translated (panel names saved in layouts, asset kinds, settings keys, component and pin names), and neither are file contents, log lines, or text that code or a test compares.

Some static English text is registered as data and also used as a key: setting labels and descriptions, property category headings, file type, editor and plugin names, and AI provider field text. It is translated where it is shown. The plugin's root `build` calls `pulsar_plugins::translations!(p)`, its `locales` key the translations by the English text, and lookups go through `pulsar_plugins::{translated_by, translated}` (`pulsar_plugins/src/translation.rs`; see "Translating static text" on the [settings page](/docs/engine-dev/foundations/settings)). The plugin manager lists this as "Translations". This has not yet been verified by a build or run.

`cargo test -p installed_plugins --test plugin_locales` checks that every key a plugin uses exists in `en.yml`, that other locales add no keys and keep the placeholders, and that every `dll` feature links the shared libraries. It also checks that every `locales` folder has every key in each language (`de`, `es`, `fr`, `ja`, `pt-BR` and `zh-CN`) and that plain English settings text has a translation. Known gaps are listed in the test (`INCOMPLETE`, `UNTRANSLATED_SETTINGS`) and may only shrink. These last two checks have not yet been verified by a run.

## Dynamic editor plugins

Plugins built as native Rust `cdylib` libraries are loaded at startup and **never unloaded**. The system that handles them spans two main crates.

### Architecture

`plugin_editor_api` is the software development kit that plugins are written against, and `plugin_manager` is the host inside the editor. The boundary between them is the edge of the dynamic library.

```mermaid
flowchart LR
  subgraph sdk["plugin_editor_api (SDK)"]
    s["EditorPlugin trait<br/>EditorHandle trait<br/>export_plugin! macro<br/>PluginMetadata<br/>FileTypeDefinition<br/>PluginError"]
  end
  subgraph host["plugin_manager (host)"]
    h["PermanentLibrary<br/>FileTypeRegistry<br/>EditorRegistry<br/>BuiltinEditorRegistry<br/>PluginToolBridge<br/>global() accessor"]
  end
  s <-->|"DLL boundary"| h
```

### Where the libraries live

The Pulsar Hub installs engines and the plugins and themes that they load. Both the Hub and the engine find paths through `pulsar_install_layout` (`crates/core/pulsar_install_layout`), so a plugin that the Hub installs is where the engine looks for it.

```
<app data>/themes/              one themes directory, shared by every install
<install root>/plugins/editor/  this install's libraries (per install)
    <plugin>.dll|so|dylib
    plugin_integrity.json       { file name: sha-256 hex }; the engine loads no library it does not list
    plugins.lock.json           what the Hub installed here: name, repo, version, file, registry
```

Plugins are installed per engine install, because a library loads only into the engine build it was compiled against, while themes are shared. The install root is `PULSAR_INSTALL_DIR`, or else the executable's directory (a development build that has `plugins/editor` only in the working directory falls back to that). `InstallLayout::register_plugin` adds a library's hash to the manifest and the lock file together. The engine rejects a library that the manifest does not list, so never copy one in without it.

### The permanent library pattern

The engine wraps `libloading::Library` in `ManuallyDrop`, so that `dlclose` or `FreeLibrary` is never called. This is the central safety guarantee of the system.

```rust
pub struct PermanentLibrary {
    library: ManuallyDrop<Library>,   // NEVER dropped
    path: PathBuf,
    sha256: [u8; 32],
}
```

Because a library is never unloaded:

- an `Arc<T>` can safely cross the library boundary, since the code that drops it stays in memory;
- the vtables of trait objects remain valid;
- function pointers remain valid;
- no bookkeeping with weak references is needed.

The cost is that plugins occupy virtual memory until the process exits, about 2 to 10 MB each.

### The plugin contract

Every plugin library exports two symbols through the foreign function interface (FFI), both generated by `export_plugin!`:

```rust
#[no_mangle]
pub unsafe extern "C" fn _plugin_create(
    theme_ptr: *const c_void,
) -> Option<&'static mut dyn EditorPluginFull> {
    // Leaks Box<dyn EditorPluginFull> — intentional, never freed
    // None: creating it panicked, which is reported as a failed load
    Some(Box::leak(Box::new(__PluginExport(MyPlugin::default()))))
}

#[no_mangle]
pub extern "C" fn _plugin_version() -> VersionInfo {
    VersionInfo::current()
}
```

`VersionInfo` carries the engine version (major, minor and patch) and an FNV-1a hash of the version of `rustc`, the Rust compiler. The engine checks it before loading and rejects a plugin built with a different compiler version, because type layouts may differ between versions.

### Key traits

**`EditorPlugin`** is the base trait that every plugin implements:

```rust
pub trait EditorPlugin: Send + Sync {
    fn metadata(&self) -> PluginMetadata;
    fn file_types(&self) -> Vec<FileTypeDefinition>;
    fn editors(&self) -> Vec<EditorMetadata>;
    fn on_load(&mut self) {}          // One-time init after DLL load
    fn version_info(&self) -> VersionInfo { VersionInfo::current() }
}
```

**`EditorPluginEditor`** provides editor factories, by registering them with `EditorFactoryRegistry` at startup:

```rust
pub trait EditorPluginEditor: EditorPlugin {
    fn register_editors(&'static self, registry: &mut EditorFactoryRegistry);
}
```

**`EditorHandle`** manages the lifecycle of one open editor, wrapped in a GPUI `Element`:

```rust
pub trait EditorHandle: Send + Sync + 'static {
    fn init(&mut self, editor_id: &EditorId, file_path: &Path,
            window: &mut Window, cx: &mut App) -> Result<(), PluginError>;
    fn render_frame(&self, ctx: &mut EditorFrameCtx) -> AnyElement;
    fn teardown(&mut self, window: &mut Window, cx: &mut App) {}
}
```

There are also extension traits, all of which have default implementations:

- **`EditorPluginAi`** provides `ai_tools()`, `execute_ai_tool()` and `capabilities_for_file()`.
- **`EditorPluginComponents`** provides custom `EngineClass` definitions and factories.

**`EditorPluginFull`** combines all of these into the trait that the library exports:

```rust
pub trait EditorPluginFull: EditorPlugin + EditorPluginEditor
    + EditorPluginAi
    + EditorPluginComponents {}
```

### Plugin components and the World

A plugin's `EditorPluginComponents::component_factories` hands the host a `Box<dyn EngineClass>` factory, which is enough for the property panel. A typed component in the World also needs its `#[register_world_component]` registration in the host's registry. However, a plugin statically links its own copy of the world crates (`pulsar_reflection`, `pulsar_scenedb`, `pulsar_scene_model` and `pulsar_world_registry`), so on its own that registration would land in registries that the host never reads.

The world crates solve this by sharing their process-wide state, in the same way that WGPUI shares GPUI across plugins (`crates/ui/wgpui/src/shared_runtime.rs`, issue Pulsar-Native#1083):

- Each crate has a `runtime` module containing a `#[repr(C)]` table of function pointers into the copy that owns the state (component IDs, counters and registries), and an `attach` function, which points this copy at another copy's table and hands it this copy's `inventory` registrations.
- `pulsar_world_registry::runtime::WorldRuntimes` gathers the four tables. `export_plugin!` exports `_plugin_attach_world_runtime`, and the plugin manager calls it with the editor's tables before `_plugin_create`. Reflection attaches first, then SceneDB, the scene model and the registry.
- Each table carries an ABI (binary interface) fingerprint made of version and layouts. A plugin built from other world-crate sources or features refuses the editor's tables, and the loader rejects it (`WorldRuntimeRefused`). A plugin built before this mechanism existed exports no entry point; it loads, but its classes stay local to it, and the loader warns.
- Component IDs follow the type's name and layout rather than its `TypeId`, so a plugin built in another Cargo invocation shares them.
- A plugin uses typed access only on its own component types. It reaches engine types by class name through the registries, because a `TypeId` differs between builds. WGPUI hands plugins the theme in the same way.
- New process-wide state in a world crate goes through its runtime. The `world_state` tests in SceneDB and Pulsar-Reflection, and `scene_inventory`'s `world_crate_state_goes_through_the_runtime`, fail on an unlisted `static`, `thread_local!` or `inventory::collect!`.

**With the shared libraries**, a plugin library's `pulsar_reflection` and `pulsar_scenedb` are the host's own, so `attach` has nothing to hand over: the library's `inventory` registrations join the host's lists as the operating system loads it. Registries that were built before that are told by `pulsar_world_registry::runtime::refresh_shared_libraries` (which the loader calls after loading and before a plugin runs). It takes each entry under a key that the host does not already hold (`pulsar_reflection::runtime::refresh` and `pulsar_scenedb::runtime::refresh`). The GPU dispatch, clear and release tables and the handle ledger are **not covered**. `tools/load_tester` checks the covered ones with the registries built before any library loads.

The user interface framework is unchanged by this. The tests are in `crates/core/plugin_manager/tests/world_component_plugins.rs` (with fixture plugins built with the host, built in another Cargo invocation, and built with other engine features, which the operating system refuses to load) and in `plugin_loading.rs`.

### Plugin loading

The loader proceeds in these steps.

1. `PluginManager::new()` creates empty registries.
2. `register_all_builtin_editors()` registers the in-process editors first.
3. `prepare_plugins_in_dir(<install root>/plugins/editor)` finds the `.so`, `.dylib` and `.dll` files and prepares them on several worker threads. This is the slow half, and it runs nothing of the plugin's own. For each file:
   1. The file is opened and read, and what was read is hashed (SHA-256).
   2. The hash is checked against `plugin_integrity.json`. A file that fails never reaches the operating system's loader, which would run its initializers. On Windows, a plugin that needs a renamed copy (`imports::compat_copy`) has the copy made from the checked bytes, and the copy is compared with them before loading. Then `libloading::Library::new()` is called and the result is wrapped in `ManuallyDrop`, with the file handle from the first step still open.
   3. `_plugin_version()` is called and checked with `VersionInfo::is_compatible()`. A library that was built by another compiler or for another engine is refused here.
4. `install_prepared_plugin` finishes each one on the thread that owns the manager:
   1. The version is checked once more, and the host's runtimes are shared with the library: `_plugin_attach_world_runtime(world_runtimes)`, where a refusal rejects the plugin, and `_plugin_attach_event_bus(bus)`.
   2. The plugins that the library carries are imported: their descriptors go to the installed set and what their `build` registers to the store. A plugin that is already linked into the executable is left out.
   3. `_plugin_create(theme_ptr)` is called and returns an `Option<&'static mut dyn EditorPluginFull>`.
   4. `on_load()` is called, and file types and editors are registered.
5. `initialize_global(manager)` stores the manager in a `OnceCell`.

`load_plugins_from_dir` does steps 3 and 4 in one call. How the editor's startup uses the loader is described on the [engine lifecycle page](/docs/engine-dev/foundations/engine-lifecycle).

#### Limits of the integrity check

Keeping the handle open matters. On Windows it shares reading only, so the file cannot be written, replaced or moved between the check and the load. Linux loads `/proc/self/fd/N`, so a replaced file is not loaded, although an in-place write is still possible. macOS loads by path, so a replacement in that window is not caught. A library's own imports are not checked, and the manifest is not a signature: whoever can write it can list any file (`tests/integrity_before_load.rs`).

### Built-in and library plugins

Built-in editors implement `BuiltinEditorProvider` and are registered at startup. They follow the same trait pattern as library plugins but live inside the process. The `BuiltinEditorRegistry` collects them, and `PluginManager` presents both sources through the same API. A library plugin's registration overwrites a built-in entry for the same file type, which lets a library replace built-in behaviour.

### File type resolution

Given a file path, the engine finds an editor in four steps:

1. It calls `FileTypeRegistry::get_file_type_for_path()`, which looks at the extension of the file or folder.
2. It maps the `FileTypeId` to an editor with `EditorRegistry::get_editor_for_file_type()`.
3. It asks `PluginManager` which plugin owns that `EditorId`.
4. It calls `plugin.create_editor(editor_id, path, window, cx)`, which returns an `Arc<dyn PanelView>`.

`FileTypeDefinition.structure` handles `FolderBased` file types, such as a `MyClass.class/` directory with a marker file.

### Panel restorers

A saved editor layout names a panel either by file or by a restore key `{ kind, data }` (`PanelState::with_restore`). A *restorer*, a function of the form `kind -> fn(data, window, cx) -> Option<Arc<dyn PanelView>>`, rebuilds panels of the second sort. A plugin registers its restorers next to its editor factories, in `register_editors`: `registry.register_restorer("my.panel", |data, window, cx| ...)`.

This needs no new FFI symbol and no change to the `EditorPluginFull` vtable, because the registry is owned by the host. (A plugin links its own copy of `plugin_editor_api`, so a global there would be private to the plugin.) The host collects the entries after `register_editors` and merges them into the single `plugin_manager::panel_restorers()`. Built-in code calls `panel_restorers().register(..)` directly.

When restoring a layout, each tab is resolved as a live singleton by `panel_name`, then a restorer by kind, then a file editor. A tab whose kind or file type has no registration is kept *dormant* and written back, so that it returns when the plugin does (`ui_core/src/app/layout/dormant.rs`). See `plugin_editor_api::panel_restore`.

### Status bar

Plugins add nothing to the status bar. Editor tools do, through `EditorToolRegistration` and `StatusBarItemRegistration`.

### AI tool bridge

`PluginToolBridge` collects the tools that AI can use from all loaded plugins and built-in providers. Tools are registered per file type, and the agent chat system can run them through `execute_ai_tool()`. The bridge also provides a filesystem sandbox (`FsContext::read_only(project_root)`) that limits a tool's file access to the project directory.

### Writing a plugin

A minimal plugin looks like this:

```rust
use plugin_editor_api::prelude::*;

#[derive(Default)]
struct MyPlugin;

impl EditorPlugin for MyPlugin {
    fn metadata(&self) -> PluginMetadata {
        PluginMetadata::new("com.example.my-plugin", "My Plugin", "0.1.0", "me")
    }
    fn file_types(&self) -> Vec<FileTypeDefinition> {
        vec![FileTypeDefinition::standalone("myext", ".myext", "My File", IconName::File)]
    }
    fn editors(&self) -> Vec<EditorMetadata> {
        vec![EditorMetadata::new("my-editor", "My Editor", vec!["myext"])]
    }
}

impl EditorPluginEditor for MyPlugin {
    fn register_editors(&'static self, registry: &mut EditorFactoryRegistry) {
        registry.register::<MyEditorHandle>("my-editor", "myext");
    }
}

export_plugin!(MyPlugin);
```

The plugin is compiled as:

```toml
[lib]
crate-type = ["cdylib", "rlib"]
```

Its `Cargo.toml` needs these dependencies:

```toml
[dependencies]
plugin_editor_api = { git = "https://github.com/Far-Beyond-Pulsar/Pulsar-Native", features = ["editor"] }
gpui-ce = { git = "https://github.com/Far-Beyond-Pulsar/WGPUI" }
ui = { git = "https://github.com/Far-Beyond-Pulsar/WGPUI-Component" }
```

All of them must be compiled with the same `rustc` version as the engine binary.

### Import companions

A plugin can offer extra work to be done during an asset import, without the engine knowing what that work is. `plugin_editor_api::import_companion` defines `ImportCompanion`, with three functions:

- `offer(&ImportProbe)` is shown as a checkbox in the import window, only when the plugin has something to say about the sources.
- `run(&ImportCompanionContext)` runs after the native asset exists.
- `components(&[SourceLamp])` answers with the components the plugin makes of the source's lamps. A plugin that makes none leaves it out.

The data passed in both directions is neutral. The host passes `SourceSurface`s: a mesh slot, its name and the image files found for it, by role. Each `SourceImage` comes with the UV set and UV transform through which its source slot reads it (`SourceUvTransform`, following glTF's `KHR_texture_transform` convention, and identity for an image found beside the model). The plugin returns `CompanionOutput`s: files written, optionally marked "default for slot N".

The meshes plugin fills the transform from the converted material (`helio_asset_compat::MaterialImage`). The materials plugin's companion samples a transformed image through a `texture_transform` graph node holding the transform (one node per distinct transform), so that the `.material` tiles as the source does and the tiling can be edited in the graph. A material graph reads only UV set 0 (`MaterialInput::tex_coords`), so an image on another set is read from set 0, with a warning.

A plugin adds an `asset_import::ImportCompanionRegistration` in its root's `build`, so it reaches the host the same way whether linked or loaded from a library. The materials plugin adds `materials_graph_editor::MATERIAL_IMPORT_COMPANION`, which writes one `.material` graph for each surface that has images. The IDs of accepted companions are stored in `ImportRecord::companions`, so a re-import runs them again. A companion never overwrites an existing file, and its outputs only fill mesh slots that have no default material.

Lamps travel the same neutral way. The mesh importer describes each lamp of the file as a `SourceLamp`: its place, direction, cone and colour, and its strength in candela (lux for a sun). The lights plugin's companion (`lights_editor::model_lights`) answers with a `ModelComponent` for each, which is a class name, the component's saved data and a place in the model. The importer describes the components that show its meshes in the same form. The host writes them all as [one class](/docs/engine-dev/foundations/crates#models-with-lamps), so neither plugin names the other's component.

### Dependencies between plugins

A plugin states what it requires in its descriptor (`pulsar-plugin.toml`), as contracts, and the host resolves them over every installed plugin, whether linked or from a library, whatever order the libraries load in. A library has no manifest or dependency list of its own.

Every `extern "C"` entry point that a plugin exports catches a panic at the boundary (with `catch_unwind`, since unwinding out of `extern "C"` aborts the process):

- `_plugin_create` reports it as a failed load;
- `_plugin_attach_event_bus` reports it as `ATTACH_PANICKED`;
- `_plugin_attach_world_runtime` and `_plugin_attach_profiler` report a refusal;
- `_plugin_init_globals` logs it.

`_plugin_version` builds a constant and needs no such protection.

### Plugin icon

A plugin can show an image beside its name in the Extensions window by naming it in `pulsar-plugin.toml`, relative to that file:

```toml
icon = "icon.png"
```

`pulsar_plugins::installed!` compiles the image in (so a plugin built as its own library carries it too) and registers it with the plugin's root `build`. The image may be PNG, JPEG, WebP or SVG, should be square, and is shown at 44 and 64 pixels. Without one the plugin gets a generic symbol.

A plugin can still register an icon from its root `build` with `pulsar_plugins::PluginIcon { origin, format, bytes }` (`bytes: include_bytes!("../icon.png")`); plugins move to the descriptor one repository at a time.

### Version, author and links

A person who meets a plugin wants to know who made it, where its documentation is and where to report a problem. The plugin's page in the Extensions window shows these, with the same names in the same order for every plugin. A plugin is a Rust crate, so most of them come from the `Cargo.toml` of its root crate. You write in `pulsar-plugin.toml` only what Cargo cannot say, or what should differ.

The following table shows where each value comes from.

| Shown as | Key in `pulsar-plugin.toml` | If the key is left out | If that is missing too |
|---|---|---|---|
| Version | none | `version` in `Cargo.toml` | Not shown |
| Author | none | `authors` in `Cargo.toml`, without email addresses | Not shown |
| License | none | `license` in `Cargo.toml` | Not shown |
| Homepage | `homepage` | `homepage` in `Cargo.toml` | Not shown |
| Repository | `repository` | `repository` in `Cargo.toml` | Not shown |
| Documentation | `documentation` | none | Not shown |
| Report a problem | `issues` | none | Not shown |

For most plugins one line in `Cargo.toml` gives **Repository**:

```toml
repository = "https://github.com/Far-Beyond-Pulsar/Plugin_Fog"
```

**Report a problem** needs its own line in `pulsar-plugin.toml`. Give the page that lists the issues, so that a person sees whether a problem is known before writing a new one. Pulsar does not guess it from the repository, whose issues can be elsewhere or turned off.

```toml
issues = "https://github.com/Far-Beyond-Pulsar/Plugin_Fog/issues"
```

`documentation` is only in `pulsar-plugin.toml`, because Cargo does not pass that value to a crate while it builds. Every address must start with `https://`. As in Cargo, `homepage` is for a site of its own: it is not shown when it is the same as the repository. A plugin without an address for problems shows no link to report one.

A project plugin that is not built yet is not compiled, so the editor reads its `Cargo.toml` as text. A value that the crate inherits from a workspace is then not shown until the plugin is built.

### Plugin README

The page of a plugin in the Extensions window shows the plugin's README, so that a person can learn what the plugin is for without leaving the editor. By default it is the file that Cargo finds for the root crate, such as `README.md` beside `Cargo.toml`. To show another file, name it in `pulsar-plugin.toml`, relative to that file:

```toml
readme = "docs/page.md"
```

`pulsar_plugins::installed!` compiles the text in, because a packaged editor has no plugin source folders. The file can be at most 64 KB, and a larger one fails the build.

Opening a page must not contact another server, so the page changes a few things:

- An image is replaced by its description.
- HTML is left out, together with the text inside an HTML block.
- A relative link, such as `docs/setup.md`, goes to that file in the plugin's repository on GitHub. Without a GitHub repository it is plain text.
- A link to a heading of the same page is plain text.
- A part that would still load something after these changes, such as HTML mixed with a formula, is shown as its source.

### The page's tabs and the changelog

A page that lists every registration is useful to the author of a plugin and hides the rest from everyone else. The page therefore has tabs:

- **Details** shows the README, with the links and facts beside it.
- **Features** says what the plugin adds: the files it opens, its languages, components, asset types, editors, settings and AI tools. Contracts and registrations are in the closed section **For developers**.
- **Changelog** shows the file that `pulsar-plugin.toml` names, and is there only if it names one.

To give a plugin a **Changelog** tab, name the file relative to `pulsar-plugin.toml`. It is compiled in and changed like the README, with the same limit of 64 KB.

```toml
changelog = "CHANGELOG.md"
```

### Plugin settings

A plugin (or an engine crate standing in for one) lets people configure it by adding a `pulsar_settings::plugin::PluginSettings { origin, id, schema }` from its root `build` with `p.add(..)`. The `id` is `""` for the plugin's main group, or otherwise a key such as `"rust-analyzer"`, and `schema` is a `fn() -> NamespaceSchema`. The [settings page](/docs/engine-dev/foundations/settings) explains the settings system as a whole.

While the plugin is enabled, the host registers each group in the settings database (`pulsar-config`) under the namespace `plugin`, with the owner `[plugin id]`, or `[plugin id, group id]` for a second group. Disabling the plugin withdraws the group (`ConfigManager::unregister`), and `engine_state::set_project_path` synchronises them again. A plugin reads and observes its values through a `PluginSettingsHandle` (`pulsar_settings::plugin::handle(origin, id)`, with `get_*` and `on_change`). The database belongs to the host, and a plugin never creates a second `ConfigManager`.

Plugins belong to projects, so their settings are project settings (`engine_state::plugin_settings`). The project's overrides are stored in `<project>/.pulsar/plugin/<owner>.toml`, a sparse file holding only what was overridden, and the effective value is the override if there is one, and otherwise the default. A group can ask for another file name with `SettingsGroup::file_suffix`. Every language server's group does, and is saved as `<owner>.server.toml`, because a server may read any file with its own name in the project as its configuration: rust-analyzer does that with `rust-analyzer.toml`. Overrides that an earlier editor saved under the plain name are moved when the project is opened, and where the new file already holds something else, the old one is kept as `<group>.toml.bak`. An editor from before this change does not read the new name. `read_project_layer` reads it without a user interface. The Plugins folder of the Project Settings window has one page for each plugin with settings, with sections taken from the schema's `page`, searchable and with a reset (setting a value back to its default removes the override). A plugin adds other project settings in the same way (`ProjectSettingsRegistration`, or a renderer group with `SettingsGroupRegistration`); it can never add an editor setting this way (editor settings are registered separately, with `PluginEditorSettings`; see [settings](/docs/engine-dev/foundations/settings)).

`pulsar_language::server_settings_schema` is the standard project group that every language server receives (`enabled`, `trace`, `start` and `idle_stop_minutes`), and `server_launch_schema` is its editor group (`path`, `args` and `initialization_options`), which holds the person's own values and which no project can set. The settings from a server's own JSON Schema (`ServerConfigSchema`) are sent with its initialization options, so they are in the editor group too. Both are registered under the plugin that owns the `Language` (for example `pulsar.rust/rust-analyzer`). A plugin derives editor groups at run time with `EditorSettingsGroups`, as the language servers do. A plugin can add its own group beside it with `PluginSettings`; `pulsar.typescript` has `compiler_diagnostics`, read through `pulsar_settings::plugin::handle(origin, "")`. A language's server may also offer a managed install (`LanguageServerSpec::installer`), which the footer runs only when the person chooses it.

A plugin that takes over a group that an engine crate or an earlier plugin used to register adds a `pulsar_settings::plugin::SettingsMove { origin, id, from }` from its `build`. `engine_state::plugin_settings::activate` then renames the project's saved file from the old owner path to the new one, when the old file exists and the new one does not, so that no value is lost. `pulsar.rust` does this for `engine.pulsar_lsp/rust-analyzer`.

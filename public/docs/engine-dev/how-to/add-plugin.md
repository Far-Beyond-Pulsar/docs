---
title: "Add a Plugin"
description: "How to create a project plugin with a descriptor and a root crate, and how to wire it into the engine."
order: 1
lastUpdated: "2026-12-31"
---

Almost everything that is a kind of thing in Pulsar is a *plugin*: every object kind, physics, animation, input and the editor tools. A project plugin is a directory under `plugins/vendor/<dir>` with a descriptor file and a *root crate*, which is the one place where the plugin registers what it offers. This page explains how to create one.

![Project Settings listing a page for each plugin](/docs/assets/project-settings/07-plugin-page.png)

*An installed plugin with settings gets its own page under Plugins.*

The full reference is the "Project plugins" section of the [Plugin System](/docs/engine-dev/foundations/plugin-system) page. The smallest complete example is `plugins/examples/tint`: a component, a contract for other plugins, a render pass, an entry in the editor and a test of the picture. Its `README.md` says how to copy it into the engine or into one project, and every check of the engine builds and tests it. `plugins/vendor/fog` is a small plugin that ships. The same page also describes "dynamic editor plugins" (plugins built as separate `cdylib` libraries), which are a different mechanism from the one described here. To create component classes inside your plugin, see [Add a Component](/docs/engine-dev/how-to/add-component).

Before you start, ask whether you need a plugin. A new **kind of thing** needs one, for example ropes or weather. One more property of a lamp does not: it belongs to the lights plugin. A game's own logic does not either: it goes into the project, as a Blueprint or in `src/`.

The smallest useful plugin has a descriptor, a root crate and one component. The layout below shows everything that a plugin may have. Leave out what you do not need, and add it when you do.

## The layout of a plugin

```
plugins/vendor/<dir>/                 its own repository (Plugin_<Kind>), a git submodule
├── pulsar-plugin.toml                the descriptor
├── Cargo.toml                        the ROOT crate (<kind>_plugin): a leaf, `cdylib` + `rlib`, features `gpu`, `editor`, `dll`
├── src/lib.rs                        installed!(...) + `build`; src/runtime.rs, src/rendering.rs, src/editor.rs
├── api/        (optional)            contracts other plugins read: keys, row ABIs, WGSL
├── component/  <kind>_component      SceneDB components, methods, runtime, file formats
├── feature/    helio-pass-*          the Helio feature and passes
├── editor/     <kind>_editor         level editor UI, tools
├── locales/    (optional)            the text it shows, translated (see the Plugin System page)
├── examples/, tests/, ledger.toml, README.md, AGENTS.md
```

Only the root crate registers anything. The other crates hold code and export ordinary items (such as `fog_component::register_columns`, `derivation` and `render_features`), and the root's `build` function submits them. Other plugins depend only on a plugin's `api` crate, never on its root. An editor tool (a plugin with `editor_only = true`) is a single crate that is its own root.

## Step 1: write the descriptor

The descriptor is `pulsar-plugin.toml`. You can copy `plugins/vendor/fog/pulsar-plugin.toml` as a starting point.

```toml
#:schema https://github.com/Far-Beyond-Pulsar/Pulsar-Native/raw/refs/heads/main/tools/schemas/pulsar-plugin.schema.json
id = "pulsar.mykind"
name = "My Kind"
description = "..."
enabled_by_default = true
provides = [
  { id = "pulsar.mykind.classes", kind = "class", members = ["MyComponent"], version = 1 },
]
requires = [
  { id = "pulsar.lights.rows", optional = true },   # a contract, never a plugin id
]
root = "mykind_plugin"
```

The `provides` and `requires` lists name **contracts**. A contract is a named thing that one plugin offers and others may use; its `kind` is `buffer`, `api`, `class` or `trait`, and its id is prefixed with the plugin's namespace. If an optional requirement is not provided by anyone, the plugin still runs, using neutral stand-ins.

The contracts must match what the code actually does:

- A class listed in `ClassSpec::requires` must be a member of a `class` contract that your plugin requires.
- Using another plugin's trait needs that plugin's `trait` contract.
- A scene buffer that a feature reads needs the provider's `buffer` contract.

The test `plugins/installed/tests/projects/contracts.rs` fails when the descriptor and the Cargo dependencies disagree. Everything that other plugins may use of yours, and everything you use of theirs, goes through these contracts and costs the frame nothing extra (see "Using other plugins, and being used" below). Two enabled providers of one contract are a conflict, and there is no `replaces =` setting.

## Step 2: write the root crate

The root's `src/lib.rs` looks like the one in `plugins/vendor/fog/src/lib.rs`.

```rust
pulsar_plugins::installed!("pulsar-plugin.toml", build);

pub fn build(p: &mut pulsar_plugins::PluginBuilder) {
    runtime::build(p);
    #[cfg(feature = "editor")]
    editor::build(p);
}

pub use mykind_component;
pub mod runtime;
#[cfg(feature = "gpu")]
mod rendering;
#[cfg(feature = "editor")]
pub mod editor;

// The plugin as a library of its own, loaded by the editor.
#[cfg(feature = "dll")]
plugin_editor_api::export_library_plugin!();
```

The root's `Cargo.toml` follows. Without the `cdylib` crate type, the `dll` feature and the export line above, the `plugin_builder` tool refuses the plugin.

```toml
[lib]
crate-type = ["cdylib", "rlib"]

[features]
default = ["gpu"]
# What draws the components. A dedicated server is built without it.
gpu = ["dep:helio-pass-mykind", "mykind_component/gpu", "engine_backend/render"]
# The editor's registrations; a game links the root without it.
editor = ["gpu", "dep:mykind_editor", "dep:ui_level_editor"]
dll = ["editor", "dep:plugin_editor_api", "plugin_editor_api/editor", "plugin_editor_api/shared-dylibs"]
```

The code is split by who needs it. `runtime.rs` holds what a game and a dedicated server link, and `rendering.rs` sits behind the `gpu` feature.

```rust
// runtime.rs
pub(crate) fn build(p: &mut pulsar_plugins::PluginBuilder) {
    p.components().class::<MyComponent>(ClassSpec::default());      // /add-component
    #[cfg(feature = "gpu")]
    crate::rendering::build(p);
}

// rendering.rs
pub(crate) fn build(p: &mut pulsar_plugins::PluginBuilder) {
    p.add(SceneRowsRegistration { origin: p.origin(), name: "mykind.rows", .. });
    p.add(RenderFeatureRegistration { origin: p.origin(), features: .., configure: |c| c });
}
```

A dedicated server that would end up linking drawing code fails the test `crates/core/pulsar_project/tests/integration/server_build.rs`. A plugin that only displays things should say `client_only` in its descriptor (see "What a dedicated server leaves out" on the [Plugin System](/docs/engine-dev/foundations/plugin-system) page).

### Registration rules

The test `plugins/installed/tests/plugin_contracts/installed_set.rs` enforces these rules.

- **Every** registration goes through `p.add(..)` or `p.components()` with `origin: p.origin()`, and `add` refuses any other origin. The origin is how a disabled plugin's classes, features, settings and editors disappear.
- A build function only adds things; it never reads a registry.
- A registration linked at compile time (with `inventory::submit!` inside a plugin crate) instead of being added by `build` fails the test. The exception is type attachments that name no origin, namely reflection method tables and SceneDB GPU mirrors (see "The root crate" on the Plugin System page).
- Catalogue ids should be prefixed with the kind, for example `fog.rows` or `pulsar.physics.step`.

The `editor.rs` file (behind the `editor` feature) holds the plugin's editor registrations, such as `CreateEntry`, `EnvironmentListing`, `WorldSettingField`, `PluginEditorProvider` and `StarterContent`.

## Using other plugins, and being used

Before writing the first line that reaches another plugin, read "Using another plugin" on the [Plugin System](/docs/engine-dev/foundations/plugin-system) page. The main points are these.

- **Never refer to things by name inside a frame.** `get_component_property`, `set_component_property`, `call_component_method` and `to_json` look names up and build JSON on every call, so they are only for placing, loading, editors and scripts. To read a component of another plugin during a frame, use the `component_api!` from its `api` crate, resolving it once per frame, outside the loop over objects. If the plugin offers no API, or not the property you need, add it to **its** `api` crate, in its own repository.
- **Design your API for ten thousand callers.** State which properties of your components others need, as a `component_api!` in your `api` crate, with a test that it resolves. For questions other plugins want to ask, offer a trait they can find in the `World`: plain values in and out, no memory allocation per call, lists written into a buffer the caller keeps, changes reported since a cursor instead of everything again, and no lock held over a loop.
- **Do not make two plugins know about each other when something more general would work.** What is solid, liquid or loose goes through `pulsar_solids` and `pulsar_liquids`. What treads on the ground, and how deep it sinks, goes through `pulsar_treads`.
- **Do not copy** another plugin's shapes, defaults or parsing code. Its `api` crate provides them (for example `physics_api::collider`).
- **Prove your claims.** Add a case to `plugins/installed/tests/plugin_api_costs.rs` for a new `api` contract (no allocations at 10,000 objects), and run `cargo repo-check plugins` with nothing added to `architecture/plugin-access-allowed.txt`.

## Step 3: wire it into the workspace

1. Add the plugin as a git submodule at `plugins/vendor/<dir>` (listed in `.gitmodules`), and create its repository.
2. In the root `Cargo.toml`, add its crates to `[workspace] members`, and add `<kind>_plugin = { path = "plugins/vendor/<dir>" }` (and its other crates) to `[workspace.dependencies]`, following the fog plugin's entries.
3. Regenerate the list of installed plugins with `UPDATE_INSTALLED_PLUGINS=1 cargo test -p installed_plugins --test plugin_contracts installed_set::`. This rewrites the generated block in `plugins/installed/Cargo.toml` from the descriptors. Do not edit that block by hand.
4. If the plugin ships scene data, add a `ledger.toml` file, which `cargo test -p scene_inventory` checks.

## Step 4: test it

- Write unit tests in the root called `registers_its_feature` and `every_registration_resolves_to_the_plugin` (the second checks that every contribution with this origin resolves to the plugin id), as in `plugins/vendor/fog/src/runtime.rs`.
- Write integration tests of the plugin the way a game links it, in `<dir>/tests/`. The line `use mykind_plugin as _;` links the descriptor and the build function.
- A test that needs more than one plugin, or the whole installed set, belongs in `plugins/installed/tests`, because a core or editor crate cannot depend on a plugin, not even as a development dependency.
- For reflection metadata, add a snapshot test in the root (see `plugins/vendor/physics_plugin/src/golden_metadata.rs`, regenerated with `PULSAR_UPDATE_SNAPSHOT=1`).
- The leak audit and catalogue tests in `plugins/installed/tests` cover every installed class automatically.

```bash
cargo check -p mykind_component -p mykind_plugin --tests
cargo test -p installed_plugins            # installed set, contracts, absent plugins
cargo test -p one_owner                    # every concept has one owner
cargo test --release -p installed_plugins --test plugin_api_costs   # what your api costs others
just arch                                  # layer, file access and plugin gates
```

## The layer gate

The `just arch` command, configured in `architecture/layers.toml`, fails when a kernel crate (in `crates/core`, `crates/editor` or `crates/subsystems`) depends on a plugin or a tool, including through development dependencies, or names a plugin's kind beyond the list in `architecture/kind-names.txt`, which may only shrink. The core and the editor know no kind. Whatever a kind needs from the kernel is a registration type that the plugin's root submits (see "Where a plugin meets the kernel" on the Plugin System page). Do not add to `kind-names.txt`.

## Rendering work

Any plugin work that touches Helio or Pulsar's rendering side (features, passes, WGSL shaders, GPU rows, render graphs or object-kind editor tools) must load the `helio-architecture` skill first (`crates/renderer/helio/.agents/skills/helio-architecture/SKILL.md`) and end with that skill's report section.

## Submodules and pins

Because the plugin is a separate repository, the order of merging matters.

1. Merge the plugin's pull request into the plugin repository's default branch.
2. Update the submodule pin in Pulsar-Native: `git -C plugins/vendor/<dir> fetch origin main && git -C plugins/vendor/<dir> checkout origin/main && git add plugins/vendor/<dir>`.
3. Merge the Pulsar-Native pull request.

The command `just check-submodule-pins` fails when a pin is not on its upstream main branch. A pin that is waiting for an upstream pull request is listed in `.github/submodule-pin-exceptions.txt`. Plugins use Pulsar crates through `workspace = true`, never through a git dependency on Pulsar-Native (checked by `just check-pulsar-native-git-deps`), and they carry no SceneDB revision (see [Bump Dependency Chain](/docs/engine-dev/how-to/bump-deps)).

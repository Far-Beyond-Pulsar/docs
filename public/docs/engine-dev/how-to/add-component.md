---
title: "Add a Component"
description: "How to create a component class, register it from its plugin and give it a lifecycle, script methods and events."
order: 2
lastUpdated: "2026-12-30"
---

A *component* is a piece of data, and optionally behaviour, that can be attached to an object in a level: a light, a fog volume or a physics body, for example. In Pulsar a component class is a typed value stored in SceneDB's `World` and registered by its plugin's root crate. It may have a lifecycle (`construct`, `begin_play`, `tick` and `end_play`) and methods that scripts can call. This page walks through creating one.

For background, read [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle), [The ECS](/docs/engine-dev/scene-data/ecs) and the "Component classes" section of the [Plugin System](/docs/engine-dev/foundations/plugin-system). Good worked examples are `plugins/vendor/fog` (data only), `plugins/vendor/physics_plugin` (with a lifecycle) and `plugins/installed/tests/fixtures/lifecycle_plugin` (the smallest lifecycle). To create the plugin that holds your component, see [Add a Plugin](/docs/engine-dev/how-to/add-plugin).

As the example for this page, think of a lamp that flickers. It has data: how fast it flickers and whether it is on. It has behaviour: in every frame it changes its brightness. And a script should be able to say "stop flickering". Step 1 gives it the data, step 2 makes it appear in the Add Component list, step 3 adds the behaviour and step 5 the method for the script. If your component is only data that another part of the engine reads, step 2 is the last one you need.

## 1. Define the class

Define the class in your plugin's `component` crate.

```rust
use engine_class_derive::{engine_class, world_component};

#[engine_class(category = "Rendering", clone, debug, serialize, deserialize)]
pub struct MyComponent {
    #[property]
    pub enabled: bool,
    // ...
}

// A world class, registered by the plugin's root (not here).
#[world_component]
impl MyComponent {}
```

The `#[engine_class]` attribute gives the type *reflection*, meaning its properties can be listed and edited, which is what drives the inspector panel. The `#[world_component]` attribute makes it a `World` class named after the type, but **does not register it** (see `crates/core/engine_class_derive/src/lib.rs`). A different attribute, `#[register_world_component]`, registers at the type itself and is only for the engine's own components.

## 2. Register it from the plugin root

In the root crate's `build` function, register the class (see `plugins/vendor/fog/src/runtime.rs`).

![The Add Component list in the Properties panel](/docs/assets/audio/08-component-list.webp)

*A registered component appears in the Add Component list.*

```rust
p.components().class::<MyComponent>(ClassSpec {
    requires: &["OtherComponent"],                       // placed together
    systems: &[STEP],                                    // per-frame work
    actor: Some(ActorTable::of::<MyComponent>()),        // lifecycle
    gpu: None,                                           // source rows + join
    streams: None,                                       // may leave the world while far away
    solid: None,                                         // the same for what bodies stand on, in metres
    one_server: false,                                   // true: of several servers sharing a world, one has it
    presentation: Presentation::default(),
});
```

The `ClassSpec` type (in `crates/core/engine_backend/src/scene/class_spec.rs`) implements `Default`, so you can fill in only the fields you need and write `..ClassSpec::default()` for the rest. The fields mean the following.

### `requires`

These are classes that are attached along with yours, as their own component-instance entities, when yours is placed (through the editor's Add Component or a script's attach). A required class must come from a plugin whose `class` contract your plugin requires. If one of them cannot be attached, none is, and the object stays as it was. Loading a level never places required classes.

### `systems`

A *system* is work that runs every frame for the whole class. You define one as `System::new("pulsar.mykind.step", run).after(&[COMPONENTS])`, and systems are ordered by labels around the engine's lifecycle step (`pulsar_world_registry::systems::COMPONENTS`). They run in every frame of a game while the class is registered. Add `.while_editing(waits)` to a system that also has to run in the editor before Play ([Component classes](/docs/engine-dev/foundations/plugin-system#component-classes)). Physics' `STEP` (in `registrations.rs`) is a good model.

### `actor`

This is the lifecycle table, described in the next section. It is registered as an `ActorRegistration` (category `component.lifecycle`, with the plugin root as its origin) and is gated with the class, so a disabled plugin's table is never handed out or run.

### `gpu`

`ClassRows { name, register_columns, derivation }` describes the rows of data the class provides to the GPU and how they are joined. This needs the `render` feature of `engine_backend`.

### `streams`, `solid` and `one_server`

Set `streams` to `Some(reach)` if a streaming level may remove objects of this class from the world while they are far away (see the [level streaming plan](/docs/engine-dev/scene-data/level-streaming)). Leave it out for a class whose state or behaviour carries on while unseen. For a class that bodies stand on or run into, set `solid` instead: its reach is in metres, and the object stays in the world wherever a body is or is going. Set `one_server` to true if, when several dedicated servers share a world, only one of them should hold these objects (see [Multiplayer Game](/docs/engine-dev/multiplayer/multiplayer-game)).

### `presentation`

This controls how the component appears: with its own card in the inspector, or as a *facade*, meaning one card and one script component covering itself and everything it requires (see `plugins/vendor/character`).

### Properties that name another object

Some properties name an object in the level: the body a joint holds on to, or the rail a camera follows. When somebody duplicates or pastes a group, the copied joint must hold on to the copied body and not to the original. The editor can only correct a property it knows about, so register each class that has one, from `build` in your plugin's root crate, as an `ObjectReferenceRegistration` (in `pulsar_world_registry`). Its function `visit` is given the component and calls back with every text that names an object. Physics' joints are a good model.

After a copy, the editor replaces the names of objects that were copied together with the ids of their copies. The name of any other object stays as it was. Your component must therefore accept both: look the text up as an id first and then as a name, as `NamedObject` (in `pulsar_scene_model::object_ref`) does.

### Sharing a component with other plugins

If another plugin needs to read or write your component every frame, it does so through a `component_api!` in your plugin's `api` crate, not by naming the component (see "Using another plugin" on the [Plugin System](/docs/engine-dev/foundations/plugin-system) page). Declare there the properties others need, and write a test that it resolves. When a plugin is disabled, instances of its classes load as `UnresolvedComponent`s with their data preserved.

## 3. Add a lifecycle: `Actor` and `WorldActor`

The lifecycle traits are defined in `crates/core/pulsar_component_lifecycle/src/lib.rs`. Pick one form for each class, although a table can mix the two event by event because the fields of `ActorTable` are public. The four events are delivered as follows.

| Event | When it happens | Sessions |
|---|---|---|
| `construct` | The component was added or changed, at most once per frame for each instance. | Editor and play. |
| `begin_play` | A running session sees an enabled instance for the first time. | Play. |
| `tick` | Every frame, for every live enabled instance. | Play. |
| `end_play` | The component is disabled or removed, its owner is despawned, or the session ends. | Play. |

### The `Actor` form

An `Actor` receives `&mut self` and no world. The framework holds the component's row for the duration, so a callback cannot accidentally borrow the world a second time. Register it with `ActorTable::of::<T>()`.

```rust
impl Actor for MyComponent {
    fn enabled(&self) -> bool { self.enabled }                       // disabled = ended
    fn construct(&mut self, cx: &mut ActorCx<'_>) {}                 // idempotent, cheap
    fn begin_play(&mut self, cx: &mut ActorCx<'_>) {}
    fn tick(&mut self, cx: &mut ActorCx<'_>, dt: f32) {}
    fn end_play(cx: &mut ActorCx<'_>) {}                             // no self: it is gone
}
```

### The `WorldActor` form

A `WorldActor` receives `&mut World` and the instance entity, with no borrow of the component. Use it for classes that must look at neighbouring objects, such as physics. Register it with `ActorTable::of_world::<T>()`.

```rust
impl WorldActor for RigidBodyComponent {
    fn begin_play(world: &mut World, cx: &mut ActorCx<'_>, instance: Entity) {}
    fn end_play(world: &mut World, cx: &mut ActorCx<'_>) {}   // cx.instance = Some(..); the component may be gone
}
```

### Things that catch people out

- `Actor::end_play` only sees the owner and the session. `WorldActor::end_play` receives the world, but the component is present only when the session ends or the component is disabled. After a removal or despawn it is **gone**, so `world.get::<T>(instance)` can return `None`. State that the class needs at the end belongs in session resources keyed by owner.
- A write that `construct` makes to its own component does not run it again. A restore, a large undo or a level load causes a single rescan, in which each live instance constructs once. `cx.construct` says why (`ConstructReason::{Changed, Added, Rescan}`) and which properties changed, when the writer named them.
- `begin_play` happens on the first frame in which the session ticks the instance, so it can see the whole level.
- The order of ticks within a frame is deterministic: by type name and then by entity order.
- The fields of `ActorCx` are `entity` (the owner), `instance`, `events` (the session's `EventHub`) and `session`, with the helpers `cx.session()` and `cx.kind()`.
- For event handlers written in Rust for a whole class, use `ActorTable::handler_events` together with `event`. These are generated by `#[register_component_runtime]` with `#[bp_handler]` methods, which expands into an `ActorTable`. By convention there is one lifecycle per class.

### Session scope

`cx.session()` returns the `SessionScope` (defined in `session.rs`), which holds three things.

- **The kind** of session, `SessionKind::{Editor, PlayInEditor, Standalone, Headless}`. Only `construct` runs in `Editor`, and `kind.is_playing()` says whether the session is playing.
- **The settings**, which are the level's `world_settings` as read-only JSON (`cx.session().setting("gravity")`). A plugin declares its keys as a `WorldSettingField` in its editor registrations. Read them at `begin_play`, because a change made during play is not seen (this is a known deviation in physics).
- **Resources**, a collection stored by type, with the methods `get_or_insert_with`, `resource`, `resource_mut`, `insert_resource` and `remove_resource`. State that belongs to a session lives here and never in a global. For example, physics' `PhysicsSession` (which owns the simulation thread) is created by the first `begin`, removed by the last `end`, and joins the thread when it is dropped. The end of a session drops every resource after all the `end_play` calls.

Physics is the reference implementation: see `plugins/vendor/physics_plugin/src/{lifecycle.rs, registrations.rs, runtime.rs}`.

## 4. Lifecycle names are never reflected methods

The lifecycle has a registry of its own. It must **never** be exposed through `#[component_methods]` or other reflected methods, which also means a lifecycle call can never appear as a Blueprint node.

- The crate `pulsar_component_lifecycle` depends only on SceneDB, the event hub and the plugin gate, and never on `pulsar_reflection` or the script virtual machine. A test called `crate_edges` enforces this.
- A reflected method or script native named `construct`, `begin_play`, `tick` or `end_play` (the list is `RESERVED_METHODS`) is a leak, because the reflection registry has no way to hide a method. `pulsar_world_registry::audit::find_lifecycle_problems` fails it, and `plugins/installed/tests/projects/lifecycle.rs` runs that check over every installed class. Give script-facing methods different names, such as `step` or `start`.

## 5. Methods that scripts can call

```rust
use pulsar_scenedb::component_methods;

#[component_methods]                       // one impl block per class; overloads are disallowed
impl MyComponent {
    #[reflect_method(side_effect_free, category = "My")]
    fn value(&self) -> f32 { self.value }

    #[world_method(category = "My")]
    fn set_value(world: &mut World, entity: Entity, value: f32) -> Result<(), String> { .. }
}
```

A `#[reflect_method]` takes `&self`, while a `#[world_method]` takes the world and the entity. Both reach the script virtual machine and the Blueprint palettes through the reflection registry and `World::call_component_method`. Keep their names and categories stable: a snapshot test compares the whole reflected surface against a stored copy (see `plugins/vendor/physics_plugin/src/golden_metadata.rs`, and set `PULSAR_UPDATE_SNAPSHOT=1` to regenerate it deliberately). See also `crates/core/pulsar_scene_model/src/transform_script.rs` and `crates/core/pulsar_script_vm/tests/integration/world.rs` for examples.

A property already has a Get and a Set node, so a method is for what a property cannot do: an action that takes a time, a question that needs the object's place in the level, or a change that writes several properties together. **A new component ships with these.** Before it is done, list what a game would do with it (start it, stop it, ask what it touches), and give each a method or say in the pull request why there is none. Add the methods to the [world component actions](/docs/guides/game-dev/world-actions) guide.

## 6. Events the component raises

A class declares its events and offers them to scripts with a `ComponentEventRegistration { class_name, descriptor, declaration }` (from `pulsar_world_registry`), which is registered at link time and scoped to the class. It carries the event's Gamma descriptor and its script-side declaration. Physics declares each event in the component's own file with `declare_events!` and submits them in `registrations.rs`, and `#[component_events(class = "..")]` generates typed events from a trait. Events are published on the owner's entity channel, so a script on the object hears the events of its own components. Name events under your plugin's namespace, for example `physics::ColliderComponent.collision_enter`. See [Component events](/docs/engine-dev/scene-data/component-events) for more.

## 7. Profiler scopes

Record the work that a lifecycle callback or system starts with `profiling::profile_scope!("<Plugin>::<Phase>")` at the top of the function (physics uses `"Physics::Tick"`, `"Physics::Frame"` and `"Physics::Publish"`). A service thread names itself with `profiling::set_thread_name("Pulsar-<Plugin>")` and is registered in the engine's thread registry (see [Editor Tasks](/docs/engine-dev/foundations/editor-tasks)).

## 8. Tests

- To test lifecycle order and the plugin gate, copy `plugins/installed/tests/fixtures/lifecycle_plugin` and `plugins/installed/tests/projects/lifecycle.rs`. They use a fixture plugin with a probe class and check the order on disable, removal and despawn, the plugin gate, the session kinds and the coalescing of `construct`.
- To drive a class in a unit test, use `pulsar_world_registry::{tick_live_components, ComponentRuntimeState, end_session}`. The tests in physics' `runtime.rs` are a good model: they check that two sessions do not share state and that removing the last component ends the thread.
- Table lookups are covered by the `ActorIndex` tests in `pulsar_component_lifecycle`.
- Once your plugin is installed, the leak audit runs for every installed class. Run `just arch` to check layering.

```bash
cargo test -p installed_plugins --test lifecycle
cargo test -p pulsar_component_lifecycle -p pulsar_world_registry
```

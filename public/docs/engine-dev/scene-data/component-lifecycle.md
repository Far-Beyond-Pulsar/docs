---
title: "Component lifecycle"
description: "When construct, begin_play, tick and end_play run, what one frame of the game does and what it costs."
order: 7
---

A component is more than stored data: it can run code when it is created, when the game starts, once every frame and when it goes away. These four moments are called `construct`, `begin_play`, `tick` and `end_play`, and together they form the component's *lifecycle*. This page explains when each call happens, the order of work in a frame, and how scripts and hand-written game objects use the same mechanism. To write a component with a lifecycle, see [Add a Component](/docs/engine-dev/how-to/add-component) (the `/add-component` skill). For the events components raise, see [Component events](/docs/engine-dev/scene-data/component-events).

## How the pieces fit

Several crates share the work, as this diagram shows.

```mermaid
flowchart TB
  life["<b>pulsar_component_lifecycle</b><br/>the traits (Actor, WorldActor), the per-class ActorTable, the session scope"]
  reg["<b>pulsar_world_registry</b><br/>tick_live_components: calls the tables, over the live values in the World"]
  game["<b>pulsar_game</b><br/>TickLoop: a play session"]
  back["<b>engine_backend</b><br/>EditorConstructPump: an editing session (only #96;construct#96;)"]
  life --- reg
  reg --> game
  reg --> back
```

SceneDB, the database underneath, knows nothing about any of this. It has no concept of an actor or a lifecycle.

## A class's table of functions

Each component class registers one `ActorTable` by passing `ClassSpec { actor: Some(..) }` in the plugin's root crate. It is a table of functions for the whole class, never a separate object for each instance, and it is not used while the plugin is disabled. There are two forms.

| Form | What a callback receives | When to use it |
|---|---|---|
| `Actor` | `&mut self` and the context. | For most classes. Because it does not get the world, it cannot borrow it again by mistake. |
| `WorldActor` | `&mut World` and the instance's entity. | For classes that must see other objects, such as physics. |

The macro `#[register_component_runtime]` generates such a table from ordinary methods. It also adds event handlers (`#[bp_handler]`), which are subscribed just before `begin_play` and run before `tick`. A class has one lifecycle. Nothing checks this, so two tables registered for one class would both run.

Scripts cannot call a lifecycle function directly. The lifecycle crate does not depend on reflection or on the script virtual machine (a test enforces this), and an audit fails any reflected method that uses one of the four lifecycle names.

## When each call happens

| Call | When it happens | In which sessions |
|---|---|---|
| `construct` | The component was added or changed, at most once per frame for each instance. | Editor and play. |
| `begin_play` | The session first sees the enabled instance. | Play. |
| `tick` | Every frame, for each live enabled instance, ordered by class name and then by entity. | Play. |
| `end_play` | The component is disabled or removed, its object is despawned, its plugin is turned off, or the session ends. | Play. |

![The component list of a selected cube in the Properties panel](/docs/assets/physics/05-collider-added.webp)

*The components of one object. Each has its own lifecycle calls.*

A change that a callback makes to its own component does not cause `construct` to run again. Restoring a snapshot, undoing a large change or loading a level constructs each live instance once. When `end_play` runs because a component was removed, the component is already gone, so anything the end needs should be kept in the session's resources.

## The session

A `SessionScope` lives as long as one editing or play session. It records the kind of session (`Editor`, `PlayInEditor`, `Standalone` or `Headless`), the level's `world_settings`, and a set of resources stored by type. When a resource is dropped, it shuts itself down (this is how physics' thread is stopped, for example). State that belongs to one session should be kept here and not in a global variable.

Play in the editor runs on the editor's own copy of the world, so **only one session owns the world at a time**. While a game has the world, the editor's construct pump stops. When you press Stop, the game's session ends first, running every `end_play`, and then the editor restores its snapshot and constructs each instance once.

## One frame of the game

The function `TickLoop::run_tick` (in `pulsar_game/src/tick.rs`) performs one frame in this order.

1. It processes input, then delivers events raised since the last frame.
2. It performs a level switch if one has been requested. While a level is only partly in the world, no gameplay code runs.
3. It runs the work that plugins do before the systems (such as animation), and then the ECS `Schedule`.
4. It runs the component phase: ends, `construct`, `begin_play`, event handlers and `tick`, with the plugins' `System`s (such as physics) placed around it in their declared order.
5. It runs ends for anything that phase removed, then delivers events.
6. It runs scripts.
7. It handles saves, level streaming and sublevels, then ends for anything scripts removed, another delivery of events, assets and the network.

Events are queued and delivered between phases, so a handler never runs in the middle of another callback. An event raised by a component reaches scripts in the same frame and native Rust handlers in the next one.

## Scripts: a class instance is a component

An object that has a script class carries a `ClassInstance` component, whose table (in `pulsar_class/src/lifecycle.rs`) is a `WorldActor`. These callbacks do not run any script, because the scene is locked at that moment. Instead they post a message to the `ClassInbox`, a session resource. Later, the `ScriptDriver` applies those messages at the start of the script phase: ends first, then changes, then new instances, from parents to children. A session without a script driver, such as the editor, has no inbox, and nothing happens. At the end of a session, the script runtime ends every instance itself, in the order in which they started.

### Scripts that are put away

A host that takes an object out of the world for a while must not end its script, because the script goes on when the object returns. For that case the `ScriptDriver` offers `put_away`, which keeps the variables and drops the instance without `end_play`. It publishes neither `EndPlay` nor `EntityDestroyed`. When the object is in the world again, the host hands the script back with `expect_back`. The next script phase then starts it without `begin_play` and runs its `on_return(away_seconds: float)`, if the class has one. The seconds are game time. Events sent while the object was away are not delivered to it.

A script is put away only when nothing would be lost, which `may_be_put_away` answers. It stays while a call of it waits or is stopped in the debugger, while a timer runs or an event handler is due, when its class has a construction script, and while a variable holds something that would not come back.

A variable that holds a value of a native type, such as a vector, is one such case, because the value could refer to an object. A type that holds no references says so with `script_plain_value!`, as the math types do (see [the types of the script virtual machine](/docs/engine-dev/gameplay/script-languages)). A variable that a saved game holds also needs a type with a saved form.

Level streaming does this with the scripts of objects whose class [lets them leave](/docs/engine-dev/scene-data/level-streaming#objects-with-a-script).

## Boxed actors (`NativeActor`)

Some Rust gameplay objects are not components, for example generated Rust Blueprint classes and hand-written script crates. These implement `pulsar_game::lifecycle::NativeActor`. The method `TickLoop::register_native_actor` gives each one an owner entity and an instance that carries it, so it receives the same calls from the same loop. During hot reload, the surviving owner is found by its `ScriptTag` and attached to the new code. The old object is dropped while its code is still loaded.

A level can also place such an actor. `NativeScriptComponent` names a script crate and a type, and the game offers the types it has:

```rust
game.offer_native_actor::<EnemyBrain>();
```

When play reaches an object with the component, the engine makes an `EnemyBrain` with `Default` and starts it with that object as its owner. It ends with the component or the object. The crate name may be written with hyphens or underscores, and the type by its name or its full path. If no such type was offered, a warning in the log names the object and the type, and nothing runs. The code is in `pulsar_game::placed_actors`.

## What it costs

The live instances of each class are remembered between frames and updated from the change journals (in `component_lifecycle::live`). As a result, an instance that does not tick costs nothing.

| Kind of class | Instances visited each frame |
|---|---|
| No `tick` and no handlers. | Only instances that have just become live. |
| Has `tick` or handlers. | Every live instance. |

Note that `ActorTable::of_world::<T>()` always contains a `tick`, even if the trait's default implementation does nothing. A class that should not tick must register `ActorTable { tick: None, ..ActorTable::of_world::<T>() }`.

The following times were measured in a release build on a four-core cloud machine.

| Instances | Median frame time |
|---|---|
| 100,000 idle | 1.2 µs |
| 100,000 idle and 1,000 that tick and write themselves | 0.2 ms |
| 10,000 that tick and write themselves | 2.0 ms |

The single frame in which 100,000 instances begin takes about 50 ms. Callbacks run one after another on the game thread. Because each takes the whole world, classes cannot run in parallel unless they declare what they read and write.

## In the profiler

Every step appears in the profiler as a named scope of the form `<Group>::<what>[::<Class>]`. The groups are `TickLoop::*` for the phases of a frame, `Lifecycle::*` for callbacks (for example `Lifecycle::tick::<Class>` and `Lifecycle::System::<label>`), `Session::*`, `Script::*` and `PIE::*` (Play in Editor). New scopes should follow the same pattern. A scope name must never include an entity, a path or a value, because every distinct name is stored permanently. Use `profiling::profile_scope!` for a fixed name and `profiling::interned_scope` for a name that ends in a class name.

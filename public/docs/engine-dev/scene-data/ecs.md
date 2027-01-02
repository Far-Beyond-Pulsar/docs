---
title: "ECS (pulsar_scenedb)"
description: "SceneDB's World: entities, writes, queries, change journals and the schedule."
order: 2
lastUpdated: "2026-12-29"
---

Pulsar stores its scene in an *entity component system* (ECS). In an ECS, an *entity* is just an identifier, a *component* is a piece of data attached to an entity, and *systems* are functions that process components. The engine's ECS is the `World` type provided by SceneDB (the `pulsar_scenedb` crate, in the SceneDB repository). The `World` is an archetype store with dense `u32` component ids, and it also owns the scene's change journals, object subscriptions and GPU mirror. An older crate called `pulsar_ecs` no longer exists.

![The Archetypes tab of the SceneDB Inspector listing each set of components and its entity count](/docs/assets/ecs/01-archetypes.webp)

*The archetypes of a live World in the SceneDB Inspector.*

This page describes the `World` itself. The [Scene data](/docs/engine-dev/scene-data/scene-data) page describes how Pulsar arranges scene objects and components inside it, and SceneDB's README documents the full API.

## Why not a list of objects

The usual way to write a game object is a class: a `Tree` has a position, a mesh and a health value, and the level is a list of such objects. Now ask "which objects are burning?". The program walks over every object of the level, wherever it lies in memory, and looks.

An ECS stores the same data the other way round, like tables. Each table holds the objects that have exactly the same set of components, for example all that have `Transform`, `Mesh` and `Burning`. Such a set is an **archetype**, and the picture above shows a list of them. The question "which objects are burning?" is now answered by picking the tables that have a column `Burning`, and the values lie next to each other in memory. If nothing burns, there is no such table and the answer costs nothing.

Setting fire to a tree means moving its row into another table. This is the price: reading many is very cheap, and adding or removing a component costs more than changing a value.

## Entities

An entity is a packed `u64` value (`#[repr(transparent)]`). The low 32 bits are the slot index, and the high 32 bits are a *generation* number. Because the generation changes when a slot is reused, an old handle to a recycled slot is rejected (you can check with `World::is_alive`). `Entity::DANGLING` is a special value used as a placeholder.

## Writing data

Every write goes through the `World`, which runs the same hooks no matter which path is used. These hooks update the change journal, notify object subscriptions and update the GPU mirror.

```rust
let e = world.spawn();
world.insert(e, Transform::default());          // typed insert / overwrite
world.get_mut::<Transform>(e).unwrap().scale = [2.0; 3]; // write on guard drop
world.insert_dyn(e, boxed_value)?;              // type-erased insert
world.get_dyn_mut(e, component_id);             // type-erased write guard
world.remove::<Transform>(e);
world.despawn(e);
```

A `get_mut` call returns a guard object, and the write happens when the guard is dropped. If you only read through the guard, it does not count as a write.

## Archetypes and component ids

Entities that have the same set of components share an `Archetype`, whose components are stored in tightly packed columns indexed by `ComponentId`. The function `component_id::<T>()` assigns an id to a type the first time it is used and keeps it in one table that every thread reads without a lock, so a typed read makes no call into the implementation library.

## Queries

A query lists all entities that have a particular set of components. The `WorldQuery` trait is implemented for `&T`, `&mut T`, `()` and tuples of these.

```rust
for (entity, (transform, velocity)) in world.query::<(&Transform, &Velocity)>() {
    // ...
}
```

A query visits every matching archetype. Code that processes changes incrementally therefore does one full scan at the start and then follows a change cursor, instead of querying again every frame.

## Change journals and subscriptions

There are two ways to find out that data has changed.

- A *change cursor* is opened with `world.open_change_cursor::<T>()` and read with `world.read_changes(&mut cursor, &mut out)`. It returns every insert, write and removal of `T` since that reader last looked, and each reader has its own cursor. If the result is `ChangeRead::Overflowed`, the reader has fallen too far behind and must scan everything again.
- A *subscription* is made with `world.subscribe_object(object, callback)`. The callback is called inside every write to the object's components, with the new value. Subscriptions are intended only for views, such as parts of the user interface.

The [Observers](/docs/engine-dev/scene-data/scene-data#observers) section of the Scene data page says more.

## Statistics

`world.stats()` returns a `WorldStats`, which says what the world holds and how much it is used. Reading it takes time for each archetype, not for each entity, so you can read it often.

| Field | What it counts |
|---|---|
| `entities`, `entity_slots` | the entities that are alive, and the most that were ever alive at once |
| `archetypes`, `archetypes_in_use` | the archetypes that were ever needed, and those that hold an entity now |
| `components` | the component values of every type |
| `used_bytes`, `reserved_bytes` | the bytes of the columns that are filled, and those they have memory for |
| `queries` | the queries started since `world.count_queries(true)`, or `None` while the count is off |
| `changes` | the changes recorded by the change tracker, or `None` in a world without one |

The bytes do not include what a value holds outside its column, such as the text of a `String`. Memory stays reserved when entities are removed, so `reserved_bytes` can be much larger than `used_bytes` after a large level is unloaded. Counting queries is off by default, because threads that query at the same time would all write the same counter. The [SceneDB Inspector](/docs/engine-dev/editor/scene-inspector) turns it on for the scene it shows.

## The schedule

A `Schedule` is an ordered list of systems.

```rust
pub type SystemFn = Box<dyn FnMut(&mut World, GameTime) + Send + 'static>;

let mut schedule = Schedule::new();
schedule.add_system("physics", |world, time| { /* ... */ });
schedule.run(&mut world, time);
```

## Actors and component lifecycles

SceneDB has no concept of an actor. Everything that begins, ticks and ends does so through the [component lifecycle](/docs/engine-dev/scene-data/component-lifecycle).

## Components

A component class is simply a typed Rust struct. A plugin's components are marked `#[world_component]` and registered by its root crate with `p.components().class::<T>(…)` (see the [Plugin System](/docs/engine-dev/foundations/plugin-system)). The few components that belong to the engine itself use `#[register_world_component]`, from `pulsar_world_registry`.

Components are mirrored to the GPU with `#[derive(SceneStore)]` and the `#[gpu]` attribute, and they are attached to scene objects as *component-instance entities*, meaning each component lives on its own entity. There is no JSON component store: component lifecycles run directly on the live typed value.

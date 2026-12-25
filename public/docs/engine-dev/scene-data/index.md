---
title: "Scene Data and Types"
description: "How Pulsar stores a scene, how types describe themselves, how assets load and how components behave at run time."
order: 4
icon: "Database"
collapsed: true
---

Everything in an open level, from a lamp's brightness to a tree's position, lives in one in-memory database. This section explains that database and the systems built directly on it. If you write components, load assets or read the scene from any other part of the engine, these are the pages you need.

## Where to start

Start with [Scene data](/docs/engine-dev/scene-data/scene-data), which describes how a scene is stored in SceneDB (the engine's database for scene objects), who writes to it, who watches it for changes and how it reaches the GPU. The [ECS](/docs/engine-dev/scene-data/ecs) page then describes the underlying entity component system, SceneDB's `World`, with its queries, change journals and schedule. The [Reflection system](/docs/engine-dev/scene-data/reflection) page explains how types describe themselves at run time, which is what lets the editor show and save a component it has never heard of.

## Assets and loading

Components usually refer to files such as textures and materials. [One asset system](/docs/engine-dev/scene-data/asset-system) explains how these are held as handles that are loaded, shared and released automatically. [Level loading](/docs/engine-dev/scene-data/level-loading) explains how a level opens without freezing the editor, and states the rule you must follow before adding any new load.

## Components at run time

[Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) describes when `begin_play`, `tick` and `end_play` are called, what one frame of the game looks like and what it costs. [Component events](/docs/engine-dev/scene-data/component-events) describes the events a component can raise, whether from its own code or from the assets it names. [Collision sources](/docs/engine-dev/scene-data/collision-sources) describes how the scene's colliders are published so that effects such as fluids and particles can all read them in one way.

## Plans and records

The documents below are not kept as descriptions of the engine as it is today, so they remain in the engine repository.

| Document | Kind | About |
|---|---|---|
| [FRAMES](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/FRAMES.md) | Built | Objects inside objects, sublevels and portals: how positions are resolved. |
| [LEVEL_STREAMING_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/LEVEL_STREAMING_PLAN.md) | Plan | Objects that leave the world by distance (the first phase is built). |
| [PHYSICS_SHARED_ACCESS_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/PHYSICS_SHARED_ACCESS_PLAN.md) | Plan | Physics writing while others read. |

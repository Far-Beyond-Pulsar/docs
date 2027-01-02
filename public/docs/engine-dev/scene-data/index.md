---
title: "Scene Data and Types"
description: "How Pulsar stores a scene, how types describe themselves, how assets load and how components behave at run time."
order: 4
icon: "Database"
collapsed: true
---

Everything in an open level, from a lamp's brightness to a tree's position, lives in one in-memory database. This section explains that database and the systems built directly on it. If you write components, load assets or read the scene from any other part of the engine, these are the pages you need.

![A live scene shown in the SceneDB Inspector](/docs/assets/scene-data-index/01-inspector.webp)

*A live scene in the SceneDB Inspector.*

## Where to start

Start with [Scene data](/docs/engine-dev/scene-data/scene-data), which describes how a scene is stored in SceneDB (the engine's database for scene objects), who writes to it, who watches it for changes and how it reaches the GPU. The [ECS](/docs/engine-dev/scene-data/ecs) page then describes the underlying entity component system, SceneDB's `World`, with its queries, change journals and schedule. The [Reflection system](/docs/engine-dev/scene-data/reflection) page explains how types describe themselves at run time, which is what lets the editor show and save a component it has never heard of.

## Assets and loading

Components usually refer to files such as textures and materials. [One asset system](/docs/engine-dev/scene-data/asset-system) explains how these are held as handles that are loaded, shared and released automatically. [Level loading](/docs/engine-dev/scene-data/level-loading) explains how a level opens without freezing the editor, and states the rule you must follow before adding any new load.

## Components at run time

[Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) describes when `begin_play`, `tick` and `end_play` are called, what one frame of the game looks like and what it costs. [Component events](/docs/engine-dev/scene-data/component-events) describes the events a component can raise, whether from its own code or from the assets it names. [Collision sources](/docs/engine-dev/scene-data/collision-sources) describes how the scene's colliders are published so that effects such as fluids and particles can all read them in one way.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Object groups, rigid frames and sublevels](/docs/engine-dev/scene-data/frames): How an object's position is resolved through its parents, and how rigid frames and sublevels move large groups cheaply.
- [Portals as coordinate spaces](/docs/engine-dev/scene-data/portals): How portals draw their destination into the main frame, how the camera crosses them and what they cost.
- [Level streaming: ordinary objects by distance](/docs/engine-dev/scene-data/level-streaming): How a level can keep only the objects near the viewer in the world, which objects may stream and what it costs.
- [Level files: one file per object](/docs/engine-dev/scene-data/level-files): How a level that is split into regions is stored, saved, converted, merged and packaged.
- [Component versions](/docs/engine-dev/scene-data/component-versions): How to change what a component saves without breaking files that were saved before.
- [File format versions](/docs/engine-dev/scene-data/file-formats): How project files are versioned and migrated, and what to do when you change one.
- [Physics and shared access to the scene](/docs/engine-dev/scene-data/physics-shared-access): How the physics step exchanges data with SceneDB, what it costs and what is needed to write without the scene-wide lock.
- [Physics grids: moving interiors](/docs/engine-dev/scene-data/physics-grids): How things aboard a ship or a train are simulated in its frame, and what crosses the boundary.

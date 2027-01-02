---
title: Engine Development
description: For people changing Pulsar itself, not only making games with it.
order: 4
icon: Wrench
---

These pages are for people who work on the engine itself. They explain how Pulsar is put together, how to build it from source and how to change it. If you are only making a game with Pulsar, you do not need them, and you can turn developer docs off.

![The level editor with the Overlays menu of the viewport open](/docs/assets/editor-tour/08-overlays-menu.webp)

*The level editor.*

**If you are new here, read [Architecture](./architecture) first.** That single page explains how the engine, the renderer and the plugins fit together, and the rest of the pages build on it.

## Getting started

Once you know the overall shape, [Building Pulsar from Source](./building-from-source) shows how to compile and launch the development editor. When you are ready to add something of your own, the [How To](./how-to) section gives step-by-step guides for adding a plugin, a component, a scripting language, a Blueprint node or an editor panel.

## By topic

The remaining pages are grouped by the part of the engine they describe.

- [Foundations](./foundations) covers crates, plugins, the filesystem, background tasks and settings.
- [Scene Data and Types](./scene-data) covers the SceneDB world, reflection, assets and level loading.
- [Game Code and Gameplay](./gameplay) covers scripting, traits, NPCs, animation and 2D.
- [Multiplayer and Collaboration](./multiplayer) covers networked games and editing a project together.
- [Building and Shipping](./building) covers continuous integration, game builds, hot reload and live edit.
- [Rendering](./rendering) covers how frames are drawn.
- [Memory and Textures](./memory) covers memory ownership, video memory and texture streaming.
- [Meshes, Plants and Terrain](./geometry) covers geometry systems.
- [The Editor](./editor) covers the editor application.

## Keeping these pages current

These pages are the engine's design documentation, for developers and for coding agents alike. The engine repository mounts this documentation as a submodule, so a change to how the engine works should update the matching page here in the same piece of work.

The [contributor guide](https://dev.pulsarnative.com) covers setup and workflow.

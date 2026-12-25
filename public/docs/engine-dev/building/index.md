---
title: "Building and Shipping"
description: "How the engine and games are built, tested, released and driven by tools."
order: 7
icon: "Package"
collapsed: true
---

This section is about everything that turns source code into running programs: building the engine, building a game, testing and releasing through continuous integration, changing code while something is running, and controlling the editor from outside. The pages below can be read in order or picked as needed.

If you are about to change how the engine is linked, how Cargo features are chosen or how CI invokes a build, start with [Build lessons](/docs/engine-dev/building/build-lessons), which records why builds have broken and what not to do. [Continuous integration](/docs/engine-dev/building/ci) then describes the workflows, their costs and how releases are packaged. [Building a game](/docs/engine-dev/building/game-build) follows a project from its source folder to a finished program, including what the engine generates and how content is cooked and packed.

Two pages cover changing code while it runs. [Hot reload of a game's Rust code](/docs/engine-dev/building/hot-reload) is for people making games, and [Live edits of the engine](/docs/engine-dev/building/live-edit) is for people changing the engine itself. Finally, [Quiet launch](/docs/engine-dev/building/quiet-launch) explains how to start the editor from a script without it taking the focus, and [MCP server](/docs/engine-dev/building/mcp) describes how external tools and AI clients drive the running editor.

## Plans and records

These documents do not describe the engine as it is today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [COOK_GRAPH_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/COOK_GRAPH_PLAN.md) | Plan | Packing only what a level can reach |
| [PLATFORM_PLUGINS_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/PLATFORM_PLUGINS_PLAN.md) | Plan | Where each target platform stands |
| [DEPENDENCY_REDUCTION](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/DEPENDENCY_REDUCTION.md) | Plan | Which dependencies could go, measured on one commit |
| [LEGACY_MARKERS](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/LEGACY_MARKERS.md) | Record | Code marked legacy, and what to do with it |

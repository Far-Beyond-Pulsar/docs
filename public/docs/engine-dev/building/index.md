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

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Platform support status](/docs/engine-dev/building/platform-support): Which target platforms work, which are untested or unfinished, and what a web or Quest build still needs.
- [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports): What a released game writes when it crashes, how a crash is caught, and how to read a report.
- [What a build includes](/docs/engine-dev/building/cook-reference-graph): How a build chooses the levels, classes and assets it ships, how to add files it cannot find, and the record that says why each one ships.
- [Dependencies and how to reduce them](/docs/engine-dev/building/dependencies): What makes the dependency tree large, which removals are safe, which cost a feature, and how to keep the count down.
- [Just recipes](/docs/engine-dev/building/just-recipes): What the less obvious commands of the `justfile` do, and why they are built that way.
- [Legacy and compatibility code](/docs/engine-dev/building/legacy-code): Code marked legacy or deprecated, which of it can be removed, and which still reads data that exists on disk.

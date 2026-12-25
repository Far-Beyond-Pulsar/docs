---
title: "The Editor"
description: "How the Pulsar editor is built, from its panels and graph canvas to VR, profiling and AI assistance."
order: 11
icon: "PanelsTopLeft"
collapsed: true
---

The editor is the program in which you build a Pulsar game. This section explains how it works for people who want to change it or extend it.

Start with [UI Crate conventions](/docs/engine-dev/editor/ui-crates), which describes how the editor's interface crates are organised and the rules every panel follows. [Layout persistence](/docs/engine-dev/editor/layout) then explains how the editor remembers your panels and windows, and [Theme system](/docs/engine-dev/editor/theming) covers how its colours are defined.

Several shared building blocks appear throughout the editor. The [Panel Canvas](/docs/engine-dev/editor/panel-canvas) provides movable, resizable cards over the viewport. The [Inspector](/docs/engine-dev/editor/inspector) is the one properties panel that can show any amount of data. [Keybindings](/docs/engine-dev/editor/keybindings) explains keyboard shortcuts, and the [Graph canvas](/docs/engine-dev/editor/graph-canvas) is the node-graph surface that every graph editor uses.

For working inside a level, see [Game controller input in the level viewport](/docs/engine-dev/editor/viewport-controller) and the [VR editor](/docs/engine-dev/editor/vr-editor). To find out why something is slow or what a scene contains, use [the profiler](/docs/engine-dev/editor/profiler) and the [SceneDB Inspector](/docs/engine-dev/editor/scene-inspector).

The editor also has AI features. [Code editor AI integration](/docs/engine-dev/editor/code-editor-ai) covers AI in the script editor and what the chat can see, [Agent chat prompt commands](/docs/engine-dev/editor/agent-chat-commands) covers a project's own chat commands, and [Agent chat tool permissions](/docs/engine-dev/editor/agent-chat-permissions) covers what the chat may do without asking.

## Plans and records

These documents are not kept as descriptions of the engine today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [HIERARCHY_PERF_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/HIERARCHY_PERF_PLAN.md) | Plan | A fast outliner (waves 0 to 3 built) |
| [UI_REFACTOR_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/UI_REFACTOR_PLAN.md) | Plan | A UI frame that costs only what changed |
| [UI_COMPOSITOR_DESIGN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/UI_COMPOSITOR_DESIGN.md) | Plan | The compositor thread (built, off by default) |
| [UI_ELEMENT_INVENTORY](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/UI_ELEMENT_INVENTORY.md) | Plan | The elements that refactor converts |
| [UI_TEST_BASELINE](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/UI_TEST_BASELINE.md) | Record | Test results before it |

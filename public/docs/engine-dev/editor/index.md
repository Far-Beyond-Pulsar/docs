---
title: "The Editor"
description: "How the Pulsar editor is built, from its panels and graph canvas to VR, profiling and AI assistance."
order: 11
icon: "PanelsTopLeft"
collapsed: true
---

The editor is the program in which you build a Pulsar game. This section explains how it works for people who want to change it or extend it.

![The level editor with its viewport, Hierarchy, Properties panel and status bar](/docs/assets/editor-tour/01-overview.webp)

*The level editor. The menus and Play controls are at the top, the viewport fills the middle and the Hierarchy and Properties panels are on the right.*

Start with [UI Crate conventions](/docs/engine-dev/editor/ui-crates), which describes how the editor's interface crates are organised and the rules every panel follows. Read [Design system](/docs/engine-dev/editor/design-system) before you draw anything: it lists the shared pieces, sizes and icons that keep panels alike. [Layout persistence](/docs/engine-dev/editor/layout) then explains how the editor remembers your panels and windows, and [Theme system](/docs/engine-dev/editor/theming) covers how its colours are defined.

Several shared building blocks appear throughout the editor. The [Panel Canvas](/docs/engine-dev/editor/panel-canvas) provides movable, resizable cards over the viewport. The [Inspector](/docs/engine-dev/editor/inspector) is the one properties panel that can show any amount of data. [Keybindings](/docs/engine-dev/editor/keybindings) explains keyboard shortcuts, and the [Graph canvas](/docs/engine-dev/editor/graph-canvas) is the node-graph surface that every graph editor uses.

To turn objects into a class that you can place again, see [Classes from objects in a level](/docs/engine-dev/editor/classes-from-objects). For working inside a level, see [Game controller input in the level viewport](/docs/engine-dev/editor/viewport-controller) and the [VR editor](/docs/engine-dev/editor/vr-editor). To find out why something is slow or what a scene contains, use [the profiler](/docs/engine-dev/editor/profiler) and the [SceneDB Inspector](/docs/engine-dev/editor/scene-inspector).

The editor also has AI features. [Code editor AI integration](/docs/engine-dev/editor/code-editor-ai) covers AI in the script editor and what the chat can see, [Agent chat prompt commands](/docs/engine-dev/editor/agent-chat-commands) covers a project's own chat commands, and [Agent chat tool permissions](/docs/engine-dev/editor/agent-chat-permissions) covers what the chat may do without asking.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Hierarchy (outliner) performance](/docs/engine-dev/editor/hierarchy-performance): How the hierarchy panel avoids doing work proportional to the whole level, and what still does.
- [UI compositor thread](/docs/engine-dev/editor/ui-compositor): How wgpui presents windows from a separate thread, so that neither the UI nor the 3D viewport waits for the other or for the display.
- [UI rendering cost and the retained node tree plan](/docs/engine-dev/editor/ui-retained-rendering): Why a UI frame costs what it does, what is retained today and the planned design for a frame that costs only what changed.
- [Writing elements that survive retention](/docs/engine-dev/editor/ui-element-retention): The hidden state and side effects in GPUI elements and canvases that make skipping them show stale content, and how to avoid them.
- [Testing the UI framework](/docs/engine-dev/editor/ui-framework-testing): How to run the framework, component library and motion tests, and what they do not cover.

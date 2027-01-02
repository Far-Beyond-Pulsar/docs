---
title: "WGPUI"
description: "Build desktop and web applications in Rust with WGPUI, the user interface framework behind the Pulsar editor."
order: 5
icon: "AppWindow"
collapsed: true
lastUpdated: "2026-12-31"
---

WGPUI is a Rust framework for building the windows, controls and text of an application. The Pulsar editor is made with it, but WGPUI does not depend on Pulsar, so you can use it for any program. This section teaches it by building one small application, a task list, and is for people who know Rust and have not used WGPUI before.

![A small window with a count of three tasks, the buttons Add and Load, the three tasks with the second one ticked, and a line at the bottom that says which task was finished](/docs/assets/wgpui/01-task-list.webp)

*The task list that these pages explain.*

## What makes it different

WGPUI is a fork of [gpui-ce](https://github.com/gpui-ce/gpui-ce), which is itself a community fork of the GPUI framework of the Zed editor. GPUI has separate code for the graphics and windows of each operating system. WGPUI replaces that code with two libraries that work on all of them: **wgpu** draws, and **winit** opens windows and receives input. The same code runs on Windows, macOS, Linux and in web browsers that support WebGPU.

Because wgpu draws the interface, your own wgpu rendering can appear inside it. The Pulsar editor shows its 3D viewport in this way.

The Rust interface stays close to that of gpui-ce, and the library is still called `gpui` in your code. Much of what is written about GPUI elsewhere therefore applies here too.

## Read the pages in this order

Each page builds on the ones before it.

1. [Your first window](/docs/wgpui/getting-started) adds WGPUI to a project and opens a window.
2. [State and views](/docs/wgpui/state) explains where the data of an application lives and how the screen follows it.
3. [Layout and style](/docs/wgpui/layout-and-style) arranges elements, colours them and makes components of them.
4. [Mouse, keyboard and focus](/docs/wgpui/input) reacts to clicks and binds keys to commands.
5. [Scrolling and long lists](/docs/wgpui/lists) shows thousands of rows without building them all.
6. [Background work](/docs/wgpui/async) keeps the window responsive while something slow runs.

These pages stand on their own, so read them when you need them:

- [Animation and drawing](/docs/wgpui/animation-and-drawing) moves elements and paints your own shapes.
- [Your own GPU rendering](/docs/wgpui/gpu-surfaces) places a wgpu picture inside the interface.
- [Testing](/docs/wgpui/testing) drives an interface from a test, without a window on the screen.
- [Web browsers](/docs/wgpui/web) builds an application for the web.

## Where to look things up

The whole task list is one file, [`examples/learn/task_list.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/task_list.rs). The folder [`examples/learn`](https://github.com/Far-Beyond-Pulsar/WGPUI/tree/main/examples/learn) beside it has a runnable example for most topics. For the full list of types and functions, run `cargo doc --open -p gpui-ce` in a project that uses WGPUI.

If you work on the Pulsar editor itself, read [The Editor](/docs/engine-dev/editor) as well. It describes the editor's own panels, and pages such as [Writing elements that survive retention](/docs/engine-dev/editor/ui-element-retention) go into how WGPUI works inside.

## Known limits

- WGPUI contains elements such as boxes, text, images and lists, but no finished text field, button or menu. [WGPUI-Component](https://github.com/Far-Beyond-Pulsar/WGPUI-Component) is a separate library that has them.
- These pages explain the parts that most applications need. They do not describe every function.

---
title: Building Pulsar from Source
description: Build and launch the development editor using the engine repository's Just commands.
order: 1
icon: Terminal
---

This page shows contributors how to compile Pulsar and start the development editor. You need it if you want to change the engine itself, as opposed to using a released copy to make a game.

## What you need

You will need a checkout of the [Pulsar-Native repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native), the Rust toolchain and [Just](https://github.com/casey/just), which is a command runner that reads recipes from a file called `justfile`. The engine repository keeps its plugins in git submodules, so make sure those submodules are present in your checkout.

Run all of the following commands from the root of the engine repository.

## Build and launch

To build the editor, run:

![The level editor after it has started with a project open](/docs/assets/editor-tour/01-overview.png)

*The editor after a successful build and launch.*

```bash
just build
```

When you want to open a project with your development build, run:

```bash
just run --project-path "/path/to/MyGame"
```

The `run` recipe first builds the engine libraries that the editor requires, sets the paths where they can be found and then starts the editor with the arguments you supplied.

## Build plugins

To make a release build of the editor together with its plugins, run:

```bash
just plugins
```

The plugin builder places the editor's plugin libraries in `plugins/editor`, and places the shared libraries beside the release executable in the build output.

Keep the editor and its matching plugin libraries together. If you build the editor separately with different Cargo features, the libraries may no longer be compatible with it.

For the exact commands and any platform-specific behaviour, read the repository's [justfile](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/justfile). The [Architecture](./architecture) page explains how plugins fit into the editor.

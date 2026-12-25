---
title: Building Pulsar from Source
description: Build and launch the development editor using the engine repository's Just commands.
order: 1
icon: Terminal
---

This guide is for contributors working on Pulsar itself. You will need a checkout of the [Pulsar-Native repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native), the Rust toolchain and [Just](https://github.com/casey/just). The engine repository contains plugin submodules, so make sure they are available in your checkout.

Run the following commands from the engine repository's root.

## Build and launch

Build the editor using:

```bash
just build
```

When you want to open a project from the development build, run:

```bash
just run --project-path "/path/to/MyGame"
```

The run command builds the required engine libraries, sets their search paths and starts the editor with the supplied arguments.

## Build plugins

For a release build of the editor and its plugins, use:

```bash
just plugins
```

The plugin builder places the editor's plugin libraries in `plugins/editor` and its shared libraries beside the release executable in the build output.

Keep the editor and its matching plugin libraries together. Building the editor separately with different Cargo features can make the libraries incompatible.

For the exact commands and platform-specific behavior, see the repository's [justfile](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/justfile).

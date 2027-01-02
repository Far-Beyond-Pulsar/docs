---
title: Project Files
description: Understand the files Pulsar creates and the files you edit yourself.
order: 2
icon: Folder
lastUpdated: "2026-12-29"
---

Every Pulsar project has a `Pulsar.toml` file. In it you define your game's name, version and enabled plugins, along with any Rust dependencies your game needs. This page shows which files you edit yourself and which files Pulsar creates.

The rule to remember is this: what you make is in `Pulsar.toml`, `assets/`, `scene/`, `src/` and `scripts/`. Everything under `.pulsar/`, and the `Cargo` files, the engine writes again whenever it needs to. An edit there is lost.

A few words come from Rust, the language of the engine. A **crate** is a Rust package of code. A **dependency** is a crate that your code uses. **Cargo** is the Rust tool that builds crates, and a Cargo **workspace** is a group of crates that are built together.

## Project settings

Here is a minimal example that gives a project its name and version:

```toml
#:schema https://github.com/Far-Beyond-Pulsar/Pulsar-Native/raw/refs/heads/main/tools/schemas/pulsar.schema.json
[project]
name = "MyGame"
version = "0.1.0"
```

The name and version are optional. If you omit them, Pulsar uses the folder name and version `0.1.0`.

The `#:schema` line is optional. A text editor with the Taplo extension reads it, completes the names of the fields, describes them and marks mistakes while you type.

## Where your files go

The table lists the main files and folders in a project.

| File or folder | What it is for |
| --- | --- |
| `Pulsar.toml` | Your project settings and plugin choices. |
| `assets/` | Your models, textures, sounds, materials and Blueprint classes. |
| `scene/` | Your levels. The starting level is `default.level`. |
| `src/` | Rust code you write for your game. |
| `scripts/` | Additional gameplay crates you maintain. |
| `Cargo.toml` | The Cargo workspace generated for your project. |
| `Cargo.lock` | The exact Rust dependency versions used by the workspace. |
| `.pulsar/sdk/` | A local copy of the engine's development libraries. |
| `.pulsar/build/` | Generated build files for compiling and running your game. |

![The Files drawer showing the top folder of a project, with the assets, scene, scripts and src folders and Pulsar.toml](/docs/assets/editor-tour/06-files.png)

*The top folder of a project in the Files drawer. Hidden items such as the .pulsar folder are not shown.*

Pulsar maintains the generated workspace and build files when it synchronises the project, that is, when it brings them up to date with your settings. Put your own Rust dependencies in the `[rust.dependencies]` section of `Pulsar.toml`, so that the generated workspace includes them.

---
title: Project Files
description: Understand the files Pulsar creates and the files you edit yourself.
order: 2
icon: Folder
---

Every Pulsar project has a `Pulsar.toml` file. This is where you define your game's name, version and enabled plugins, along with any Rust dependencies your game needs.

## Project settings

Here is a minimal example of the project identity:

```toml
[project]
name = "MyGame"
version = "0.1.0"
```

The name and version are optional. If you omit them, Pulsar uses the folder name and version `0.1.0`.

## Where your files go

| File or folder | What it is for |
| --- | --- |
| `Pulsar.toml` | Your project settings and plugin choices. |
| `src/` | Rust code you write for your game. |
| `scripts/` | Additional gameplay crates you maintain. |
| `Cargo.toml` | The Cargo workspace generated for your project. |
| `Cargo.lock` | The exact Rust dependency versions used by the workspace. |
| `.pulsar/sdk/` | A local copy of the engine's development libraries. |
| `.pulsar/build/` | Generated build files for compiling and running your game. |

![The Files drawer showing the top folder of a project, with the assets, scene, scripts and src folders and Pulsar.toml](/docs/assets/editor-tour/06-files.png)

*The top folder of a project in the Files drawer. Hidden items such as the .pulsar folder are not shown.*

Pulsar maintains the generated workspace and build files when it synchronizes the project. Put your own Rust dependencies in the `[rust.dependencies]` section of `Pulsar.toml` so they are included when the workspace is generated.

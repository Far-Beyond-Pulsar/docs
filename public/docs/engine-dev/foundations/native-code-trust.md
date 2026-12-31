---
title: "Native code and trust"
description: "Which code of a project runs with your rights, when Pulsar asks first and which toolchain builds it."
category: "foundations"
lastUpdated: "2026-12-30"
---

**Native code** is code that the processor runs directly, such as compiled Rust or a library file. It can do anything that you can do on your computer: read your files, use the network and start programs. Pulsar does not sandbox it. This page says which parts of a project are native code and when Pulsar asks you first.

Open, build or play only projects that you trust as much as a program that you install.

## What runs, and when Pulsar asks

| Code | When it runs | Does Pulsar ask first? |
|---|---|---|
| Rust in the project's `src/` folder, and the crates in `[rust.dependencies]` | When you build the game. Pressing Play builds and runs a game that has such code. A crate can also run code while it is built. | No |
| Plugins in `extensions/` | When the game is built and when it runs | Yes |
| Libraries in `native/<crate>/` | When the game loads them from the project | Yes, with the same permission as for `extensions/` |
| Plugins of a package | When the game is built and when it runs | Yes, for the listed files and crates |

The permission is kept in your application data, outside the project, so a cloned project cannot allow itself. You give it once for each project folder. Later changes to what is in `extensions/` and `native/` are not asked about again, so allow a folder again only if you trust whoever can change it. [A project's own plugins](/docs/engine-dev/foundations/plugin-system#a-projects-own-plugins) and [Packages](/docs/engine-dev/foundations/packages#packages-with-plugins) give the details.

Because the Rust code in `src/` is not covered by the permission, read it before you press Play in a project from someone else.

## Libraries and their checks

A **foreign function interface** (FFI) is a boundary where one compiled program calls into another. The compiler cannot check what is on the other side. Pulsar crosses such a boundary when it loads a library. Before the editor uses a plugin library, it compares the engine version and the Rust compiler that the library was built with. The check prevents crashes from a mismatch. It does not show that a library is safe, and a library runs its start-up code as soon as it is loaded, before any check.

## Toolchain

The file `rust-toolchain.toml` in the engine repository names the Rust version that builds the engine, `1.99.1`. `rustup` installs it on first use.

## Known limits

- There is no sandbox for plugins, native libraries or game code.
- Nothing signs or reviews a plugin or a library.

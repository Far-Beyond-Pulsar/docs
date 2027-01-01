---
title: "Just recipes"
description: "What the less obvious commands of the justfile do, and why they are built that way."
order: 14
lastUpdated: "2026-12-31"
---

Pulsar-Native keeps its development commands in a `justfile`, which the tool `just` reads. Each command is called a **recipe**. `just --list` shows every recipe with one line about it, sorted into groups. This page says what that one line cannot: why some recipes are built the way they are, and what some of them need.

On Windows, `just` runs the recipes with PowerShell 7 (`pwsh`). Recipes whose list entry names another program, such as bash, Python or Node, need that program as well.

## Why the run recipes do not use `cargo run`

The engine loads some of its libraries at run time, and no crate depends on them. Examples are `scenedb_impl` and `profiling_impl`. Building the editor alone therefore does not build them. They also have to be built in the same Cargo call as the editor. A different selection of packages gives different Cargo features, and the editor then refuses to load the libraries.

For this reason `just run` first builds the editor together with these libraries. It then starts the program itself, with the libraries and the Rust standard library on the search path. `cargo run` would select fewer packages and build again. `just test-crate`, `just net-bots`, `just editor-flight` and `just render-regress-build` name the same libraries for the same reason.

## Plugin libraries and linked plugins

`just plugins` builds each plugin as its own library and installs it in `plugins/editor`. `just run` rebuilds the editor with another selection of packages, which the installed libraries might not match. After `just plugins`, start the program in the target folder yourself.

`just run-linked` and `just example` build every plugin into the editor instead, so no plugin library can be out of date. [Plugin system](/docs/engine-dev/foundations/plugin-system) describes this linked mode, and also the self-contained editor that `just build-static` makes.

## Render regression

The render regression tool decides which programs its cases need. `just render-regress-build` therefore builds the tool first and then runs the build command that the tool prints. `just render-regress` starts the built tool and does not build anything. [Render regression](/docs/engine-dev/rendering/render-regression) explains the cases.

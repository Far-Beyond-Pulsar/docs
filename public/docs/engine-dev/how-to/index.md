---
title: "How To"
description: "Step-by-step guides for adding things to the engine and for dealing with common development tasks."
order: 2
icon: "Hammer"
collapsed: true
---

This section holds practical guides. Each one walks through a specific task that comes up when you work on Pulsar itself. The pages in other sections explain how the engine works, and these explain what to do.

## Adding things

Most new features arrive as plugins, so [Add a Plugin](/docs/engine-dev/how-to/add-plugin) is a good first guide: it shows how to create a plugin directory with its descriptor and root crate, which is how every kind of object, physics, animation, input and the editor tools ship. [Present a Plugin to Its Users](/docs/engine-dev/how-to/plugin-page) says what to put in its `Cargo.toml` and README, also for a plugin in your own repository. [Add a Component](/docs/engine-dev/how-to/add-component) then shows how to create a component class that lives in the scene, with an optional lifecycle and methods that scripts can call. [Add a Language](/docs/engine-dev/how-to/add-language) covers adding a scripting language and, optionally, its language server. [Add a Blueprint Node](/docs/engine-dev/how-to/add-blueprint-node) explains how to add a callable node to the visual scripting graph, and [Add an Editor Panel](/docs/engine-dev/how-to/add-editor-panel) explains how to add user interface to the editor.

## Understanding and troubleshooting

[Blueprint System Architecture](/docs/engine-dev/how-to/blueprint-system) follows a Blueprint from the editor graph to the code that the game runs. [GPUI Patterns](/docs/engine-dev/how-to/gpui-patterns) collects the user interface idioms that appear constantly in the codebase. When a build fails, [Debug Compile Errors](/docs/engine-dev/how-to/debug-compile-errors) describes the errors that come up most often and how to fix them.

## Working across repositories

[Bump Dependency Chain](/docs/engine-dev/how-to/bump-deps) explains how to get a change made in another repository into Pulsar-Native. [Repo map](/docs/engine-dev/how-to/repo-map) points to the pages that say where everything is.

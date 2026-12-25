---
title: "What Pulsar is for"
description: "This page explains what the Pulsar engine aims to be, who it serves today, and the principles that shape its design."
order: 1
source: ".agents/ROADMAP.md"
sourceCommit: "90f65749d"
---

Before reading about how any particular part of Pulsar works, it helps to know what the engine is trying to achieve. Many design decisions that might otherwise look unusual follow directly from a small set of principles. This page states the aim, names the people the engine serves today, and walks through those principles. The structure of the engine is described separately on the [architecture page](/docs/engine-dev/architecture), and current work is tracked on the [Pulsar Tracker board](https://github.com/orgs/Far-Beyond-Pulsar/projects/1).

## The aim

Pulsar aims to be a game engine that people choose over Unity and the other established engines. That is a long-term ambition rather than a claim about the engine today. The way to reach it is through the things Pulsar does differently, not through copying every feature that other engines already have.

In the near term, the engine is meant for three groups of people. The first group is technical artists and small studios who want their tools written in Rust. The second is people who build editors for one particular field, such as an effect graph, a dialogue tree or a simulation. The third is people who teach or research how real-time engines work.

## Principles

### Your game is a program of its own

When you build a game, the engine generates a Rust project for it and links only the plugins that the game uses. A plugin is a separately developed package that adds a feature to the engine. The editor, the plugin loader, the AI chat and the asset importers are not part of the finished game. Play in Editor, the mode that runs your game inside the editor, runs the same game, so what you test is what you ship.

### The editor and the game use the same data

A component is a piece of data attached to an object in a scene. In Pulsar, one component type is edited in the Inspector panel, updated by the game on each tick and drawn by the renderer. There is no second data model that has to be kept in step with the first.

### Every kind of thing is a plugin

Meshes, lights, physics, animation, input and Blueprints (the visual scripting system) all use the same plugin API that a third party receives. The reasoning is that if the API is not good enough for the engine's own features, it is not good enough for anyone else.

### Plugins are native Rust

Plugins share the engine's types directly, with no scripting sandbox or binding layer in between. This has a cost. A plugin library is never unloaded once it has been loaded, and it must be built with the same compiler as the engine.

### Types describe themselves

Pulsar relies on reflection, which is the ability of a program to inspect the structure of its own types while it runs. Editors, scripts, the save format and shared editing all work from this information. As a result, a new component appears in all of them without anyone writing an editor for it.

### Game logic in the language you like

Blueprints and TypeScript compile to one shared script format, while Rust code compiles into the game itself. All three see the same components, events and functions.

### Files may be anywhere

Project files are accessed through one virtual filesystem, so the same editor can open a local project, a remote project or a project that a friend is hosting. The [filesystem page](/docs/engine-dev/foundations/filesystem) explains how this works.

### The AI assistant is a user of the engine

Plugins can offer tools to the AI assistant. The assistant goes through the same edits, undo history and permissions as a person does.

### Cost follows what changed or what is seen

The work the engine does should depend on what has changed or what is visible. A large scene that is standing still should therefore cost almost nothing.

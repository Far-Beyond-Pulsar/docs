---
title: Engine Reference
description: The ideas that everything in Pulsar is built from, explained by following one torch.
order: 2
icon: BookOpen
lastUpdated: "2026-12-29"
---

Pulsar uses a small number of ideas everywhere: projects, levels, objects, components, assets, classes and plugins. Once you know what each of them is for, the menus and panels of the editor make sense, because each one works on one of these. This page explains them by following one example, a torch on the wall of a dungeon.

![The level editor with the Overlays menu open over the viewport](/docs/assets/editor-tour/08-overlays-menu.webp)

*The level editor, the window where you use most of the engine systems.*

## Project and level

A **project** is the folder that holds one game: its settings, its files and its code. The dungeon game is a project.

A **level** is one scene of the game. The dungeon is a level, and the village above it is another. A game loads one level at a time, or streams parts of a large one, and goes from level to level as the player does.

## Object and component

An **object** is one thing in a level. The torch is an object. So is the wall, the player and the sun.

On its own, an object is empty. It has a name and a **transform**, which is its position, rotation and scale. Everything else comes from **components**, which are parts that you add to it. Each component gives the object one ability. The torch needs these:

| Component | What it gives the torch |
|---|---|
| StaticMeshComponent | A shape that you can see |
| A light component | Light on the walls around it |
| AudioSourceComponent | The crackling of the fire |

This is the most important idea of the engine. There is no special "torch" type to look for in a menu. You combine components until the object does what you want, and you can take one away again. Remove the light, and you have a torch that has gone out.

## Asset

The shape and the sound of the torch are files in the project. Such a file is an **asset**. A component does not contain the asset, it only names it. A hundred torches can therefore use one mesh file, and when you change that file, all of them change.

## Class

By now the torch is an object with three components and their settings, and the dungeon needs fifty of them. A **class** is a description of an object that you can place as often as you like. Each placed copy is an **instance**. When you change the class, its instances follow.

A class can also have behaviour. The torch could go out when the player throws water at it. You write behaviour as a **Blueprint**, which is a diagram of connected boxes, or as code in Rust or another script language.

## Plugin

A **plugin** is an add-on that brings a whole subject to the engine: its components, its tools in the editor and what draws or simulates it. Lights are a plugin. So are meshes, physics, audio, water and voxel worlds. The engine itself does not know what a light is.

You notice this in two ways. The components that you can add depend on the plugins that your project turns on. If a plugin is off, its components, menus and tool modes are missing.

## Editor and game

The **editor** is the program in which you build all of this, and it can run the game while you work on it. When you are done, the editor builds a **standalone game**, which runs without the editor and contains only what the game needs.

## Where to go next

- To install the engine and make a project, start with [Getting Started](../getting-started/index).
- To see these ideas at work, build [your first level](../guides/game-dev/first-level) and then [your first class](../guides/game-dev/blueprint-basics).
- To see which file holds what, read [Project Files](../getting-started/project-files).
- To develop the engine itself, read the [source build guide](../engine-dev/building-from-source), which explains how to compile and launch it, and then [Engine Development](../engine-dev/index).

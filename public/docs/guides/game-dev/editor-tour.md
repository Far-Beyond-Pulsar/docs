---
title: "Editor Tour and Navigation"
description: "Find your way around the level editor: panels, menus, tools and camera controls"
category: "game-dev"
position: 1
icon: "Map"
---

# Editor tour and navigation

The level editor is where you build a game's levels. This page shows what is where. To build something, continue with [Your first level](./first-level).

## The main window

![The level editor with a cube selected](/docs/assets/editor-tour/01-overview.png)

- **Menu bar** (top): File, View, Go, Search, Project, Assets, Tools, Window, Help.
- **Run toolbar**: Play in Editor, the target device, pause, step and stop, game speed, Standalone and Publish.
- **Editor tabs**: each open level or asset has its own tab.
- **Level toolbar**: the tool mode, then Edit, Create, Tools, View, Go and Project menus, and the **Save** button on the right.
- **Viewport** (centre): the 3D view, with its own toolbar for the transform tools, snap values, **Overlays**, the view mode (**Lit**) and camera speed.
- **Hierarchy** (top right): every object in the level. Each row has buttons to show or hide, duplicate and delete the object.
- **Properties** (right): the selected object's name, transform and components. The **World** tab next to it holds settings for the whole level.
- **Files** (bottom left): the project's files.

## Tool modes

The first menu of the level toolbar switches what the mouse does in the viewport: **Level Edit**, **Spline**, **Voxel Sculpt**, **Terrain**, **Foliage** and **Navigation**.

![The tool mode menu](/docs/assets/editor-tour/02-tool-modes.png)

## Creating objects

**Create** adds an object to the level: empty objects and folders, cameras, characters, lights, basic shapes, a sky, wind and 2D objects.

![The Create menu](/docs/assets/editor-tour/03-create-menu.png)

## Tools and View

**Tools** in the menu bar opens the profiler, memory and scene inspectors, the Git Manager, a terminal, the audio mixer and other windows.

![The Tools menu](/docs/assets/editor-tour/04-tools-menu.png)

**View** opens panels such as File Explorer and Problems, the Command Palette, and controls full screen and zoom.

![The View menu](/docs/assets/editor-tour/05-view-menu.png)

The **Command Palette** lets you find an action by name.

![The command palette](/docs/assets/editor-tour/07-command-palette.png)

## Project files

Click **Files** at the bottom left, or press **Ctrl+Space**, to show or hide your project's files. Double-click a folder to open it, or a file to open its editor.

![The Files drawer](/docs/assets/editor-tour/06-files.png)

## Viewport overlays

**Overlays** turns on readouts such as performance, render statistics and warnings, and the camera controls bar.

![The Overlays menu](/docs/assets/editor-tour/08-overlays-menu.png)

## Moving the camera

> These controls are taken from the editor's source. They were not exercised while writing this page.

| Input | Action |
|---|---|
| Hold the right mouse button and move | Look around |
| W A S D while holding the right button | Fly forward, left, back, right |
| E or Space / Q or Ctrl while holding the right button | Fly up / down |
| Shift while flying | Fly faster |
| Mouse wheel while holding the right button | Change the fly speed |
| Drag with the middle button | Pan |
| Mouse wheel in an orthographic view | Zoom |

A right click without dragging opens the viewport's context menu.

## Keyboard shortcuts

> Taken from the editor's source. Only E and Esc were checked in the running editor.

| Key | Action |
|---|---|
| Q, W, E, R | Select, move, rotate, scale |
| Space | Cycle move, rotate, scale |
| F | Focus the camera on the selection |
| Esc | Deselect |
| Ctrl+A | Select everything |

Shortcuts apply to the viewport. If you are typing in a search box, click in the box first; otherwise the letters may switch tools instead.

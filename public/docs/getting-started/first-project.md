---
title: Your First Project
description: Create a project from scratch or start from a template in Pulsar Hub.
order: 3
icon: FolderPlus
---

A project is the folder that holds your game's settings, assets and code. The Hub creates that layout for you, either as an empty scaffold or from one of its templates.

## New Project

Press `Ctrl+N` to open the New Project dialog.

![The New Project dialog](/docs/assets/getting-started/hub-new-project.png)

- **Project Name** — the name of the project folder.
- **Location** — choose or browse to a parent folder. The project is created inside it.
- **What's Created** — lists what the wizard writes: a `Pulsar.toml` manifest, the `assets/`, `scenes/`, `scripts/` and `prefabs/` folders, and an initialized git repository.

Press **Create Project** when both fields are set. The new project appears on the Home grid straight away.

## Start from a template

Open **Templates** in the sidebar to start from a ready-made project instead of an empty folder. Each card clones a starter project from GitHub, tagged by what it contains: Blank Project and Core for basics, 2D Platformer and 2D Top-Down for 2D work, 3D First Person and 3D Platformer for 3D, plus Tower Defense, Action RPG and Visual Novel.

![The Templates gallery](/docs/assets/getting-started/hub-templates.png)

## Opening it

Clicking a project card resolves the engine version pinned in its `Pulsar.toml` and launches the editor with that project. If the pinned engine is not installed yet, the Hub offers to download it first. See [Opening Projects](./opening-projects) for the other ways to launch.

Next, see how the Hub keeps track of everything you create: [Managing Projects](./managing-projects).
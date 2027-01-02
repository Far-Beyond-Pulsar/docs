---
title: Your First Project
description: Create a project from scratch or start from a template in Pulsar Hub.
order: 3
icon: FolderPlus
lastUpdated: "2026-12-30"
---

A project is the folder that holds your game's settings, assets and code. Pulsar Hub creates that layout for you, either as an empty starting structure or from one of its templates. This page shows both ways and how to open the project afterwards.

## New Project

Press `Ctrl+N` to open the New Project dialog.

![The New Project dialog](/docs/assets/getting-started/hub-new-project.webp)

The dialog has these parts:

- **Project Name**: the name of the project folder.
- **Location**: the parent folder, which you choose or browse to. The Hub creates the project inside it.
- **What's Created**: a list of what the wizard writes. You do not have to change anything here. It writes a `Pulsar.toml` manifest, which is the project's settings file, the `assets/`, `scene/`, `scripts/` and `prefabs/` folders, and an initialised git repository. Git is a tool that records the history of your files.

When both fields are set, press **Create Project**. The new project appears on the Home grid straight away.

The `Pulsar.toml` of a new project records an engine version as `engine_version`, so that an older engine does not open the project by mistake. The Hub writes the newest numbered engine that you have installed. With none installed, it writes the newest release that it has found, and offers to install it when you open the project. The version is a minimum, so a newer engine also opens the project. A project from a template keeps whatever its template says.

Keep the location short and outside folders that a cloud service copies, because a project with builds in it becomes large.

## Start from a template

A **template** is a ready-made starter project. To use one instead of an empty folder, open **Templates** in the sidebar. Each card clones, or copies, a starter project from GitHub.

Pulsar Hub currently has one template, **Blank Project**. It gives you an empty project with a minimal structure, and the [guides](../guides/game-dev/index) start from it.

## Opening it

Click a project card. The Hub finds the engine version that the project's `Pulsar.toml` asks for and launches the editor with that project. If that engine is not installed yet, the Hub offers to download it first. See [Opening Projects](./opening-projects) for the other ways to launch.

Next, see how the Hub keeps track of everything you create: [Managing Projects](./managing-projects).

---
title: Managing Projects
description: Find, filter and act on your projects from the Hub's Home screen.
order: 4
icon: LayoutGrid
---

The Home screen of Pulsar Hub lists every project you have opened or added. This page shows how to find a project, act on it and manage engine versions. Each project card shows a thumbnail when the project has one, its folder path and how long ago it was last open.

![The Hub's Home screen](/docs/assets/getting-started/hub-home.png)

## Search

To filter the grid by name, type in the search box. The counter beside it reports the number of matches, for example `1 of 19 projects`.

![Searching projects](/docs/assets/getting-started/hub-search.png)

## Project actions

Right-click a card to see its actions:

| Action | What it does |
| --- | --- |
| Open | Starts the editor with this project. |
| Git Manager | Opens the git window for the project's repository: stage, commit, diff, branches and history. |
| Project Settings | Opens the settings window scoped to this project. |
| Reveal in File Explorer | Opens the project folder. |
| Copy Path | Copies the folder path to the clipboard. |
| Remove from Recent | Takes the project off the Home grid. The folder on disk is untouched. |

![Project card actions](/docs/assets/getting-started/hub-project-menu.png)

## Engine versions

The **Versions** page in the sidebar lists every engine installed on this machine, with its size, install date and path. Each version offers launch, open-folder, remove and settings actions. **Install** fetches a release. **Add src** registers a local copy of the engine's source code as an engine that you can build and run.

![The Engine Versions page](/docs/assets/getting-started/hub-versions.png)

A project names the engine it wants in `Pulsar.toml`. A plain version such as `0.3.0` is a minimum. The Hub launches the newest installed engine that satisfies it and offers to install one if none qualifies. The literal value `src` always uses your local source build.

## Shortcuts

The Hub has these keyboard shortcuts:

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` | New project dialog |
| `Ctrl+O` | Add an existing folder as a project |
| `Ctrl+G` | Clone from Git |
| `Ctrl+Shift+R` | Check all projects for git updates |
| `Ctrl+,` | Open global settings |

Next, learn [what belongs in your project folder](./project-files).

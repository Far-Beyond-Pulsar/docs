---
title: Opening Projects
description: Open an existing Pulsar project from the Hub or directly from the command line.
order: 1
icon: FolderOpen
---

A **project** is the folder that holds your game's settings, assets and code. An **asset** is a file your game uses, such as a model or a sound. You can open a project through Pulsar Hub, or start the editor directly with the path of the project folder.

![The level editor just after a project is opened](/docs/assets/editor-tour/01-overview.webp)

*An opened project. The status bar shows the project name in the bottom right corner.*

## Open from Pulsar Hub

Launch the project from the Hub. Pulsar shows a loading screen while it prepares the editor, and then opens the project.

## Open from the command line

If you already have the engine executable, pass the project folder with the `--project-path` argument.

On Windows, run:

```powershell
.\pulsar_engine.exe --project-path "C:\Projects\MyGame"
```

On Linux or macOS, run:

```bash
./pulsar_engine --project-path "/path/to/MyGame"
```

These examples assume that the executable and the libraries it needs are installed together. If you run the engine from a source checkout, follow the [source build guide](../engine-dev/building-from-source) instead.

## If the editor doesn't open

The editor exits if it does not receive a usable project path. Check that the folder exists and is a directory. Make sure that you passed a project path or launched the project from the Hub.

Next, learn [what belongs in your project folder](./project-files).

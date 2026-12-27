---
title: Opening Projects
description: Open an existing Pulsar project from the Hub or directly from the command line.
order: 1
icon: FolderOpen
---

A project is the folder that holds your game's settings, assets and code. You can open it through Pulsar Hub or launch the editor directly with its folder path.

![The level editor just after a project is opened](/docs/assets/editor-tour/01-overview.png)

*An opened project. The status bar shows the project name in the bottom right corner.*

## Open from Pulsar Hub

Launch the project through the Hub. Pulsar opens a loading screen while it prepares the editor and then opens the project.

## Open from the command line

If you already have the engine executable, pass the project folder using the `--project-path` argument.

On Windows:

```powershell
.\pulsar_engine.exe --project-path "C:\Projects\MyGame"
```

On Linux or macOS:

```bash
./pulsar_engine --project-path "/path/to/MyGame"
```

These examples assume the executable and the libraries it needs are installed together. If you're running the engine from a source checkout, follow the [source build guide](../engine-dev/building-from-source) instead.

## If the editor doesn't open

Check that the folder exists and is a directory. Make sure you passed a project path or launched it through the Hub. The editor exits if no usable project path was supplied.

Next, learn [what belongs in your project folder](./project-files).

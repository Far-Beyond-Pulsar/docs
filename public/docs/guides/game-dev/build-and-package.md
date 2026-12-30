---
title: "Build and Package"
description: "Build your game, run it and find the files to share"
category: "game-dev"
position: 24
icon: "Package"
lastUpdated: "2026-12-30"
---

# Build and package

When you play in the editor, the editor runs your game. That does not give you anything that another person can run. **Build & Run** turns your project into a standalone game, which runs without the editor. It generates the build files, packs your content, compiles the game and starts it. This guide covers building for the Windows machine you are on.

The way from a project to a finished game has four stages:

1. **Generate**: write the files that Rust needs to compile your game.
2. **Pack**: collect the levels that you ship, with every asset they use.
3. **Compile**: turn the engine, your plugins and your code into one program.
4. **Run**: start it.

## Before you start

The build compiles your game from source code, so your machine needs two things:

- A working Rust toolchain, which is the Rust compiler and its tools. The first build compiles a lot and takes a while.
- The engine software development kit (SDK), which is the copy of the engine source that your game is built with. If the editor cannot find one, the build fails with "no engine SDK". Set the `PULSAR_SDK` environment variable to an SDK and start the editor again.

![The missing SDK error](/docs/assets/build-and-package/04-build-error-dialog.png)

> **Running the engine from a source checkout?** That is, did you download the engine's source code and run it from there? With the default plugins, the build can fail because the example levels of the voxel plugin are missing from the copied SDK. If you do not use voxels, add `"pulsar.voxel" = false` under `[plugins]` in `Pulsar.toml`.

## Which platforms you can build for

A game can be written for one machine and fail on another, so each platform in the editor carries a level that says how far to trust it.

| Level | Platforms | What to expect |
|---|---|---|
| **Supported** | Windows x64 | Games are built and run on it. This is the platform of the beta. |
| **Preview** | Linux x64, macOS on Apple Silicon, Android ARM64 | The build support is written, but has not been verified from end to end. |
| **Experimental** | iOS, Meta Quest, Web and every other target | It has never run, or cannot build a game yet. |

Plan to release on Windows x64. If you try another platform, test on a real device early. Web builds are refused, and consoles are listed but cannot be built.

## 1. Pick a configuration

A **build configuration** is a saved choice of how and for what to build. Open the arrow beside the build button to see them.

![The build menu](/docs/assets/build-and-package/01-build-configurations.png)

Start with **Build & Run**. **Edit Configurations...** opens the list, where you can change the build mode, the platforms and the steps.

![Build configurations](/docs/assets/build-and-package/02-configuration-editor.png)

The **build mode** trades the time it takes to compile against the speed of the finished game.

| Build mode | Use it for |
|---|---|
| Debug | Fast to compile, slow to run |
| Release | Testing real performance |
| Shipping | Release with fat LTO, one codegen unit and stripped symbols |

Fat link-time optimisation (LTO) and one codegen unit both let the compiler optimise across more of the program at once, which makes compiling slower. **Stripped symbols** means that the names used for debugging are removed from the program.

## 2. Build

Select **Build & Run** and press the button.

![Build & Run selected](/docs/assets/build-and-package/03-build-and-run-selected.png)

The **Build Dashboard** shows the log, the progress and the processes. **Cancel Build** stops the build.

![Building](/docs/assets/build-and-package/06-building.png)

If the build fails, the status says **Failed** and the log says why.

![A failed build](/docs/assets/build-and-package/05-build-dashboard.png)

## 3. Run

The game starts in its own window. It first prepares its renderer, the part that draws the picture, so you see a loading screen.

![The game loading](/docs/assets/build-and-package/07-game-loading.png)

Then the game runs.

![The running game](/docs/assets/build-and-package/08-packaged-game.png)

## 4. Find the package

The **package** is the folder that holds the finished game. It is in your project under this path, where `<project>` is the name of your project:

```
target/release/package/<project>_entry/
```

The folder holds the `.exe`, the DLLs that it needs and a `Content` folder with your packed assets. A DLL is a library file that the program loads when it runs. If a plugin of your project brings files from another company, those files and a `Licenses` folder are there too. Share the whole folder, because the `.exe` does not work without the rest. A small test project came to about 156 MB.

The build packs only the default level and the levels under **Included Levels**. A level that is not listed is missing from the game. See [Project settings](./project-settings).

## Known limits

- This guide has been checked only for Windows, on the machine that did the building.
- Other platforms need their own toolchains. See [Which platforms you can build for](#which-platforms-you-can-build-for).

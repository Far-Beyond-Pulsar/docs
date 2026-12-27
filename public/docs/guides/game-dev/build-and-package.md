---
title: "Build and Package"
description: "Build your game, run it and find the files to share"
category: "game-dev"
position: 24
icon: "Package"
---

# Build and package

**Build & Run** turns your project into a standalone game: it generates the build files, packs your content, compiles and starts the game. This guide covers building for the Windows machine you are on.

## Before you start

- You need a working Rust toolchain. The first build compiles a lot and takes a while.
- The editor needs the engine SDK. If it cannot find one, the build fails with "no engine SDK": set the `PULSAR_SDK` environment variable to an SDK and start the editor again.

![The missing SDK error](/docs/assets/build-and-package/04-build-error-dialog.png)

> **Running the engine from a source checkout?** With the default plugins, the build can currently fail because the voxel plugin's example levels are missing from the copied SDK. If you do not use voxels, add `"pulsar.voxel" = false` under `[plugins]` in `Pulsar.toml`.

## 1. Pick a configuration

Open the arrow beside the build button.

![The build menu](/docs/assets/build-and-package/01-build-configurations.png)

**Build & Run** is the one to start with. **Edit Configurations...** opens the list, where you can change the build mode, the platforms and the steps.

![Build configurations](/docs/assets/build-and-package/02-configuration-editor.png)

| Build mode | Use it for |
|---|---|
| Debug | Fast to compile, slow to run |
| Release | Testing real performance |
| Shipping | Release with fat LTO, one codegen unit and stripped symbols |

## 2. Build

Select **Build & Run** and press the button.

![Build & Run selected](/docs/assets/build-and-package/03-build-and-run-selected.png)

The **Build Dashboard** shows the log, the progress and the processes. **Cancel Build** stops it.

![Building](/docs/assets/build-and-package/06-building.png)

If it fails, the status says **Failed** and the log says why.

![A failed build](/docs/assets/build-and-package/05-build-dashboard.png)

## 3. Run

The game starts in its own window. It first prepares its renderer.

![The game loading](/docs/assets/build-and-package/07-game-loading.png)

![The running game](/docs/assets/build-and-package/08-packaged-game.png)

## 4. Find the package

The finished game is in your project under:

```
target/release/package/<project>_entry/
```

It holds the `.exe`, the DLLs it needs and a `Content` folder with your packed assets. Share the whole folder, not just the `.exe`. A small test project came to about 156 MB.

Only the default level and the levels under **Included Levels** are packed. See [Project settings](./project-settings).

## Known limits

- This guide has been checked for Windows on the building machine only.
- The platform list offers more targets, which need their own toolchains. Android has not been tried on a device, and Web builds are not possible yet.

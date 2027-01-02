---
title: "Build and Package"
description: "Build your game, run it and find the files to share"
category: "game-dev"
position: 24
icon: "Package"
lastUpdated: "2027-01-01"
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

- A working Rust toolchain, which is the Rust compiler and its tools, and your system's C++ build tools. If something is missing, Build and Play open a window that names it, and an **Install** button gets it where the editor can. The first build compiles a lot and takes a while.
- The engine software development kit (SDK), which is the copy of the engine source that your game is built with. If the editor cannot find one, the build fails with "no engine SDK". Set the `PULSAR_SDK` environment variable to an SDK and start the editor again.

![The missing SDK error](/docs/assets/build-and-package/04-build-error-dialog.webp)

Engine releases up to 0.3.3 do not include an SDK, so packaging needs a newer engine or an engine run from source. [From install to a packaged game](/docs/getting-started/from-install-to-game) lists the tools to install and the steps in order.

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

![The build menu](/docs/assets/build-and-package/01-build-configurations.webp)

Start with **Build & Run**. **Edit Configurations...** opens the list, where you can change the build mode, the platforms and the steps.

![Build configurations](/docs/assets/build-and-package/02-configuration-editor.webp)

The **build mode** trades the time it takes to compile against the speed of the finished game.

| Build mode | Use it for |
|---|---|
| Debug | Fast to compile, slow to run |
| Release | Testing real performance |
| Shipping | Release with fat LTO, one codegen unit and no symbols in the program |

Choose Shipping for a game that you give to players. The command `pulsar package` builds Shipping unless you give `--profile`, with the same settings as the editor. A Shipping build for a computer also converts your textures to the form that the graphics card reads. In the other modes the game converts them itself, which makes its first start longer. The converted textures are stored beside the originals, so the package is larger.

Fat link-time optimisation (LTO) and one codegen unit both let the compiler optimise across more of the program at once, which makes compiling slower. **Symbols** are the names used for debugging. On Windows they are in a separate `.pdb` file, which you need to read a crash report.

## 2. Build

Select **Build & Run** and press the button.

![Build & Run selected](/docs/assets/build-and-package/03-build-and-run-selected.webp)

The **Build Dashboard** shows the log, the progress and the processes. **Cancel Build** stops the build.

![Building](/docs/assets/build-and-package/06-building.webp)

If the build fails, the status says **Failed** and the log says why.

![A failed build](/docs/assets/build-and-package/05-build-dashboard.webp)

## 3. Run

The game starts in its own window. It first prepares its renderer, the part that draws the picture, so you see a dark picture with a bar. Then it loads the first level behind a progress bar.

![The game loading](/docs/assets/build-and-package/07-game-loading.webp)

Then the game runs.

![The running game](/docs/assets/build-and-package/08-packaged-game.webp)

## 4. Find the package

The **package** is the folder that holds the finished game. It is in your project under this path, where `<project>` is the name of your project in lowercase, with `_` in place of spaces and other characters:

```
target/release/package/<project>_entry/
```

The folder holds the `.exe`, the DLLs that it needs and a `Content` folder with your packed assets. A DLL is a library file that the program loads when it runs. If a plugin of your project brings files from another company, those files and a `Licenses` folder are there too. Share the whole folder, because the `.exe` does not work without the rest. A small test project came to about 156 MB.

The build packs only the default level and the levels under **Included Levels**. A level that is not listed is missing from the game. See [Project settings](./project-settings).

If a picture, sound or other file works in the editor but not in the finished game, read the warnings of the build first. A script may play a Montage or an animation clip by its file name, and the build finds those. A script written in Rust is compiled, so the build cannot read the names in it. A file that a script finds by a name it puts together has no warning, because the build cannot see it. Add such files to **Always Include** in the project settings. A plugin's `examples` folder ships only the files that your game names, and what those name.

## 5. Prepare for crash reports

A game that you gave to somebody can crash on their computer, where you cannot look. The finished game therefore writes two kinds of files there: a **log** of each run, and a **crash report** when it stops on an error. After a crash on Windows, a message tells the player and offers to open the folder. Nothing is sent to you or to anyone else. The player sends the file if they want to.

On Windows, the files are in this folder, where `<game>` is the name of your project:

```
%LOCALAPPDATA%\<game>\data\
```

The folder `logs` holds the logs, and `crash-reports` holds the reports.

To say where players should send a report:

1. Open **Project Settings** and choose **Logs and Crash Reports**.
2. In **Send Reports To**, type an e-mail address or a web page. The report and the message name it.
3. Save, and build the game again.

The same page has switches that turn off the log, the reports and the message.

A report says where in the program the crash happened, as numbers. Only the symbols of the same build turn the numbers into names. After each build that you share, copy `<project>_game.exe` and `<project>_game.pdb` from `target/release/` to a safe place, because the next build replaces it. [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports) explains how to read a report.

The files leave out the name of the player's own folder. They do hold what your scripts print, so do not print anything private about a player.

## 6. Share the licence notices

Your game contains code that other people wrote. Most of their licences require you to pass their terms on. The package holds a file named `THIRD-PARTY-NOTICES.txt` that lists this code and its licences. Keep the file with the game when you share it.

Pulsar Engine itself uses the Mozilla Public License 2.0 (MPL-2.0). The licence covers the engine's own files, so you can license the rest of your game as you like. You must tell your players where to get the source of the MPL files in your game, and the notices file does that. If you change one of those files, you must share your changed version under the MPL. This summary is not legal advice.

A game for Android, iOS or the web does not get the notices file yet. The same is true of a game that `pulsar package` builds for another platform than your computer's.

## Keep secrets out of the game

Every player gets a copy of what you package, so a password or key in it is no longer private. The build therefore looks through the packed content for private keys, for access tokens of well-known services and for files such as `.env`. It names the file and the kind of secret, and never prints the secret.

- A **Shipping** build of the game stops until you take the file, or the secret in it, out of the project. Check the **Always Include** list first, because a wide pattern there can pick up such files.
- Other build modes and dedicated servers only warn.
- A Google API key only warns, because some games ship one on purpose. Restrict the key in the Google console.

The command `pulsar package` also looks through the program and the files beside it, and only warns there. The check knows a few common kinds of secret, so a build with no warning does not prove that the game holds none.

## Known limits

- This guide has been checked only for Windows, on the machine that did the building.
- Other platforms need their own toolchains. See [Which platforms you can build for](#which-platforms-you-can-build-for).

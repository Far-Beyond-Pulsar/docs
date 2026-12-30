---
title: From Install to a Packaged Game
description: Install Pulsar, make a small project, play it and package it as a game that runs without the editor.
order: 2
icon: Rocket
lastUpdated: "2026-12-30"
---

This page takes you from a computer without Pulsar to a folder that holds your own game. You install the launcher and the engine, make a project, change its level, play it and package it. The example game is called `MyFirstGame`.

Windows x64 is the platform these steps are written for. Read [Linux](./installation/linux) or [macOS](./installation/macos) first if you use one of those, because both are less tested.

A few words appear throughout:

- **Pulsar Hub**, or the Hub, is the launcher. It installs engines, keeps your projects and opens the editor.
- The **engine** is the program that contains the editor. You can have several versions side by side.
- A **project** is the folder that holds your game.
- To **package** a game is to build it into a program that runs without the editor.

## Check which engine version you need

Packaging compiles your game from the engine's source code. A copy of that source, the **engine software development kit (SDK)**, ships inside engine releases newer than 0.3.3.

With version 0.3.3 or an older one, you can make and play a game, but **Build & Run** stops with "no engine SDK". If the Hub offers nothing newer than 0.3.3, run the engine from its source code instead, as [Building Pulsar from source](../engine-dev/building-from-source) describes.

## 1. Install the Hub

Follow the page for your system: [Windows](./installation/windows), [Linux](./installation/linux) or [macOS](./installation/macos).

## 2. Install an engine

On the first run, the Hub asks you to **Install an engine**. Pick a **Stable** release, wait for the installation to finish and press **Continue**. The next step offers plugins, which you do not need for this page. Press **Done**.

If you closed that window, open **Versions** in the sidebar and press **Install**.

## 3. Install the build tools

The editor runs without any other tools. Packaging a game does not, because it compiles Rust code on your computer. You need:

- **Rust**, the programming language of the engine, with its build tool Cargo.
- A **C/C++ toolchain**, which Rust uses to put the program together.

Open **Dependencies** at the bottom of the Hub's sidebar. The dialog shows a row for the **Rust toolchain** and one for the **C/C++ build tools**.

1. If Rust is missing, press **Install Rust**.
2. If the build tools are missing, follow the instruction that the dialog shows. On Windows, install the Visual Studio Build Tools with the **Desktop development with C++** workload.
3. Close the Hub, open it again and check that both rows report no problem.

The Hub installs the newest stable Rust. The engine is developed with Rust 1.99.1, and an installed engine does not choose that version for your project. If the two differ and a build fails, see [If something goes wrong](#if-something-goes-wrong).

In some Hub versions, the dialog says that installed engines do not need these tools. That is true for the editor, but not for packaging a game.

## 4. Create the project

1. In the Hub, open **Templates** in the sidebar.
2. Choose **Blank Project** and pick a folder. The Hub makes the project inside it, in a folder named `Template-Blank`.
3. A dialog offers to connect the project to your own Git repository. You can leave the address empty.
4. Open `Pulsar.toml` in the `Template-Blank` folder with a text editor. Remove the `#` from the line `# name = "My Game"` and write `name = "MyFirstGame"`. The game and its program take this name.
5. In the Hub, click the project on the **Home** screen. The editor opens it.

Choose a folder that no cloud service copies, such as a folder outside OneDrive. The builds of a game take a lot of disk space.

## 5. Change the level and play it

The project opens its starting level, `scene/default.level`. The packaged game starts in the same level, so a change that you save there is in your game.

1. Choose **Create > Cube**.
2. In the **Properties** panel, set **Scale** to `0.005` on all three axes. The cube is then 1 m wide.
3. Click **Save** at the top right of the level toolbar.
4. Press **Play in Editor**. A **Game** tab opens and runs the level.
5. Press **Esc** to get your mouse back, and press the stop button.

To build a whole level, follow [Your first level](../guides/game-dev/first-level). That guide makes a new level, so you must then choose it as the **Default Level** in [Project Settings](../guides/game-dev/project-settings). Otherwise the game starts in the old one.

## 6. Package the game

1. Open the arrow beside the build button and choose **Build & Run**.
2. Press the button.

The **Build Dashboard** shows the progress. The first build compiles the engine, so it takes a long time and needs an internet connection and a lot of disk space. Later builds reuse most of that work.

When the build succeeds, the game starts in its own window.

## 7. Find and share your game

The package is this folder inside your project:

```
target/release/package/MyFirstGame_entry/
```

Share the whole folder, for example as a zip file, because the program does not run without the files beside it. Before you share it, read [Build and Package](../guides/game-dev/build-and-package), which explains build modes, crash reports and what to keep after each build.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "no engine SDK" | Use an engine newer than 0.3.3, or [run the engine from source](../engine-dev/building-from-source). |
| The build fails early and mentions `cargo`, `rustc` or `link.exe` | Check both rows under **Dependencies** in the Hub. |
| The build fails with compiler errors in code that you did not write | Open a terminal in your project folder, run `rustup toolchain install 1.99.1`, then `rustup override set 1.99.1`, and build again. |
| Your change is missing from the game | Save the level, and check that it is the **Default Level** or listed under **Included Levels**. |
| The build fails for another reason | Read the log in the **Build Dashboard**. It names the step that failed. |

## Known limits

- Nobody has followed these steps from start to finish on a clean computer. They come from the engine's and the Hub's source code and from the existing guides.
- With a packaged SDK, only the Coin Run sample has been built, on Linux with a software graphics driver. It started to its title menu and was not played. It has not been tried on Windows.
- The Rust 1.99.1 commands above have not been tried as a repair.
- The package has not been tried on a second computer, which may lack files that the building computer has.

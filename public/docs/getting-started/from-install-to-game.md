---
title: From Install to a Packaged Game
description: Install Pulsar, make a small project, play it and package it as a game that runs without the editor.
order: 2
icon: Rocket
lastUpdated: "2027-01-01"
---

This page takes you from a computer without Pulsar to a folder that holds your own game. You install the launcher and the engine, make a project, change its level, play it and package it. The example game is called `MyFirstGame`.

Windows x64 is the platform these steps are written for. Read [Linux](./installation/linux) or [macOS](./installation/macos) first if you use one of those, because both are less tested.

A few words appear throughout:

- **Pulsar Hub**, or the Hub, is the launcher. It installs engines, keeps your projects and opens the editor.
- The **engine** is the program that contains the editor. You can have several versions side by side.
- A **project** is the folder that holds your game.
- To **package** a game is to build it into a program that runs without the editor.

## Check which engine version you need

Packaging compiles your game from the engine's source code. A copy of that source, the **engine software development kit (SDK)**, ships only inside engine releases newer than 0.3.3. On 1 January 2027 the newest release was 0.3.3.

With version 0.3.3 or an older one, you can make and play a game, but **Build & Run** stops with "no engine SDK". If the Hub offers nothing newer, run the engine from its source code, as [Building Pulsar from source](../engine-dev/building-from-source) describes. Skip step 2, create the project as step 4 describes, and open it with `just run --project-path <folder>` from the engine's folder instead of clicking it in the Hub.

## 1. Install the Hub

Follow the page for your system: [Windows](./installation/windows), [Linux](./installation/linux) or [macOS](./installation/macos).

## 2. Install an engine

After the welcome page of the first run, the Hub asks you to **Install an engine**. Pick a **Stable** release, wait for the installation to finish and press **Continue**. The next step offers plugins, which you do not need for this page. Press **Done**.

If you closed that window, open **Versions** in the sidebar and press **Install**.

## 3. Install the build tools

You can edit and play the project of this page without any other tools. Packaging it needs tools, because it compiles Rust code on your computer:

- **Rust**, the programming language of the engine, with its build tool Cargo.
- A **C/C++ toolchain**, which Rust uses to put the program together.

Open **Dependencies** at the bottom of the Hub's sidebar. The dialog shows a row for the **Rust toolchain** and one for the **C/C++ build tools**.

1. If Rust is missing, press **Install Rust**.
2. If the build tools are missing, follow the instruction that the dialog shows. On Windows, install the Visual Studio Build Tools with the **Desktop development with C++** workload.
3. Close the Hub, open it again and check that both rows report no problem.

In Pulsar Hub 0.8.0, the dialog says that installed engine versions need none of these tools. That is true for editing, but not for packaging a game.

You do not choose a Rust version. A build writes the version that the engine uses into a file named `rust-toolchain.toml` in your project, and Rust downloads that version when it is missing.

## 4. Create the project

1. In the Hub, press `Ctrl+N`.
2. In **Project Name**, type `MyFirstGame`. The game takes this name.
3. Choose a **Location**. The Hub makes the project folder inside it.
4. Press **Create Project**. The project appears on the **Home** screen.
5. Click the project. The editor opens it.

Choose a location that no cloud service copies, such as a folder outside OneDrive. The builds of a game take a lot of disk space.

Do not start from the **Blank Project** template for this page. The template holds older Rust code that engines built from the present source cannot compile, so its builds fail.

## 5. Change the level and play it

A new project has no level, so the editor makes one from its starter content, a cathedral, and saves it as `scene/default.level`. The packaged game starts in the same level, so a change that you save there is in your game.

1. In the level toolbar, choose **Create > Cube**. The cube is 1 m wide. Version 0.3.3 and older create it at scale 1, so set **Scale** in the **Properties** panel to `0.005` on all three axes.
2. Click **Save** at the top right of the level toolbar.
3. Press **Play in Editor**. A **Game** tab opens and runs the level.
4. Click the view to give the game your keyboard and mouse.
5. Press **Esc** to get them back, and press the stop button.

To build a whole level, follow [Your first level](../guides/game-dev/first-level). That guide makes a new level, so you must then choose it as the **Default Level** in [Project Settings](../guides/game-dev/project-settings). Otherwise the game starts in the old one.

## 6. Package the game

1. Open the arrow beside the build button and choose **Build & Run**.
2. Press the button.

If a tool is missing, a window names it. It has an **Install** button where the editor can get the tool. Install what is missing and start the build again.

The **Build Dashboard** shows the progress. The first build compiles the engine, so it takes a long time and needs an internet connection and a lot of disk space. Later builds reuse most of that work.

When the build succeeds, the game starts in its own window.

## 7. Find and share your game

The package is this folder inside your project. The name is in lowercase, although you typed capital letters:

```
target/release/package/myfirstgame_entry/
```

Share the whole folder, for example as a zip file, because the program `myfirstgame_entry.exe` does not run without the files beside it. Before you share it, read [Build and Package](../guides/game-dev/build-and-package), which explains build modes, crash reports and what to keep after each build.

## If something goes wrong

The table lists problems that you may meet and what to do about each.

| What you see | What to do |
| --- | --- |
| "no engine SDK" | Use an engine newer than 0.3.3, or [run the engine from source](../engine-dev/building-from-source). |
| A window says that something is missing | Press **Install** where there is one, or follow the instruction in the window. |
| The build fails early and mentions `cargo`, `rustc` or `link.exe` | Check both rows under **Dependencies** in the Hub. |
| The build reports compiler errors in `test_scripts` | The project comes from the **Blank Project** template. Close the editor, delete the folder `test_scripts` inside the project's `scripts` folder and build again. |
| Your change is missing from the game | Save the level, and check that it is the **Default Level** or listed under **Included Levels**. |
| The build fails for another reason | Read the log in the **Build Dashboard**. |

## Known limits

- Nobody has followed these steps from start to finish, on a clean computer or on any other. They come from the source code of the engine and the Hub and from the existing guides.
- No engine release with an SDK existed when this page was written, so packaging from an installed engine was not tried.
- The problem with the **Blank Project** template was found by reading its code. The template was not built, and deleting the folder was not tried as a repair.
- The package has not been tried on a second computer, which may lack files that the building computer has.

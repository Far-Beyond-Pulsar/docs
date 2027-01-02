---
title: "Project Settings"
description: "Choose what your game starts with and how it renders"
category: "game-dev"
position: 23
icon: "Settings"
lastUpdated: "2026-12-31"
---

# Project settings

Project settings belong to the project and travel with it. They decide which level the game starts in, how the game renders and how each plugin behaves. A **plugin** is an add-on that gives the engine a feature. This page shows how to open the settings, change them and find them.

The setting that every game needs is **Default Level**. A new game does not know which of your levels is the menu and which is the last boss, so you have to tell it where to start. Set it before you build your game for the first time.

## Open the window

Choose **Project > Project Settings**.

![The Project menu](/docs/assets/project-settings/01-project-menu.webp)

The window lists its pages on the left, with one group for plugins.

## Choose what the game starts with

The **Game** page has these settings:

- **Default Level**: the level the game starts in. Play in the editor plays the open level instead.
- **Included Levels**: other levels to ship. Only the listed levels and the assets they use are packaged, so add every level that a script loads.
- **Game Instance**: a Blueprint class that the game creates before any level. It stays when the game loads another level, so it can hold data that must survive a level change.
- **Ship Only Used Package Files**: leave out the files of your [packages](/docs/engine-dev/foundations/packages) that the game's levels, classes and assets do not use. It is off at first, so every file of every package ships. Turn it on for a smaller game, unless a script loads a package file by its name.
- **Always Include**: files that ship even if no level, class or asset names them. The build finds a file by its name in your levels, assets and scripts. It cannot find a name that a script puts together, such as `"door_" + number`, or one that is only in Rust code, and the file is then missing from the finished game. Type the path of a file or folder, or a pattern, and click **Add**. For example, `assets/doors/door_*.png` ships all door pictures, and `assets/ui/**` ships a folder with everything in it.

![The Game page](/docs/assets/project-settings/02-game-page.webp)

## Change a rendering setting

The **Rendering** page covers upscaling, render scale, reflections and more. **Upscaling** draws the picture at a lower resolution and then enlarges it ([Upscaling and frame rate](./upscaling) helps you choose). A setting that has no effect at present says so. For example, **Render Scale** says so while **Upscaling** is Automatic.

![The Rendering page](/docs/assets/project-settings/03-rendering-page.webp)

Turn on **Screen Space Reflections**. A dot marks the changed setting, the arrow beside it puts the default back, and **Save** appears at the top. Click **Save**. Many rendering settings take some seconds to apply.

![A changed setting](/docs/assets/project-settings/04-changed-setting.webp)

The editor saves rendering settings in `.pulsar/project/rendering.toml`. If you close the window without saving, you lose your changes.

## Leave the graphics backend on Automatic

A **graphics backend** is the system interface that the engine draws through, such as Vulkan or DirectX 12. **Graphics Backend** is on the **Renderer / Device** page and starts on **Automatic**, which picks a suitable one on each player's computer.

Leave it on **Automatic** unless you have a reason to change it. If you choose **Vulkan**, players with an NVIDIA Spark device (RTX Spark or N1X) see a warning at every start of the finished game. On such a device, Vulkan has crashed Windows with a blue screen within minutes, and a crash can cost the player unsaved work in other programs. The crashes were seen on one device, and their cause is not confirmed. **Automatic** uses DirectX 12 on these devices.

The editor has a **Graphics Backend** of its own in **Editor Settings**. If your computer does not offer the one that you chose, the editor starts as if it were **Automatic**, and the Problems window says so.

## Find settings

To see only what this project changes, tick **Changed from default**. **Reset all** puts the listed settings back to default, after it asks you to confirm.

![Changed from default](/docs/assets/project-settings/05-changed-from-default.webp)

To find a setting by name, type in **Search settings**.

![Searching for "reflection"](/docs/assets/project-settings/06-search.webp)

## Plugin settings

Plugins have their own pages under **Plugins**. For example, the **NPCs** page has the time that NPCs, the characters the game controls, may use per frame.

![A plugin's page](/docs/assets/project-settings/07-plugin-page.webp)

## See and free disk space

The engine keeps caches and other generated files in your project's `.pulsar` folder. Open the **Disk Usage** page to see how large each folder is and what limits it.

A folder that the engine can make again has a **Clear** button. It asks before it deletes. Files that are in use or were written recently can stay. Your saved games, backups and other work never have the button.

Some of these folders also have a **Limit** button, where you choose how large the folder may grow. The editor removes the oldest files above the limit when it next starts or opens a project.

Editor Settings has its own **Disk Usage** page for the files the editor keeps for every project.

## Known limits

- Some descriptions have uneven gaps in their text.
- Editor preferences, such as the theme, are not on this page. They are in Editor Settings.

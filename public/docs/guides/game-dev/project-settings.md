---
title: "Project Settings"
description: "Choose what your game starts with and how it renders"
category: "game-dev"
position: 23
icon: "Settings"
---

# Project settings

Project settings belong to the project and travel with it: which level the game starts in, how it renders, and each plugin's options.

## Open the window

Choose **Project > Project Settings**.

![The Project menu](/docs/assets/project-settings/01-project-menu.png)

The pages are listed on the left, with one group for plugins.

## Choose what the game starts with

The **Game** page has:

- **Default Level**: the level the game starts in. Play in the editor plays the open level instead.
- **Included Levels**: other levels to ship. Add every level a script loads, because only listed levels and the assets they use are packaged.
- **Game Instance**: a Blueprint class that is created before any level and stays across level loads.

![The Game page](/docs/assets/project-settings/02-game-page.png)

## Change a rendering setting

The **Rendering** page covers upscaling, render scale, reflections and more. A setting that has no effect at present says so, as **Render Scale** does while **Upscaling** is Automatic.

![The Rendering page](/docs/assets/project-settings/03-rendering-page.png)

Turn on **Screen Space Reflections**. A dot marks the changed setting, the arrow beside it puts the default back, and **Save** appears at the top. Click **Save**. Many rendering settings take some seconds to apply.

![A changed setting](/docs/assets/project-settings/04-changed-setting.png)

Rendering settings are saved in `.pulsar/project/rendering.toml`. Closing the window without saving discards your changes.

## Find settings

Tick **Changed from default** to see only what this project changes. **Reset all** puts the listed settings back to default, after asking.

![Changed from default](/docs/assets/project-settings/05-changed-from-default.png)

Or type in **Search settings**.

![Searching for "reflection"](/docs/assets/project-settings/06-search.png)

## Plugin settings

Plugins have their own pages under **Plugins**. For example, **NPCs** has the time NPCs may use per frame.

![A plugin's page](/docs/assets/project-settings/07-plugin-page.png)

## Known limits

- Some descriptions have uneven gaps in their text.
- Editor preferences, such as the theme, are in Editor Settings, not here.

---
title: "Graphics options menu"
description: "Let players choose their window, frame rate and picture quality, and keep the choices"
category: "game-dev"
position: 35
icon: "SlidersHorizontal"
lastUpdated: "2026-12-30"
---

# Graphics options menu

Players have different machines and screens. A **graphics options menu** lets each player choose how the game looks and how fast it runs. This guide wires the Blueprint nodes behind such a menu and keeps the choices for the next start.

The Coin Run sample (`assets/examples/coin_run` in the engine repository) has a small menu like this one. Its script is in `src/classes/Menu/class.ts`.

The nodes are in the palette category **Graphics**. To make the menu itself, follow [Game UI and HUD widgets](./game-ui) first. Put the graph in your game instance class, or in the class that owns the menu.

> **Test in a standalone game.** Play in the editor does not change the window or the quality settings, because they belong to your project. The menu still shows what you picked. Use **Build & Run** to see the effect.

## Fill the menu when it opens

The list of displays and resolutions depends on the player's machine, so read it when the menu opens.

1. Call **Get Resolutions** with an empty `display`. It returns texts such as `1920x1080`, smallest first.
2. Show them in a list.
3. Call **Get Window Mode**, **Get Window Resolution** and **Get VSync** to select the current values.

## Change the window

Call **Set Window** with these pins:

| Pin | Value |
|---|---|
| `mode` | `Windowed`, `Borderless` or `Exclusive` |
| `resolution` | A text from **Get Resolutions**, or empty for the size of the display |
| `display` | A name from **Get Displays**, or empty for the display the window is on |

**Borderless** covers the whole display at the size of the display. **Exclusive** gives the game the display with a video mode of its own.

For vsync, call **Set VSync**. For the frame rate, call **Set Frame Rate Cap**, where `0` means no limit. **Set Unfocused Frame Rate Cap** saves power while the player is in another program.

## Offer HDR

A **high dynamic range (HDR)** display can show lamps, fire and the sun brighter than the white of a page. Your game looks the same on it as on any other display, except that these highlights go on above white.

1. When the menu opens, call **Is HDR Available**. It is true while the window is on a display that has HDR on. If it is false, disable the option in your menu. The player may first have to turn HDR on in the settings of their system.
2. Call **Get HDR** to show the current choice.
3. When the player changes the option, call **Set HDR**.

To have HDR on from the first start, set `"hdr_output": true` under `"window"` in `Pulsar/project.json`. On other displays the game still shows its usual picture.
## Quality presets

**Quality Preset** (`rendering.quality_preset`) sets the quality settings of the renderer and of every plugin together. Its values are `low`, `medium`, `high`, `ultra` and `custom`. For a simple menu, call **Set Graphics Choice** with `rendering.quality_preset`.

A new project has `custom`, where each setting keeps its own value. If you change one setting while a preset is chosen, the preset turns to `custom` and the other settings keep the values that the preset gave them.

The project also chooses a preset for each platform, in **Project Settings**, on the **Quality by Platform** page. A game takes the preset of its platform as it starts, before the choices of the player.

| Platform | Preset at first |
|---|---|
| Windows, Linux, macOS | The project's settings |
| Android, iOS, Meta Quest | Low |
| Web | Medium |

The presets do not change texture quality, bloom, or the limits that depend on your content, such as the number of decals or sprites.

## Change the quality

Each quality setting has a name such as `rendering.tsr_quality`. The `setting` pin of the nodes shows the names in a list.

| To change | Use | Example |
|---|---|---|
| A choice | **Set Graphics Choice** | `rendering.tsr_quality` to `performance` |
| An on or off setting | **Set Graphics Toggle** | `graphics.bloom_enabled` to off |
| A number | **Set Graphics Number** | `graphics.bloom_intensity` to `0.5` |

To fill a list with the values of a choice, call **Get Setting Choices**. The **Upscaling** setting (`rendering.tsr_quality`) usually makes the largest difference to the frame rate. [Upscaling and frame rate](./upscaling) explains its values.

Some settings rebuild the renderer. The picture does not change until the rebuild is done, which takes a moment.

## Keep the choices

1. When the player confirms the menu, call **Save Graphics Options**. The game applies the choices again at the next start.
2. For a **Reset to defaults** button, call **Reset Graphics Options**. The quality settings return to the values of your project at once. The window, vsync, HDR and frame rate caps return at the next start.

A wrong window choice can leave a player with a picture that they cannot see. Therefore, a good menu asks "Keep these settings?" after **Set Window**. It calls **Save Graphics Options** only after a yes, and sets the old window again after a few seconds without an answer.

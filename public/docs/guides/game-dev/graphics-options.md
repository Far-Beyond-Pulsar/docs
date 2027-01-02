---
title: "Graphics options menu"
description: "Let players choose their window, frame rate and picture quality, and keep the choices"
category: "game-dev"
position: 35
icon: "SlidersHorizontal"
lastUpdated: "2026-12-31"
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

### What each preset sets

The table lists every setting that the presets decide, with its value at each level. A plugin that is turned off has no settings here.

| Group | Setting | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Rendering | Upscaling | performance | balanced | quality | native |
| Rendering | Motion Blur Quality | low | medium | high | ultra |
| Rendering | Capture Depth | 1 | 1 | 2 | 3 |
| Ambient Occlusion | Quality | low | medium | high | ultra |
| Denoiser | Shadow Filter Passes | 1 | 1 | 2 | 2 |
| Global Illumination | GI Quality | probes | pixels_16 | pixels_16 | pixels_4 |
| Global Illumination | Pixel Hit Light Samples | 2 | 3 | 4 | 8 |
| Global Illumination | Traced Reflections | off | half | half | full |
| 2D Lighting | Light Texture Resolution | eighth | quarter | half | full |
| Texture Feedback | Feedback Resolution | 8 | 4 | 4 | 2 |
| Portals | Recursion Depth | 1 | 2 | 3 | 4 |
| Cables | Cable Smoothness | low | medium | high | ultra |
| Volumetric Fog | Fog Resolution | standard | standard | standard | high |
| Ray Fog | Ray Fog Preset | low | medium | high | high |
| Foliage | Overall Quality | low | medium | high | ultra |
| Camera Lens | Depth of Field Quality Limit | 0 | 1 | 2 | 2 |
| Camera Lens | Max Blur Size (pixels) | 32 | 64 | 128 | 128 |
| Shadows | Shadow Quality | low | medium | high | ultra |
| Shadows | Shadow Memory (MB) | 96 | 160 | 256 | 384 |
| Shadows | Shadow Max Resolution | 1024 | 2048 | 2048 | 2048 |
| Shadows | Shadow Updates per Frame | 16 | 32 | 32 | 64 |
| Shadows | Shadow Distance | 250 | 500 | 800 | 1500 |
| Shadows | Sun Shadow | maps | rays | rays | rays |
| Direct Light | Light Candidates | 4 | 8 | 8 | 16 |
| Direct Light | Traced Pixels | 16 | 4 | 4 | 1 |
| Direct Light | Sun Traced Pixels | 4 | 1 | 1 | 1 |
| Virtual Geometry | Shape Error | 2.5 | 1.75 | 1.33 | 1 |
| Ray Tracing | Ray Tracing Culling Radius | 150 | 300 | 500 | 1000 |
| Ray Tracing | Traced Plant Radius | 250 | 500 | 1000 | 2000 |
| Transparency and Glass | Rough Glass Blur Levels | 3 | 4 | 6 | 6 |
| Transparency and Glass | Lamp Shadow Rays | 1 | 2 | 4 | 8 |
| Neural Fluids | Neural Fluids Resolution | quarter | half | half | full |
| Neural Fluids | Neural Fluids Steps | 32 | 64 | 64 | 128 |
| Neural Fluids | Neural Fluids Network Rate | 4 | 2 | 2 | 1 |
| Neural Fluids | Neural Fluids Simulation Resolution | 32 | 48 | 64 | 96 |
| Particles | Particle Pool | 262144 | 1048576 | 1048576 | 2097152 |
| Particles | Timeline Catch-Up | 262144 | 1048576 | 1048576 | 4194304 |
| Particles | Rain and Snow | 12288 | 24576 | 49152 | 98304 |
| Sky | Cloud Quality | low | medium | high | ultra |
| Voxels | Detail (pixels a cell) | 2 | 1.5 | 1 | 0.75 |
| Voxels | Voxel Memory | 1024 | 2048 | 3072 | 4096 |
| Voxels | Sky Occlusion Quality | 1 | 2 | 4 | 8 |
| Water | Reflection Resolution | 0.25 | 0.5 | 0.5 | 1 |
| Water | Caustics Resolution | 256 | 512 | 512 | 1024 |
| Water | Underwater Light Shafts | off | low | medium | high |
| Water | Spray Density | low | medium | high | ultra |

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

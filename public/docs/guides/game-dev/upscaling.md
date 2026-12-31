---
title: "Upscaling and frame rate"
description: "Choose how many pixels your game draws, and add AMD FSR to a project"
category: "game-dev"
position: 24
icon: "Scaling"
---

# Upscaling and frame rate

A display of 1920 × 1080 has about two million pixels, and a game that draws all of them in every frame may be too slow. **Upscaling** draws fewer pixels and rebuilds the full picture from the last frames, so your game runs faster and stays close to the full picture. This guide shows how to choose the setting for your game, and how to add AMD FSR, another way of rebuilding the picture.

The part that rebuilds the picture is the **upscaler**. Pulsar has its own, which works on every graphics card and needs no setup.

## Choose the percentage

Open **Project Settings**, click **Rendering** and find **Upscaling** under **Quality**. The percentage is the share of the display's width, and of its height, that is drawn. At 50 % the game draws half the width and half the height, which is a quarter of the pixels.

| Choice | When to use it |
|---|---|
| **Automatic** | The default. It is the same as Balanced, but it draws less, down to 50 %, on a computer that would show fewer than 60 frames a second |
| **Ultra Performance (33 %)** | The game is still too slow with Performance. What moves, and what comes into view behind it, is clearly less exact |
| **Performance (50 %)** | The game is too slow. The picture is softer while things move |
| **Balanced (67 %)** | A good start for most games |
| **Quality (75 %)** | The game is fast enough and you want a sharper picture |
| **Native (100 %)** | You want the best picture. Every pixel is drawn, and the upscaler only smooths edges |
| **Dynamic (50 to 100 %)** | The game runs on many different computers. The percentage changes while the game runs, so that the graphics card keeps up with the display |
| **Off** | You do not want an upscaler. **Render Scale** then says how much is drawn, and the light is noisier |

Click **Save**. You see a new percentage at once. Turning upscaling on or off takes longer, because the engine has to prepare the renderer again.

To judge a choice, move the camera. A lower percentage looks close to a higher one while everything is still, and the difference shows in motion. To see how much time a choice saves, record your game with the [profiler](./profiling-and-problems).

## Add AMD FSR

**AMD FSR** is an upscaler made by AMD. It works on graphics cards from any vendor, but only on Windows and with Vulkan. It is an optional plugin, so your project has it only if you add it. A **plugin** is a part that adds something to the engine.

The plugin needs a library from AMD, which has its own licence. The editor shows you that licence and downloads the library only after you accept it.

1. Copy the [Plugin_FSR](https://github.com/Far-Beyond-Pulsar/Plugin_FSR) repository into your project's folder as `extensions/fsr`.
2. In the editor, open the **Extensions** window and allow the project's plugins. A plugin is code that runs on your computer, so the editor asks first.
3. Under **AMD FSR**, click **Read the license**, read it and accept it. The editor downloads about 36 MB.
4. Press **Play**, or use **Build & Run**. The game now contains the plugin.

FSR draws whenever **Upscaling** is on, at the percentage you chose. To go back to Pulsar's own upscaler, turn off **Use FSR** in the project settings under **AMD FSR**. Where FSR cannot run, for example on Linux, the game uses Pulsar's own upscaler by itself.

When you package the game, the engine places AMD's library beside it, and AMD's licence in the `Licenses` folder.

## Known limits

- FSR was not tried in a packaged game or in the editor's own viewport.
- FSR 4, which AMD's library uses on Radeon RX 6000 cards and later, was not tried. On the cards that were tried, the library used FSR 3.1.

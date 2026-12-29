---
title: "Render a movie"
description: "Turn a sequence into image files, sound and video with the Render Queue"
category: "cinematics"
position: 10
icon: "Film"
lastUpdated: "2026-12-29"
---

A game draws as fast as it can. A movie needs each frame at an exact time, even when a frame takes long to draw. The **Render Queue** draws a sequence frame by frame into image files.

## Set up a movie

Save the sequence first, because the render reads the saved files.

1. Open the **Render Queue** panel.
2. Click **Add this sequence**.

![The Render Queue](/docs/assets/cinematics/render-queue.png)

Each movie has these settings. Click a button to change its value.

| Button | What it sets |
| --- | --- |
| **On** / **Off** | Whether **Render** includes this movie. |
| **Draft**, **Final** or **Path traced** | The quality. It also sets the size and the samples. |
| Size | 1280×720, 1920×1080, 2560×1440 or 3840×2160. |
| Frame rate | The rate of the sequence, 24, 30 or 60. |
| Samples | 1, 4, 8, 16 or 32 moments drawn for each frame. More samples give smoother motion blur and take longer. |
| **WAV** | Writes the sound to a file. |
| **MP4** | Also makes a video. |
| **EXR** | Also writes high dynamic range images for colour grading. |
| **Overwrite** | Draws frames again that already exist. |

The queue is saved beside the sequence in a `.renderqueue` file. The output goes to the `Renders` folder of your project, in a folder with the name of the movie.

## Render

Click **Render**. The editor starts a second copy of itself without a window and draws one movie after another. You can keep working. The panel and the task list show the progress, and **Cancel** stops the work.

The frames are files named like `Cinematic.000000.png`. If you stop a render and start it again, finished frames are kept. The render does not notice changes to the level or to assets, so turn on **Overwrite** after such a change.

## What a render needs

Check these points before a long render.

- MP4 needs the program `ffmpeg` on your `PATH`. The width and height must be even numbers.
- EXR, and more than one sample, need a render pipeline with a **Sub-sample Accumulation** node.
- **Path traced** needs a pipeline with a path tracer, which the Deferred pipelines have.
- The disk needs at least 2048 MB of free space.

## Known limits

- The panel has no controls for the output folder or the range of frames.
- The render does not include native Rust code of your project. Render a sequence that needs it from the packaged game.
- The tooltip of **Render** says that it builds the game, but it does not build anything.
- The render was not run for this page.

---
title: "Movie rendering"
description: "How a game process renders a level to image files, frame by frame, and how a plugin tells it what moves."
order: 30
lastUpdated: "2027-01-01"
---

A game draws as fast as it can and moves by the clock on the wall. A movie needs the opposite. Every frame belongs to an exact time, it may take as long as it needs, and it must not be written until everything in it has loaded. Pulsar therefore renders a movie in a process of its own: the game, with a renderer and no window.

```text
<game> --render-movie job.json
```

The game is the one built for the project, so it has the project's plugins and gameplay code. It reads the job, loads the level, renders the frames and exits. Its exit code is 0 when every frame is on disk.

## The job

A job is a JSON file (`pulsar_movie::MovieJob`). Only `driver`, `output` and `name` have no default.

```json
{
  "driver": "pulsar.movie.play",
  "driver_input": { "seconds": 4.0 },
  "output": "Renders/opening",
  "name": "opening",
  "width": 1920,
  "height": 1080,
  "frame_rate": { "numerator": 24 }
}
```

| Field | Default | Meaning |
|---|---|---|
| `level` | the startup level | Which level to load, relative to the content root |
| `driver`, `driver_input` | | What moves the world, and what it is given |
| `output`, `name` | | The folder and the file stem. A relative folder is relative to the job file |
| `width`, `height` | 1920, 1080 | The frame size in pixels |
| `frame_rate` | 24 | A fraction, so 23.976 is `24000`/`1001` |
| `first_frame`, `last_frame` | 0, the end | The range to draw. Earlier frames are still simulated |
| `warmup_frames` | 32 | Frames drawn and thrown away before the first one kept |
| `cut_warmup_frames` | 8 | The same at a camera cut |
| `settle_timeout_seconds` | 120 | How long one frame may wait for content before the render fails |
| `min_free_mb` | 2048 | Room that stays free on the output's disk |
| `overwrite` | false | Draw finished frames again |
| `samples` | 1 | Moments each frame is drawn at and averaged, up to 1024 |
| `shutter_angle` | 180 | How much of the frame the shutter is open, in degrees of 360 |
| `exr` | false | Also write each frame as a scene-linear EXR |
| `video` | false | Also encode the frames to `<name>.mp4` with your `ffmpeg` |
| `webm` | false | Also encode the frames to `<name>.webm` (VP9), which keeps their alpha |
| `background` | | What each frame starts from, as sRGB and an alpha: `[0, 0, 0, 0]` is clear. See "A transparent background" |
| `audio` | false | Also write the sound of the frames to `<name>.wav`, and put it in the video |
| `debug_view` | | A renderer debug view whose picture is the frame |
| `draws_per_moment` | 1 | Drawings of each moment, the game standing still, before it is kept |

The renderer's settings, including its upscaler preset and render scale, are the project's.

## Time

Frame `n` is at `n` times the frame duration. No clock is read for anything that shows. The game ticks by exactly the time since the last frame, and the renderer's animation clock and temporal filters advance by the same step. Every frame from time 0 is simulated, also outside the range, so a part of a movie matches the whole.

Particles that run on the GPU advance only while frames are drawn. When the process skips frames and then draws again, it draws `warmup_frames` frames first with the game standing still.

## Motion blur and anti-aliasing

With `samples` above 1, each frame is drawn at that many moments, spread over the part of the frame that the shutter is open, and each drawing is jittered by a fraction of a pixel. The game ticks to every moment, so things move between the samples. The `accumulate` node of the render graph (`helio_pass_postprocess::AccumulatePass`) keeps their mean in 32-bit linear HDR, before the tone map, so a bright thing that crosses a dark one adds its light and is not clipped first. Moments after a camera cut are left out of the frame they would have been mixed into.

A level whose render pipeline has no **Sub-sample Accumulation** node cannot render with `samples` above 1 or with `exr`, and the process says so. A frame takes about `samples` times as long to render.

## A transparent background

The picture of a level covers every pixel, so there is nothing to see through. A pipeline that draws only a screen layer, such as widgets, leaves the rest as the renderer cleared it. `background` sets that colour and its alpha, and the PNG files keep the alpha. The renderer works with colours multiplied by their alpha in linear light, and a PNG holds them unmultiplied in sRGB, so the process converts each frame (`pulsar_movie::alpha`).

The process refuses `background` with `samples` above 1 or `exr`, because the light that those sum has no alpha. It refuses a transparent one with `video`, because an MP4 has no alpha. Use `webm` for that.

## Path tracing

With `debug_view` set to the reference path tracer's view (`helio_pass_reference::REFERENCE_VIEW`), the frames are path traced. The tracer adds paths to its image on every drawing for as long as the camera and the scene stand still, so `draws_per_moment` sets how converged a frame is: each drawing traces the project's `paths_per_frame` setting. The level's render pipeline needs the tracer's node, which the Deferred pipelines have; a pipeline without it fails the render instead of rasterising. Motion blur with `samples` traces every moment on its own, so the time multiplies.

## Sound

With `audio`, the plugin that makes sound mixes it without a device (`pulsar_movie::MovieSoundRegistration`, which the audio plugin registers). The render process tells it how far the movie is before each tick; the plugin mixes up to there in its own system, at 48 kHz stereo, with every sound read whole before it is mixed. The listener is the camera of the frame. The WAV is 16-bit and covers the same range as the frames. A voice or music that a game makes by its own threads or wall clock is not part of the mix, and no microphone is opened. A run that resumes simulates from time 0 again, so the WAV is whole.

## When a frame is final

A frame is written only when nothing that shows in it is still on the way: the render pipeline and its shaders are built, assets and textures are loaded, the level cells around the camera are streamed in, and no pass asks for more frames. A frame that had to wait is drawn until it stays complete, because what the GPU asks for arrives a frame or two later. If that takes longer than `settle_timeout_seconds`, the render fails and says what it was waiting for. It never writes a frame with something missing.

## Drivers

A driver puts the world at a time (`pulsar_movie::MovieDriver`):

| Method | When |
|---|---|
| `prepare(world)` | Once, with the level loaded and before the first tick |
| `length()` | The movie's length in seconds |
| `pose(world, time)` | For each frame, after the game has ticked to `time`. Times never decrease |
| `finish(world)` | After the last frame |

`pose` returns the camera to look through, or `None` for the camera the game would pick, and whether this time is in another shot than the last one. A driver that would also play by itself while the game ticks must stop that in `prepare`.

A plugin registers a driver with `pulsar_movie::MovieDriverRegistration`, and a job names its `id`. The engine brings one, `pulsar.movie.play`, which lets the game play by itself for `driver_input.seconds` seconds through its own camera.

The sequencer plugin brings `pulsar.sequencer.sequence`. Its `driver_input` names a `sequence` file, and may give `bindings` for its roles and the `choices` to take at choice markers, in order (the first option where none is named). It starts the sequence and lets the game play it by the movie's ticks, so loops, branches, time dilation and clips behave as in the game. Players in the level that would start the same sequence, or another one that is not layered, are held back.

The UI plugin brings `pulsar.ui.animation`, which shows one animation of a widget. Its `driver_input` names the `widget` file and may name the `animation`, by name or as `#<id>`. Without an `animation`, the driver draws the widget as it is, for a movie of one second. The job's level is the plugin's own stage, `plugins/UI/export/Stage.level`: a widget, a camera, and a pipeline that draws only the screen's widgets. For each frame the driver sets the animation to its time, there and back for one that runs back and forth.

## Output and resuming

Frames are `<name>.000000.png`, `<name>.000001.png` and so on, in 8-bit sRGB. Each file is written under a `*.tmp` name and renamed, so a file with a frame's name is complete. With `exr`, each frame also has `<name>.000000.exr`: 16-bit floats in scene-linear light, before exposure, tone map and grade, with an alpha of 1. With `video` or `webm`, the frames are encoded to `<name>.mp4` or `<name>.webm` at the end, with the colours of HD video (BT.709) and a note in the file that says so. The process runs the `ffmpeg` that is on your `PATH` and never downloads one; without one it fails before it renders anything.

A run that was stopped continues where it was: finished frames are skipped. `<name>.movie.json` in the folder records what the frames were made from. A job that would draw other pictures into the same folder is refused unless `overwrite` is set. A later change of the level or of an asset is not noticed, so set `overwrite` after one.

Before it starts, the process compares the largest size the frames can take with the free space, and it checks again before each frame. The files belong to you: nothing deletes them.

## Progress

The process prints one line per event on standard output, `PULSAR_MOVIE_PROGRESS` followed by JSON (`pulsar_movie::Progress`): `started` (frames, frames skipped, the most bytes still to write), `phase`, `frame`, `finished` or `failed`. To cancel a render, end the process.

## Rendering from an editor

An editor starts a render with `ui_build::movie::Renders`. It writes the job file, starts the running program again with `--render-movie` as one editor task, reads the progress lines, and ends the process tree when it is cancelled. Each editor has its own `Renders`, and what is rendered is a list of `Render` values: a name, a folder and the job. Its `end` runs afterwards and is told whether the render finished. The widget editor uses it to move the finished file out of a hidden working folder and to remove that folder, so that a cancelled export leaves nothing.

### The sequencer

The sequence editor's **Render Queue** panel keeps the movies of a sequence in `<name>.renderqueue` beside it: for each, the output folder (`Renders/<name>` unless changed), a quality (draft, final or path traced), size, frame rate, samples and which files to write. **Render** writes a `<name>.job.json` into each output folder and starts the running editor program again with `--render-movie` on it, one entry after the other, as one editor task. Nothing is compiled: the program opens no editor window, plays the project's level and scripts, and draws the frames. A project's own native Rust code is not part of that program, so a sequence that depends on it is rendered from the packaged game instead. The task and the panel show the frames, and **Cancel** ends the process tree; finished frames stay, so the next run continues. A render reads the saved files, so the sequence has to be saved first.

## What it does not do

- The session is headless to the plugins, so no audio device is opened.
- The process needs a GPU, and draws one view.

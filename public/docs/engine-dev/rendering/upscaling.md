---
title: "Upscaling"
description: "How Pulsar draws small frames and rebuilds the full picture, how the render resolution is chosen and how a plugin adds an upscaler."
order: 8
lastUpdated: "2026-12-29"
---

**Upscaling** draws each frame with fewer pixels than the display has and rebuilds the full picture from the last frames. The part of the renderer that rebuilds the picture is the **upscaler**. This page explains what an upscaler reads, how the engine chooses one, how the render resolution is set and how a plugin adds an upscaler of its own. To choose a setting for a game, read [Upscaling and frame rate](/docs/guides/game-dev/upscaling) instead.

For example, on a display of 1920 by 1080 the default setting draws about 1286 by 723 pixels, less than half of them. The missing pixels are not guessed. In the next frame the camera is moved by a fraction of a pixel, so the frame sees the places between the pixels of the last one. After a few frames the upscaler has seen enough of them to fill the whole picture. This works perfectly while nothing moves. Most of what follows is about what to do when something does.

A few words are used throughout this page:

- The **render resolution** is the size at which the scene is drawn. The **output resolution** is the size of the finished picture.
- The **render scale** is the render width divided by the output width. At a scale of 0.5 the renderer draws half the width and half the height, which is a quarter of the pixels.
- The **history** is the picture that the upscaler has built up from earlier frames and keeps at the output resolution.
- The **jitter** is a shift of the camera by less than one pixel, different in each frame. Without it, every frame of a still view would sample the same places, and the history would never gain detail.

## The engine's own upscaler

Helio's own upscaler is **TSR** (temporal super resolution), in the crate `helio-pass-tsr`. It runs on every graphics card, so it is the upscaler of every graph that does not ask for another one. In each frame it moves the history to where its surfaces are now, blends the new samples in and drops the history where that no longer fits. History that is kept wrongly shows as a trail, and history that is dropped needlessly shows as noise.

A motion vector does not say how far away a surface was. For an object that moves by itself, TSR therefore accepts history at the depth that the camera's motion gives and at the depth the object has now, so an object that the camera follows keeps its history.

## The upscaler contract

An upscaler from another vendor does the same job as TSR with the same inputs. For this reason the frame has one place for an upscaler, described in `helio_frame_api::upscale`, and no other part of the renderer names one. The contract has these parts:

| Part | What it holds |
|---|---|
| `Upscaler` | An id (`helio.tsr`), `supports`, which says whether it runs in this graph, and `build`, which adds its passes |
| `UpscalePorts` | What it reads and writes: colour, depth, motion, the reactive mask, the reprojection and the output |
| `UpscaleControl` | What the renderer tells it while it runs: when to drop the history, how far to trust it and the tuning from the project settings |
| `CameraSampling` | What it asks of the camera: its jitter, and how much sharper than the render resolution textures are read |
| `UpscalerChoice` | The ids that the project's settings ask for, in order |

A graph runs one upscaler. The first id in `UpscalerChoice` that is registered and supports the graph draws. If none of them does, the engine writes a warning to the log and uses the first registered upscaler that runs, which is TSR. An upscaler that is registered but not chosen adds no pass and no texture.

In a [render graph](/docs/engine-dev/rendering/render-graph), the node **Anti-Aliasing: Project Setting** adds the chosen upscaler while the project's upscaling is on, and FXAA or nothing while it is off. The node **Anti-Aliasing: TSR** always adds TSR.

### The reactive mask

Some things are drawn over the scene with a motion that the upscaler is not told, such as the surface of water. The history under them can be wrong in a way that depth and motion do not show. The pass that draws them therefore writes to the **reactive mask** (`color::REACTIVE_MASK`), where 1 means that a pixel must not use its history. Water writes 0.8, and a transparent mesh writes its coverage. The upscaler reads the mask only in frames where something wrote to it.

Below 1, the mask says that the history may be wrong, not that it is. TSR therefore drops the history of a marked pixel only as far as it differs from the new samples. If it dropped that share in every frame, the ground under still water would shimmer, because each pixel would hold little more than the samples of one frame.

## The render resolution

The render resolution does not belong to the upscaler. `helio_settings::upscale` owns the presets, and an upscaler works with the size it receives. The project setting is **Upscaling**, stored under the key `tsr_quality`:

| Choice | Render scale |
|---|---|
| Automatic | 67 %, the same as Balanced. Down to 50 % while the graphics card would draw fewer than 60 frames a second |
| Off | **Render Scale**, 75 % by default, stretched without an upscaler |
| Dynamic | Between 50 % and 100 %, chosen while the game runs |
| Ultra Performance | 33 % |
| Performance | 50 % |
| Balanced | 67 % |
| Quality | 75 % |
| Native | 100 %: the upscaler only smooths edges |

A change from one scale to another takes effect in the next frame. The graph changes the size of its textures and keeps its passes and pipelines (`RenderGraph::resize`). Only turning the upscaler on or off builds another graph, because that adds or removes passes.

This works because no pass stores a size in render pixels. A size that a user sets, or that decides when one representation replaces another, is a `helio_core::DisplayPixels`. The pass multiplies it by the frame's `render_scale()` where it uses it. When you add such a setting, use this type, or the setting changes its meaning with every render scale.

### Dynamic resolution

With Dynamic, the renderer compares the time the graphics card took for recent frames with the **frame budget**. The budget is the time a frame should take, and the host passes it to `Renderer::set_frame_budget`. Without a budget the scale stays at 67 %.

Automatic uses the same steps, but never goes above 67 %. Its budget is at least a 60th of a second (`TsrQuality::AUTOMATIC_FRAME`), so a display with a high refresh rate does not lower the resolution. It goes by the measured time and not by the name of the graphics card. An Apple M4 therefore draws fewer pixels where it has to, and a card that holds 60 frames a second always draws 67 %.

The editor uses `viewport.max_fps` when it sets a limit, and otherwise the time between two pictures of the display. A standalone game uses the interval of its [frame rate cap](/docs/engine-dev/gameplay/gameplay#frame-rate-cap), and without a cap the time between two pictures of the display that its window is on. With vertical sync, a cap above the refresh rate does not shorten the budget. While a profiler recording lifts the cap, there is no budget.

On a display with a very high refresh rate, the budget can be shorter than the CPU needs for a frame. The renderer then lowers the resolution without raising the frame rate. To keep more pixels, set a frame rate cap.

The scale moves between eight fixed steps instead of changing freely, because each change has a cost. The histories in render pixels, such as those of the denoiser, start again, so the first frames after a step are noisier. The renderer therefore steps down after 32 frames of which a quarter missed the budget. It steps up after 256 frames, and only when it predicts that the next step fits in 90 % of the budget.

## Add an upscaler from a plugin

A vendor's upscaler comes as a library with its own licence. It belongs in a plugin outside the engine, so that Pulsar builds and runs the same without it. The crate `helio-pass-external-upscaler` holds everything that such libraries have in common, and the plugin supplies the calls to its library.

The plugin implements two traits:

- **`Engine`** says whether the library runs on a device and makes an evaluator for each view.
- **`Evaluator`** receives a `Frame` and returns the command buffers that write the output picture. The graph submits them in order, after what the frame has drawn so far.

The `Frame` holds the colour, depth, motion and reactive mask, both sizes, the jitter, the time since the last frame and the camera's near plane and field of view. Its field `reset` says that nothing of the last frame may be used. Its field `follows_budget` says that the render size moves by itself. A library that is made for one size should then keep what it has, together with its history, while the new size still fits.

The plugin registers an `ExternalUpscaler` as a render feature and asks for it when its own setting is on. This is how the AMD FSR plugin does it:

```rust
fn features() -> helio_feature_api::FeatureSet {
    helio_feature_api::FeatureSet::new().with(ExternalUpscaler {
        id: ID,
        name: "FSR",
        engine: crate::fsr::engine(),
    })
}

fn configure(mut config: helio::RendererConfig) -> helio::RendererConfig {
    if project_settings::resolved(&SETTINGS).bool("enabled") {
        config.features.edit::<UpscalerChoice>().otherwise(ID);
    }
    config
}
```

`otherwise` puts the id after the others and suits an upscaler that runs on any card. `prefer` puts it first and suits one that runs on some cards only. A project with both kinds then gets, on each card, the most specific upscaler that runs there.

If an evaluator returns an error, that frame is stretched to the output size and the evaluator is not asked again. A headset's views always keep the engine's own upscaler.

[Plugins](/docs/engine-dev/foundations/plugin-system) explains how a plugin declares a vendor's files, shows their licence and downloads them.

### Test a vendor's upscaler

A wrong jitter or a motion with the wrong sign still looks like smoothed edges, so looking at the picture does not prove that an upscaler is connected correctly. The feature `conformance` of `helio-pass-external-upscaler` checks it for a plugin's tests. It draws a known picture through the library, still and moving, and compares the result with the true picture. The test fails if the result is no closer to the truth than a stretched frame. It also fails if a flipped jitter, or a flipped, halved or doubled motion, gives a result that is as good.

## Compare upscalers on a level

`tools/upscaler_bench.sh` measures TSR and any upscaler plugins you give it on a real level. You need a graphics card with Vulkan. From the Pulsar-Native folder, run:

```bash
tools/upscaler_bench.sh <project folder> <output folder> <plugin folder>...
```

Each plugin folder is a checkout of an upscaler's plugin. To measure only TSR, run the test directly:

```bash
PULSAR_BENCH_PROJECT=assets/examples/voxel_building PULSAR_BENCH_OUT=<folder> \
cargo test --release -p installed_plugins --test upscaler_bench -- --ignored --nocapture
```

The tool draws the same view at twice the width and height as a reference, and compares each upscaler at each percentage with it. It writes every picture as a PNG, the time of each pass to `passes.csv`, the graphics card, driver and settings of the run to `environment.txt`, and a table with these columns:

| Column | Meaning |
|---|---|
| `error` | The mean difference from the reference, from 0 to 255 for each colour channel. It is measured with a still camera and at the end of a pan |
| `detail` | The share of the reference's local contrast that is left. 1 is as sharp, less is softer, and more is noisier or sharpened too much |
| `flicker` | How much a pixel changes from frame to frame while the camera is still, from 0 to 255 |
| `gpu ms` | The median time that the graphics card works on a frame |
| `frame ms` | The mean time that a frame takes |

A level whose water or other content never stops moving is measured as well. Its rows end with how much the level moves by itself, because that movement is part of their errors.

## Known limits

- The upscaler does not know how the surface of water moves. A slow wave can therefore leave a faint trail in the picture.
- After each change of the render scale, the light of the first frames is noisier.
- The engine has no upscaler that also replaces the denoiser.

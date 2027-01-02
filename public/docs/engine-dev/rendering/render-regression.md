---
title: "The render regression suite"
description: "How stored pictures and numbers are used to catch rendering faults on the day they are introduced."
order: 3
lastUpdated: "2026-12-31"
---

A change to the renderer can break a picture in ways that no unit test notices. The **render regression suite** guards against this. It is a fixed set of rendering cases, each with stored reference images and numbers, and it runs in the gate of every rendering phase (see section 7 of Helio's `docs/architecture/rendering.md`), so that a fault shows up on the day it is introduced. The tool that runs it is `tools/render_regress`, and the cases themselves belong to the plugins. This page explains where the pieces are, how to run the suite, how to read its report, and how to add and update cases.

## One case, from picture to verdict

The case `ray_fog_canopy_shafts` belongs to the fog plugin. It guards the beams of light under a tree canopy. In `regression/cases.toml` it reads like this, shortened:

```toml
#:schema https://github.com/Far-Beyond-Pulsar/Pulsar-Native/raw/refs/heads/main/tools/schemas/regression-cases.schema.json
[[case]]
name = "ray_fog_canopy_shafts"
exe = "ray_fog_probe"
package = "fog-examples"
env = { OUT = "{out}", CASE = "canopy", W = "640", H = "360", FRAMES = "30" }

[[case.metric]]
type = "image"
id = "canopy_on"
frames = "f.png"

[[case.metric]]
type = "log"
id = "scatter_mean"
prefix = "[stats] ray_fog_scatter_mean "
```

This is what happens when it runs:

1. The tool starts the program `ray_fog_probe`, which draws a small canopy scene at 640 by 360 and writes the picture and some numbers.
2. It compares the picture with a stored one, and the number `scatter_mean`, the average brightness of the fog, with a stored value of 0.08175.
3. The number may differ by 0.0016, which is the case's **tolerance**. If it is 0.0820, the case passes. If somebody breaks the shadow lookup and every place in the air is lit, the number jumps, the picture turns into an even veil, and the case fails.
4. The report shows both pictures and their difference, so that you can see what went wrong.

If you changed the fog on purpose and the new picture is better, the old reference is what is wrong. You then store the new one, which is called **blessing** the case.

## Where things are

**Cases.** Each plugin keeps its cases in `regression/cases.toml`, beside its `pulsar-plugin.toml`. Today the plugins with cases are `plugins/vendor/fog`, `gi`, `lens`, `lights`, `materials`, `meshes`, `particles`, `portals`, `sky` and `voxel`. A case names:

- an executable that the workspace builds (a binary or an example of a package);
- its arguments and environment, where `{out}` is the run's folder, `{cache}` is a persistent working folder, and `{repo}` and `{plugin}` are also available;
- folders that are copied fresh before it runs;
- the frames it writes and the metrics taken from them.

The tool finds cases by walking `plugins/`. It names and links no plugin.

**Stored references.** The references live in `regression/refs/<case>/` in the same plugin. The file `expect.toml` records, for every value, the reference, the noise floor, the tolerance and the values from the runs that blessed it. (To *bless* a case means to accept the current output as the new reference.) For each image metric, the mean image is stored as a 16-bit PNG that is box-reduced to at most 320 pixels wide. Each is about 0.2 to 0.3 MB. Keep a plugin's set to a few MB; the voxel plugin's set is the largest at 3.4 MB.

**Output of a run.** A run writes to `<target>/render_regress/run-<time>/`. It contains `report.md` and a folder for each case, which holds `log.txt`, `mean_<id>.png` (the mean of the frames at full resolution) and `difference_<id>.png` (the difference from the stored reference, reduced and multiplied by 16). Captured frames are deleted after they are measured unless you pass `--keep-frames`.

## Running the suite

### Build first

The tool runs executables that are already built, however the plugins are linked. It adds `<target>/<profile>/deps`, `<target>/<profile>` and the toolchain's `lib/rustlib/<host>/lib` to the cases' library path by itself.

```
just render-regress-build [cases]
just render-regress run --lock <gpu lock script> --who <name>
```

`render-regress-build` is a single cargo invocation that builds the tool, the cases' executables and the implementation libraries that they load at run time (`scenedb_impl` and `profiling_impl`, which are the `impls` in the justfile; see [Plugin system](/docs/engine-dev/foundations/plugin-system)). The single invocation matters because shared libraries are built once for a package selection. A program built by another invocation, such as a plain `cargo run -p render_regress`, rebuilds those libraries underneath the case executables, which then fail to start.

Because the tool names the cases' executables, the recipe builds the tool first and then runs the build command that `render_regress exes [cases]` prints. That command covers the cases' targets, the tool, the implementation libraries and the features this selection gives them (`plugin_builder::implementation_arguments`, which owns that list). After building, `just render-regress <args>` runs the built tool.

### Choosing cases

A run without case names runs the **gate** cases. Some cases run only when named: those marked `gate = false` (the two cathedral cases, whose spread follows the machine's timing, see section 7 of `rendering.md`; and `portal_showcase`, whose reference pictures are not stored yet) and those marked `reference_only` (the path tracer's image).

When you name cases, the name is a prefix: `run voxel_craft` runs every case whose name starts with it. Pass `--exact` to match names exactly, so that sibling variants and `*_reference` or `*_path_traced` cases are not picked up.

The other options are:

| Option | Meaning |
|---|---|
| `--target-dir` | The target directory (default `CARGO_TARGET_DIR`, otherwise `target`) |
| `--exe-dir <folder>` | Runs executables that you have kept, for example a baseline |
| `--env KEY=VALUE` | Sets a switch on every case, for an A/B comparison, or `HELIO_SHADER_FROM_DISK=1` with an edited shader |
| `--lock <script>` | Takes a GPU lock for each run |

Each case is one run of its executable. With `--lock`, each run takes the lock on its own (`<script> <who> timeout <limit> <exe> ...`, run by the bash that comes with Git for Windows on Windows), so a full suite can interleave with other users of the GPU. On a machine where several sessions share one GPU, always pass the lock.

A gate run or a bless should also have the machine's CPU to itself, so that GPU pass timings and denoiser runs with little history are measured on a quiet machine. (The global illumination cases were once sensitive to a busy machine, with `gi_outdoor_default` drifting by 0.008 to 0.010 in `tile_max`. Replacing GI's asynchronous CPU readback of held probes with a GPU-side `GI_HELD` ring buffer reduced this to below 0.001.) Where sessions share a build lock, run the tool while holding it: `<build lock script> <who> just render-regress run ...`.

### Exit codes and retries

The tool exits with 0 when every case passed, 1 when one failed and 2 when the tool itself failed. A run whose burst shows event frames (more than 5% of the image changing at once, which is NVIDIA's lost G-buffer writes) is retaken once.

## Reading the report

`report.md` is written so that you can paste it into a pull request. It starts with a table of cases, and then for each case it states what the case guards and gives one row per value. The columns are:

| Column | Meaning |
|---|---|
| measured | This run's value |
| reference | The stored value. For a distance to the stored image, this is the mean distance of the bless runs. |
| noise | The largest leave-one-out deviation over the bless runs of one build |
| tolerance | For a distance to the stored image, `<= t`. For a distance to the path tracer's image, `no further + t` (getting closer always passes). Around a reference value, `± t`. `max m` is the case's own bound, described below. |
| verdict | pass, **FAIL**, or *report* |

The *report* verdict applies to GPU times and the continuous temporal measures (deviation and mean change), which are only marked when they are above their band. With `--gpu-times`, a GPU time above its band fails the case. Use that option only on the machine that blessed the references, with nothing else running on it.

A failure means that something changed. It is either a fault or an intended change that needs new references. Look at `difference_<id>.png` and `mean_<id>.png` in the case's folder before deciding which. Where a case has a path-traced reference, its `ratio` and `mre` values tell you whether the change moved toward the correct image or away from it.

## Bounds

The stored values tell you whether a picture changed, not whether it is right, because whatever was blessed passes. To limit how far a picture may be from the truth, a case states its own bound in `cases.toml`, for example `max = { mre = 0.05 }`. A bound is required for every `path_traced` metric and for each of its regions (such as `"canopy.mre"`), alongside designed gates such as the canopy's limit of 20 speckle pixels. `bless` refuses a build that exceeds a bound and stores nothing. The error is bounded in both directions: missing or doubled light is as much an error as light in the wrong place, so a comparison of unlike images (a tone-mapped image against a raw one) cannot be blessed either.

Set a bound from what the case should reach, a little above what a correct build reads. A build beyond the bound has a fault that must be fixed. Raising a bound is a decision about quality, so explain why in the pull request.

## Refreshing references after an intended change

```
just render-regress bless <cases> --lock <gpu lock script> --who <name>
```

The build must be committed. `bless` refuses a build that has changed sources in the repository or a submodule (stored references excepted), and it refuses `--exe-dir`, because the build line it stores is how a later failure is traced to what changed. Submodules that are away from their pins are allowed and are recorded with their commits.

Each case runs `runs` times, which is 3 by default, and at least 3 are needed to find the noise floor. A run that disagrees with the others (its smallest `tile_max` against another run is more than three times the others', which indicates a fault that only some runs show) is set aside, recorded in `set_aside` in `expect.toml` and replaced. A bless whose runs keep disagreeing fails. That is a fault to fix, not a reason to loosen the case.

The stored image is the mean of the runs. Each value's noise is the largest deviation of one run from the others, and its tolerance is `max(3 x noise, the value's resolution)`. A reference case (`reference_only`, such as the cathedral's path-traced image) runs once, and only when named.

Commit `regression/refs/` in the plugin along with your change. A reviewer reads the diff of `expect.toml`, which shows every value that moved with its old and new noise, and looks at the reduced PNGs.

Never widen a tolerance by hand. If a case's spread is too wide to be useful, the case is not deterministic enough. Either fix it (with a fixed time step, a held clock or more frames) or leave it out and record the measured spread.

## Measuring a burst by hand

```
just render-regress measure <dir>
```

This reports the temporal measures of the PNGs in a folder: speckle pixels per frame, temporal deviation, mean change, share of changing pixels and events. Files named `shot_PP_*.png` are grouped by pose, as produced by `voxel_craft`'s `VOXEL_CRAFT_BURST`. This command replaces the flicker script that `voxel_craft` had.

## Measuring a camera flight

```
just render-regress flight <dir>
```

This compares the pairs of pictures that the editor's `viewport_flight` tool wrote (`moving_NN.png` and `settled_NN.png`; see "Camera flights" on the [MCP server page](/docs/engine-dev/building/mcp)). It prints one line for each pair, and then their mean:

| Value | What it measures |
|---|---|
| `bright_share`, `dark_share` | The share of pixels, in clusters of four or more, that are brighter (or darker) in motion than everything within two pixels of them at rest. High values mean noise, or light or shadow that arrives late. An edge that is one pixel off does not count. |
| `dots_ppm` | How many pixels in a million stand out from the median of the 3 by 3 pixels around them in motion, more than anything within two pixels does at rest. It finds an edge or a thin gap that breaks into dots or steps. |
| `grain` | How much a pixel differs from the mean of its 3 by 3 pixels, divided by the same value at rest. Above 1 is noisier, and below 1 is blurred. |
| `mad` | The mean absolute difference of the encoded values |
| `lum_ratio` | The mean luminance in motion divided by that at rest, which shows light that lags |
| `tile_max` | The largest difference in the mean of a tile. It finds a late shadow or object that the mean of the whole picture hides. |

A case takes the same values with a metric of `type = "moving"` (`frames = "moving_*.png"` and `settled = "settled_*.png"`).

## The dense outdoor scene

A case usually guards one system. Some faults show only when systems are drawn together, for example a decal that paints the wall in front of it because it was placed from a depth buffer without the wall. The test `plugins/installed/tests/dense_outdoor.rs` looks for such faults. It is a test and not a case, because it needs no stored pictures: it compares the frame only with other frames of the same run.

The scene is voxel ground with grass, a wood of 153 trees, two decals, a cable, ground fog, sky, clouds and sun shadows. A second wood stands 600 metres away, and the level streams. The test checks the following:

- **Streaming.** One game streams the level, and another has all of it in the world. Both go to the second wood and back, and both must show the same pictures.
- **Presence and order.** Each system is turned off in the full scene, and the picture must change where that system is seen. Grass, decals and the cable must not show through a wall that stands in front of them.
- **Nothing left behind.** Each system is turned on again, and the first picture must return.

Pictures are compared by the mean colour of tiles of 20 by 20 pixels, because single pixels are never quite the same. The test also hides one tree and requires the comparison to notice it. Weather that falls, such as rain, and splines are not in the scene.

To run it and keep its pictures, set `SCREEN_DUMP_DIR` to an existing folder:

```
SCREEN_DUMP_DIR=<folder> just test-crate installed_plugins --test dense_outdoor -- --nocapture
```

It needs a hardware GPU and is skipped without one. The ignored test `what_a_dense_outdoor_scene_costs` in the same file prints the GPU time of the whole frame and how much changes when each system is off. Run it in a release build, with nothing else on the graphics card.

## Adding a case

To add a case:

1. Add a `[[case]]` to the plugin's `regression/cases.toml`, following the existing entries. The `guards` field states which fault the case is meant to catch.
2. Make its executable deterministic, with a fixed frame step, a clock that is held or stepped by the frame, and a fixed frame count.
3. Bless it and check the noise column. A case whose noise is a large share of the change a fault would cause is not useful.

A standalone example captures frames through Helio's `helio_capture::SurfaceCapture` (controlled by `HELIO_CAPTURE` and the `_FRAME`, `_FRAMES`, `_EVERY` and `_TIMINGS` variables). It takes the reference path tracer's settings for a run through `helio_capture::reference_settings`; for example, `HELIO_REFERENCE_MAX_DEPTH=1` gives a direct-light reference for view 22 of a lighting model.

An example that renders offscreen and saves the picture itself, such as `lens_reference`, calls `helio_capture::settle` before each picture. Pipelines compile off the frame, and until one is ready the renderer leaves out what it draws. On a first run a fixed number of frames can end before the compiles do, and the picture is then black. `settle` waits for the compiles and the GPU and returns after a few frames in a row that asked for nothing more.

A captured picture has only 8 bits per channel, which is too coarse to compare dark parts of a scene. The global illumination examples `indoor_cathedral_gi` and `interior_walk` can also write the path tracer's raw values. Set `HELIO_REFERENCE_DUMP` to a file prefix and show the path tracer with `HELIO_DEBUG_MODE=62` (all light) or `63` (indirect diffuse light). At the captured frame, the example writes `<prefix>_reference.f32` (all light), `<prefix>_diffuse.f32` (the indirect diffuse part) and `<prefix>_realtime.f32` (the real-time picture). Each file starts with the width and height as 32-bit integers, followed by four 32-bit floats per pixel. The path tracer's files hold sums, so divide the colour by the fourth value, which is the number of paths.

The path tracer's image is raw colour, so a case that is measured against it must capture raw colour too. Set `HELIO_DEBUG_MODE=250`, a debug view number that no pass answers, which leaves the lit image without exposure or tone mapping.

A `path_traced` metric can also measure parts of an image, called `regions`. Each region is a mask that another case stores (a reference-only case that captures a debug view of the same pose, marking a kind of surface). The region is the set of pixels above `above` in the mask's largest channel, or with `channel = "r" | "g" | "b"` in that channel's excess over the others, or with `outside = true` the remaining pixels. The resulting values are `<id>.<region>.ratio` and `.mre`. The case `voxel_craft_pose0_direct` measures the canopy and the ground in this way.

Because case names are matched by prefix, `run voxel_craft_pose0` also runs `voxel_craft_pose0_reference`, `_surfaces` and `_direct`. Where it matters, name the variants of a family so that none is a prefix of another, as with `lights_many_1k` and `lights_many_10k` and their reference `lights_many_path_traced_1k`.

## Related pages

- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)
- [Continuous integration](/docs/engine-dev/building/ci)

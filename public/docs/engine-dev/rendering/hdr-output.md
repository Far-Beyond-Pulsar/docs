---
title: "HDR output"
description: "How a game window sends an HDR display highlights above white, and what the renderer, the window and the display each decide."
order: 10
lastUpdated: "2026-12-30"
---

An ordinary display, also called a **standard dynamic range (SDR)** display, shows nothing brighter than the white of a page of text. A **high dynamic range (HDR)** display can show a lamp, a spark or the sun several times brighter than that white. This page explains how a game window uses an HDR display, how the picture is made for it, and how you turn it on.

Only the window of a standalone game sends HDR. The editor, Play-in-Editor, movie renders and headsets show the SDR picture.

## Turn it on

HDR is off until the project or the player asks for it. To have it from the start, set `window.hdr_output` in `Pulsar/project.json`:

```json
{ "window": { "hdr_output": true } }
```

A player's choice comes before the project's. It goes through `GameControl::set_hdr` or the Blueprint node **Set HDR**, and **Save Graphics Options** keeps it. The [graphics options nodes](/docs/engine-dev/gameplay/gameplay#graphics-options-nodes) are listed with the others.

The display must have HDR on too. On Windows, that is a switch in the system's display settings. While the display shows SDR, the game sends SDR and nothing else changes. The window asks the system again every two seconds, and shortly after it moves or gets the focus. It therefore follows a player who moves it to another display or turns HDR on while the game runs.

## Why the window decides and not a post-process volume

Which signal a display gets is a property of the window, like its vertical sync. A surface has one format at a time, and changing it takes a moment. A post-process volume blends its settings as the camera moves, so it cannot carry such a choice. Post-process volumes therefore have no HDR settings. A level that still holds the old `hdr_output_mode`, `hdr_max_nits` or `hdr_ui_brightness` values loads, and the engine ignores them.

## How the picture is made

The frame's **target** is the texture that holds the finished picture. It holds linear light in which 1 is the white of the user interface, on every display. Everything that draws after the tone map, such as widgets, overlays and fades, writes that light. A widget is therefore as bright on an HDR display as the rest of the desktop, and its code is the same.

| | SDR display | HDR display |
|---|---|---|
| Target format | The surface's sRGB format | `Rgba16Float` (`helio::HDR_TARGET`) |
| Brightest value | 1 | The **headroom**: the display's peak divided by its white |
| Last step | A copy into the surface | `helio::DisplayEncoder` |

### Highlights above white

A tone map operator bends bright light so that it ends at white. On an HDR display that would waste the headroom. Helio therefore carries on the straight part of the operator's curve, which passes through middle grey, and adds back the light that the bend took away. The result rolls off so that it ends at the display's peak.

This has three consequences:

- With a headroom of 1, the picture is exactly the SDR picture.
- Up to middle grey, the picture is the same on every display. You grade a level once.
- The gain is one factor for the whole pixel, so highlights keep the colours of the operator.

The gain comes after colour grading, because a grading table ends at white. The operator `None` has no bend. Its light goes on up to the peak and is cut there.

The host gives the headroom to the renderer as `PostProcessSettings::display_headroom`, through `SceneRenderer::set_display_headroom`. A camera's post-process settings and the volumes never change it.

### The last step

`DisplayEncoder` turns the target into the values that the surface holds. The window picks the first of these that the surface offers:

1. **HDR10**: 10 bits for each colour, in the wide BT.2020 colour space and the PQ curve, which stands for absolute brightness. It is dithered, like an 8-bit SDR picture.
2. **Extended linear light**: a float surface in which 1 is 80 cd/m² on Windows (scRGB), or the display's own white on Apple systems.

The levels come from the system: its brightness for SDR content becomes the white, and the display's peak gives the headroom. If the system does not say, the window assumes a white of 203 cd/m² and a peak of 1000 cd/m².

## Change the format while the game runs

A renderer's passes are built for one target format. `Renderer::set_surface_format` asks for another. The passes are built again beside the frames, and the old ones draw on in the old format until the new ones are ready.

A host that changes the format must therefore call `Renderer::target_format` before each frame and give the renderer a target of that format. The switch happens inside that call. The game window does both in `windowed_app/display_output.rs`, which also holds the choice between the surface's modes and its tests.

A pass that draws on the target must know whether to write linear light or sRGB values. Call `helio_core::output::takes_linear` with the target's format, and do not test for an sRGB format yourself, because the HDR target takes linear light too.

## Limits

- The player cannot correct the peak or the white in the game. Some displays report a peak that they do not reach. On Windows, the player corrects both in the system's settings.
- Colours stay within the Rec.709 colour space of SDR, also in an HDR10 signal.
- Linux does not say whether a display has HDR on. The window goes by whether the surface offers HDR.

---
title: "Rendering"
description: "How Pulsar draws a scene, from render pipelines and runtimes to the sky, the camera lens, materials and asset preparation."
order: 8
icon: "Image"
collapsed: true
lastUpdated: "2026-12-30"
---

Rendering is the part of the engine that turns a scene into the picture you see. Pulsar renders with Helio, a rendering library that the engine drives and that plugins extend with new passes. This section introduces the main ideas and the pages that explain each of them.

![A candle-lit cathedral with stained glass windows drawn in the level viewport](/docs/assets/rendering-index/01-viewport.png)

*A level drawn by the deferred pipeline in the editor viewport.*

A frame goes through the same stages each time. The engine finds what the camera can see, draws those surfaces, works out their light and shadow, adds what is in the air, such as fog and smoke, and prepares the result for the display. Most pages here explain one of these stages, so if something looks wrong, ask first which stage it belongs to.

The best place to start is [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph). It explains how a level chooses a pipeline, how a `.rendergraph` file is built from pass nodes, and which passes exist. A pipeline needs something to run it, and [Render runtimes](/docs/engine-dev/rendering/render-runtimes) describes who owns a renderer and when it draws. Read it before you create a renderer of your own. When you change anything that affects the picture, [The render regression suite](/docs/engine-dev/rendering/render-regression) shows how frames are compared with stored pictures so that faults are caught early. [Movie rendering](/docs/engine-dev/rendering/movie-rendering) explains how a game process renders a level to image files, frame by frame.

The remaining pages cover particular features. The [Sky texture layer](/docs/engine-dev/rendering/sky) page describes the sky, including picture backgrounds, night skies and planets. [Simulated weather](/docs/engine-dev/rendering/weather) explains how a planet's winds, storms and rain are computed and how the clouds follow them. [Wind and gusts](/docs/engine-dev/rendering/wind) explains the wind near the ground and how plants and game code read it, and [Waves and the wind](/docs/engine-dev/rendering/waves) explains how it raises the sea. The [Camera lens](/docs/engine-dev/rendering/lens) page describes the physically based lens. [Bounced light and traced reflections](/docs/engine-dev/rendering/bounced-light) explains how light travels between surfaces while the game runs, and [Shadows](/docs/engine-dev/rendering/shadows) explains when shadows are traced and when they come from shadow maps. [Upscaling](/docs/engine-dev/rendering/upscaling) explains how small frames become the full picture and how a plugin adds an upscaler. [Fades and dissolves](/docs/engine-dev/rendering/view-transitions) explains how a cinematic fades the picture or dissolves from one camera to the next. [HDR output](/docs/engine-dev/rendering/hdr-output) explains how a game window shows highlights above white on a high dynamic range display. [Material graphs from imported models](/docs/engine-dev/rendering/material-import) explains how materials are built when you import a model, and [Preparing assets](/docs/engine-dev/rendering/asset-preparation) explains how data such as impostor atlases and virtual geometry is made in advance.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Forward pipeline and pipeline switching](/docs/engine-dev/rendering/forward-pipeline): What the Forward pipeline does and lacks compared with Deferred, how switching pipelines behaves and how to check it.
- [Shader loop safety](/docs/engine-dev/rendering/shader-loop-safety): Why every shader loop must be bounded by a constant, how to do it and which loops are still data-bounded.
- [Ray fog](/docs/engine-dev/rendering/ray-fog): A fog that is seen only where light crosses it, used for shafts under foliage and light beams, with its components, settings and limits.
- [Baked lighting](/docs/engine-dev/rendering/baked-lighting): How bounced light, reflections and visibility are baked, how the editor keeps a bake with a level and what a bake cannot do.
- [What a frame costs as a scene grows](/docs/engine-dev/rendering/cpu-cost-scaling): How the frame time changes with objects, lights, entities and triangles, each varied on its own, and how to measure it.
- [Small networks in shaders](/docs/engine-dev/rendering/small-networks): How a few hundred fitted numbers replace a slow function, which networks exist and how a plugin adds one.
- [Texture and buffer compression](/docs/engine-dev/rendering/data-compression): The rules for compressing textures and packing GPU buffers, what exists today and why neural texture compression is not built.

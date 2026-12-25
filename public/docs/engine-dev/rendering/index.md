---
title: "Rendering"
description: "How Pulsar draws a scene, from render pipelines and runtimes to the sky, the camera lens, materials and asset preparation."
order: 8
icon: "Image"
collapsed: true
---

Rendering is the part of the engine that turns a scene into the picture you see. Pulsar renders with Helio, a rendering library that the engine drives and that plugins extend with new passes. This section introduces the main ideas and the pages that explain each of them.

The best place to start is [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph). It explains how a level chooses a pipeline, how a `.rendergraph` file is built from pass nodes, and which passes exist. A pipeline needs something to run it, and [Render runtimes](/docs/engine-dev/rendering/render-runtimes) describes who owns a renderer and when it draws. Read it before you create a renderer of your own. When you change anything that affects the picture, [The render regression suite](/docs/engine-dev/rendering/render-regression) shows how frames are compared with stored pictures so that faults are caught early.

The remaining pages cover particular features. The [Sky texture layer](/docs/engine-dev/rendering/sky) page describes the sky, including picture backgrounds, night skies and planets. The [Camera lens](/docs/engine-dev/rendering/lens) page describes the physically based lens. [Material graphs from imported models](/docs/engine-dev/rendering/material-import) explains how materials are built when you import a model, and [Preparing assets](/docs/engine-dev/rendering/asset-preparation) explains how data such as impostor atlases and virtual geometry is made in advance.

## Plans and records

These documents do not describe the engine as it is today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [PIPELINE_AUDIT](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/PIPELINE_AUDIT.md) | Record | What the Forward pipeline lacks (2026-12-24) |
| [SHADER_LOOP_AUDIT](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/SHADER_LOOP_AUDIT.md) | Record | Shader loops that can run too long |
| [RAY_FOG_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/RAY_FOG_PLAN.md) | Built | Fog seen where light crosses it |
| [NEURAL_TEXTURE_COMPRESSION_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/NEURAL_TEXTURE_COMPRESSION_PLAN.md) | Record | Why neural texture compression is not built, and rules for packing |

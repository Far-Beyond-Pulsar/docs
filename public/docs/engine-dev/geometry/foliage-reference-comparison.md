---
title: "Foliage reference comparison: decisions and rejected approaches"
description: "What was compared with the SmartImposter forest renderers, which differences are deliberate, and what not to retry."
order: 59
lastUpdated: "2026-12-29"
---

Stored foliage and impostors were compared line by line with two SmartImposter forest renderers, a native one and a web one (MIT License, Copyright (c) 2026 SamG-Coder). The policy was that anything producing a different picture or cost from both references must be justified, and otherwise the reference's value is used. A value that belongs to the impostor technique (shell, steps, bake) became a plugin default. A scene composition or cost choice, such as a level's post grade, stays in the project's settings. The reference's source assets are not redistributable and are never committed.

Read this page before you change a constant of the impostors or the stored plants. An example of the kind of question it answers: the shell behind a leaf is 0.12 of the tree's radius. A larger value scored better on three trees. Should it be raised? It was tried, trunks were smeared, and the reference's value was put back ([Impostor rendering](/docs/engine-dev/geometry/impostor-rendering) tells the story). Without such a record somebody would try it again.

## Deliberate differences

| Difference | Why |
|---|---|
| Per-plant draw rows (212 bytes) instead of the reference's compact record | A second drawer with its own decode would be needed; the engine's one impostor drawer is shared |
| A full GPU cull and expansion rather than a CPU tile cull | Stored plants have no per-plant CPU work |
| Count-quantile depth bands with hardware early depth | Fixed distance slabs put aerial views into one slab |
| GI probes and radiance cache instead of a fixed hemisphere ambient | The engine's lighting model applies to every scene |
| Engine temporal resolve and upscaling | Changing it moves every scene |
| Static Bayer dissolve pattern | No flicker, and one function shared by three drawers |
| Near plants conform to the ground | Grass patches floated or lost their base shadow |
| No lawn layer | The reference draws none |

Matching values include view weight power 4, six refinements, mip bias -0.75, the 12 by 12 view grid with 3 by 3 sub-samples, 6 mip levels, 16 cut-outs, the 2-pixel point tier and the 192 m far rectangle.

## Rejected approaches

Do not retry these without new evidence:

- A hidden template mesh object per plant type (exclusion from batch, shadows and ray scene could not be proven).
- Storing the atlas slot in the type column.
- Fixed distance edges for depth bands (aerial views all fell in the last band).
- A single occlusion test against last frame's depth (dropped the interior of forests).
- 16 m traced shadow cells (worse beyond 1.8 km).
- GI probes for stored plants (no measurable gain, costs milliseconds).
- A switch size of 200 pixels (7 ms more for 1.3 extra levels).
- Contact shadows on grass blades (self-shading).
- Auto exposure and emission fog in the showcase level.
- River foam from per-vertex water depth, and a per-pixel depth foam on the same coarse mesh (see [Water surface meshes](/docs/engine-dev/geometry/water-surface-meshes)).

## Measuring

Performance claims about this area were often arithmetic from the code rather than GPU timings, so treat unmeasured numbers as estimates. GPU times from a background editor are not at full clock; set `PULSAR_VIEWPORT_AMBIENT_FPS` to measure ([Render runtimes](/docs/engine-dev/rendering/render-runtimes)). Compare captures at the same resolution and field of view (the reference used 1920 by 1080 at 60 degrees). Image differences include sky differences, so compare with and without sky.

Related sky work: aerial perspective is a frame contract (`SKY_AERIAL`), so water and other surfaces drawn after the sky also get haze. See [Sky](/docs/engine-dev/rendering/sky).

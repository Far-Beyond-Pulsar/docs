---
title: "Meshes, Plants and Terrain"
description: "How Pulsar draws detailed meshes, plants and large numbers of placed objects efficiently."
order: 10
icon: "Trees"
collapsed: true
lastUpdated: "2026-12-29"
---

Game worlds are full of geometry, far more than a graphics card could draw at full detail. This section explains the techniques Pulsar uses to show rich meshes and plants at a reasonable cost.

## One tree, from near to far

Take a single beech in a forest. At full detail its geometry has tens of millions of triangles, and the forest has millions of trees. Walk away from it and watch what the engine draws instead.

| Distance | What you see | What is drawn | Page |
|---|---|---|---|
| You touch the bark | Every leaf | A **Clade**: the few kinds of twig that the tree is built from, each stored once and placed hundreds of times | [Clade](/docs/engine-dev/geometry/clade) |
| Some tens of metres | The crown, single leaves are a few pixels | The same Clade with simpler twigs and fewer, larger leaves | [Drawing Clade plants](/docs/engine-dev/geometry/clade-runtime) |
| The tree is narrower than about 680 pixels | A tree | An **impostor**: pictures of the tree from many sides, put together so that it still has depth | [Mesh impostors](/docs/engine-dev/geometry/mesh-impostors) |
| The horizon | A dot in the canopy | A point with the tree's colour | [Stored foliage rendering](/docs/engine-dev/geometry/stored-foliage-rendering) |

At each step the picture stays the same and the cost falls. That is the one idea of this section: **draw what the pixels can show, not what the file contains**. A rock or a statue follows the same idea with other means. [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry) cuts it into small clusters and picks how fine each one has to be.

The second idea is about memory. The forest does not hold millions of tree objects. It holds one tree and a long list of places to put it. The pages about [foliage volumes](/docs/engine-dev/geometry/foliage-volumes) and [mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) explain these lists.

## Where to start

Start with [Authored mesh LOD](/docs/engine-dev/geometry/lod), which covers the simplest technique: switching to simpler hand-made meshes as objects get farther away. [VG shape fidelity](/docs/engine-dev/geometry/vg-shape-fidelity) then looks at virtual geometry, which simplifies meshes automatically, and measures how closely the simplified result matches the original. [Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) shows how one mesh can be placed millions of times without an object for each copy. Finally, the [Clade editor](/docs/engine-dev/geometry/clade-editor-plan) is where you check how a plant built from repeated parts looks and what it costs.

Two pages cover the ground and buildings of a level. The [level geometry](/docs/engine-dev/geometry/level-geometry) plugin covers the rooms, walls and stairs that you model in the level editor itself. [Voxel terrain](/docs/engine-dev/geometry/voxel-terrain) covers worlds made of small blocks, up to whole planets, that can be dug anywhere.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Clade: close-range plants built from repeated parts](/docs/engine-dev/geometry/clade): What Clade is, how a plant gets from a source file to the screen, the rules it must obey, and what is not built yet.
- [Mesh impostors: activation, atlases and baking](/docs/engine-dev/geometry/mesh-impostors): How a mesh gets a baked stand-in, where the atlas is stored, how it is baked, and how much memory it uses.
- [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry): How very detailed meshes are cut into clusters and drawn at the detail their size on screen needs, and how to use and change the feature.
- [Clade file formats](/docs/engine-dev/geometry/clade-file-formats): The plant source, cooked plant, composed plant and edit layer files, their layouts, limits and storage rules.
- [Drawing mesh impostors](/docs/engine-dev/geometry/impostor-rendering): How an impostor is selected, handed over from geometry and marched, its performance options, and its measured quality.
- [Virtual geometry at run time](/docs/engine-dev/geometry/virtual-geometry-runtime): How virtual geometry instances are prepared, culled, rasterised, shaded and streamed each frame, and the rules that keep this correct.
- [Cooking a Clade plant](/docs/engine-dev/geometry/clade-cooking): How the cook builds and accepts detail levels, how thinning and per-plant tuning work, and how plants without a source are derived.
- [Impostor shadows](/docs/engine-dev/geometry/impostor-shadows): How impostors cast sun shadows through shadow maps and ray tracing, how redraws are budgeted, and the limits.
- [Testing and limits of virtual geometry](/docs/engine-dev/geometry/virtual-geometry-testing): Debug views, test scenes, measured costs, known problems and rejected approaches for virtual geometry.
- [Drawing Clade plants](/docs/engine-dev/geometry/clade-runtime): The GPU passes that draw Clade plants, the cluster budget, shading, wind, settings, debugging tools and known limits.
- [Large mesh tiles](/docs/engine-dev/geometry/large-mesh-tiles): How meshes that span the world, such as terrain, are split into tiles at load time so that hidden parts are not drawn.
- [Clade performance](/docs/engine-dev/geometry/clade-performance): The cost target for Clade plants, what was measured, what bounds the cost, and which optimisations worked or did not.
- [Streaming mesh instance sets](/docs/engine-dev/geometry/mesh-instance-streaming): Why mesh instance sets are not yet unloaded by distance, what it would save and the agreed design.
- [Foliage volumes](/docs/engine-dev/geometry/foliage-volumes): The FoliageVolume component: procedural and stored plants, editing and painting, converting objects and migrating old levels.
- [Picking and sub-objects](/docs/engine-dev/geometry/instance-picking): How the editor picks objects by shape, and how one plant among millions can be selected, moved and deleted without ever becoming an object.
- [Plant species generator](/docs/engine-dev/geometry/clade-species-generator): The editor-only plugin that grows spruce, pine, oak, birch and heather as instanced plant sources.
- [Clade research and design choices](/docs/engine-dev/geometry/clade-research): The published techniques for close-range foliage, which of them Clade uses, and why voxels, flat cards and other options were rejected.
- [Stored foliage file format](/docs/engine-dev/geometry/stored-foliage-format): The binary layout of a .foliage file, the plant record forms, versions and limits.
- [Stored foliage rendering](/docs/engine-dev/geometry/stored-foliage-rendering): The GPU cull, far impostors and points, near geometry, occlusion, settings and statistics of stored plants.
- [Foliage lighting and shadows](/docs/engine-dev/geometry/foliage-lighting): Sun shadows of stored plants, canopy sky occlusion, leaf transmission, tint and ground conforming.
- [Foliage reference comparison: decisions and rejected approaches](/docs/engine-dev/geometry/foliage-reference-comparison): What was compared with the SmartImposter forest renderers, which differences are deliberate, and what not to retry.
- [Water surface meshes](/docs/engine-dev/geometry/water-surface-meshes): Rivers and lakes whose surface is a mesh: the .watersurface format, how it draws and its limits.

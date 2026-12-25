---
title: "Meshes, Plants and Terrain"
description: "How Pulsar draws detailed meshes, plants and large numbers of placed objects efficiently."
order: 10
icon: "Trees"
collapsed: true
---

Game worlds are full of geometry, far more than a graphics card could draw at full detail. This section explains the techniques Pulsar uses to show rich meshes and plants at a reasonable cost.

Start with [Authored mesh LOD](/docs/engine-dev/geometry/lod), which covers the simplest technique: switching to simpler hand-made meshes as objects get farther away. [VG shape fidelity](/docs/engine-dev/geometry/vg-shape-fidelity) then looks at virtual geometry, which simplifies meshes automatically, and measures how closely the simplified result matches the original. [Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) shows how one mesh can be placed millions of times without an object for each copy. Finally, the [Clade editor](/docs/engine-dev/geometry/clade-editor-plan) is where you check how a plant built from repeated parts looks and what it costs.

## Plans and records

These documents are not kept as descriptions of the engine today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [plans/virtual-geometry](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/plans/virtual-geometry.md) | Built | Virtual geometry |
| [MESH_INSTANCE_STREAMING_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/MESH_INSTANCE_STREAMING_PLAN.md) | Plan | Streaming instance sets by distance |
| [MESH_TILING](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/MESH_TILING.md) | Built | Culling large meshes in tiles |
| [MESH_IMPOSTOR_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/MESH_IMPOSTOR_PLAN.md) | Built | Meshes as pictures, far away |
| [IMPOSTOR_HULL_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/IMPOSTOR_HULL_PLAN.md) | Built | Making the pixels that miss cheap (on), and a tighter outline (off by default) |
| [INSTANCE_PICKING_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/INSTANCE_PICKING_PLAN.md) | Built | Picking one plant or piece among millions |
| [FOLIAGE_VOLUME_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/FOLIAGE_VOLUME_PLAN.md) | Built | The foliage component |
| [FOLIAGE_STORED_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/FOLIAGE_STORED_PLAN.md) | Built | The foliage file format and how it draws |
| [CLADE_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/CLADE_PLAN.md) | Built | Plants up close, as instanced parts |
| [CLADE_PERF_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/CLADE_PERF_PLAN.md) | Built | What they cost, and how it is bounded |
| [CLADE_RESEARCH](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/CLADE_RESEARCH.md) | Record | Published techniques, with sources |
| [Voxel worlds](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel/blob/main/docs/voxel-system.md) | Ref | Voxel worlds in a level: components, edits, editor, scripting (in the voxel plugin) |
| [Drawing voxels](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel/blob/main/feature/README.md) | Ref | The terrain field, chunks, what a load-in costs (in the voxel plugin) |

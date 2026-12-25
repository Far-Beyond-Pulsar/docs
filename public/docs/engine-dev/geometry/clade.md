---
title: "Clade: close-range plants built from repeated parts"
description: "What Clade is, how a plant gets from a source file to the screen, the rules it must obey, and what is not built yet."
order: 50
---

Clade is Pulsar's system for drawing detailed trees and other plants close to the camera. It is the foliage counterpart of virtual geometry. Instead of one large mesh, a plant is stored as a small set of repeated parts (twigs, sprays of leaves, needle shoots, branches and a trunk) that are placed many times. Each part is prepared once with a chain of simpler versions, and the graphics card decides per part which version to draw and how many parts to draw at all.

The goal is that a plant close up looks like its full source geometry, while the cost of drawing it follows the number of screen pixels it covers and not the number of triangles in its source. A scanned beech in our test assets has 52.5 million triangles when every part is expanded, but only about 177,000 distinct ones, in 743 placements of four kinds of part.

Beyond the distance where a plant hands over to its impostor (a picture of the plant drawn on a box), Clade has no role. The impostor and the far points take the plant over.

## The other pages about Clade

| Page | What it covers |
|---|---|
| [Clade file formats](/docs/engine-dev/geometry/clade-file-formats) | The plant source, the cooked plant, the composed plant, the edit layer and where they are stored. |
| [Cooking a Clade plant](/docs/engine-dev/geometry/clade-cooking) | How levels are made and accepted, the fidelity gate, per-plant tuning, derived plants and the triangle budget. |
| [Drawing Clade plants](/docs/engine-dev/geometry/clade-runtime) | The GPU passes, the cluster budget, shading, wind, settings and debugging. |
| [Clade performance](/docs/engine-dev/geometry/clade-performance) | Measurements, what bounds the cost, fixes that helped and ideas that did not. |
| [Plant species generator](/docs/engine-dev/geometry/clade-species-generator) | The editor plugin that grows spruce, pine, oak, birch and heather. |
| [Clade research](/docs/engine-dev/geometry/clade-research) | The published techniques Clade is based on, and why voxels and flat cards were rejected. |
| [Clade editor](/docs/engine-dev/geometry/clade-editor-plan) | The editor tab for checking how a plant looks and what it costs. |

## The path of a plant

The first step is the **source**. A `.plantsrc` file holds meshes, prototypes (meshes placed together, such as a branch with its leaves) and placements (prototypes placed in the plant). It is written by the species generator, or by importing a USD file with the "Plant" option. A foliage mesh without a source gets one derived from the mesh itself.

The second step is the **cook**, which runs in the editor or the packager and never in a game. It splits bark into its separate tubes, builds a chain of geometry levels for every piece, and accepts a level only when it still looks right. It writes a `.clade` file, and then a `.cladevg` file that holds each prototype as a virtual-geometry asset, a whole-plant stand-in called the proxy, and the data the renderer needs for each placement.

The third step is **drawing**. For every foliage layer with Virtual Geometry switched on, a compute pass on the GPU lists the plants near the camera. Each near plant is written into the virtual-geometry run either as one proxy instance, or as one instance per placement. The same cluster culling, rasterizing and shading used for virtual-geometry meshes then draws it into the shared G-buffer.

## Rules

These rules are decisions that have been made deliberately. Changing one needs a fresh decision, not a quiet code change.

- **Close range is real geometry only.** Flat cards, billboard clouds and crossed planes are never a Clade level. The impostor is the only flat representation, and only past the hand-over. Cards were built, measured (about 9% of the covered area was lost) and removed.
- **A near plant is never drawn as its full mesh in a Virtual Geometry layer.** While its Clade is being derived, cooked, loaded or compiled, or when it was refused or is past the budget, it is drawn as its impostor. A plant with no impostor atlas yet is drawn as its Clade if possible (the setting `foliage.fill_missing_stand_ins`). The one exception is a layer that has just been switched from classic drawing to Clades, which keeps drawing classically until its plants are ready.
- **A cook that fails a check is not written.** A merged level that does not pass is left out, a proxy outside the bound is not made, and a derived plant that does not pass the fidelity gate is not stored at all. The failure appears in the Problems panel so that the cook gets fixed.
- **Each rule has one owner.** The thinning rules live in `helio_clade_format::thinning`, with a WGSL twin that must give the same answers. The cook, the CPU test harness and the GPU passes all use them.
- **Survival is decided the same way everywhere.** A thinned part must be thinned in every pass that places its vertices, or the passes would disagree about which pixels it covers.
- **No plant names in shared code.** Helio's core, `crates/core` and `crates/editor` do not know that plants exist. The generic virtual-geometry crates speak of "composed" instances.

## Where the code is

The paths below are in the meshes plugin (`plugins/vendor/meshes`) unless stated otherwise.

| Location | Contents |
|---|---|
| `plant/format/` (`helio-clade-format`) | The `.plantsrc` and `.clade` formats and the thinning rules. |
| `plant/build/` (`helio-clade-build`) | The cook, the fidelity measure, derived plants and per-plant tuning. Pure CPU code. |
| `plant/editor/` (`clade_editor`) | The Clade editor tab. |
| `component/src/clade_*.rs` | The preparer, the file store, the derivation job, the composed format and the settings. |
| `component/src/owned_composed_host.rs` | Keeps each needed plant resident and publishes its placements. |
| `vg/format/src/composed.rs`, `vg/format/shaders/vg_composed.wgsl` | Composed instances and their part table. |
| `vg/build/src/part_chains.rs`, `vg/build/src/parts.rs` | Building a prototype's cluster asset, and recovering repeated parts from a flat mesh. |
| `feature/vg-cull`, `feature/vg-raster`, `feature/vg-shade` | The culling, rasterizing and shading passes. |
| `plugins/vendor/foliage/feature/place` | The stored-plant cull (`stored_cull.wgsl`), the compose pass (`stored_vg.wgsl`) and the cluster budget (`clade_budget.rs`). |
| `plugins/vendor/plant_species` | The species generator. |

The meshes and foliage plugins meet only through contracts in `helio_mesh_api`, `helio_foliage_api` and `helio_vg_format`.

## The visual bar

A representation of a plant is judged by a CPU harness that renders it and the full source plant from the same cameras and compares the pictures. The rule, per camera, is that the representation is no worse than the full plant moved by a quarter of a pixel, which is a change no viewer can see. The covered area must also be within 1.5% of the full plant's. The details are in [Cooking a Clade plant](/docs/engine-dev/geometry/clade-cooking).

## Not built

- **Geometry shadows from Clade plants.** A stored Clade plant casts its sun shadow through its impostor proxy or the traced sun shadows, so the shadow has the atlas's shape. A design exists (see [Drawing Clade plants](/docs/engine-dev/geometry/clade-runtime)).
- **Branch bend and leaf flutter.** Only a sway of the whole plant exists.
- **Plants through portals.** A portal view draws no Clade plant.
- **Far points from the cook's mean look.** The cook writes it, but the renderer does not publish it, so far points still need an impostor atlas.
- **A cross-fade between the proxy and the placements.**
- **Derived plants in packaged games.** A game derives nothing, and the project cache where derived files live does not ship.
- **Voxel levels.** They were tried on the CPU and cost more for the same picture.

---
title: "Foliage volumes"
description: "The FoliageVolume component: procedural and stored plants, editing and painting, converting objects and migrating old levels."
order: 55
---

A foliage volume holds the plants of a level. It is one component, `FoliageVolume` (category Rendering), owned by the foliage plugin (`pulsar.foliage`, `plugins/vendor/foliage`), and a level may have any number of them. A volume can hold two kinds of plants:

- **Procedural plants** are grass and other ground cover. They are placed on the GPU around the camera and never stored.
- **Stored plants** are trees, bushes and rocks, kept one by one in a `.foliage` file beside the level. A level object per tree would cost an entity, a transform row and a component each, and load time would grow with the count. Four million stored plants are about 64 MB.

See [the file format](/docs/engine-dev/geometry/stored-foliage-format), [stored plant rendering](/docs/engine-dev/geometry/stored-foliage-rendering) and [foliage lighting](/docs/engine-dev/geometry/foliage-lighting).

The goal the stored path was built towards is: full lighting as the project configures it, stable frames without flicker, and every tree drawn at 120 fps on the 4.16 million plant, 10 km map.

## Component properties

| Property | Meaning |
|---|---|
| `file` | The stored `.foliage` file, or empty |
| `enabled` | Draw the volume. Off: its plants are unloaded, so they are not drawn, picked or collided with |
| `virtual_geometry` | Draw near plants with Clade (virtual geometry) instead of classic meshes |
| `receives_decals` | Decals apply to the plants |
| `casts_shadows` | The stored plants cast shadows (on by default) |
| `wind_strength` | How much the volume's plants move in the wind, from 0 to 4 (1 by default) |
| `bounds_half_extent` | Half the side, in metres, of the square that holds the volume's plants; 0 for no bounds |
| `plants` | Up to 8 procedural plant types |
| `brush_rules` | How the brush scatters each stored mesh |
| `draw_distances` | Where each stored kind stops being drawn |
| `solid` | Trunks and rocks are in the way of what moves. On unless you turn it off, also in older levels |
| `solid_kinds` | Which stored kinds are solid, where not all of them are to be |

![A FoliageVolume component selected in the editor, with its plant settings in the Properties panel and grass in the viewport](/docs/assets/foliage/05-grass.webp)

*A foliage volume and its plant settings.*

Hiding the volume's object, or a parent of it, draws nothing but keeps the layer loaded.

### Wind, shadows and bounds

`wind_strength` multiplies the wind gains of every procedural plant type of the volume. For stored plants it multiplies the project setting `foliage.stored_sway`, which is 0 by default, so stored plants stand still until the project turns that setting on. The most a stored plant leans is the same at any strength.

With `casts_shadows` off, the stored plants are left out of the sun's shadow maps, the sun tracer, the canopy cover grid and the ray-traced scene. Because they are not in the ray-traced scene, traced reflections do not show them either. Procedural plants are not affected.

`bounds_half_extent` is a square around the volume's object, scaled by the object's X and Z scale. A procedural plant type grows in the smaller of this square and its own `layer_extent`, and a type with infinite extent is limited to the square. The brush and spline scattering put no stored plant outside it. Plants that the file already holds outside the square stay and are drawn. The bounds are edited as a number in the Properties panel; there are no handles or wireframe in the viewport. Because the procedural types of a level share their layers, bounds only hold a volume's types in when it is the only volume with procedural plants.

### Procedural plant types

Each entry in `plants` has a name, a registered plant kind (`PlantKindRegistration`), and its own general, placement, tufts, wind, interaction and rendering settings. The registered kinds are `blades` (smooth strips) and `blocks` (stacks of cubes on voxel ground, with the edge set by the minimum width). `mesh` is the kind of the stored plants. Wind is per type and placement, while the `WindComponent` stays one per level because the water reads it too.

The tufts settings include `patch_growth`, which is off by default. When it is on, a noise field over the ground makes the type stand taller and darker on rich ground and shorter and paler on poor ground, without changing its mean height. Two types with the setting read the same field, so neighbouring kinds grow tall in the same places. The meadow that the editor adds to a voxel world, and the shipped voxel example levels, have it on.

### How far procedural plants reach

The ground around the camera is covered by bands of tiles. Each band has tiles twice as wide as the one before it, and fewer tufts for each square metre, so every band costs about the same to place. Farther tufts are thinner in number and wider, and they take the colour of the ground, which is why a meadow keeps its look as it recedes.

**Grass and Flowers** in the project settings chooses how far the bands go. A reach always ends where a band ends, because half a band costs as much as a whole one.

| Grass and Flowers | Reach |
|---|---|
| low | 160 m |
| medium | 320 m |
| high | 640 m |
| ultra | 1,280 m |

**Grass Range** (`foliage.range`, advanced) sets another distance.

### How plants move in the wind

The gusts of the [level's wind](/docs/engine-dev/rendering/wind) are the only waves in a field. Every plant does two things:

- It leans as far as the air at its root pushes it. When a gust crosses the field, the plants in it lie over, and rise again behind it.
- It swings about that lean by itself, at a rate that depends on its height. Short grass swings about 1.7 times a second, and a tree of 10 metres about once in four seconds. Each plant has its own phase and its own pace, so neighbours do not move together.

A blade that lies over is also lit as it lies. A gust is therefore visible from far away, as a band of lighter or darker grass that crosses the meadow.

A stronger wind bends plants further, but does not make them swing faster. If the rate depended on the wind, every change of the weather would throw all the plants out of phase at once.

The shader is `foliage_sway.wgsl` in the foliage plugin's `api` crate. A drawer calls `helio_wind_offset_pair` for the movement and `helio_wind_leant` for the normal. Both work in the plant's own axes, so plants on any side of a planet move along their own ground.

### Draw distances

`draw_distances` is a list of entries `{ "mesh", "fade_start", "draw_distance" }`, in whole metres from the camera to the plant's middle. `mesh` names the plant as the foliage file does (for example `assets/meshes/fern.mesh`). An entry with an empty `mesh` applies to every kind without its own. Without an entry, or with a `draw_distance` of 0, a kind is drawn at any distance. The list belongs to the volume, not the file, so two volumes of one file can end their plants at different distances.

From `fade_start` to `draw_distance` the plants of a kind leave one by one, each at its own distance that every consumer computes the same way (`stored_draw_end`, `plant_draw_end`). A plant's Clade, impostor or point, its shadow and its share of the traced canopy therefore go together. Cached shadow faces and the sun tracer's grid measure from a point that follows the eye in steps of 16 m (`LIMITS_EYE_STEP`) and cast one step farther. They are rebuilt at each step, but only while a shown volume has a draw distance. The statistic `foliage.stored.past_draw_distance` counts plants in view that were left out. Picking ignores draw distance, so a plant beyond it can still be selected.

### Loading by distance

In a packaged game, a volume can keep only the plants near the player in memory. This saves memory when a forest is much larger than what anyone sees at once. It needs no setting, but it depends on the draw distances above: only when **every** kind in the file has one is there a distance beyond which no plant is missed. If one kind has none, all plants are loaded.

A `.foliage` file is divided into square cells, 128 m wide by default. The engine reads the list of cells at once and then reads the plants of a cell when it is needed:

- Around each player, cells load as far as the longest draw distance plus 64 m. A cell leaves when it is 1.15 times that far away.
- Around moving bodies, such as a vehicle or a rolling stone, the plants within 32 m are loaded, so that trunks are solid there. The same happens where something asks what stands on the ground.
- A teleport that waits for its destination ([Level streaming](/docs/engine-dev/scene-data/level-streaming)) also waits for the plants there.

One volume holds at most 128 MB of plants, about 8 million. When more than that is in range, the nearest cells are kept and the log says so once.

A plant keeps its number and its volume while its cell leaves and comes back. When a game changes a plant, the whole file is loaded and stays, which takes a moment on a large file.

The editor, Play in the editor, dedicated servers and files older than version 4 always load whole files. A damaged cell is left out with an error in the log, and the rest of the forest loads.

**Cost.** When cells arrive, the engine copies the loaded plants once on the frame's thread, so the cost grows with how many are loaded. On a cloud machine this took about 2 ms for half a million plants, 6 ms for a million and 45 ms for four million. Cells that nobody sees yet are therefore added in groups, at most four times a second. Cached shadows are drawn again after each group. To keep the cost low, choose draw distances that keep fewer than about a million plants in range.

**Limit.** A ray cast far from every player and body does not meet plants that are not loaded.

## Solid plants

Stored trees and rocks stop characters, vehicles, loose bodies and shots, and NPCs walk round them. A collider on every tree would need an object for every tree, which stored plants exist to avoid. Instead, the volume registers as a source of `pulsar_solids`, the contract through which a voxel terrain also says where it is solid. Physics then asks the volume only for what is near something that moves.

Leaves, grass and thin twigs are never solid, and neither are procedural plants.

`solid` turns this on or off for the whole volume. `solid_kinds` is a list of entries `{ "mesh", "solid" }` for single kinds, with `mesh` as in `draw_distances`. An entry with an empty `mesh` applies to every kind without its own.

### What of a mesh is solid

The meshes do not say which part is trunk and which is leaf, so `PlantShape` (`component/src/solid/shape.rs`) works it out once for each kind. It cuts the mesh with 8 to 20 level planes and looks at the outlines that each cut leaves:

- A closed outline at least 8 cm thick is solid, because a trunk or a rock is closed all the way round.
- An open or thinner outline is not solid. The card that shows a leaf is open.

Closed outlines above each other become a **tube**, a closed shape with 8 sides, or 12 when it is wider than a metre. A trunk that forks becomes one tube for each branch. A plant has at most 8 tubes, and the widest ones are kept. Corners up to 0.2 mm apart count as one place, because an exporter can round the two sides of a texture seam differently.

Each plant uses the shape of its kind at its own place, turn and scale. A mesh that cannot be read gives a warning in the log, and its plants are not solid.

### What it costs

Whenever the file or the settings of a volume change, the volume is read again in the background. Until that is done, it answers as before. A 128 m cell is split into 8 m blocks when something first comes near it, and a block becomes triangles when physics asks for it. The table gives the times on one core of a cloud machine, for 4 million trees 5 m apart (`cargo test --release -p foliage_component --lib forest -- --ignored --nocapture`):

| Question | Time |
|---|---|
| Blocks around a body on new ground | 0.18 ms |
| The same ground again | 0.004 ms |
| A shot that ends on a trunk within 1 km | 0.08 ms |
| A shot of 1 km over all the trees | 0.54 ms |
| One tile of a navigation mesh | 0.07 ms |

### Limits

Solid plants do not do everything that a collider does:

- A game cannot cut a tree down yet.
- All solid plants have the default friction and no surface type, so a hit does not say whether it met wood or stone.
- Water, fluids and snow go through them, because the source adds nothing to `columns`, which those simulations read.
- NPCs on a planet do not know the trees.

## Editing stored plants

### The file and its meshes

The Foliage panel's **New foliage volume** button adds a volume with an empty file, `<level>_foliage.foliage` beside the level (numbered where that exists), so the level has to have been saved once. **Add mesh** adds a native `.mesh` to the file of the selected volume, or of the first shown one when none is selected. The type's radius and height come from the mesh's bounds, and materials are the mesh's own. Each of the two is one undo step. Undoing a new volume leaves its file on disk. An added mesh is written with the level, like painted plants, and can be taken back by undo while it is the last type of the file and no plant is of it. The editor gives a file at most 256 types.

The stored file on disk is never modified in place while you edit. The volume keeps the layer it loaded plus the edits made over it (`helio_foliage_api::PlantEdits`): removed, moved and added plants. Only the cells an edit touches are packed again, and every other cell's records stay at the same place. The GPU copy is updated in 1 KiB blocks (`#[gpu(patch)]`), so an edit uploads only the edited cells. The first edit of a file that several volumes share uploads this volume's own copy whole, so shared data is never changed.

Each plant has a number that no edit or save changes (`PlantNumbers`), which keeps selections and undo steps valid. An undo step stores which plants were removed rather than the plants themselves, and the undo history holds 32 steps. One volume can hold at most 1,000,000 edited plants.

### Selection and tools

A plant has no hitbox object. The viewport ray walks the layer's cells and tests only the plants in the cells it crosses, against a shape built from the plant's record and the mesh's outline. Until the mesh is loaded it is tested as a capsule from the type's radius and height. A selection is a set of index ranges (`InstanceHandle`), so the layer never turns into objects. You can box-select plants and move, turn and scale them as one group with the gizmo, or delete them with the Delete key or the gizmo.

The Foliage tool mode has these brushes, shown as a green ring:

| Tool | Effect |
|---|---|
| Paint | Fills to each mesh's density on a jittered lattice fixed to the volume |
| Scatter | Places random plants once per click |
| Replace type | Changes the type of plants under the brush |
| Erase | Removes plants |

A stroke is one undo step (`foliage.stroke`). A volume accepts only the plant types its file holds, so a volume with no file, or a file with no types, cannot be painted. The brush uses `brush_rules`, one per mesh: plants per 100 m² (default 4), minimum and maximum uniform scale (0.8 to 1.2), random yaw, align to the ground's normal, and height offset from the ground. The record states that `align_to_normal` and slope are currently ignored by the placement. The ground is found along world Y.

### Saving

Saving the level writes a volume's edits back to its file (save hook `foliage.plants`). The file is replaced atomically, or left as it was. A layer too large to load is refused. If the file changed on disk, the unsaved edits are dropped with a warning. If two volumes edited one file apart, only the first is saved, with a warning. 

In a shared project only the machine that owns the files writes them. While a level session is on, everyone's plant edits reach everyone (below) and the host saves them. A machine that does not own the files and has no level session refuses plant edits, because they would be lost, and the Foliage panel says so.

### In a shared session

A level session ([shared editing](/docs/engine-dev/multiplayer/shared-editing)) carries plant edits through the `SharedEdits` extension point (`foliage.plants`). Painting, scattering, replacing, erasing, planting along a spline, adding a mesh, and moving or deleting selected plants are all shared, and each is one step of the own undo list of the person who made it.

A change does not name plants by number, because every machine numbers its own. It says which places must hold a plant of a mesh and which must not (`stored/edit/shared.rs`), with 1 cm of tolerance over the ground and 5 cm in height. Applying a change twice is the same as applying it once, so two people who paint the same spot with the same brush get one plant in each place, and an undo is the opposite change. Brushes at different densities that paint a spot at the same time each add their own plants, the same for everyone.

A volume remembers the latest word on every place changed since its file was loaded, and someone who joins is told all of it. The result is the same whether they were given the file as it was at the start or as the host last saved it. Changes that arrive before the file has loaded are applied when it does. Someone who does not own the files keeps their arrays when the host's saved file reaches them, since those already hold the changes.

One stroke of more than 8,000 plants is sent in several parts, each its own undo step. A new volume can only be made by the machine that owns the files, because it writes a file.

The level editor's recovery copies (autosave) and the hand-over to an editor that starts again also hold the unsaved plant edits, through the level editor's `KeptEdits` extension point. Each edited layer is kept whole, with the content key of the file it was made on, and is taken back only while the file is still that. A volume's undo history is not kept.

Unsaved edits are carried over when the component value is re-created (the `carry_over` hook on `WorldComponentRegistration`). Two cases are not covered: a viewport delete or move step taken after a file change on disk, and undoing the deletion of a child volume of a placed class, which loses the edits.

## Converting plant objects

The "Convert trees to foliage volumes" command turns the selected plant objects, or all of them with nothing selected, into one file and one volume per category, as one undo step. It runs on the UI thread. Undoing it leaves the files on disk.

A plant object is one with no parent, no children and no props, that is visible and has exactly one component: an enabled mesh that the rules call a plant and that is not placement ground cover (`foliage_ground`). The default `PlantRules` sort meshes into trees, shrubs and ground cover by path fragments, have a list of paths that are never plants, and classify unnamed streamed plants by height. A JSON rules file of the same shape replaces them.

The same conversion can be run from the command line:

```bash
cargo run --release -p foliage_component --example convert_level -- <level> <out level> <out foliage prefix> [--rules <rules.json>]
```

Each non-empty category is written to `<prefix>_<category>.foliage` and gets one `FoliageVolume`. Plant sizes come from the glTF beside each mesh (`<mesh>.gltf`, else `<folder>.gltf`); the converter reads the `POSITION` accessors, because an earlier version gave every type the default size of 8 m radius and 16 m height.

## Migrating old levels

The older classes `FoliageComponent` and `StoredFoliageComponent` were replaced by `FoliageVolume` and have no aliases. A level that still uses them keeps the record unchanged, warns once and draws no plants. To migrate by hand, rename the `class_name`. A stored component uses the same data; a procedural `FoliageComponent`'s settings go under `plants[0]`. The first editor save that adds a `FoliageVolume` copies the level to `<level>.bak`.

## Not built

Storing plant records inside the level and a per-volume wind direction or speed are not built.

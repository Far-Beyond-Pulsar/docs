---
title: "Voxel terrain"
description: "Worlds made of small blocks that can be dug anywhere: how to add one, how edits are saved, how scripts and physics use it, how it is drawn and what its limits are."
order: 41
lastUpdated: "2026-12-31"
---

A **voxel** is a small cube of material, and voxel terrain is ground made of voxels. Every part of it can be dug, built on and painted, both in the editor and while the game runs. A world can be a flat plane, an endless plane or a whole planet the size of the Earth, with voxels between 0.1 m and 1 m wide. This page explains how to add such a world, how it fits into the engine and where its limits are. The code is in the plugin `pulsar.voxel`.

A planet of this size cannot be stored as voxels. The terrain instead keeps a **recipe** and a list of **edits**. The recipe is a few settings from which the engine works out what lies at any place. The edits are what was dug and built. The graphics card makes the voxels near the camera from both, and nothing has to be loaded for the rest.

## Add a world in the editor

The first menu of the level toolbar has two tool modes for voxels. **Terrain** creates worlds, and **Voxel Sculpt** changes them.

1. Choose **Terrain** and click one of the eight ready-made worlds. The editor adds the ground with its sky, sun, haze, plants, wind and look, and moves the camera over it. One undo takes all of it back.
2. If the panel shows **Add Ground Textures**, click it to download the textures of the ready-made worlds. Until then the ground has plain colours.
3. To put a second planet in the sky of the first, use **Add a Planet**. It has its own ground, gravity and air. **Add Asteroids** adds a field of 500 rocks that can be dug. Its rocks are made of blocks. To round them, select the field and set **Blocks or smooth** to `Smooth`.

The ready-made Earth has an ocean, if the project has the plugin for water. An Earth that you add as a second planet has only its ground, gravity and air.

Sand and gravel cover the shores of a world with an ocean, up to about 2 m above the water, and the floor of the sea. Steeper ground there is bare rock. Grass and trees need turf, so they stay out of the sea without a rule of their own. Anything that grows on sand needs a **Min height** for that, as the dry shrubs of the ready-made Earth have.

A level has one sky, sun and wind. A new world from step 1 therefore replaces the ones in the level.

### Sculpt it

**Voxel Sculpt** has the tools **Dig**, **Build**, **Paint**, **Flatten** and **Smooth**. The brush is a sphere, a cube or a single block. A cube used to dig, build or paint is **Level** with the world's cells, **On slope** (lying on the ground where it lands) or along the terrain's **Axes**. Hold **Shift** to swap Dig and Build. One stroke is one undo step.

## The terrain component

`VoxelTerrainComponent` describes the whole world. The world is centred on its object, which can be moved, turned and parented. The object's scale has to be the same along all three axes.

| Category | What it holds |
|---|---|
| World | The shape (`Sphere`, `Plane` or `InfinitePlane`), its size, the voxel size and the surface |
| Generation | The generator and the seed |
| Features | What grows and lies on the ground, such as trees, bushes, boulders and arches |
| Environment | The planet's gravity and how far it reaches, and its air |
| Materials | The terrain's own materials, the shapes of its blocks and how strong the colours vary |
| Dunes | How fast storms move the dunes, and how far they have come |
| Editing | Whether the ground can be dug |
| Falling | Whether loose pieces fall, how large they may be and how long they stay |

The **surface** is `Blocks` or `Smooth`. Both are the same ground with the same edits. Smooth ground is drawn and walked on as a rounded surface. A piece that breaks off smooth ground is smooth too.

### The size of the voxels

The shape of the ground does not depend on the voxel size, because every setting of the ground is in metres. The caves need one more explanation. The generator divides the ground into square **cave regions**, with at most one network of caves in each. A region has to be a power of two voxels wide, so its width in metres is only close to the **Spacing (m)** of the caves. Voxels of 0.1, 0.2, 0.4 and 0.8 m have the same regions, and their caves are in the same places. Another size, such as 0.25 m or 1 m, has caves in other places, but about as many of them.

A world that was saved before this rule existed follows an older one, so that its caves do not move. Under the older rule, large voxels had regions of up to 1 km and few caves. To use the new rule in such a world, turn on **Spacing at any voxel size** in its caves. This moves the caves if the voxels are larger than about 0.28 m, so do it before you build near them.

The component offers voxels between 0.1 m and 1 m, and planets up to 26 800 km in radius. Code that makes a `Grid` itself can use voxels down to 1 cm, but not for every world. A planet has fewer than 2^29 voxels along each side of its six faces. An Earth can therefore have voxels of 19 mm or more, and voxels of 1 cm fit planets up to about 3400 km in radius, such as Mars. `Grid::new` refuses a smaller size and says which size fits.

### The layers of the ground

The built-in generator, `helio.terrain`, reads a second component on the same object, `VoxelTerrainLayersComponent`. It holds an ordered list of layers, such as continents, mountains, erosion, craters, rivers and dunes. It also holds caves, cliffs, a climate and a style of materials. An Earth, a moon and a desert differ only in this list. A change makes the world again, and its edits stay.

The ground is the same on every machine, because the players of one world each make it for themselves. The operating system's sines and powers differ in their last digits, so code that makes ground takes them from `exact.rs` in `helio-voxel-world`. The test `golden_ground.rs` holds several worlds to numbers that were written down once. If you change what a recipe makes, that test fails and prints the new numbers.

### Biomes

A rule that picks a material from moisture and temperature can colour a rainforest and a desert differently, but both get the same hills. A **biome** is a place in the climate with its own ground and its own shape. The layers component holds an optional table of up to 32 biomes, which you edit under **Biomes** in the terrain stack.

Each biome has a moisture, from 0 for dry to 1 for wet, and a temperature at sea level. The nearest biome to the climate of a place leads there. A biome also has:

- At most 4 material rules, with the same conditions as the rules of the terrain. If none of them holds, the terrain's own materials apply, so cliffs and shores need no rule in every biome. A biome's rules also come before the rules of a terrain rule graph.
- A strength from 0 to 4 for any layer of the stack, named by its place from 0. A layer that you do not name stays as you made it. Give the Dunes layer a strength of 0 in every biome but the sand desert, and only that desert has dunes. **Warp**, **Continents** and **Rivers** shape the whole world and ignore the strength.

**Material blend** and **Shape blend** set how wide a border is, and **Border noise** moves it. Their unit is the whole range of moisture, and 50 °C of temperature counts as much. Where materials blend, the ground of the two biomes mingles in patches with ragged edges, and **Patch size** sets how large the patches are.

The preset `biomes` is a sample planet with 20 biomes. A terrain without a table is made as before. The table cannot be painted by hand.

### Terrain rule graphs

The layer stack can name a **terrain rule graph**, a `.terrainrules` file that says which material the ground gets. When it names one, the graph replaces the material style, the rules and the rock of the stack. [Voxel worlds](/docs/guides/game-dev/voxel-worlds) shows how to draw one.

A graph costs a world no more than its rules do, because it is not run on its own. `component/src/rule_graph.rs` compiles it into the generator's material rules, which the processor and the graphics card already evaluate alike. The conditions become an ordered list in which the first rule that holds wins. A list is at most 16 rules long, and a graph that needs more is refused. The graph cannot blend materials or calculate with values, because the rules cannot.

The plugin reads each file once. Saving in the editor publishes an asset update, the plugin drops what it read, and the terrains are made again.

### Dunes

The **Dunes** layer heaps sand or snow into **dunes**: hills with a long gentle side that faces the wind and a steep side behind a sharp crest. They are part of the ground, so they can be climbed, dug and seen from far away. They lie on gentle and dry ground, in regions whose size and share of the land you set. The layer also sets how high they are, how far apart they stand and which way the wind blows over them. The ready-made desert, ice and Earth worlds have dunes. A world that was made before this layer existed keeps its own list of layers, so add the layer to it if you want dunes there.

While the game runs, wind moves the dunes. The wind comes from the weather at the player, or from the wind of the level. The table shows what it does.

| Wind and ground | What happens |
|---|---|
| Less than 6 m/s | Nothing moves |
| 20 m/s, a storm | The dunes move by **Dune speed**, 2 metres a minute unless you change it |
| Stronger still | They move much faster |
| Across the dunes | Nothing moves |
| Against the dunes | They move back |
| Wet sand | It stays where it is until it has dried |

The dunes move only where a player is among them. The level keeps how far they have come, and in a multiplayer game the server moves them for everyone. In a world split into [zones](/docs/engine-dev/multiplayer/multiplayer-game#how-zones-work) they stand still, because each server has its own wind. To lay them somewhere else by hand, change **Dunes moved**. Set **Dune speed** to 0 to keep them still.

### What grows on the ground

The list `features` holds **spawns**. A spawn is one rule for things that grow or lie on the ground, such as a wood of oaks or a field of boulders. Nothing is stored for each tree. The engine works out from the rule and the seed what stands at a place, and an edit can cut it away like any other voxel.

A spawn divides the ground into squares of **Spacing** and puts at most one plant or rock in each. The table shows the properties that decide whether one grows there.

| Property | What it asks |
|---|---|
| Density | The share of the squares where something grows |
| Field scale, Field threshold | A noise pattern that gives a wood its clearings and its edge |
| Grows in | The name of an earlier spawn whose noise pattern this one uses too. With the same field settings and heights, it grows in the same places |
| Surfaces | The materials of the ground it grows on |
| Heights, temperature, moisture | The altitude and the climate. A tree line can wander, so that it does not follow a contour |
| Max relief | How much the ground may rise across its foot. 0 means any slope |

The material of the ground depends on its slope, because steep ground is bare rock. A wood therefore ends by itself where the ground becomes too steep, and it needs no **Max relief**. Give its trees a small **Sink**, such as 0.2 m, or their trunks show a gap on the downhill side.

Order the list from the widest spacing to the narrowest. A later spawn keeps away from what an earlier one stands on: the trunk of a tree, or the whole floor of a hut. It can grow under the crown of a tree, so young trees, bushes and rocks fill the ground of a wood. The ready-made Earth has two spawns of young trees that use **Grows in** to follow its broadleaf woods and its conifers.

A planet is made of six faces, like a cube blown up to a ball. A tree or a rock always stands whole on one face, so its trunk keeps the reach of its own crown from the edge between two faces. The crowns of both sides meet there. A very wide feature, such as a crater of 100 m, leaves a strip along the edge that has no other crater.

Far away, single trees are too small to draw. If a spawn has a **Far material**, the ground where it grows is drawn as a closed or broken canopy of that material instead. The same rule decides both, so a wood that you see from a distance is there when you reach it. Young trees have no far form of their own.

Under dense trees there is far less light than on open ground. With a fixed exposure the floor of a wood is almost black. In the `PostProcessVolumeComponent` of the level, turn on **Override Exposure** and set **Exposure Mode** to **Auto**, so that the picture adapts to the shade. The levels with woods that come with the engine use an **Exposure Compensation** of -1, an **Exposure Min** of 1 and an **Exposure Max** of 4. Open ground then looks as it does with a fixed exposure, and shade is lit up to eight times brighter.

### Materials and block shapes

A voxel holds a number from 0 to 127. The number 0 is air, 1 to 28 are built-in materials with names, and 29 to 127 are free for the level. An entry in `materials` gives a number a colour or a `.material` for its top, sides and bottom.

In a world of blocks, a block can also be a slab, stairs, a panel or a post. Each shape takes a number of its own from the list, counted down from 127. Do not change an entry that blocks were already built with, because those blocks would change too.

## Level ground: stamps

A town, a road or a landing pad needs level ground. A **stamp** gives it: add a `VoxelStampComponent` to an object. The object's position is the place of the stamp and its x axis is the heading. The stamp belongs to the terrain whose ground is nearest to the object. Move the object and the ground follows. Delete or disable the stamp and the natural ground is back.

| Property | What it sets |
|---|---|
| Shape | `Circle` (**Radius**), `Rectangle` (**Length** along the x axis and **Width**) or `Path`, a road of **Width** through **Points** measured from the object |
| Height | The height of the ground above the terrain's datum. The height of the object does not count |
| Border | How wide the slope from the natural ground to the stamp is |
| Flat | On a planet, whether the ground is a flat plane that touches the planet at the object, instead of following its curve |
| Paint the top, Top material, Top depth | The material of the surface inside the outline |
| Keep spawns off | Whether trees, rocks and other spawns stay off the stamp |
| Order | Of two stamps over one place, the one with the higher order is on top |

A stamp is part of the description of the world, not an edit. Digging and building lie on a stamped ground as on any other, and the edits stay when a stamp moves. A stamp keeps its direction from the centre of a planet and its height above the datum, so it survives a new size of the world. Every machine of a multiplayer game builds the same ground from the same level.

A change of a stamp builds the world again, as a change of the layers does. A radius, a half length of a rectangle or a border is at most 2,000 m.

The generator's ground and the stamps are computed with the same integer arithmetic on the CPU and the GPU. The stamps are indexed by their place, so a column looks only at the stamps near it. On one CPU core of a cloud machine, the heights of one chunk of 32 by 32 columns on flat ground took 246 µs with no stamp, 451 µs with 10 stamps 60 m apart, 721 µs with 1,000 stamps 60 m apart and 958 µs with 1,000 stamps 6 m apart. On an NVIDIA GeForce RTX 4090, the chunks of a new view took 262 ms with no stamp, 259 ms with 10 stamps 60 m apart, 385 ms with 1,000 stamps 60 m apart and 237 ms with 1,000 stamps 6 m apart (medians of 5 runs).

## How edits are saved

Each edit is a brush: a sphere, a cube or a turned cube (`VoxelBrushShape::Tilted`, which holds the direction its top faces), with a place, a size, a material and what it does. The turn is kept as two 16-bit numbers on an octahedron, and the grid tests a turned cube with integers, so the CPU and the GPU take the same cells. A turned cube reaches at most 8 192 cells. The brushes are kept in order in a file beside the level, one file for each terrain and each size it has had. Saving adds only the new brushes, so a save costs what changed and not what exists.

A file is never rewritten by a save, so it also keeps the edits that were undone and replaced. This is what lets an older copy of a level, or a saved game, still find the edits it had. The Terrain panel's **Compact Edit Files…** button drops them when someone asks for it. It says how much space that frees and asks before it writes anything. It then copies each file beside itself as `<name>.voxeledits.backup`, replacing an earlier backup, and writes the file again in the same format, so editors from before the button read it.

Compaction (`voxel_component::edit_files::compaction`) keeps every list that a file of the project names, so another level in the project that uses the same edit file loses nothing. A file that mentions an edit file without saying which edits it means keeps that edit file as it is. Compaction cannot see inside saved games, which are compressed, or copies outside the project, and those lose any edit of theirs that was dropped. Putting a backup back means removing the `.backup` ending while the editor is closed; edits saved after the compaction are then lost.

Edits belong to the shape, size and voxel size of the world they were made in. If you resize a world, its edits are set aside, and they return when the old size does. The scale of the object multiplies these sizes, so a change of scale sets the edits aside as well. The seed, the layers and the features can change under them.

## Use it from a script or a Blueprint

The terrain's methods take positions in world metres. The table shows the most used ones.

| Method | What it does |
|---|---|
| `get_block(x, y, z)` | The material of the block there, 0 for air |
| `set_block(x, y, z, material)` | Places a block. Material 0 removes it |
| `fill_sphere(x, y, z, radius, material)`, `fill_cube(x, y, z, half_size, material)` | Fills or clears a volume |
| `set_block_shape(...)` | Places a slab, stairs, corner stairs, a panel or a post, turned as you say |
| `raycast_distance(...)` | Distance to the first solid block, or -1. It runs at once, so use it for short rays |
| `cast_ray(...)`, `ray_distance(ticket)` | The same without holding up the game. The answer comes about a frame later: -1 means nothing was hit, -2 that it is not ready |
| `biome_at(x, y, z)` | The name of the biome at a place, or an empty text without a biome table |
| `is_world_ready()` | Whether the world has been built as described |

The terrain raises the events `block_broken`, `block_placed` and `block_material_changed` ([component events](/docs/engine-dev/scene-data/component-events)). A small edit raises one event for each block. A large one reports regions, each with a `count` of blocks.

An `AsteroidFieldComponent` has methods of its own, such as `dig_rocks`, `fill_rocks` and `rock_ray`.

The plugin's page [Voxel worlds in a level](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel/blob/main/docs/voxel-system.md) lists every method.

### In a multiplayer game

Only the server digs. All players see its edits, including those who join later. On a player's machine the methods that change the ground return an error. To let players dig, give their character an event that runs on the server and dig there. The server must check what the player sent: how far away the place is, how large the hole is and how long ago the last one was.

In a world split into [zones](/docs/engine-dev/multiplayer/multiplayer-game#how-zones-work), each zone's server digs at once and tells the others. All servers and players put the edits in the same order, so they all have the same ground. The same applies to digging in asteroid fields. A zone's server sends block events only for the edits it made itself, so that a drop given in such an event is given once. The exception is two servers that dig the same blocks at the same moment, before either has heard of the other: both then send an event for those blocks.

## What other systems see

The plugin tells the rest of the engine about its ground through shared contracts, so no other system knows what a voxel is.

- **Physics** collides with the drawn surface, blocks and smooth ground alike. After a dig, the new surface is ready a few milliseconds later. A body waits for ground that has not been read yet, and does not fall through it.
- **NPCs** walk on the ground, around its trees and rocks, and find new ways when it is dug ([NPCs](/docs/engine-dev/gameplay/npcs)).
- **Gravity** of a planet pulls towards its centre. Characters, bodies and cameras take their "up" from it.
- **Fluids** stand on the ground and run into holes.
- **Sound and impacts** learn what the ground is made of at each place.

### Pieces that fall

When a dig cuts something off, such as a tree or a ledge, that piece falls while the game runs. It becomes a physics body with the weight of its materials, and it can be dug as well. The level saves where it came to rest. Very small pieces, under 8 voxels, vanish after 1.5 seconds. A piece larger than the largest size that the component allows stays where it is. Nothing breaks under its own weight, so a thin bridge holds for as long as it is attached.

## How it is drawn

The world is divided into **chunks** of 64 by 64 by 64 cells. Near the camera, a cell is one voxel. Farther away, each level of detail doubles the width of a cell, so a chunk seen from orbit spans hundreds of kilometres.

For each frame, the plugin does the following:

1. A planner on its own thread decides which chunks are needed. A chunk is split into finer ones while its cells would cover more than one pixel. What fills most of the view and is most too coarse comes first, and ground hidden behind hills comes later. In a new world, the coarse ground in view comes before the far side of the planet. The planner also looks ahead to where the camera is going to be in half a second.
2. The graphics card makes the missing chunks from the recipe and the edits, within a time budget. Until a finer chunk is ready, the coarser one stays, so there is never a hole.
3. The boxes of the chunks are drawn. Inside each box, a ray for each pixel steps through the voxels to the first solid one.
4. The hits go into the G-buffer. From there on, the renderer lights the ground like any mesh.

A large cell shows what is at its middle. A wall, a floor or a shaft that is thinner than a cell can therefore vanish at a distance, because no middle lies in it. A cell covers about one pixel, so only things that are thinner than a pixel are lost. They are lost sooner when **Detail (pixels a cell)** is above 1, or when the chunk memory is full. Physics and rays from scripts always use the real voxels, so a wall that you cannot see from far away still stops a body.

When the camera and the world stand still, the view draws a few more frames until every chunk and every sun shadow is at its final detail. After that the terrain asks for no more frames, and the editor can rest.

The graphics card and the processor work out the same ground from the same recipe, so they agree exactly on which cells are solid. What you see is therefore what physics and scripts find. On smooth ground the rounded surface differs a little: rays from scripts agree with the picture to a sixteenth of a cell, and the surface for physics to about 2 cm with voxels of 10 cm. Code that changes the generator has to keep this true, so it uses whole numbers only.

[Bounced light](/docs/engine-dev/rendering/bounced-light), reflections and [shadows](/docs/engine-dev/rendering/shadows) follow rays through the same chunks. This needs no ray tracing hardware.

Water reflections, camera captures and [portals](/docs/engine-dev/scene-data/portals) show the terrain too.

## Settings

The page **Voxels** in the project settings (group `voxels`) holds what a computer can afford, while the component holds what the world is.

The table leaves out four that only fine-tune shade and sun shadows.

| Setting | Key | Default | Meaning |
|---|---|---|---|
| Detail (pixels a cell) | `lod_pixels` | 1 | How many pixels a cell may cover before a finer level is wanted. A smooth world uses twice this. Raise it for speed |
| View Distance (km) | `view_distance_km` | 400 | How far chunks are planned on a plane. On a planet the horizon is the limit |
| Prefetch | `prefetch_seconds` | 0.5 | How far ahead the camera's motion is followed |
| Footprints per Frame | `footprints_per_frame` | 256 | The most columns of chunks started in a frame |
| Generation Budget (ms) | `generate_ms` | 3 | Time on the graphics card for new chunks in each frame at 60 frames per second. It is scaled to the real length of a frame. 0 means no limit |
| Frame Budget (ms) | `frame_ms` | 0 | Time that a frame may take in all. 0 means the time between two pictures of the display |
| Voxel Memory | `memory_mb` | 2 GiB | The most video memory for chunks |
| Sky Occlusion Quality | `sky_rays` | 4 | Rays for the shade under overhangs, cast where GI does not already give it |

If a view needs more chunks than the memory holds, all cells become a little larger. Nothing goes missing. A change of **Voxel Memory** makes the worlds again and keeps their edits. If even the coarsest chunks of all worlds together need more than the memory holds, nothing gets finer, also near the camera. The log then has a warning with both numbers. Raise **Voxel Memory** or use fewer worlds.

## Find out what it is doing

Start the editor with the environment variable `PULSAR_VOXEL_STATS=1`. It then writes a line that starts with `VOXEL_STATS` to `engine.log` twice a second. If `waiting` stays above 0 while the camera stands still, new chunks do not keep up. The fields that end in `_mib` say how much memory the ground uses in MiB, now and at the most since the world was made: `gpu_mib` for everything on the graphics card, then its parts, and `edit_cpu_mib` for the edits in main memory. Rust code reads them from `ChunkWorld::memory`.

In the profiler, look for the scopes that begin with `VoxelChunks`.

## Where the code is

The plugin is in `plugins/vendor/voxel`.

| Crate | Folder | Contents |
|---|---|---|
| `helio-voxel-data` | `api/` | The edits and their files, which other plugins may read |
| `helio-voxel-world` | `world/` | The ground itself: grid, generators, edits and questions about them. It uses no graphics card |
| `helio-pass-voxel-planet` | `feature/` | The planner, the making of chunks and their drawing |
| `voxel_component` | `component/` | The components, their methods and the ready-made worlds |
| `voxel_editor` | `editor/` | The tool modes and inspectors |
| `voxel_plugin` | `.` | The registration of the plugin |

The projects `voxel_planet`, `voxel_building`, `voxel_falling`, `voxel_asteroids` and others in `assets/examples` show one thing each. To build and open one, run `just example voxel_planet`.

The design is written down beside the code. Start with [the renderer's README](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel/blob/main/feature/README.md) and [the chunk octree](https://github.com/Far-Beyond-Pulsar/Plugin_Voxel/blob/main/feature/docs/chunk-octree.md).

## Known limits

- The first start after an install, an engine update or a driver update can take up to a couple of minutes, because the shaders of the generator have to be compiled. The ground appears when they are ready. Later starts take some seconds. A planet's sea and lakes wait for the ground in view, so you don't see a ball of water first.
- A player's own dig shows only after the server has answered.
- In a world split into zones, a falling piece can jump back to its start when another server found it earlier.
- The number of a block shape can change when an edit from another server arrives late and introduces a shape first. A script that remembers a block should keep its form and material, and not its number.
- How long the asteroids of a field have been turning is not saved. When all servers stop, the asteroids start from their first position. Pieces that were cut off an asteroid can drift apart between machines.
- After a dig wider than 512 cells, the terrain does not look for loose pieces.
- Fallen pieces do not break or do damage when they land. In a multiplayer game, the server decides what falls, but each machine lets the piece fall by itself, so it can come to rest in different places. A dig into a fallen piece is not shared between players. Asteroids that physics has pushed can differ between machines as well.
- A wall, floor or shaft that is thinner than about a pixel can vanish at a distance. [How it is drawn](#how-it-is-drawn) explains why.
- The terrain refuses an edit that is too far up or down, because it could not number the voxels there. On a flat world the limit is about 5,300 km from the middle with voxels of 1 cm, and about 26,500 km for spheres with larger voxels. Over a planet, a sphere can be placed up to about two radii above the ground.
- A slab or a stair looks like a whole block from a distance, and also inside an asteroid or a fallen piece.
- A wood in the distance shows its grown trees only, so it has slightly more leaves up close, where the young trees are drawn too.
- All dunes of a world move together and lie across one wind direction. Objects and plants that you placed on a dune stay where they are when it moves on, and a hole that was dug stays a hole.
- Smooth worlds have no block shapes, such as slabs and stairs.
- The first time something comes near a very large asteroid, physics has to prepare its surface. For a smooth one that is 256 voxels across, this can take a few tenths of a second. Smaller asteroids take much less, because the cost follows the area of the surface.
- A level has one sun direction, so the sun is overhead at only one place of a planet.
- The Forward pipeline draws voxel terrain through a G-buffer, which costs more than a level without voxels (see [Kinds without a forward version](/docs/engine-dev/rendering/forward-pipeline#kinds-without-a-forward-version)).

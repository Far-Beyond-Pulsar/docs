---
title: "Voxel Worlds"
description: "Add a planet you can dig into, sculpt it, change what grows on it and dig from a Blueprint"
category: "game-dev"
position: 7
icon: "Mountain"
lastUpdated: "2026-12-31"
---

# Voxel worlds

Most ground in games is a surface: you can walk on it, but there is nothing underneath. A **voxel** world is solid. It is made of small blocks, each with a material such as grass or stone, so a player can dig a tunnel through a hill or build a wall on it. The blocks are 10 cm wide unless you choose another size, and the world can be a whole planet.

In this guide you add a planet to a level, dig a hole in it, change what grows there and let a Blueprint dig.

You do not store a voxel world block by block. A world is a **recipe**, which says where the mountains, caves and trees go, together with a list of the edits that you and the players made. That is why a planet the size of the Earth fits into a small level file.

## Before you start

You need a project with the **Voxel Worlds** plugin. It is on unless `Pulsar.toml` turns it off with `"pulsar.voxel" = false` under `[plugins]`.

## 1. Create a world

Use a level that you do not mind changing, because a voxel world brings its own sky, sun and wind and replaces those of the level.

1. Open the tool mode menu, which says **Level Edit**, and choose **Terrain**.
2. Under **Create Voxel Terrain**, click a world. For this guide, take **Flat block world** or **Earth-like planet**.

One click adds the terrain with its sky, sun, haze and ground cover, and moves the camera over the ground. One **Ctrl+Z** takes all of it away again.

The table lists the worlds that you can start from.

| World | What it is |
|---|---|
| Earth-like planet | Woods, meadows, clouds and haze on an Earth-sized planet |
| Moon | Craters and boulders under a black sky |
| Desert planet | Dunes, rocks and shrubs in dusty air |
| Volcanic planet | Dark rock, lava in the gullies, arches and lava tubes |
| Ice planet | Snowfields, crevasses and spires of blue ice |
| Red desert planet | Canyons, rock arches and old craters in thin air |
| Islands | Warm green islands in a sea you can swim in |
| Flat block world | Endless flat grassland, to build on |

The worlds use a pack of ground textures. If your project does not have it, the panel shows **Add Ground Textures**, which downloads 138 MB. Until then the ground has plain colours.

## 2. Dig, build and paint

Open the tool mode menu again and choose **Voxel Sculpt**. Your mouse is now a brush. Click on the ground, or drag over it, to dig. Hold **Shift** to do the opposite and build.

While the pointer is over the terrain, an outline shows where the brush is and how large it is: red where the click digs, blue where it builds or changes the ground.

The panel holds the tools:

| Tool | What it does |
|---|---|
| Dig | Removes blocks |
| Build | Adds blocks of the active material |
| Paint | Changes the material and leaves the shape as it is |
| Flatten | Levels the ground to the height where your stroke started |
| Smooth | Evens out bumps |

Press **Escape** while you drag to take the whole stroke back. **Flatten** and **Smooth** also have a **Strength**, which is how far one touch goes towards the level, and a **Falloff**, which fades the effect towards the edge of the brush.

To edit an exact place, type it under **Position (x, y, z) in metres** and press **Apply at position**. The brush is applied there once, in the chosen **Form**, wherever the camera is.

If the status bar says that the world is still building, wait until it has finished before you sculpt.

The brush is a sphere or a cube with a radius that you set. A cube can sit **Level**, lie **On slope** to match a hillside, or keep to the terrain's **Axes**. **One block** makes it exactly one block, for detailed work. In a world made of blocks, you can also place slabs, stairs, corner stairs, panels and posts.

Try it: dig a tunnel into a hillside, then choose **Planks** in the **Voxel Materials** tab and build a floor in it. When you save the level, the tunnel is saved with it. Each stroke is one step for **Ctrl+Z**.

### Make the edit files smaller

The edits of each terrain are kept in a file beside the level, which only grows: it also keeps what you undid. Press **Compact Edit Files…** in the Terrain panel to drop that. The editor says how much space it frees and asks first, and keeps each file as it was as a `.backup` file beside it. Do not do this if you need older copies of the level, from a backup or version control, or older saved games: they lose any edits they had that were dropped.

## 3. Watch something fall

Blocks that nothing holds up fall. Press **Play in Editor** in a world with trees, choose **Voxel Sculpt** and dig through a trunk. The part above the cut becomes a body with the weight of its materials and drops. The example project `voxel_falling`, which comes with the engine's source code, is made for trying this.

To turn it off, select the terrain and clear **Loose pieces fall** under **Falling**.

## 4. Change the world

Select the terrain, either in the Hierarchy or in the list of the Terrain panel. Its Properties are in groups:

| Group | What you decide there |
|---|---|
| World | The shape (a planet, a plane or an endless plane), its size, the size of a block and whether the surface shows **Blocks** or is smooth |
| Generation | The recipe and its **seed** |
| Features | What grows and lies on the ground: trees, bushes, boulders, arches |
| Environment | How strong gravity is, how far it reaches, and the air |
| Materials | The look of each material |
| Editing | Whether players can dig and build |

The **seed** is the number that all the randomness starts from. The same seed always gives the same world, on every computer, and another seed gives another world of the same kind. Change it and the hills move, while your edits stay where they were.

The recipe itself is a list of **layers** on a second component, **VoxelTerrainLayersComponent**. Each layer adds one thing, such as continents, mountains, craters or rivers, in the order of the list. Turn one off to see what it does. A planet, a moon and a desert differ only in this list and in their features.

A large world can also have **biomes**, such as rainforest, tundra and sand desert, each with its own ground and hills. The preset `biomes` shows 20 of them. You add and change them under **Biomes** in the terrain stack ([voxel terrain](/docs/engine-dev/geometry/voxel-terrain#biomes)).

Your edits belong to the size of the world and of its blocks. If you change either, the edits are set aside. They come back when you set the old size again.

## 5. Paint the ground with a rule graph

A world decides by rules which material lies where, such as grass on flat ground and rock on slopes. A **rule graph** lets you draw those rules as connected boxes, called **nodes**.

1. In the Files drawer, right-click and choose **New > Terrain > Terrain rule graph**.
2. Open the new file. It already holds a small graph: snow high up, grass and dirt on gentle ground and stone elsewhere.
3. Select a node to change its settings, such as the angle in **Slope**. Click **Add node** for more. Drag from one node's pin to another to connect them.
4. Click **Save**.
5. Select the terrain. In **VoxelTerrainLayersComponent**, open **Terrain stack**, then **Materials**, and choose your file under **Rule graph**.

The world is made again with the new materials, and again each time you save the graph. Your edits stay.

The **Ground** node at the end is the result. A **Paint** node takes one ground where its **Condition** holds (**Then**) and another elsewhere (**Otherwise**). **All of** and **Any of** join several conditions. The bar at the bottom of the editor shows how many of the 16 material rules the graph uses, or what is wrong and at which node.

## 6. Dig from a Blueprint

A pickaxe, a bomb or a mining laser needs to dig while the game runs. The terrain component has nodes for this, in the category **Voxel**. The two that you need first are these:

| Node | What it does |
|---|---|
| **fill_sphere** | Fills a ball of the given radius with a material. Material `0` is air, so it digs a hole |
| **get_block** | Gives the number of the material at a place, or `0` for air |

Suppose a bomb should leave a crater 3 m wide. In its graph, when it goes off, call **fill_sphere** on the terrain. Give it the position of the bomb for x, y and z, a **radius** of `1.5` and the **material** `0`. Positions are in metres in the level, so you can use the bomb's own position as it is.

The built-in materials have fixed numbers. Grass is 1, dirt is 2, stone is 3 and wood is 10. With **get_block** a pickaxe can find out what it is about to break, and work more slowly on stone than on dirt.

To give the player something for what they dug, use the event for a broken block of the terrain. The event tells you where the block was and what it was made of.

## Multiplayer

The server digs, and every player sees it, also those who join later. On a player's own machine the nodes above return an error. Let the player's character send an event to the server and dig there. Check on the server that the place is close to the player and the hole is not too large, because what a player's machine sends cannot be trusted.

## Known limits

- A rule graph cannot blend two materials into each other, and it may not make more than 16 rules.
- The steps of this guide come from the plugin's source and its notes. They were not followed in a running editor for this page, which is why it has no pictures.
- NPCs can walk on a planet, but only around its top.
- Slabs, stairs, panels and posts exist only in worlds with a block surface.
- A player's own dig shows after the server has answered, so with a slow connection it comes a little late.

## Next

- [Fluids](./fluids) stand and flow on voxel ground. Dig a canal beside a pond and the water runs into it.
- [Voxel terrain](/docs/engine-dev/geometry/voxel-terrain) explains how the engine makes and draws such a world.

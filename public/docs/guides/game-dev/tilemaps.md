---
title: "Tilemaps"
description: "Paint the ground of a 2D level from tiles and make it solid, so that a box lands on it."
category: "game-dev"
lastUpdated: "2027-01-01"
---

This guide paints a floor in a 2D level and drops a box on it. You paint it with a **tilemap**, which is a grid of small pictures called **tiles**. You need a 2D level (a `.level2d` file) and a picture that holds your tiles side by side, all the same size.

A 3D level (a `.level` file) does not draw tilemaps or 2D sprites, although you can paint a tilemap there. The **Tile Paint** panel warns you when the open level draws no tiles. To make a 2D level, create a **Pulsar 2D Level** in the Files drawer and paint in that.

## Make a tile set

A **tile set** tells the engine how to cut your picture into tiles and which of them are solid.

1. Put the picture in your project.
2. In the Files drawer, right-click and create a **Tile Set** from the **2D** group. Open it.
3. Type the path of the picture, from the project folder, in **Image**.
4. Set **Tile width** and **Tile height** to the size of one tile in pixels. If your picture has a border around it, set **Margin**. If it has gaps between the tiles, set **Spacing**.
5. Click each tile that the player must not pass through. Solid tiles turn red.

The editor saves each change at once. To take a change back, press **Undo** in the panel.

## Paint the floor

1. Add a **Tilemap** from the menu that creates objects.
2. In the properties of the tilemap, choose your tile set.
3. With the tilemap selected, click **Paint Tiles** in the level toolbar. A panel with your tiles opens. To stop painting, choose **Level Edit** in the tool mode menu.
4. Click a tile in the panel, then drag across the level to paint a floor.

Painting has these tools, and each has a key:

| Tool | Key | What it does |
|---|---|---|
| **Brush** | `B` | Paints the chosen tile as you drag |
| **Erase** | `E` | Empties cells as you drag |
| **Rectangle** | `R` | Fills the rectangle that you drag |
| **Fill** | `G` | Fills an area of equal cells |
| **Pick** | `I` | Takes the tile under the pointer |

Press `X` or `Y` to flip the tile that you paint. Each stroke is one undo step, and `Escape` cancels a stroke before you release the mouse button.

A tilemap sorts among sprites by **Sorting Layer** and **Order In Layer**. To put a background behind the floor, add a second tilemap with a lower sorting layer. A sorting layer is a number, and a higher one draws in front. To give the numbers names, open **Project Settings** and edit **Sorting Layers**, for example `Background=-100, Default=0, Foreground=100`, which is the default. A cell is one world unit wide and high unless you change **Cell Size**.

## Make the floor solid

1. With the tilemap selected, add a **Collider2DComponent**.
2. Set its **Shape** to **Cells**.

The viewport outlines the solid areas. The collider needs no body, so the floor never moves.

To test it, add a sprite above the floor and give it a **RigidBody2DComponent** and a **Collider2DComponent**. Press **Play in Editor**. The sprite falls and rests on the floor.

## Change tiles while the game runs

A Blueprint or script can call `set_tile` on the tilemap with a cell and a tile number, and `tile_at` reads a cell. A negative tile number empties the cell. A tile that you remove stops blocking, so you can make ground that breaks.

## Known limits

- The guide was written from the code. Nobody had run these steps in the editor when it was written.
- Animated tiles and tiles that choose their picture from their neighbours are not built.
- A tile is either fully solid or not solid. Slopes and one-way platforms are not built.
- A tilemap uses one tile set.

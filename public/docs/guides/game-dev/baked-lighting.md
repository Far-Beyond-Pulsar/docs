---
title: "Bake lighting"
description: "Compute a level's bounced light and reflections once, so that the game shows them at almost no cost"
category: "game-dev"
position: 5
icon: "Lightbulb"
lastUpdated: "2027-01-02"
---

# Bake lighting

Light does not stop at the first surface that it meets. Sunlight that falls on a red carpet makes the wall beside it slightly red, and a room with one window is not black in its corners. This is **bounced light**. To compute it exactly takes far longer than one frame. If a room and its lights never move, the engine can compute it once in the editor and store the result with the level. This is called **baking**. This guide bakes the light of one room and adds a reflection.

You need a graphics card that can trace rays, such as an NVIDIA RTX or a recent AMD card. The players of your game do not.

## Decide what is baked

The light of an object that moves cannot be stored, because it changes. The setting **Movability** says which objects move. It is on every light and on every mesh:

- **Static** and **Stationary** objects never move. They are baked.
- **Movable** and **Dynamic** objects can move. They are left out of the bake, and the engine lights them while the game runs.

New objects are Static. Set the doors, crates and characters of your room to **Movable** before you bake. Otherwise their shadows stay in the baked light after they move away.

## Bake the room

1. Build a closed room from a few boxes, with an opening for a window. Give one wall a strong colour, so that you can see its light on the others.
2. Add a light that shines in, as [Lighting and sky](./lighting-and-sky) describes.
3. Open the tool mode menu, which says **Level Edit**, and choose **Lighting**. A panel opens on the right.
4. Click **Bake lighting**.

The panel shows how far the bake is. You can go on working, but the viewport is slower meanwhile. To stop, click **Cancel**. The level then keeps the light that it had before.

When the bake is finished, the corners of the room become lighter, and the coloured wall tints the floor beside it. The level now has an object with the name "Baked lighting", which holds the result.

5. Save the level. The baked light has a file of its own in the folder `lighting` of your project. The level remembers which file it is only if you save it.

The game shows the baked light when you press Play and when you package it. You do not have to do anything for that.

## Choose a quality

The buttons under **Quality** decide how exact the light is and how long a bake takes. Each step takes several times as long as the one before it.

| Quality | Use it |
|---|---|
| **Preview** | While you place lights and walls, to see where the light goes |
| **Medium** | While you work on the look of the level |
| **High** | For the finished game |

If shadows in the baked light are too soft, click **More settings**. The object is selected, and Properties shows its **Detail**. A value of 2 makes the light twice as fine, and takes four times the memory and time.

## Bake again after a change

Baked light does not follow later changes. If you move a wall, or make a light brighter, the panel says "The level changed since it was baked". Click **Bake again** when you are ready. You do not have to bake after every change: the old light stays until then.

## Add reflections

A shiny surface shows its surroundings. A **reflection capture** is a point from which the bake takes a picture of the level in all directions, for the shiny surfaces around it.

1. In the middle of the room, at the height of your eyes, create an object with a **Reflection Capture** component.
2. Set **Shape** to **Box** and make **Extents** as large as half the room in each direction. The reflections then line up with the walls. For a place without walls, use **Sphere** and set **Influence Radius**.
3. Bake again.

Use one capture for each room. At most 64 are shown at a time.

## If something looks wrong

The following table lists what you may see, and what to do.

| What you see | What to do |
|---|---|
| A dark spot where a door or crate stood | Set the object's **Movability** to **Movable**, then bake again |
| Light under a wall, or a dark line along it | Make the wall at least 20 cm thick, and let walls and floor overlap a little |
| Coarse shadows, and the panel says that the level is too large for the chosen detail | The whole level shares one texture. Set distant meshes that need no baked light to **Movable**, or lower **Detail** |
| "This graphics card does not trace rays" | Bake on a computer with a newer graphics card. The level looks the same on yours afterwards |
| The panel says that the file is missing | Bake again, and keep the folder `lighting` in version control with the level |

Large meshes that use virtual geometry, foliage and instanced meshes get no baked light. They still cast shadows into it.

If you copy a level, the copy uses the same file. Before you bake the copy, clear **Light Asset** on its "Baked lighting" object. It then gets a file of its own.

To learn how baking works inside, read [Baked lighting](/docs/engine-dev/rendering/baked-lighting) in the engine documentation.

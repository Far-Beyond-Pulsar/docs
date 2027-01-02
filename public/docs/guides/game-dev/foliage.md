---
title: "Foliage"
description: "Grow grass across a level with a foliage volume"
category: "game-dev"
position: 6
icon: "Leaf"
lastUpdated: "2026-12-31"
---

# Foliage

A meadow has thousands of blades of grass. You cannot place each one as an object, and the engine could not draw them that way either. **Foliage** solves this. You describe one kind of plant, say how densely it grows, and the engine covers the ground with it. This guide grows grass across a level.

A **FoliageVolume** component holds up to 8 **plant types**, each describing one sort of plant. **Procedural** types, such as grass blades, need no asset files. The engine generates them around the camera.

## The Foliage tool mode

A **tool mode** changes what your mouse does in the viewport. Open the tool mode menu and choose **Foliage**.

![Choosing the Foliage mode](/docs/assets/foliage/01-tool-mode.webp)

The panel on the left has the brushes **Paint**, **Scatter**, **Replace type** and **Erase**, their radius and density, and **Convert trees to foliage volumes**. In a level with no plants, the panel says that there is nothing to paint yet.

![The Foliage mode](/docs/assets/foliage/02-foliage-mode.webp)

These brushes place **stored** plants, such as trees, one by one. The panel can also place them along a spline (see [Paths and splines](./splines#plant-trees-and-rocks-along-it)). To paint in a new level, save the level once, click **New foliage volume** and then **Add mesh…**, and choose a `.mesh` file. Painting itself is not covered here. Procedural grass needs no painting, so switch back to **Level Edit** for the next steps.

## Grow grass

To grow grass, you need an object that holds the FoliageVolume component.

1. Choose **Create > Empty**.
2. In Properties, click **+** next to **Components**, click in the search box, type `foliage` and choose **FoliageVolume**.

![Adding the component](/docs/assets/foliage/03-add-component.webp)

3. **Enabled** starts as false, and a volume that is not enabled draws nothing. Turn it on.

![The new foliage volume, not yet enabled](/docs/assets/foliage/04-foliage-volume.webp)

4. Click **+** next to **Plants (0/8)**. A type called **Blades 1** is added and grass appears.

![Grass across the level](/docs/assets/foliage/05-grass.webp)

## Change the look

To make the grass taller and wider, set **Height Max** to `0.9` and **Width Max** to `0.08` under **Blades 1**.

![Taller, wider grass](/docs/assets/foliage/06-taller.webp)

A **Min** and a **Max** belong together. Each blade gets a height somewhere between the two, so the grass looks natural. If both have the same value, it looks like a mown lawn.

The table lists the main settings of a plant type.

| Setting | Meaning |
|---|---|
| Kind | The plant kind; `blades` here |
| Density | How many plants are requested |
| Seed | Changes the random layout |
| Height Min / Max | Range of blade heights |
| Width Min / Max | Range of blade widths |
| Slope Min Degrees | Limits plants by ground slope |

## Trees and rocks are solid

Trees and rocks that you paint are in the way: players and cars run into trunks, shots end on them, and NPCs walk round them. You do not add colliders. Leaves, grass and thin twigs let everything through.

Two settings of the FoliageVolume change this:

| Setting | What it does |
|---|---|
| **solid** | Turn it off and nothing of the volume is in the way |
| **solid_kinds** | Add an entry with a mesh to choose for that kind of plant alone |

A game cannot cut a painted tree down yet. For a tree that falls, place an object with a mesh and a collider instead.

## Let the wind move it

Choose **Create > Wind** to add wind to the level. Its gusts travel: you can watch one bend the grass as it crosses a field. The same wind also moves the clouds, the cables, the waves of water volumes, drifting ray fog and [smoke](./fluids) that is outside, so everything in the level leans the same way.

**Gust Frequency** sets how often a gust passes one place. A larger **Turbulence Scale** makes the gusts smaller.

If the sky has [simulated weather](./lighting-and-sky), the wind follows it: when a storm comes, the grass bends more and the wind turns. To keep the direction and the speed that you set, turn off **Follows Weather** in the wind's settings.

## Settings of one volume

Three settings belong to the whole volume. They are in Properties, on the FoliageVolume component.

- **Wind Strength** is how much the volume's plants move in the wind. Set it to 0 and they stand still. Trees and other painted plants only move if **stored sway** is above 0 in the project's foliage settings.
- **Casts Shadows** turns off the shadows of painted plants. Traced reflections stop showing them too.
- **Bounds Half Extent** keeps the volume's plants in a square around the object. It is half the side of the square in metres, and 0 means no bounds. The brush puts no plant outside it.

## Let feet and wheels press it down

Characters and wheels press grass down where they go. You do not add anything to them. The grass springs up a little behind them and then stays down as a **trail**, which is the line of trodden grass that somebody leaves, and slowly stands again.

Each plant type has two settings for this:

| Setting | What it does |
|---|---|
| **receives_interaction** | Whether the plant lies over at all |
| **interaction_stiffness** | How little it is pressed, and how soon it stands again. At 1 it lies flat and takes five minutes. At 6 it does a sixth of both |

Trails are kept within 250 m of the camera when they are made. They are not saved with the game, and stored plants such as bushes are not pressed.

The ground itself can keep tracks as well: see [Loose ground](/docs/engine-dev/gameplay/loose-ground).

## Known limits

- A volume holds at most 8 plant types.
- In the check for this page, raising **Density** from 256 to 2000 made no visible difference.

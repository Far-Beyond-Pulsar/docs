---
title: "Foliage"
description: "Grow grass across a level with a foliage volume"
category: "game-dev"
position: 6
icon: "Leaf"
---

# Foliage

**Foliage** is the plants that cover the ground, such as grass. A level can need very many of them, and making each one a separate object is not practical. Foliage covers the ground with many plants without that step. This guide grows grass across a level.

A **FoliageVolume** component holds up to 8 **plant types**, each describing one sort of plant. **Procedural** types, such as grass blades, need no asset files. The engine generates them around the camera.

## The Foliage tool mode

A **tool mode** changes what your mouse does in the viewport. Open the tool mode menu and choose **Foliage**.

![Choosing the Foliage mode](/docs/assets/foliage/01-tool-mode.png)

The panel on the left has the brushes **Paint**, **Scatter**, **Replace type** and **Erase**, their radius and density, and **Convert trees to foliage volumes**. In a level with no plants, the panel says that there is nothing to paint yet.

![The Foliage mode](/docs/assets/foliage/02-foliage-mode.png)

Painting needs stored plants and is not covered here. The rest of this page grows procedural grass, which needs no painting. Switch back to **Level Edit**.

## Grow grass

To grow grass, you need an object that holds the FoliageVolume component.

1. Choose **Create > Empty**.
2. In Properties, click **+** next to **Components**, click in the search box, type `foliage` and choose **FoliageVolume**.

![Adding the component](/docs/assets/foliage/03-add-component.png)

3. **Enabled** starts as false, and a volume that is not enabled draws nothing. Turn it on.

![The new foliage volume, not yet enabled](/docs/assets/foliage/04-foliage-volume.png)

4. Click **+** next to **Plants (0/8)**. A type called **Blades 1** is added and grass appears.

![Grass across the level](/docs/assets/foliage/05-grass.png)

## Change the look

To make the grass taller and wider, set **Height Max** to `0.9` and **Width Max** to `0.08` under **Blades 1**.

![Taller, wider grass](/docs/assets/foliage/06-taller.png)

The table lists the main settings of a plant type.

| Setting | Meaning |
|---|---|
| Kind | The plant kind; `blades` here |
| Density | How many plants are requested |
| Seed | Changes the random layout |
| Height Min / Max | Range of blade heights |
| Width Min / Max | Range of blade widths |
| Slope Min Degrees | Limits plants by ground slope |

## Known limits

- A volume holds at most 8 plant types.
- In the check for this page, raising **Density** from 256 to 2000 made no visible difference.
- **Create > Wind** adds wind to the level. The same wind also moves the clouds, the cables, the waves of water volumes, drifting ray fog and [smoke](./fluids) that is outside. Its gusts travel: you can watch one bend the grass as it crosses a field. **Gust Frequency** sets how often a gust passes one place, and a larger **Turbulence Scale** makes the gusts smaller.

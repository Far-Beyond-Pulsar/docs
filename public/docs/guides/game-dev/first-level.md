---
title: "Your First Level"
description: "Build a floor, a light and a box, then save"
category: "game-dev"
position: 2
icon: "Rocket"
---

# Your first level

A **level** is one scene of your game with the objects in it. In this guide you build a small one, with a floor, a sun and a box, and save it. You need a project opened from the blank template.

> **Back up your level first.** In the version used for this guide, **New Scene** followed by **Save** replaced the project's existing `scene/default.level` without asking. Copy that file somewhere safe before you start, or try this in a new project.

## 1. Start a new scene

Open **Project** in the level toolbar and choose **New Scene**.

![The Project menu](/docs/assets/first-level/01-new-scene-menu.png)

The new scene is not empty. It opens with a starter cathedral, which may look strongly pink.

![The starter scene](/docs/assets/first-level/02-starter-level.png)

## 2. Clear it

You build from an empty level, so remove the starter objects. The **Hierarchy** is the list of every object in the level. In it, click the trash button on each top-level row until the list is empty. Deleting a group also deletes what is inside it.

![An empty level](/docs/assets/first-level/03-empty-level.png)

## 3. Add a floor

Choose **Create > Plane**. A plane is a flat rectangle.

![The Create menu](/docs/assets/first-level/04-create-menu.png)

The built-in shapes are very large (100 times what you might expect), so you have to scale them down. With the plane selected, set **Scale** in Properties to X `0.2`, Y `1`, Z `0.2`. This gives a 20 m floor.

![The scaled floor](/docs/assets/first-level/05-plane-added.png)

The floor is not visible because the level has no light.

## 4. Add a sun

A **directional light** shines in one direction over the whole level, as the sun does. Choose **Create > Directional Light**. Its default intensity is so high that the view turns white.

![The default light is far too bright](/docs/assets/first-level/06-light-default.png)

In Properties, set **Rotation** to X `-45`, Y `30`, Z `0`, which turns the light to shine at an angle. Then find **Intensity** (type `intensity` in the properties search box) and set it to `3`.

![The light after setting rotation and intensity](/docs/assets/first-level/07-light-set.png)

## 5. Add a box

Choose **Create > Cube**. Set **Scale** to `0.01` on all three axes and **Position** Y to `0.5`, so that the cube sits on the floor. If the view goes dark right after you add the cube, the unscaled cube is surrounding the camera. Set the scale and the view comes back.

![The box casting a shadow on the floor](/docs/assets/first-level/08-cube-placed.png)

## 6. Save

Click **Save** at the top right of the level toolbar. The editor writes the level to `scene/default.level`.

## About Play

The toolbar has a **Play in Editor** button, which runs your game inside the editor. It is not covered here. In the check for this guide, clicking it did not start a play session, so those steps have not been verified.

## Next

Continue with one of these:

- [Import a model](./importing-models) and put it in this level.
- [Light it with a sky](./lighting-and-sky).
- [Add grass](./foliage).

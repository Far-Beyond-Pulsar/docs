---
title: "Your First Level"
description: "Build a floor, a sun and a box, save the level and play it"
category: "game-dev"
position: 2
icon: "Rocket"
lastUpdated: "2026-12-29"
---

# Your first level

A **level** is one scene of your game with the objects in it. In this guide you build a small one: a floor, a sun that lights it and a box that casts a shadow. Every larger level is made with the same few steps, which are to create an object, set its size and place, and look at the result.

You need a project opened from the blank template. If you have not used the editor before, look at the [editor tour](./editor-tour) first, because this guide uses its names for the panels.

## Before you start: metres and axes

Three numbers say where an object is. They are its distances from the centre of the level, in metres, along three directions called **axes**:

| Axis | Direction |
|---|---|
| X | To the side |
| Y | Up |
| Z | Forward and back |

An object at `0, 2, 0` is therefore 2 m above the centre of the level. **Position**, **Rotation** and **Scale** each have a value for X, Y and Z, and you find all of them in the **Properties** panel of the selected object.

## 1. Start a new scene

Open **Project** in the level toolbar and choose **New Scene**.

![The Project menu](/docs/assets/first-level/01-new-scene-menu.webp)

The new scene is not empty. It opens with a starter cathedral, which may look strongly pink.

![The starter scene](/docs/assets/first-level/02-starter-level.webp)

## 2. Clear it

You build from an empty level, so remove the starter objects. The **Hierarchy** is the list of every object in the level. In it, click the trash button on each top-level row until the list is empty. Deleting a group also deletes what is inside it.

![An empty level](/docs/assets/first-level/03-empty-level.webp)

## 3. Add a floor

Choose **Create > Plane**. A plane is a flat rectangle.

![The Create menu](/docs/assets/first-level/04-create-menu.webp)

The floor should be 20 m wide. You set the size of an object with its **scale**, which multiplies the size of its shape. The built-in shapes are 200 m across at scale 1, so the scale is the size you want divided by 200:

| Size you want | Scale |
|---|---|
| 1 m | `0.005` |
| 2 m | `0.01` |
| 20 m | `0.1` |

With the plane selected, set **Scale** in Properties to X `0.1` and Z `0.1`. Leave Y as it is, because a plane has no thickness.

![The scaled floor](/docs/assets/first-level/05-plane-added.webp)

The floor is not visible because the level has no light. That is what the next step adds. The pictures of this guide were made with a plane of scale `0.2`, so the floor in them is twice as wide as yours.

## 4. Add a sun

A **directional light** shines in one direction over the whole level, as the sun does. Choose **Create > Directional Light**. Its default intensity is so high that the view turns white.

![The default light is far too bright](/docs/assets/first-level/06-light-default.webp)

In Properties, set **Rotation** to X `-45`, Y `30`, Z `0`. The X value tips the light down, so that it shines onto the floor at an angle, and the Y value turns it to the side. Then find **Intensity** (type `intensity` in the properties search box) and set it to `3`.

![The light after setting rotation and intensity](/docs/assets/first-level/07-light-set.webp)

The position of a directional light makes no difference, because it shines the same way everywhere. Only its rotation counts.

## 5. Add a box

Choose **Create > Cube**. Set **Scale** to `0.005` on all three axes, which makes it 1 m wide.

The position of an object is the position of its centre. A 1 m cube at height 0 is therefore half below the floor. Set **Position** Y to `0.5`, half the height of the cube, so that it stands on the floor.

![The box casting a shadow on the floor](/docs/assets/first-level/08-cube-placed.webp)

The box in the picture has a scale of `0.01`. It is 2 m wide and stands half in the floor, which is what happens when the height does not match the size.

In version 0.3.3 and older, the editor creates a shape at scale 1. If the view goes dark right after you add the cube, the cube is so large that it surrounds the camera. Set the scale and the view comes back.

## 6. Save

Click **Save** at the top right of the level toolbar. A level that already has a file is written to that file. A level that you made with **New Scene** has no file yet, so the editor opens **Save Scene As** in the `scene` folder of your project. Choose a name and save it there.

## 7. Play

Press **Play in Editor** in the toolbar. A **Game** tab opens and runs the level as a game. Click the view to give it your keyboard and mouse, press **Esc** to get them back, and use the stop button to end the game.

Play in Editor reads stored foliage and navigation meshes from their saved files. If you have edited either one, save the level first. The editor warns you when the game will not have your edits.

Nothing moves yet. The box is a shape without behaviour, so it does not even fall. To make it fall, follow [Physics and collisions](./physics-and-collisions), which starts from a box like this one.

## Try it yourself

These small changes show how the values work together:

- Set the light's **Rotation** X to `-15`. The sun is now low, and the shadow of the box becomes long.
- Add a second cube with **Position** Y `1.5`. It stands exactly on top of the first one.
- Set the second cube's **Rotation** Y to `45` and watch its shadow turn with it.

## Known limits

- The step **Play** was checked in other guides of this section and not with this level.

## Next

Continue with one of these:

- [Import a model](./importing-models) and put it in this level.
- [Light it with a sky](./lighting-and-sky).
- [Add grass](./foliage).

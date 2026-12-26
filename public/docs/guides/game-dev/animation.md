---
title: "Animation"
description: "Import a rigged character, blend two clips and play them in a level"
category: "game-dev"
position: 20
icon: "PersonStanding"
---

# Animation

An animated character is a few assets working together: a **skeletal mesh** and its **skeleton**, one **sequence** per clip, optionally a **blend space** that mixes clips by a number, and an **animation graph** that decides what the character does. This guide takes a small rigged robot with an Idle and a Walk clip from a `.glb` file to a level.

## 1. Import the model

Copy the `.glb` into your project's `assets` folder. When the editor offers to import it, click **Import...**.

![The import window](/docs/assets/animation/01-import-dialog.png)

Keep **Import animations** on, then click **Import 1 file**. A message says what was made.

![Import finished](/docs/assets/animation/02-imported.png)

For this robot the import made a `.skmesh`, a `.skeleton`, `robot_Idle.animseq` and `robot_Walk.animseq`.

![The imported files](/docs/assets/animation/03-imported-files.png)

## 2. Look at a clip and add a notify

Open `robot_Walk.animseq`. You get the bones, a viewport, a timeline and the clip's properties.

![The sequence editor](/docs/assets/animation/04-sequence-editor.png)

A **notify** is an event at a point in the clip, such as a footstep. Move the playhead, then click **+** on the **Notifies** lane. Set its **Name**, **Time** and **Payload**, and save.

![A notify at 0.4 seconds](/docs/assets/animation/05-notify.png)

A notify fires as a Blueprint event on every character that plays the asset.

## 3. Make a blend space

In the Files drawer, right-click and choose **New > Animation > Blend Space**.

![The New Animation menu](/docs/assets/animation/06-new-animation-menu.png)

The new asset reports problems until it has a skeleton and samples.

![An empty blend space](/docs/assets/animation/07-new-blend-space.png)

Set **Skeleton** to `robot`. Then right-click the map and choose **Add Idle here** at the left end, and **Add Walk here** at the right end.

![Adding a sample](/docs/assets/animation/08-add-sample-menu.png)

Move the preview point. Halfway between the two, the pose is 50% Idle and 50% Walk.

![The blend preview](/docs/assets/animation/09-blend-space-preview.png)

Save.

## 4. Make an animation graph

Create **New > Animation > Animation Graph** and set its skeleton. A new graph has only **Output Pose**.

![A new animation graph](/docs/assets/animation/10-new-anim-graph.png)

Press **Tab** or click **+ Node** to add nodes.

![The node list](/docs/assets/animation/11-node-palette.png)

Then:

1. Add a parameter with **+** next to **Parameters**. It starts out named `Param1`.
2. Add a **Blend Space Player** and choose your blend space.
3. Connect the parameter to the player's **X**, and the player's **Pose** to **Output Pose**.

![The finished graph](/docs/assets/animation/12-anim-graph.png)

Drag the slider under **Live preview** to see the character go from standing to walking. The slider changes the preview only. In the game, scripts set the parameter. Save.

## 5. Put the character in a level

Add an empty object, then **Add component** and search for "skeletal".

![Adding the skeletal mesh component](/docs/assets/animation/13-add-skeletal-mesh.png)

Choose the robot's mesh on **SkeletalMeshComponent**.

![Choosing the mesh](/docs/assets/animation/14-pick-mesh.png)

![The robot in the level](/docs/assets/animation/15-robot-in-level.png)

Add **AnimationComponent** to the same object and set:

| Setting | Value | Note |
|---|---|---|
| Animation Graph | your graph | |
| Playing | on | Off by default |
| Playback Rate | 1.000 | Starts at 0, which does not advance |

![The animation component](/docs/assets/animation/16-animation-component.png)

Set both **Playing** and **Playback Rate**, or nothing moves.

## 6. Play

Press Play. The character is in the **Game** tab, using the graph.

![Playing](/docs/assets/animation/17-playing.png)

The parameter's **Default** is 0 here, which is the Idle end of the blend space. To make the character walk, set the parameter from a script, or change its default.

## Known limits

- This guide does not cover changing the parameter from a Blueprint during play.
- Montages, IK rigs, retargeting and pose search appear in the New menu but are not covered here.
- In the Files drawer the **New** submenu can draw partly under the menu it opened from.
- In the node list, some long descriptions overlap the line below.

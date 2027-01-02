---
title: "Animation"
description: "Import a rigged character, blend two clips and play them in a level"
category: "game-dev"
position: 20
icon: "PersonStanding"
---

# Animation

An animated character is a few assets working together: a **skeletal mesh** and its **skeleton**, one **sequence** per clip, optionally a **blend space** that mixes clips by a number, and an **animation graph** that decides what the character does. This guide takes a small rigged robot with an Idle and a Walk clip from a `.glb` file to a level.

It helps to know what each of those words means before you start. A **skeletal mesh** is the visible surface of the character. Each point on that surface is tied to one or more **bones**, so when a bone turns, the surface around it follows. The **skeleton** is the list of those bones and how they connect: the hips carry the spine, the spine carries the arms, and so on. A **sequence**, also called a clip, records how the bones move over time.

You work through the assets in the order they depend on each other. The import makes the mesh, skeleton and clips. A blend space is built from the clips, a graph uses the blend space, and an object in the level uses the graph. Every one of them has to belong to the same skeleton.

## 1. Import the model

A `.glb` file holds the mesh, the skeleton and the clips together. Importing splits it into separate engine assets, so that each can be opened, changed and reused on its own. For example, a second character with the same skeleton can play the same Walk clip.

Copy the `.glb` into your project's `assets` folder. When the editor offers to import it, click **Import...**.

![The import window](/docs/assets/animation/01-import-dialog.webp)

Keep **Import animations** on, then click **Import 1 file**. A message says what was made.

![Import finished](/docs/assets/animation/02-imported.webp)

Leave **Import animations** off only when you want the model without its clips. For this robot the import made a `.skmesh`, a `.skeleton`, `robot_Idle.animseq` and `robot_Walk.animseq`.

![The imported files](/docs/assets/animation/03-imported-files.webp)

## 2. Look at a clip and add a notify

Open `robot_Walk.animseq`. The **Bones** list on the left shows the skeleton, the viewport in the middle plays the clip, and the panel on the right holds its properties: length, frame rate and skeleton. The timeline at the bottom has one row for each bone that moves. Each diamond on a row is a **key**, a stored position of that bone at that moment, and the engine fills in the movement between keys.

Press the play button on the timeline, or drag along it, to check that the clip looks right before you build anything on top of it.

![The sequence editor](/docs/assets/animation/04-sequence-editor.webp)

A **notify** is an event at a point in the clip, such as a footstep. It lets the game react at exactly the right moment of the movement, for instance by playing a sound when a foot touches the ground. Without it you would have to time the sound by hand, and it would drift as soon as the animation played faster or slower. Move the playhead, then click **+** on the **Notifies** lane. Set its **Name**, **Time** and **Payload**, and save.

![A notify at 0.4 seconds](/docs/assets/animation/05-notify.webp)

A notify fires as a Blueprint event on every character that plays the asset. You add it once to the clip, not once for each character. **Payload** is extra data that travels with the event, such as which foot it was.

The **Notify states** lane below is for things that last for a while instead of happening at one instant. A state reports when it begins and when it ends.

## 3. Make a blend space

Switching straight from the Idle clip to the Walk clip would make the character jump from one pose to the other. A **blend space** avoids that. You place clips along a line, each at a number, and for any number in between, the engine mixes the neighbouring clips. In a game that number is usually the character's speed: 0 is standing and the far end is walking.

In the Files drawer, right-click and choose **New > Animation > Blend Space**.

![The New Animation menu](/docs/assets/animation/06-new-animation-menu.webp)

The new asset reports problems until it has a skeleton and samples.

![An empty blend space](/docs/assets/animation/07-new-blend-space.webp)

The blend space needs to know which skeleton it is for, because it only accepts clips made for that skeleton. Set **Skeleton** to `robot`. Then right-click the map and choose **Add Idle here** at the left end, and **Add Walk here** at the right end.

![Adding a sample](/docs/assets/animation/08-add-sample-menu.webp)

The horizontal line in the map is the axis, named **Speed** here and running from 0 to 1. The list on the left shows each sample and where it sits. Move the preview point along the line and watch the viewport. The percentages beside the two clips show how much each one counts. Halfway between the two, the pose is 50% Idle and 50% Walk.

A blend space with one axis is enough here. The **2D** button adds a second axis, for mixes that depend on two numbers, such as speed and direction.

![The blend preview](/docs/assets/animation/09-blend-space-preview.webp)

Save.

## 4. Make an animation graph

The blend space says how to mix clips. The **animation graph** says what the character actually does: which clips or blend spaces play, and which numbers from the game steer them. It is a set of connected nodes. Poses flow along the wires from left to right, and whatever reaches **Output Pose** is what you see on the character.

Create **New > Animation > Animation Graph** and set its skeleton. A new graph has only **Output Pose**.

![A new animation graph](/docs/assets/animation/10-new-anim-graph.webp)

Press **Tab** or click **+ Node** to add nodes.

![The node list](/docs/assets/animation/11-node-palette.webp)

A **parameter** is a named value that the graph reads and the game changes while it runs. It is the handle the rest of your game uses: a script does not need to know which clips exist, it only sets a number.

Then:

1. Add a parameter with **+** next to **Parameters**. It starts out named `Param1`.
2. Add a **Blend Space Player** and choose your blend space.
3. Connect the parameter to the player's **X**, and the player's **Pose** to **Output Pose**.

![The finished graph](/docs/assets/animation/12-anim-graph.webp)

Drag the slider under **Live preview** to see the character go from standing to walking. The slider changes the preview only. In the game, scripts set the parameter. Save.

The **Blend Space Player** also has its own settings on the right. **Play rate** speeds up or slows down only this node.

## 5. Put the character in a level

An object in the level becomes an animated character through two components. **SkeletalMeshComponent** says what it looks like, and **AnimationComponent** says how it moves. With only the first, you see the robot standing in the shape it was modelled in.

Add an empty object, then **Add component** and search for "skeletal".

![Adding the skeletal mesh component](/docs/assets/animation/13-add-skeletal-mesh.webp)

Choose the robot's mesh on **SkeletalMeshComponent**.

![Choosing the mesh](/docs/assets/animation/14-pick-mesh.webp)

![The robot in the level](/docs/assets/animation/15-robot-in-level.webp)

Add **AnimationComponent** to the same object and set:

| Setting | Value | Note |
|---|---|---|
| Animation Graph | your graph | |
| Playing | on | Off by default |
| Playback Rate | 1.000 | Starts at 0, which does not advance |

![The animation component](/docs/assets/animation/16-animation-component.webp)

Set both **Playing** and **Playback Rate**, or nothing moves. **Playing** pauses or resumes the whole animation. **Playback Rate** scales its speed: 2 is twice as fast, 0.5 is half, and a negative number plays backwards.

**Root Motion Mode** decides whether the movement stored in a clip moves the object itself. Leave it on **IgnoreRootMotion**. The character then animates on the spot, and your game code decides where it goes.

For attacks and dodges you can let a Montage move the character: choose **RootMotionFromMontagesOnly**. When the object has a **CharacterControllerComponent**, the controller walks that movement, so a wall stops the character and it falls past a ledge. An object without a controller goes through walls.

## 6. Play

Press Play. The character is in the **Game** tab, using the graph.

![Playing](/docs/assets/animation/17-playing.webp)

The parameter's **Default** is 0 here, which is the Idle end of the blend space, so the robot stands and idles. To make the character walk, set the parameter from a script, or change its default. A script does this with `anim_set_float` on the **AnimationComponent**, giving the parameter's name and the new value. A rename of `Param1` to something like `Speed` makes that script easier to read.

A number parameter can also fill itself. In the graph editor, **Filled by** can take the value from how fast the object moves or which way it moves, so no script is needed. Speed is measured in centimetres per second, so the blend space axis must then use that scale too: put Walk at the character's walking speed rather than at 1.

## Put something in a character's hand

A sword, a torch or a hat has to move with the character that carries it. A **socket** is a named point on a skeleton, fixed to one bone, for exactly that. An object attached to a socket takes the socket's position and rotation in every frame of play.

To add a socket, open the `.skeleton`, add a socket to the bone that carries the object (the right hand, for a sword), give it a name such as `RightHand` and save. You can also attach to a bone directly, by its name.

For an object that the character holds from the start, select the object (not the character) and **Add component**, then **SocketAttachmentComponent**:

| Setting | Value |
|---|---|
| Target | the name of the character object |
| Socket | the socket or bone, such as `RightHand` |
| Offset Position | where the object sits as seen from the socket |
| Offset Rotation | how it is turned from the socket, in degrees |

To pick something up or drop it while the game runs, call `anim_attach_to_socket` on the character's **AnimationComponent** with the name of the object and of the socket. `anim_detach_from_socket` lets go, and the object stays where it is at that moment. For example, a Blueprint of the character can run **Anim Attach To Socket** with `Sword` and `RightHand` when the player presses a key.

Limits to know about:

- The object moves to the socket while the game plays. In the level editor it stays where you put it.
- The object keeps its own scale.
- An object whose mobility is static does not move, so it cannot be attached.

## Animate a face

A character's face usually moves with **morph targets** (also called blend shapes or shape keys): second shapes of the mesh, such as a smile or closed eyelids. Each has a **weight**, where 0 is the face as it was modelled and 1 is the whole shape.

Morph targets come with the model. When you import a `.glb` or `.fbx` file that has them, they are part of the `.skmesh`, and the movements of the face are part of each clip. The robot of this guide has none, so use a character of your own.

To try them, open the `.skmesh`. Each morph target has a slider under **Morph targets** on the right. The sliders are for looking only, and nothing of them is saved.

A clip moves a morph target with a curve of the same name. If the clip has no such curve, add a float curve in the sequence editor and give it the exact name of the morph target.

A script can hold a morph target at a weight with `hold_morph_target` on the **SkeletalMeshComponent**, for example to close the eyes of a sleeping character. It then ignores the clip until the script calls `release_morph_target`.

## Known limits

- This guide does not walk through setting the parameter from a Blueprint, and **Filled by** was not tried with this robot.
- Montages, IK rigs, retargeting and pose search appear in the New menu but are not covered here.
- In the Files drawer the **New** submenu can draw partly under the menu it opened from.
- In the node list, some long descriptions overlap the line below.

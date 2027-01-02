---
title: "Your first sequence"
description: "Make a short cutscene with two cameras and play it when the level starts"
category: "cinematics"
position: 1
icon: "Play"
lastUpdated: "2026-12-29"
---

This guide makes a ten second cutscene with two shots and one camera move. You need a level with two camera objects. The example calls them `CamWide` and `CamMouth`.

The steps go in this order for a reason. A sequence needs a level before it can find your cameras, and it needs cameras before it can cut between them.

## 1. Create the sequence

In the Files drawer, right-click and choose **New > Animation > Sequence**.

![The New Animation menu with Sequence](/docs/assets/cinematics/new-sequence-menu.webp)

Open the new file. The timeline is empty, and the Program panel asks you to add a camera.

![An empty sequence](/docs/assets/cinematics/empty-sequence.webp)

A new sequence lasts ten seconds and runs at 24 frames per second. To change the length, click **−1s** or **+1s** in the toolbar.

## 2. Choose the level

A sequence belongs to one level, because it refers to objects in that level.

1. Click **Pick level** at the left of the toolbar.
2. Choose your level.

![The list of levels](/docs/assets/cinematics/pick-level.webp)

The editor opens the level in its own tab. Click the tab of your sequence to come back. After the sequence has content, you cannot choose a different level.

## 3. Add the cameras

1. Click **+ Object** in the toolbar.
2. Choose `CamWide`.
3. Click **+ Object** again and choose `CamMouth`.

![The object menu](/docs/assets/cinematics/object-menu.webp)

Each camera appears as a row on the timeline and as a numbered picture in the Cameras panel.

## 4. Cut between the cameras

A **cut** is the point where the picture changes to another camera. The part between two cuts is a **shot**.

1. Put the playhead at the start, then press `1`. The sequence looks through `CamWide`.
2. Click the ruler at five seconds.
3. Press `2`. The sequence looks through `CamMouth` from here.

![Two shots on the timeline](/docs/assets/cinematics/two-shots.webp)

## 5. Move the first camera

A **track** controls one value of one object, such as its position. A **key** is a value at a point in time. The engine fills in the values between keys.

1. Put the playhead at the start.
2. Click **+** on the `CamWide` row and choose **Transform · position**. The track starts with a key of the value the camera has now.
3. Click the ruler at four seconds.
4. Drag one of the three numbers on the track row left or right. A second key appears.

![Keys on the tracks of a camera](/docs/assets/cinematics/track-rows.webp)

Press `Home`, then `Space`, to play. The camera moves during the first shot, and the picture changes to `CamMouth` at five seconds. If **Preview** is not on, click it, so that the level follows the playhead.

## 6. Save and play it in the game

Press `Ctrl+S` to save. Then add a player to the level, so the game starts the sequence.

1. In the level editor, select or create an object.
2. Add a **SequencePlayerComponent** to it.
3. Set **Sequence** to your file and keep **Play On Start** on.
4. Save the level and start the game.

[Play a sequence in your game](./play-in-game) explains the other settings.

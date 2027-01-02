---
title: "Recording"
description: "Set keys as you edit the level, or record a camera or object live"
category: "cinematics"
position: 7
icon: "Circle"
lastUpdated: "2026-12-29"
---

Typing values key by key is slow for movement that should feel hand made. **Auto key** turns your edits into keys, and recording captures a performance while the sequence runs. Both work only on objects that are in the sequence.

## Use Auto key

1. Put the playhead at the time you want.
2. Click **Auto key** in the toolbar. **Preview** turns on as well.
3. In the level editor, move or change an object of the sequence.

![Auto key turned on](/docs/assets/cinematics/auto-key-toolbar.webp)

Each change sets a key at the playhead and leaves the level itself as it was. Locked tracks do not take keys. Each change is one step of undo in the sequence.

## Record a take

A **take** here is one recorded run.

1. Select the objects in the sequence that you want to record.
2. Click **Arm**. The button shows how many objects are armed.
3. Put the playhead where the recording starts.
4. Click **Record**.

A countdown runs, and the status line says `Recording in` with the seconds left.

![The countdown in the status line](/docs/assets/cinematics/countdown-status.webp)

Then the sequence plays from the playhead. An armed camera follows the view of the level viewport, so you fly the camera yourself. Only one camera follows at a time. You record other armed objects by dragging them in the level.

![The Stop and Discard buttons during a recording](/docs/assets/cinematics/recording-toolbar.webp)

- **Stop** turns the take into keys. The editor keeps only the keys that are needed to describe the movement.
- **Discard** drops the take.

A recording ends by itself at the end of the sequence. It captures position, rotation and scale, but not the scale of a camera. Undo removes a whole take in one step.

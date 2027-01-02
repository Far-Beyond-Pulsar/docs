---
title: "Keys and curves"
description: "Set, move and shape keys in the timeline and the curve editor"
category: "cinematics"
position: 3
icon: "Spline"
lastUpdated: "2026-12-29"
---

Keys say what a value is at a given time. The shape of a key says how the value moves from one key to the next. This page shows how to edit both.

## Set and move keys

You can set a key in three ways. Drag a number on a track row, click the diamond on the row, or turn on [Auto key](./recording).

![Keys in the timeline](/docs/assets/cinematics/keys.webp)

To edit keys, select them first.

- Click a key, or drag from an empty place to draw a box around several.
- Hold `Shift` to add to the selection.
- Drag selected keys to move them in time.
- Hold `Alt` and drag to copy them.
- Press `Delete` to remove them.

When you select several keys, a bar appears on each side. Drag a bar to stretch or squeeze the keys in time, which changes the speed of the movement.

![Bars beside the selected keys](/docs/assets/cinematics/retime.webp)

**Snap** in the toolbar, or `N`, makes keys land on whole frames.

## Choose the shape of a key

Select keys, then choose a shape in the Details panel.

![The shapes of keys](/docs/assets/cinematics/key-details.webp)

| Shape | What the value does |
| --- | --- |
| **Auto** | Moves smoothly through the key. The engine sets the slope. |
| **Ease** | Slows down as it arrives at the key and speeds up as it leaves. |
| **Linear** | Moves at an even speed to the next key. |
| **Constant** | Holds still until the next key, then jumps. |
| **User** | Moves smoothly, with a slope that you set. |
| **Break** | Has a separate slope on each side of the key. |

## Edit curves

A **curve** is the line that the value of a track draws over time. Click the curve button on a track row, or press `C`, to see the curve inside the timeline.

![A curve inside the timeline](/docs/assets/cinematics/curve-lane.webp)

For more room, open the **Curves** panel.

![The curve editor](/docs/assets/cinematics/curves.webp)

Drag a key to change its time and value. Drag a handle of a key to change its slope. Hold `Shift` to move along one axis only. The buttons **Free**, **Time only** and **Value only** also limit the direction. Click **Frame**, or press `F`, to fit the view to your keys.

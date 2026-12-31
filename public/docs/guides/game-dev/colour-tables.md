---
title: "Colour Tables"
description: "Give a level a finished look with a colour lookup table from a grading tool"
category: "game-dev"
position: 24
icon: "Palette"
lastUpdated: "2026-12-30"
---

# Colour tables

A **colour lookup table** (LUT) is a file that says, for each colour of the finished picture, which colour to show instead. Grading tools save a whole look in one such file. This guide loads a table into a level, sets its strength and changes the look from one area to the next.

## Add a table file

Pulsar reads three kinds of file:

| File | What it holds |
|---|---|
| `.cube` | A 1D or 3D table, as most grading tools export it |
| `.3dl` | A 3D table |
| `.png` | A strip of squares, `n*n` pixels wide and `n` high, for example 256×16 |

Drag the file into the Content Browser. The engine copies it into your project.

To make your own strip, grade a picture of an untouched strip in an image editor and save the result as a PNG. Keep the size of the picture unchanged.

## Choose the table

A table is a post-processing setting, so you set it on a **Post Process Volume** or on the post-processing component of a camera. A volume changes the picture while the camera is inside its box.

1. Add a **Post Process Volume** from the Environment mixer.
2. Select the volume.
3. In Properties, under **Advanced Color Grading**, pick your file in **Color Lut**.

The viewport shows the look once the camera is inside the volume. To apply the look everywhere, turn on **Unbound** on the volume.

**Lut Intensity** sets how strong the look is, from `0` (not visible) to `1` (all of it). It also weakens the lift, gamma, gain and hue shift settings, because they are part of the same grade.

The table belongs to the **Override Color Grading** switch of the volume. With the switch off, the volume leaves the table alone.

## Change the look between areas

Make two volumes with different tables and let their blend areas overlap. The picture fades from one look to the other as the camera moves between them.

A volume with no table does not remove the table of a volume beneath it. To remove a look inside one area, give that volume a **Lut Intensity** of `0`.

## Change a table while the editor is open

When you save over a table file, the engine loads it again and the viewport shows the new look.

## Known limits

- The engine resamples every table to 33 colours on each side, so very sharp changes in a larger table are softened.
- At most 32 different tables can be loaded at the same time.
- Where three volumes with different tables overlap, only two of the tables are mixed.
- Lut Intensity is one value for both the table and the colour wheel settings.
- The feature was tested with automated tests, not by eye in the editor.

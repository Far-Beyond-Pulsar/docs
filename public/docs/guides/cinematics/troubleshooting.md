---
title: "Troubleshooting"
description: "What to check when a sequence does not do what you expect"
category: "cinematics"
position: 12
icon: "Wrench"
lastUpdated: "2026-12-29"
---

This page lists problems by what you see, with the thing to check.

## In the editor

| Problem | What to check |
| --- | --- |
| The notice says that the level is not open for editing. | Click **Open level**. |
| Nothing moves in the level when you scrub. | Turn on **Preview**. |
| A change in the level does not set a key. | Turn on **Auto key**, and check that the track is not locked. |
| A track has no effect. | Check that it is not muted, and that no other track is soloed. |
| A sound clip is shorter than the file. | Drag its right edge. |
| The shortcuts do nothing. | Click in the sequence editor and leave any text field. |

## In the game

| Problem | What to check |
| --- | --- |
| The sequence does not start. | Check **Play On Start**, that the component is enabled and that the file is set. It plays once in each session. |
| Some objects do not move. | Each role needs a default or an object from the game, and each object must be in the level. The engine logs a warning. |
| One sequence stops when another starts. | Turn on **Layered (does not interrupt)** for one of them. |
| The player cannot skip. | Turn on **Can be skipped** and call `sequence::skip_current` from your input. |
| A camera rig does nothing. | Rigs run only while the game plays. A **Spline** or **Target** must name an object. |

## When you render

| Problem | What to check |
| --- | --- |
| **Render** fails for MP4. | Install `ffmpeg` and put it on your `PATH`. |
| The render fails with more than one sample or with EXR. | The pipeline needs a **Sub-sample Accumulation** node. |
| The movie shows old content. | Turn on **Overwrite**. |
| The movie misses recent edits. | Save the sequence and the level, then render again. |

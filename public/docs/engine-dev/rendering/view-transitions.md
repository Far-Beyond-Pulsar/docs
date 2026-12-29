---
title: "Fades and dissolves"
description: "How a cinematic or a game fades the picture to a colour and dissolves from one camera to the next."
order: 9
lastUpdated: "2026-12-29"
---

A cinematic often fades to black, or dissolves from one shot into the next. A **fade** mixes the picture with one colour. A **dissolve** mixes the picture of the camera you are leaving with the picture of the new one. This page explains how to ask for both and what they cover.

Both change the picture of the world only. The head-up display (HUD), subtitles and other screen widgets stay as they are, because the renderer draws them afterwards. World widgets, which stand in the scene, are part of the world and fade with it. Fades and dissolves also work in a pipeline that has no tone map.

## Write the transition on the world

Whoever directs the view writes a `ViewTransition` on the world with `pulsar_scene_model::view_transition::set_view_transition`. Every renderer that draws the world reads it each frame. The fields are:

| Field | Meaning |
|---|---|
| `fade_color` | The colour to fade to, as linear RGB. |
| `fade` | 0 shows the world, 1 shows only the colour. |
| `dissolve` | The weight of the outgoing picture. It starts at 1 and goes down to 0. |
| `hold` | A number that names the outgoing picture. Give each dissolve its own number. |

Write a new value whenever a weight changes. When you give the view back, write the default value, which changes nothing.

## How a dissolve works

The renderer does not draw two cameras at once. It holds one picture of the old camera and mixes it into the live picture of the new one. This is often called a **frozen** dissolve. It costs one extra texture of the size of the picture, only while the dissolve runs.

To start one, set `dissolve` above 0 with a new `hold` in the same step that switches the camera. The renderer draws the old view for one more frame and keeps that picture. The new camera appears from the next frame, under the held picture.

A dissolve has these limits:

- The outgoing picture does not move during the dissolve.
- A headset view and a tiled render have no dissolve. They still fade.
- A renderer whose target cannot be copied cuts instead of dissolving.

## A dissolve with both cameras live

A **live** dissolve keeps both cameras moving. Pulsar does not have one. Temporal filtering, eye adaptation and the depth pyramid each keep one history, so a second live camera would need a second set of them. It needs a new kind of view that runs the whole frame with its own histories. The two finished pictures would then be mixed in the same place as a frozen dissolve mixes them.

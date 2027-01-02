---
title: "Camera rigs and shake"
description: "Keep cameras out of walls, make them shake, follow a target, ride a rail or swing on a crane"
category: "cinematics"
position: 9
icon: "Video"
lastUpdated: "2026-12-29"
---

A **camera rig** is a component that moves a camera while the game runs. It saves you from keying movement that follows a rule, such as keeping a character in view. Add a rig to a camera object with the **+** button of **Components**.

Rigs run while the game plays. The sequence editor preview does not run them.

## Shake a camera

A **CameraShakeComponent** shakes the picture, for example after an explosion. It changes only what you see and not the position of the object.

![The shake settings](/docs/assets/cinematics/camera-shake.webp)

| Setting | Meaning |
| --- | --- |
| **Playing** | Turns the shake on. |
| **Intensity** | Scales the whole shake, from 0 to 10. |
| **Wave** | **Noise** is irregular and **Sine** is regular. |
| **Seed** | Picks a different noise pattern. |
| **Frequency** | Sets how fast the camera shakes. |
| **Position Amplitude** | Sets how far it moves, in metres. |
| **Rotation Amplitude** | Sets how far it turns, in degrees. |

Scroll down for the change of field of view, the time to fade in and out and the duration in seconds. A duration of 0 lasts until you turn the shake off. The radius settings let a shake reach cameras near its object. An outer radius of 0 shakes only the camera that has the component.

## Keep a third-person camera out of walls

A **CameraArmComponent** brings a third-person camera closer when something is between it and the point it looks from. Add it to the object that holds the camera, and set the camera's **Arm Length** to more than 0.

| Setting | Meaning |
| --- | --- |
| **Probe Radius** | How far the camera stays from what it would go into, in metres. |
| **Layers** | The physics layers that block the camera, separated by commas. Empty means all of them. |

The camera moves in and out at once. The object that the camera is on never blocks it. It changes only what you see, and it needs the physics plugin.

## Keep a target in view

A **CameraLookAtComponent** turns the camera towards an object.

![The look at settings](/docs/assets/cinematics/camera-look-at.webp)

Set **Target** to the name of the object. **Offset** aims beside its centre. The yaw and pitch limits stop the camera from turning too far. **Damping** delays the turn, in seconds, so the camera follows softly.

## Ride a rail

A **CameraRailComponent** moves the camera along a spline, which is a smooth path that you draw in the level. It needs the splines plugin.

![The rail settings](/docs/assets/cinematics/camera-rail.webp)

Set **Spline** to the object that holds the path. **Distance** is the place along the path in metres. **Speed** moves the camera by itself, in metres per second. **Orient** is **Keep** to leave the direction, **Forward** to look along the path or **Level** to do so without tilting with the spline's object.

## Swing on a crane

A **CameraCraneComponent** places a camera at the end of an arm that turns around a pivot.

![The crane settings](/docs/assets/cinematics/camera-crane.webp)

**Head** is the object at the end of the arm. Without it, the first child object is used. **Arm Length** is in metres. **Swing** turns the arm and **Elevation** raises it, both in degrees. **Level Head** keeps the camera level.

Rails move first, then cranes and then look at rigs, so a camera on a crane can still aim at a target.

## Known limits

- The rigs were not run in a game for this page.

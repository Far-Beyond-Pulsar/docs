---
title: "Paths and splines"
description: "Draw a path in a level, move objects along it and ask about it from a script"
category: "game-dev"
position: 25
icon: "Spline"
lastUpdated: "2026-12-30"
---

A **spline** is a smooth path through points that you place in a level. You can use one for the route of a lift, a patrol path, a race line or a camera move. This page says how to move an object along a spline and how to ask about a spline from a script. It needs the splines plugin, which a new project has enabled.

## Draw a spline

Choose the **Spline** tool in the level editor (see [Editor tour and navigation](./editor-tour)). Create a spline and click in the viewport to place its points. Switch **Closed loop** on to join the last point to the first.

A spline belongs to an object, and moving, turning or scaling the object does the same to the path.

## Move an object along it

Without help, a moving platform needs a script that works out its position in every frame. A **SplineFollowerComponent** does that work for you. Add it to the object that should move.

| Setting | What it does |
|---|---|
| **Spline** | The object with the path, by name or id |
| **Distance** | How far along the path the object starts, in metres |
| **Speed** | Metres a second. A negative speed goes backwards. With 0 the object waits where **Distance** says |
| **At End** | **Stop**, **Loop** or **PingPong**, which turns back. A closed loop has no end |
| **Orient** | **Keep** leaves the direction, **Forward** looks along the path and **Level** does so without tilting |

The object moves while the game is played, not while you edit. Set the object's **Movability** to **Movable**, or it does not move. A message in the log says why.

The follower raises the event **SplineFollowerReachedEnd** when it reaches an end, and each time it finishes a lap of a closed loop. Use it to open a door when a lift arrives, for example.

To move a camera along a path, use a **CameraRailComponent**, as [Camera rigs](../cinematics/camera-rigs) describes.

## Ask about a spline from a script

A **SplineComponent** has functions that answer questions about its path. Distances are in metres along the path. Positions and directions are in the level.

| Function | What it gives |
|---|---|
| **Length** | The length of the path |
| **Position At Distance** | The point that far along the path |
| **Direction At Distance** | The direction of travel there |
| **Rotation At Distance** | The rotation of something that looks along the path there |
| **Distance Closest To** | How far along the path its nearest point to a place is |

A distance past the end of an open path gives the end. On a closed loop it goes round again.

## Build a wall or a road along it

The Geometry tool can make level geometry from a spline. A wall, a kerb or a road then follows the curve without you shaping it by hand.

1. Select the object with the spline.
2. Choose the **Geometry** tool.
3. Set **Sweep width** and **Height**. A road is wide and low, a wall is narrow and tall.
4. Click **Sweep along spline**.

The result is an ordinary shape that you can edit and give materials. It does not change when you change the spline. To follow a new curve, delete it and sweep again.

## Limits

The engine cannot yet bend a model along a spline or scatter objects along one.

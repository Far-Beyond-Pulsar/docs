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

## Plant trees and rocks along it

A row of trees beside a road is slow to paint by hand and hard to space evenly. The Foliage tool can place them along a spline for you.

1. Select the object with the spline.
2. Choose the **Foliage** tool mode (see [Foliage](./foliage)).
3. Under **Meshes**, leave the box ticked for each mesh that you want.
4. Under **Along Spline**, set **Spacing**, the distance between plants in metres.
5. Set **Side Offset** to move the row to the right of the path. A negative value moves it to the left. **Side Jitter** moves each plant sideways by a random amount, up to that distance.
6. Click **Place Along Spline**.

The engine picks one of the ticked meshes for each place and puts it on the ground under that place. The brush settings of the volume give its size. A mesh that the volume turns at random is turned at random. Any other mesh faces along the path, which suits a fence post or a kerb stone.

The placed plants are ordinary painted plants. One undo removes them all, and they do not move when you change the spline. Only meshes that a foliage volume already holds can be placed, as with the **Paint** brush.

## Bend a model along it

A fence, a pipe or a rail is one short piece repeated along a curve. A **SplineMeshComponent** repeats a model along the spline and bends each copy to follow it. It needs the meshes plugin, which a new project has enabled.

1. Select the object with the spline.
2. In Properties, add the **SplineMeshComponent**. The engine adds a **StaticMeshComponent** with it.
3. Set **Source** to the mesh of one piece.

The engine bakes the copies into one new mesh in `assets/spline_meshes` and shows it on the object. Each saved level gets its own folder there, so a level that you save under a new name does not overwrite the mesh of the original. The result is an ordinary mesh, so it draws and casts shadows like any other. A collider is added to it in the same way as to any mesh.

| Setting | What it does |
|---|---|
| **Source** | The mesh of one piece |
| **Forward Axis** | The direction in the source mesh that runs along the path |
| **Scale** | The size of the source before it is bent |
| **Roll Start** and **Roll End** | A twist about the path, in degrees, from one end to the other |

A whole number of copies always fills the path, so the engine stretches or squeezes each copy a little. The mesh bakes again when you change a setting. After you move the points of the spline, it bakes again when you save the level or press Play.

A copy bends only where the source has points of its own. A plain box has points at its two ends only, so model a long piece with several cuts along it. The new file takes space in your project, and a long path under a detailed piece makes a large file. The engine refuses a bake of more than two million points.

## Limits

The engine cannot yet place objects with behaviour, such as lamps with lights, along a spline.

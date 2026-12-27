---
title: "Physics grids: moving interiors"
description: "How things aboard a ship, train or lift are simulated in its frame, what crosses the boundary and what a grid does not yet do."
order: 54
---

A character who walks about a ship in flight should feel a deck, not the flight. Simulated in the world, everything aboard has to be dragged along by the floor under it: friction must supply each change of speed, a sharp turn throws crates through walls, and a jump across the map leaves them behind. A **physics grid** removes the problem by changing what is simulated. What is inside the grid is stepped in the frame of the ship, where the ship stands still.

A grid is a component, `PhysicsGridComponent`, on the object that moves. It names a box in that object's axes, a margin and a direction of fall. The object may be moved by its transform (a script, an animation) or by a dynamic rigid body of its own.

## What is inside

Two kinds of thing belong to a grid, and they are decided differently.

The **interior** is the colliders of the objects under the grid's object in the hierarchy, such as decks and walls. They belong to the grid because of where they are in the hierarchy. The colliders on the grid's object itself are the **hull**, and stay in the outer world, so the ship still collides with other ships.

The **contents** are dynamic bodies and characters that are not part of that hierarchy. They belong to the grid because of where they are. A thing enters when its centre is inside the box and leaves only when it is farther outside than the margin, so that something standing in a doorway does not change frames every step.

## Two frames, one world

The simulation keeps one physics world and divides it into groups that cannot touch each other. A grid has a group of its own. Positions, velocities and gravity in that group are expressed in the grid's axes, and nothing the grid's object does changes them. Everything that leaves the simulation is converted back: transforms, contact points and normals, the results of rays and sweeps, and events.

The `Transform` of a thing aboard is still its place in the world. Physics writes it by combining the grid object's current transform with the thing's place in the grid, which also covers the frames between two simulation results, and bodies that sleep.

## Crossing the boundary

A thing that crosses keeps its place and its motion as seen from the world. Its position and rotation are unchanged, and its velocity is converted: the velocity of the point of the grid it is at, including the part due to the grid's rotation, is subtracted on the way in and added on the way out. Something thrown out of a moving train therefore keeps the speed of the train.

Something that is placed inside a grid, when a level starts or when a script moves it there, is taken to be aboard. Its velocity is read as relative to the grid and nothing is added.

For the same reason the velocity fields of a body aboard, and the velocity a character is asked to walk at, are relative to the grid, written in world axes.

## Gravity

Each grid chooses how things fall in it. With its own gravity, down is a direction fixed to the ship, whichever way the ship is turned. With the outer gravity, whatever pulls at the ship's position is turned into the ship's axes, which suits trains and lifts. A grid can also be weightless.

The inertia of the grid's own motion is not applied. A lift that starts, or a train that brakes, moves nothing inside it.

## Cost

A level without a grid looks for one each frame, finds none and does nothing further. With grids, each run places every grid and tests each moving body against them. While a grid's object moves, every thing aboard it has its transform written each frame, including things at rest, because it moves in the world. A ship full of loose objects therefore costs one transform write for each of them in every frame it moves.

Parenting the contents to the ship would avoid those writes, but would change the hierarchy whenever something crossed the boundary, which other systems would see as an edit to the objects. Moving contents as one rigid frame (see [rigid frames](/docs/engine-dev/scene-data/frames)) is the natural next step.

## Limits

- Grids do not nest. A thing inside two overlapping boxes belongs to the grid it is already in, or else to one of them.
- Jointed bodies and ragdolls stay in the outer world.
- Characters driven over a network, or mirrored from another machine, do not come aboard, and so do not stand on an interior.
- Kinematic bodies and bodies parented under the ship are not part of the interior. Moving doors and lifts aboard are not supported.
- Water, streamed terrain and other plugins' solid ground stop at the boundary, and other plugins do not see interior colliders as solid ground.
- A character's camera turns with the ship through its stance, but the character's own mesh is not rolled with it.
- The volume is one box.

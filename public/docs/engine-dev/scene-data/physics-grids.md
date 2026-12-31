---
title: "Physics grids: moving interiors"
description: "How things aboard a ship, train or lift are simulated in its frame, what crosses the boundary and what a grid does not yet do."
order: 54
---

A character who walks about a ship in flight should feel a deck, not the flight. Simulated in the world, everything aboard has to be dragged along by the floor under it: friction must supply each change of speed, a sharp turn throws crates through walls, and a jump across the map leaves them behind. A **physics grid** removes the problem by changing what is simulated. What is inside the grid is stepped in the frame of the ship, where the ship stands still.

A grid is a component, `PhysicsGridComponent`, on the object that moves. It names a volume in that object's axes, a margin and a direction of fall. The volume is a box, or the convex hull of up to 64 points, and several components on one object join their volumes into one grid. The object may be moved by its transform (a script, an animation) or by a dynamic rigid body of its own.

## What is inside

Two kinds of thing belong to a grid, and they are decided differently.

The **interior** is what is under the grid's object in the hierarchy: the colliders of decks and walls, and the rigid bodies of doors and lifts. It belongs to the grid because of where it is in the hierarchy, wherever the box ends, and a child added during play belongs from that frame on. A kinematic body aboard goes where its transform relative to its parent says, so a script or an animation moves a door the same way at rest and in flight. A dynamic body aboard moves as physics says, and its transform is written relative to its parent. The colliders on the grid's object itself are the **hull**, and stay in the outer world, so the ship still collides with other ships.

The **contents** are dynamic bodies that are not part of that hierarchy, and characters. They belong to the grid because of where they are. A character belongs to the contents even when it is a child of the ship, so it can walk out. A thing enters when its centre is inside the box and leaves only when it is farther outside than the margin, so that something standing in a doorway does not change frames every step.

## Two frames, one world

The simulation keeps one physics world and divides it into groups that cannot touch each other. A grid has a group of its own. Positions, velocities and gravity in that group are expressed in the grid's axes, and nothing the grid's object does changes them. Everything that leaves the simulation is converted back: transforms, contact points and normals, the results of rays and sweeps, and events.

The `Transform` of a thing aboard is still its place in the world. Physics writes it by combining the grid object's current transform with the thing's place in the grid, which also covers the frames between two simulation results, and bodies that sleep.

## Crossing the boundary

A thing that crosses keeps its place and its motion as seen from the world. Its position and rotation are unchanged, and its velocity is converted: the velocity of the point of the grid it is at, including the part due to the grid's rotation, is subtracted on the way in and added on the way out. Something thrown out of a moving train therefore keeps the speed of the train.

Something that is placed inside a grid, when a level starts or when a script moves it there, is taken to be aboard. Its velocity is read as relative to the grid and nothing is added.

For the same reason the velocity fields of a body aboard, and the velocity a character is asked to walk at, are relative to the grid, written in world axes.

## Characters over a network

A character that a player drives is predicted: the player's machine plays each step at once, the server plays it later, and where the two disagree the player's machine goes back and plays the steps again. Each machine shows the ship at a slightly different place, so a position in the world cannot be compared between them. The record of how a character stood therefore names its **frame**: the world, or a grid, identified by its object's id, which every machine shares. Aboard, the position and the stance are written in the grid's axes, and they mean the same spot however each machine shows the ship.

Crossing is decided after every single step, not once per simulation run, so that steps played again cross where they crossed the first time. When the ship is at rest the two machines agree exactly. When it moves, they can differ by a step about where the doorway was; the server's record, which names the frame, settles it.

A character that another machine moves is put where the network says, in the world, and then taken into the grid that holds it. The speed of the ship is not counted as its own, so its animation does not run at the speed of flight.

## Scripts

Scripts can ask which grid an object or a point is in, and convert points and directions between the world and a grid's axes. The answer uses the box itself, without the margin.

## Gravity

Each grid chooses how things fall in it. With its own gravity, down is a direction fixed to the ship, whichever way the ship is turned. With the outer gravity, whatever pulls at the ship's position is turned into the ship's axes, which suits trains and lifts. A grid can also be weightless.

By default, the inertia of the grid's own motion is not applied. A lift that starts, or a train that brakes, moves nothing inside it. Two settings change that. `feel_motion` makes the speeding up and turning of the grid's object felt inside, up to `feel_limit`. `push_back` puts the weight and the blows of the bodies aboard on the object's own body.

## Grids in grids

A rover with a cabin can stand in the hangar of a ship. A thing belongs to the smallest volume that holds it. The object of a grid enters only a grid with a larger volume than its own, so two grids can never be inside each other.

## Joints

Bodies joined to each other cross the boundary as one, decided by their common centre of mass. This includes ragdolls. If one of them is joined to something that stands outside, such as a bollard on the dock, all of them stay outside. The README of the physics plugin has the full rules.

## Between servers

In a world on [several servers](/docs/engine-dev/multiplayer/multiplayer-game#how-zones-work), a ship and everything aboard always belong to one zone. The ship's place alone decides which one. When it crosses an edge, its contents leave with it in the same save, however many there are, and players aboard go along. Whoever boards a ship of another zone goes to that zone.

The zones do not know what a physics grid is. They ask through `pulsar_scene_model::aboard`, where a plugin registers what is inside something that moves (`RoomsRegistration`). The physics plugin answers for its grids in `src/grids/aboard.rs`.

## Cost

A level without a grid looks for one each frame, finds none and does nothing further. With grids, each run places every grid and tests each moving body against them. While a grid's object moves, every thing aboard it has its transform written each frame, including things at rest, because it moves in the world. A ship full of loose objects therefore costs one transform write for each of them in every frame it moves.

Parenting the contents to the ship would avoid those writes, but would change the hierarchy whenever something crossed the boundary, which other systems would see as an edit to the objects. Moving contents as one rigid frame (see [rigid frames](/docs/engine-dev/scene-data/frames)) is the natural next step.

## Limits

- Physics is one tick ahead of the transforms that a script reads. A script that puts something into a ship at 2,000 m/s, with 60 ticks a second, aims 33 m behind the hold. Add the way that the ship goes in one tick, or put things aboard while it is slow.
- A kinematic body that is not under the ship in the hierarchy stays in the outer world, even inside the volume.
- A joint between two grids does not leave each end on its own deck: both ends are simulated in one place.
- The weight of characters is not passed on to the ship.
- The interior ignores the ship's scale for collision.
- Water, streamed terrain and other plugins' solid ground stop at the boundary, and other plugins do not see interior colliders as solid ground.
- A character's camera turns with the ship through its stance, but the character's own mesh is not rolled with it.
- The volume cannot be edited in the viewport.

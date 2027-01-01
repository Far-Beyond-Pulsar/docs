---
title: "World component actions"
description: "Drive water, decals, portals, 2D lights, sprites, fluid volumes, the time of day and the wind from scripts"
category: "game-dev"
position: 32
icon: "Wand"
lastUpdated: "2026-12-31"
---

# World component actions

Every property of a component has a Get node and a Set node in a Blueprint. Some components also have **actions**, which do something a single property cannot, and **questions**, which answer something about the level. This guide lists them for the components that dress a level. Each one is called on a reference to the component. See [Blueprint basics](./blueprint-basics) for how to get one.

A point is always a place in the world. Actions that take a number of seconds run while the game plays, and a second call takes the place of the first.

## Water volume

**Liquid Density** says what a cubic metre of the water weighs, in kilograms. It is 1000 for fresh water, about 1025 for the sea and about 1200 for a salt lake, and a floating body sits higher in heavier water. It does not change how the water looks. Where the Fluids plugin moves the water in a playing game, the density of its fluid applies instead.

The questions do not include the waves. While the game plays, they follow water that flows: a dry cave below the sea has no water, and one that has filled up does. A water surface given as a mesh, such as a river, has no depth to ask about.

| Node | What it does |
|---|---|
| Contains | Says whether a point is under this water |
| Depth At | Gives the metres a point is under the surface, negative over it and 0 beside the water |
| Surface Point | Gives the place on the surface straight over or under a point |
| Set Wind | Blows this water with its own wind, in place of the level's |
| Follow Level Wind | Gives the water back to the level's wind |

## Making rivers and sizing water

Draw a spline along the river's course with the Spline tool, select it and choose the **Water** tool in the mode
picker. The banks of the river are shown along the curve. Set its width and depth with the toolbar, or drag the handles
at its middle, and press **Make River**. The object gets a water volume that draws the river. After moving the
spline's points, press **Rebuild River**.

Water shows only where its surface is above what is under it. A spline drawn on flat ground makes a river that is
level with the ground, and none of it can be seen. The toolbar then says so. Raise the object or the spline, or put the
river in ground that is lower than the spline.

With a water volume that has a box (a lake or pool), the same tool shows handles on the box to size it and one on the
surface to raise or lower the water.

## Decal

To place a decal in the editor, choose the **Decals** tool in the mode picker and click a surface. The decal is put
there, projecting into it, with the settings of the decal you had selected. Drag the handles on the faces of its box
to size it. A selected decal shows the box it projects through and an arrow along the way it projects.

**Max Angle** keeps a decal off surfaces that turn away from it. A decal on a floor would otherwise smear down the walls
inside its box. A surface that is turned further than this many degrees shows nothing of the decal, and the decal fades
out over the 15 degrees before. A decal that you place in the editor has 80 degrees, and 90 is no limit.

| Node | What it does |
|---|---|
| Spawn At | Puts a copy of this decal on a new object at a point, lying on the surface there. With a lifetime above 0 the copy stays that long, then fades and is removed. Give it the point and normal of a raycast hit |
| Remove After | Lets this decal stay for some seconds, then fades it out and removes it |
| Place On | Moves the decal to a point and lays it on the surface there. Give it the point and normal of a raycast hit |
| Fade To | Brings the opacity to a value over some seconds |
| Fade By | Lowers the opacity by an amount and returns what is left |
| Contains | Says whether a point is inside the box the decal projects through |

## Portal

| Node | What it does |
|---|---|
| Link To | Makes this portal and the portal on another object partners |
| Unlink | Unlinks this portal and its partner |
| Is Linked | Says whether the portal has a partner |
| Linked Object | Gives the partner's object |
| Point Through | Gives where something at a point is once it has gone through |
| Direction Through | Gives which way a velocity or a facing points once it has gone through |

### Walking through a portal

A character or a rigid body that moves into the front of a linked portal comes out of the front of its partner, with its speed turned the same way. A character stays upright and its view turns with it. This needs no script.

The body's centre is what goes through, and until it does the body still collides with what is behind the portal. Stand a portal in an open doorway, or at least the character's radius in front of a wall. Openings of different sizes do not change the size of what goes through. A body held by a joint, and anything inside a physics grid, does not go through.

The portal overlay in the viewport warns you when the two openings of a pair differ in size, or when an opening has no size or an invalid transform. The pair still works.

A script on the portal, or on what went through, hears `portals::PortalComponent.entered` for the portal it went in at and `portals::PortalComponent.exited` for the one it came out of. Each event gives the portal's object, the portal component and what went through.

To move something that does not go through by itself, set its position to Point Through of its position, and turn its velocity with Direction Through.

## 2D lights

| Node | What it does |
|---|---|
| Light: Fade To | Brings the intensity to a value over some seconds |
| Light: Reaches | Says whether a point is within the light's radius. Occluders are not looked at |
| Environment: Fade To | Brings the ambient light and the exposure to new values over some seconds, as a day turns to night |

## Sprites

| Node | What it does |
|---|---|
| Play Sheet | Plays a 2D sprite's sheet at a number of frames a second |
| Show Frame | Holds one frame of the sheet |
| Contains | Says whether a point of the 2D world is on a 2D sprite. Parallax is not taken into account |
| Contains Screen Point | Says whether a screen point is on a sprite drawn over a 3D scene, in pixels from the centre of the view |

To play a named tag of an animation, use the sprite animator's Play and Stop.

## Fluid volume

This is the box of smoke, cloud or simulated fluid that **FluidVolumeComponent** draws. Fluids that flow over the ground have nodes of their own, described in [Fluids](./fluids).

| Node | What it does |
|---|---|
| Set Emitting | Starts or stops the emitter |
| Move Emitter To | Moves the emitter to a point, or to the side of the box nearest to it |
| Contains | Says whether a point is inside the box |

## Time of day

A **Time of Day** component stands the level's sun. See [Lighting and sky](./lighting-and-sky).

| Node | What it does |
|---|---|
| Set Time | Makes it an hour of the day, 0 to 24. Hours past 24 begin again from 0 |
| Get Time | Gives the hour of the day |

## Wind

The level has one wind, which you edit in World Settings.

| Node | What it does |
|---|---|
| Set Wind | Sets which way the wind blows and how fast. It no longer follows the weather |
| Gust | Sends one gust over the whole level, which rises and falls away over some seconds |
| Wind At | Gives the wind at a point, with its gusts |

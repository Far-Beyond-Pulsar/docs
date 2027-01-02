---
title: "Vehicles"
description: "Build a car from boxes and cylinders, set its controls, drive it and tune it"
category: "game-dev"
position: 32
icon: "Car"
lastUpdated: "2026-12-31"
---

# Vehicles

The Vehicles plugin simulates tires, suspension, engine, gearbox and brakes on a physics body. A car is an object with a **VehicleComponent**, a `.vehicle` file, and one child object per wheel. This guide builds a plain car, drives it and shows where to tune it.

Each of the three parts has its own job:

- The **VehicleComponent** makes an object drive.
- The `.vehicle` file describes what kind of car it is.
- The **child objects** are objects attached under the car. They move with it and give the wheels something you can see.

**Before you start:** you need a level with a flat floor that has a collider (see [Physics and collisions](./physics-and-collisions)). A **collider** is the invisible shape that physics uses to hold other objects up. Without it, the car has nothing to stand on. The vehicle plugin also needs the Physics, Meshes, Input and Audio plugins.

## 1. Make the car object

Add an empty object (**Create > Empty**) and set its **Name** to `car`. Set **Position Y** to 0.05.

![An empty object](/docs/assets/vehicles/01-empty-object.webp)

## 2. Add the VehicleComponent

Press **+** beside **Components**, search `vehicle` and pick **VehicleComponent**.

![Searching for the vehicle component](/docs/assets/vehicles/02-add-vehicle-component.webp)

It brings a rigid body, a mesh, an audio source and a player input with it, so you do not add those yourself. A **rigid body** is what lets physics move the object.

![The component added](/docs/assets/vehicles/03-vehicle-added.webp)

## 3. Choose a vehicle file

The vehicle file decides how the car is set up. Open **Vehicle Asset**. The plugin ships a hatchback, a sports car, an off-roader, a six-wheel truck and an electric car. Pick `plugins/Vehicles/examples/vehicles/hatchback.vehicle`.

![The vehicle list](/docs/assets/vehicles/04-vehicle-asset-list.webp)

![Hatchback chosen](/docs/assets/vehicles/05-asset-chosen.webp)

## 4. Add the body and wheels

The plugin ships no art, so make the body and wheels from primitives (**Create > Cube** and **Create > Cylinder**). Drag each one by the handle at the left of its Hierarchy row onto `car` to make it a child. Give them no collider.

The wheel names matter because the vehicle file finds each wheel by its name. The hatchback file looks for `Wheel_FL`, `Wheel_FR`, `Wheel_RL` and `Wheel_RR`, for front left, front right, rear left and rear right. The car looks along −Z, and +X is its right.

The table below places each object relative to the car.

| Object | Position | Rotation | Scale |
|---|---|---|---|
| Hull (cube) | 0, 0.62, 0 | 0, 0, 0 | 0.0078, 0.0025, 0.019 |
| Cabin (cube) | 0, 1.08, 0.2 | 0, 0, 0 | 0.007, 0.00225, 0.0095 |
| Wheel_FL (cylinder) | −0.74, 0.31, −1.25 | 0, 0, 90 | 0.0031, 0.001025, 0.0031 |
| Wheel_FR | 0.74, 0.31, −1.25 | 0, 0, 90 | same |
| Wheel_RL | −0.74, 0.31, 1.25 | 0, 0, 90 | same |
| Wheel_RR | 0.74, 0.31, 1.25 | 0, 0, 90 | same |

![A wheel as a child of the car](/docs/assets/vehicles/06-wheel-child.webp)

## 5. Set the controls

An input mapping says which keys and buttons drive the car. On the car's **PlayerInputComponent**, set **Mapping** to `plugins/Vehicles/input/mappings/IMC_Vehicle.inputmap`.

![The Mapping field](/docs/assets/vehicles/10-input-mapping.webp)

That mapping gives you the controls below.

| | Keyboard | Gamepad |
|---|---|---|
| Accelerate | W, Up | right trigger |
| Brake and reverse | S, Down | left trigger |
| Steer | A and D, Left and Right | left stick |
| Handbrake | Space | bottom button |
| Shift | E up, Q down | shoulders |
| Back on its wheels | R | top button |

**Back on its wheels** puts an overturned car upright again.

## 6. Add a camera and drive

Without a camera on the car, the car drives away and you stay behind.

1. Select `car`, press **+** beside **Components** and add a **CameraComponent**.
2. Set **Arm Length** to 7. The camera then stands 7 m behind the car. At 0 it would be inside it.

Save, press **Play in Editor**, click the game view so it takes input, and hold **W**. Press **Esc** to release the mouse.

![Driving](/docs/assets/vehicles/07-driving.webp)

## Let an NPC drive

A computer-controlled driver uses the same throttle, brake and steering as you do. Its behaviour is the same as that of an NPC on foot (see [NPCs and navigation](./npcs)).

1. Add a **NavAgentComponent** and an **AiControllerComponent** to the car. On the controller, choose a behaviour that goes somewhere, such as `plugins/NPCs/behaviors/Patrol.behavior`.
2. Add a **PatrolRouteComponent** to the car, with its points along the road that it should follow.
3. In the Navigation panel, open **Bodies and ground** and add a body type that is as wide as the car. Set **In deep water** to **Stays out**, because a car does not swim.
4. Choose that body type on the car's **NavAgentComponent**, and check that the navmesh covers the road.

On an open plain without obstacles, you can set **Mover Path** on the Nav Agent to **Straight** instead. The car then drives straight to its goal and needs no navmesh.

When the NPC stops driving, it leaves the handbrake on. To let the car roll, turn off **Parks For Npcs** on the VehicleComponent.

## Drive in a multiplayer game

The player who owns a car drives it. The server decides who that is, so set the owner in an event that runs on the server:

1. When a player gets in, call **Set Owner** on the car with that player. Their keys, and the scripts on their machine, now work the pedals.
2. When they get out, call **Set Owner** with nobody. The car brakes to a stop. The server's scripts and NPCs can drive it from then on.

Everyone near the car sees it drive, with its wheels, skids and sounds. You do not need to add a component for that.

- The engine is the server's: call `set_engine_on` on the server.
- The driver's own machine moves the car at once and does not wait for the server. A car that pulls a trailer or drives aboard a ship is the exception: it answers with the delay of the network.
- A car whose player leaves the game or loses the connection rolls with its pedals released.

## Edit the car

A `.vehicle` file holds the mass, axles, suspension, steering, brakes, seats and body shapes of one kind of car. Double-click the file to edit it. To edit your own copy of an example, put the file in your project.

The chart shows the car from above and from the side. Drag a wheel, the centre of mass, a seat or a body shape to move it. **Mirror** keeps the left and right side alike. The **3D** view shows the same car in space.

The panel on the right holds every number. It shows one **axle**, which is a pair of wheels, at a time. The strip at the bottom drives the car and says what your change did.

To start a new car, create a new vehicle file. It begins as a hatchback. **Start from** replaces it with a sports car, an off-roader, a truck, an electric car or a trailer.

## Tune the wheels and engine

A `.vwheel` file describes one kind of wheel, including its **grip curve**, which sets how strongly the tire holds the ground as it slips. Double-click a `.vwheel` file. Drag the grip curve or change the values on the right.

The strip at the bottom drives a test car and says what changed. It offers the tests **Corner**, **Jump**, **Brake**, **0 to 100** and **Hill**. To edit your own copy of a wheel, put the file in your project.

![The wheel editor](/docs/assets/vehicles/08-wheel-editor.webp)

A `.vengine` file describes an engine and its gearbox. Its editor has the torque curve, gear ratios and shift points. The **torque curve** is how much turning force the engine gives at each engine speed. A **shift point** is the engine speed at which the gearbox changes gear.

![The engine editor](/docs/assets/vehicles/09-engine-editor.webp)

**Project Settings > Vehicles** sets the wheel contact type (how the simulation finds where a wheel touches the ground), the simulation rate (how often vehicles are calculated) and km/h or mph.

## Hear the car

The example cars make sound while you drive. The engine sounds higher as it turns faster and louder as you press the throttle. You also hear the tires skid, the gears change and the car hit something.

The sound files are stand-ins that were computed, not recorded. To use your own, set these fields in your copies of the files:

| File | Field | What plays |
|---|---|---|
| `.vengine` | `sound.sound_asset` | a loop of the engine at the speed in `sound.rpm` |
| `.vengine` | `gearbox.shift_asset` | once as a gear goes in |
| `.vwheel` | `tire.skid_asset` | a loop while a tire skids |
| `.vehicle` | `impact_asset` | once when the car lands hard or loses or gains speed suddenly |

The **AudioSourceComponent** of the car sets the bus, the volume and how far away the car can be heard.

## Known limits

- The engine is one loop played higher and lower, so it sounds thin far from the speed it was recorded at.
- NPCs do not hear vehicles.
- In a multiplayer game, your own car answers at once, but a car that pulls a trailer or drives aboard a ship answers with the delay of the network. When two moving cars collide, your car may be moved a little afterwards, because the server decides what happened.
- In a world split over several servers, driving from one server's part to the next is tested with two servers in one program, and not over a real network.
- An NPC that drives does not keep clear of NPCs that walk, and does not cross nav links.
- Only keyboard driving of the hatchback was checked for this guide.

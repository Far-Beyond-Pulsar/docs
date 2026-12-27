---
title: "Vehicles"
description: "Build a car from boxes and cylinders, then drive it"
category: "game-dev"
position: 32
icon: "Car"
lastUpdated: "2026-12-25"
---

# Vehicles

The Vehicles plugin simulates tires, suspension, engine, gearbox and brakes on a physics body. A car is an object with a **VehicleComponent**, a `.vehicle` file, and one child object per wheel.

This guide builds a plain car and drives it.

**Before you start:** a level with a flat floor that has a collider (see [Physics and collisions](./physics-and-collisions)). The vehicle plugin needs the Physics, Meshes, Input and Audio plugins.

## 1. Make the car object

Add an empty object (**Create > Empty**) and set its **Name** to `car`. Set **Position Y** to 0.05.

![An empty object](/docs/assets/vehicles/01-empty-object.png)

## 2. Add the VehicleComponent

Press **+** beside **Components**, search `vehicle` and pick **VehicleComponent**.

![Searching for the vehicle component](/docs/assets/vehicles/02-add-vehicle-component.png)

It brings a rigid body, a mesh, an audio source and a player input with it.

![The component added](/docs/assets/vehicles/03-vehicle-added.png)

## 3. Choose a vehicle file

Open **Vehicle Asset**. The plugin ships a hatchback, a sports car, an off-roader, a six-wheel truck and an electric car. Pick `plugins/Vehicles/examples/vehicles/hatchback.vehicle`.

![The vehicle list](/docs/assets/vehicles/04-vehicle-asset-list.png)

![Hatchback chosen](/docs/assets/vehicles/05-asset-chosen.png)

## 4. Add the body and wheels

The plugin ships no art, so make them from primitives (**Create > Cube** and **Create > Cylinder**). Drag each by the handle at the left of its Hierarchy row onto `car` to make it a child. Give them no collider.

The wheel names matter: the hatchback file looks for `Wheel_FL`, `Wheel_FR`, `Wheel_RL` and `Wheel_RR`. The car looks along −Z, and +X is its right.

| Object | Position | Rotation | Scale |
|---|---|---|---|
| Hull (cube) | 0, 0.62, 0 | 0, 0, 0 | 0.0078, 0.0025, 0.019 |
| Cabin (cube) | 0, 1.08, 0.2 | 0, 0, 0 | 0.007, 0.00225, 0.0095 |
| Wheel_FL (cylinder) | −0.74, 0.31, −1.25 | 0, 0, 90 | 0.0031, 0.001025, 0.0031 |
| Wheel_FR | 0.74, 0.31, −1.25 | 0, 0, 90 | same |
| Wheel_RL | −0.74, 0.31, 1.25 | 0, 0, 90 | same |
| Wheel_RR | 0.74, 0.31, 1.25 | 0, 0, 90 | same |

![A wheel as a child of the car](/docs/assets/vehicles/06-wheel-child.png)

## 5. Set the controls

On the car's **PlayerInputComponent**, set **Mapping** to `plugins/Vehicles/input/mappings/IMC_Vehicle.inputmap`.

![The Mapping field](/docs/assets/vehicles/10-input-mapping.png)

| | Keyboard | Gamepad |
|---|---|---|
| Accelerate | W, Up | right trigger |
| Brake and reverse | S, Down | left trigger |
| Steer | A and D, Left and Right | left stick |
| Handbrake | Space | bottom button |
| Shift | E up, Q down | shoulders |
| Back on its wheels | R | top button |

## 6. Add a camera and drive

Add a **CameraComponent** to the car (see the [racing tutorial](./racing-tutorial)). Save, press **Play in Editor**, click the game view so it takes input, and hold **W**. Press **Esc** to release the mouse.

![Driving](/docs/assets/vehicles/07-driving.png)

## Tune the wheels and engine

Double-click a `.vwheel` file. Drag the grip curve or change the values on the right; the strip at the bottom drives a test car (**Corner**, **Jump**, **Brake**, **0 to 100**, **Hill**) and says what changed. To edit your own copy, put the file in your project.

![The wheel editor](/docs/assets/vehicles/08-wheel-editor.png)

The `.vengine` editor has the torque curve, gear ratios and shift points.

![The engine editor](/docs/assets/vehicles/09-engine-editor.png)

**Project Settings > Vehicles** sets wheel contact type, simulation rate, and km/h or mph.

## Known limits

- No engine or tire sound yet.
- No editor for the `.vehicle` file itself; it is JSON.
- No multiplayer support.
- A parked car does not go to sleep, and creeps slightly on a slope with the brake held.
- Only keyboard driving of the hatchback was checked for this guide.

---
title: "Racing Game Tutorial"
description: "Build a loop of plain boxes, then add a car, a chase camera, a lap counter and a HUD"
category: "game-dev"
position: 34
icon: "Flag"
lastUpdated: "2026-12-30"
---

# Racing game tutorial

In this guide you build a small loop and drive a car around it. You make a track from plain boxes, add a camera that follows the car and count laps on a **HUD** (heads-up display), which is text drawn over the game view. It uses [physics](./physics-and-collisions), [input](./input-actions) and [vehicles](./vehicles).

The steps build on each other. The car needs a floor to stand on, and the walls need to be in place before you drive. The lap counter needs the widget that shows its numbers.

This is how the parts work together when you are done. The car crosses the finish line. A box that you cannot see lies over that line, and it tells a Blueprint that something entered it. The Blueprint adds one to a count and writes the new number into the text on the screen.

## 1. The ground and the car

Start with the floor from the physics guide and the car from the vehicle guide. The car sits at the origin and looks along −Z, so the track starts in that direction.

## 2. Build the track

Each wall is a cube with a **ColliderComponent**. A **collider** is the invisible shape that physics uses to stop other objects, so without it the car drives through the wall.

You set the size of each wall in two places:

- The **scale** sets how large the cube looks. The cube is 200 m across at scale 1, so the scale is the size in metres × 0.005.
- The collider ignores scale while its **Scale With Object** is off, as it is when you add it. Set its **half extents**, the distances from its centre to its sides, to half the size in metres.

For example, the outer west wall is 0.5 m wide, 0.6 m high and 100 m long. Its scale is 0.0025, 0.003, 0.5, and the half extents of its collider are 0.25, 0.3, 50.

The table below gives the position and size of each wall.

| Wall | Position (x, y, z) | Size (x, y, z) in metres |
|---|---|---|
| Outer west | −8, 0.3, −30 | 0.5, 0.6, 100 |
| Outer east | 48, 0.3, −30 | 0.5, 0.6, 100 |
| Outer north | 20, 0.3, −80 | 56.5, 0.6, 0.5 |
| Outer south | 20, 0.3, 20 | 56.5, 0.6, 0.5 |
| Inner west | 8, 0.3, −30 | 0.5, 0.6, 68 |
| Inner east | 32, 0.3, −30 | 0.5, 0.6, 68 |
| Inner north | 20, 0.3, −64 | 24.5, 0.6, 0.5 |
| Inner south | 20, 0.3, 4 | 24.5, 0.6, 0.5 |
| Finish line (flat) | 0, 0.011, −6 | 15.5, 0.02, 0.6 |

The finish line is only a marking. Give it no collider.

![The finished loop from above](/docs/assets/racing-tutorial/01-track.webp)

## 3. The chase camera

A **chase camera** follows the car from behind. Add a **CameraComponent** to `car` and set **Arm Length** to 7. **Arm Length** is how far behind the eye point the camera stands, in metres. At 0, you would see from the eye point itself. The pictures also use an eye offset 1.5 m up, a pitch of −12° and a field of view of 55°.

![Arm Length on the camera](/docs/assets/racing-tutorial/03-camera-arm.webp)

## 4. Drive

Press **Play in Editor**, click the game view and hold **W**. Steer with **A** and **D**.

![Driving toward the walls](/docs/assets/racing-tutorial/02-drive-track.webp)

## 5. The lap widget

A **widget** is a piece of user interface that the game draws on the screen. Create a widget named `LapHud` as in [Game UI and HUD widgets](./game-ui). It has two rows, described below.

| Row | Contents |
|---|---|
| Lap | the text `Lap ` and a text linked to a **Text** parameter named `lap` |
| Speed | the text `Speed at the line: `, a text linked to a **Text** parameter named `speed`, and the text ` m/s` |

A **parameter** is a named value of the widget that the game can change while it runs. Give `lap` the default `0` and `speed` the default `-`. These are what you see before the car first crosses the line.

## 6. The lap counter

The lap counter is an object that notices when the car crosses the finish line and then updates the widget. Create a Blueprint class named `LapCounter` ([Blueprint basics](./blueprint-basics)). Then wire the graph in the table below.

| Node | Wiring |
|---|---|
| **On BeginOverlap** | **Body** to **Add Points** |
| **Add Points** | **points** is 1. Its **exec_out** goes to the first **Set Text** |
| **Set Text** | **name** is `lap`. **value** comes from **Get Score**; the editor adds the number to text conversion on the wire |
| second **Set Text** | runs after the first. **name** is `speed` |
| speed value | **other** of the overlap event, then **Cast To VehicleComponent**, **Get Forward Speed**, **Floor**, **number_to_string** |

![The graph of the lap counter](/docs/assets/racing-tutorial/04-lap-graph.webp)

Read the graph from left to right: when the car touches the line, add one point, write the number of points into the widget, then write the speed into it.

**On BeginOverlap** runs when something enters the object's trigger, which you set up in the next step. Its **other** output is whatever entered, here the car. That is why the speed is read when the car crosses the line.

## 7. Put it on the finish line

Place `LapCounter` in the level at position 0, 0.5, −6, over the finish line. Then add the three components below to it.

A **trigger** is a collider that reports what enters it but does not block it. The car can therefore drive through the lap counter.

| Component | Settings |
|---|---|
| **ColliderComponent** | **Is Trigger** on, half extents 7.75, 1, 0.3 |
| **ScoreComponent** | none; its score is the lap count |
| **WidgetComponent** | **Widget Asset** `LapHud`, **Enabled** on |

![The lap counter and its components](/docs/assets/racing-tutorial/05-lap-object.webp)

## 8. Cross the line

Press **Play in Editor** and drive over the line. The counter goes to **1** and the speed appears. The first crossing starts lap 1.

![Lap 1 and the speed, with the car stopped at the far wall](/docs/assets/racing-tutorial/06-lap-hud.webp)

To test without driving, set **Throttle** to 0.4 on the car's **VehicleComponent** before you play. The car then drives forward by itself. Set **Throttle** back to 0 afterwards. The picture above was made this way.

## Known limits

- The counter counts every time the car enters the trigger, also backwards. A real race needs a second trigger halfway round that must be passed first.
- A full lap was not driven, so the step from 1 to 2 was not checked.
- In the latest check, key presses sent by a script did not move the car, so driving with the keyboard was not confirmed again.
- A speed that follows the car all the time was not built. **Player** (the game node) returns no object in this level.
- The game view can show faint trails behind a moving car.

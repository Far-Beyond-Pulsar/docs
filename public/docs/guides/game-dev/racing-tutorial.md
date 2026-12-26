---
title: "Racing Game Tutorial"
description: "A track of plain boxes, a car, a chase camera, a lap counter and a HUD"
category: "game-dev"
position: 34
icon: "Flag"
lastUpdated: "2026-12-26"
---

# Racing game tutorial

Build a small loop and drive it. It uses [physics](./physics-and-collisions), [input](./input-actions) and [vehicles](./vehicles).

## 1. The ground and the car

Start with the floor from the physics guide and the car from the vehicle guide. The car sits at the origin looking along −Z.

## 2. Build the track

Each wall is a cube with a **ColliderComponent**. The cube is 200 m at scale 1, so the scale is the size in metres × 0.005. The collider ignores scale: set its half extents to half the size in metres.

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

The finish line is only a marking: give it no collider.

![The finished loop from above](/docs/assets/racing-tutorial/01-track.png)

## 3. The chase camera

Add a **CameraComponent** to `car` and set **Arm Length** to 7. The pictures also use an eye offset 1.5 m up, a pitch of −12° and a field of view of 55°.

![Arm Length on the camera](/docs/assets/racing-tutorial/03-camera-arm.png)

## 4. Drive

Press **Play in Editor**, click the game view and hold **W**. Steer with **A** and **D**.

![Driving toward the walls](/docs/assets/racing-tutorial/02-drive-track.png)

## 5. The lap widget

Create a widget named `LapHud` as in [Game UI and HUD widgets](./game-ui). It has two rows:

| Row | Contents |
|---|---|
| Lap | the text `Lap ` and a text linked to a **Text** parameter named `lap` |
| Speed | the text `Speed at the line: `, a text linked to a **Text** parameter named `speed`, and the text ` m/s` |

Give `lap` the default `0` and `speed` the default `-`.

## 6. The lap counter

Create a Blueprint class named `LapCounter` ([Blueprint basics](./blueprint-basics)) and wire this graph:

| Node | Wiring |
|---|---|
| **On BeginOverlap** | **Body** to **Add Points** |
| **Add Points** | **points** is 1. Its **exec_out** goes to the first **Set Text** |
| **Set Text** | **name** is `lap`. **value** comes from **Get Score**; the editor adds the number to text conversion on the wire |
| second **Set Text** | runs after the first. **name** is `speed` |
| speed value | **other** of the overlap event, then **Cast To VehicleComponent**, **Get Forward Speed**, **Floor**, **number_to_string** |

![The graph of the lap counter](/docs/assets/racing-tutorial/04-lap-graph.png)

**other** is whatever entered the trigger, here the car. That is why the speed is read when the car crosses the line.

## 7. Put it on the finish line

Place `LapCounter` in the level at position 0, 0.5, −6, over the finish line, and add three components to it:

| Component | Settings |
|---|---|
| **ColliderComponent** | **Is Trigger** on, half extents 7.75, 1, 0.3 |
| **ScoreComponent** | none; its score is the lap count |
| **WidgetComponent** | **Widget Asset** `LapHud`, **Enabled** on |

![The lap counter and its components](/docs/assets/racing-tutorial/05-lap-object.png)

## 8. Cross the line

Press **Play in Editor** and drive over the line. The counter goes to **1** and the speed appears. The first crossing starts lap 1.

![Lap 1 and the speed, with the car stopped at the far wall](/docs/assets/racing-tutorial/06-lap-hud.png)

To test without driving, set **Throttle** to 0.4 on the car's **VehicleComponent** before you play, and set it back to 0 afterwards. The picture above was made this way.

## Known limits

- The counter counts every time the car enters the trigger, also backwards. A real race needs a second trigger halfway round that must be passed first.
- A full lap was not driven, so the step from 1 to 2 was not checked.
- In the latest check, key presses sent by a script did not move the car, so driving with the keyboard was not confirmed again.
- A speed that follows the car all the time was not built. **Player** (the game node) returns no object in this level.
- The game view can show faint trails behind a moving car.

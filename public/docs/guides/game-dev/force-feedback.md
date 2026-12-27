---
title: "Force Feedback from Blueprints"
description: "Drive a steering wheel's motor and a gamepad's rumble from a Blueprint graph"
category: "game-dev"
position: 33
icon: "Vibrate"
lastUpdated: "2026-12-25"
---

# Force feedback from Blueprints

Blueprints can push a steering wheel's motor (constant force, centering spring, damper, vibration, crash jolt) and rumble a gamepad.

> **A wheel is a motor next to a person.** Keep the strength low while you tune, keep hands clear of a direct-drive wheel, and test with a gamepad first.

## 1. Create a class

In the Files panel, right-click and choose **New > Blueprints > Blueprint Class**, then open it.

![New Blueprint Class](/docs/assets/force-feedback/01-new-blueprint-class.png)

![The empty Event Graph](/docs/assets/force-feedback/02-empty-event-graph.png)

## 2. Find the nodes

Right-click the graph and search `feedback`. They are in the **Force Feedback** group.

![The Force Feedback nodes](/docs/assets/force-feedback/03-palette-force-feedback.png)

## 3. Wire a starting setup

- **On BeginPlay** → **Set Centering Spring** (strength 0.3, center 0) → **Set Damper** (strength 0.1).
- **On input::horn.triggered** → **Set Gamepad Rumble** (low 0.2, high 0.5, seconds 0.3). This needs the [horn action](./input-actions).

![The wired graph](/docs/assets/force-feedback/04-graph-wired.png)

## 4. Compile for the VM

Open the gear menu and switch **Compile Mode: Rust** to VM. With Rust mode, a graph using On BeginPlay fails to compile.

![The compile mode setting](/docs/assets/force-feedback/05-compile-mode.png)

Press **Compile**.

![Compiled](/docs/assets/force-feedback/06-compiled.png)

A spring, damper or constant force stays on until you change or stop it: the engine keeps sending it to the wheel while the game ticks. Vibration and rumble take a time in seconds.

**Not checked:** the class was compiled but not placed in a level or played, so no force was sent to a wheel or gamepad while writing this.

## 5. Set the strength

**Project Settings > Plugins > Input > Force Feedback**.

![Force feedback settings](/docs/assets/force-feedback/07-force-feedback-settings.png)

| Setting | Default | What it limits |
|---|---|---|
| Wheel Strength | 0.3 | All wheel forces together |
| Crash Strength | 0.6 | A crash jolt |
| Rumble Strength | 0.6 | Gamepad motors |
| Invert Constant Force | off | For a wheel that pushes the other way |

## Node reference

| Node | Inputs |
|---|---|
| Set Constant Force | force, −1 to 1 |
| Set Centering Spring | strength, center |
| Set Damper | strength |
| Set Wheel Vibration | strength, frequency (1–200), seconds |
| Set Gamepad Rumble | low, high, seconds |
| Play Crash Jolt | force, shake, seconds (at most 0.4) |
| Stop ... / Stop All Forces | stop one effect or all |
| Has Force Feedback, Is Force Feedback Active | ask the device |
| Set / Get Player Force Strength | the player's own setting, which only lowers |

## Safety limits and known limits

- A force that starts fades in over 0.3 s. A crash jolt does not fade in; the next can start 0.3 s after it ends.
- Forces stop if the game stops ticking for 250 ms, on leaving the level, and (Windows) when the window loses focus.
- Effects have been tried on a Logitech G29 on Windows. Force feedback on Linux has never been run, and gamepad rumble has never been run. macOS has none.

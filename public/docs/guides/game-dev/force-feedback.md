---
title: "Force Feedback from Blueprints"
description: "Drive a steering wheel's motor and a gamepad's rumble from a Blueprint graph"
category: "game-dev"
position: 33
icon: "Vibrate"
lastUpdated: "2026-12-29"
---

# Force feedback from Blueprints

**Force feedback** is what a player feels in their hands: a steering wheel that pushes back, or a gamepad that shakes. Blueprints can push a steering wheel's motor (constant force, centering spring, damper, vibration, crash jolt) and rumble a gamepad. This guide wires a starting setup in a Blueprint class, then shows how to limit its strength.

> **A wheel is a motor next to a person.** Keep the strength low while you tune, keep hands clear of a direct-drive wheel, and test with a gamepad first.

A **direct-drive wheel** is one whose rim sits on the motor shaft, without gears or belts in between.

Think of driving a real car. In a corner the wheel pulls back toward the middle. On gravel it shakes. When you hit a wall, it kicks. Each of these is one effect, and a good setup uses several at once. You choose by what the player should feel:

| Effect | What the player feels |
|---|---|
| Constant force | A steady push to the left or right |
| Centering spring | A pull toward a chosen position, such as straight ahead |
| Damper | Resistance to turning the wheel |
| Vibration | Shaking |
| Crash jolt | One short kick with shaking |

## 1. Create a class

The nodes need a Blueprint graph to live in. In the Files panel, right-click and choose **New > Blueprints > Blueprint Class**, then open it.

![New Blueprint Class](/docs/assets/force-feedback/01-new-blueprint-class.webp)

![The empty Event Graph](/docs/assets/force-feedback/02-empty-event-graph.webp)

## 2. Find the nodes

Right-click the graph and search `feedback`. The nodes are in the **Force Feedback** group.

![The Force Feedback nodes](/docs/assets/force-feedback/03-palette-force-feedback.webp)

## 3. Wire a starting setup

This setup gives the wheel a light feel from the start and rumbles the gamepad when the horn is used.

- Connect **On BeginPlay** → **Set Centering Spring** (strength 0.3, center 0) → **Set Damper** (strength 0.1). A center of 0 is straight ahead.
- Connect **On input::horn.triggered** → **Set Gamepad Rumble** (low 0.2, high 0.5, seconds 0.3). This needs the [horn action](./input-actions). **low** drives the heavy motor of the gamepad and **high** the light one.

![The wired graph](/docs/assets/force-feedback/04-graph-wired.webp)

## 4. Compile for the VM

A Blueprint can be compiled in two modes. In Rust mode, a graph using On BeginPlay fails to compile, so use the VM (virtual machine) mode. Open the gear menu and switch **Compile Mode: Rust** to VM.

![The compile mode setting](/docs/assets/force-feedback/05-compile-mode.webp)

Press **Compile**.

![Compiled](/docs/assets/force-feedback/06-compiled.webp)

A spring, damper or constant force stays on until you change or stop it, because the engine keeps sending it to the wheel while the game ticks. A **tick** is one update step of the running game. Vibration and rumble take a time in seconds.

**Not checked:** the class was compiled but not placed in a level or played, so no force was sent to a wheel or gamepad while writing this.

## 5. Set the strength

The project settings cap how strong effects can be, whatever a graph asks for. Open **Project Settings > Plugins > Input > Force Feedback**.

![Force feedback settings](/docs/assets/force-feedback/07-force-feedback-settings.webp)

The settings and their defaults are below.

| Setting | Default | What it limits |
|---|---|---|
| Wheel Strength | 0.3 | All wheel forces together |
| Crash Strength | 0.6 | A crash jolt |
| Rumble Strength | 0.6 | Gamepad motors |
| Invert Constant Force | off | For a wheel that pushes the other way |

## Node reference

The table below lists each node with its inputs.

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

A constant force of −1 is full to the left and 1 is full to the right. The vibration frequency is in hertz (Hz). For vibration and rumble, 0 seconds means until you stop the effect. **Set Player Force Strength** is meant for an options menu, so that a player can turn forces down.

## Safety limits and known limits

- A force that starts fades in over 0.3 s. A crash jolt does not fade in; the next can start 0.3 s after it ends.
- Forces stop if the game stops ticking for 250 ms, on leaving the level, and (Windows) when the window loses focus.
- Effects have been tried on a Logitech G29 on Windows. Force feedback on Linux has never been run, and gamepad rumble has never been run. macOS has none.

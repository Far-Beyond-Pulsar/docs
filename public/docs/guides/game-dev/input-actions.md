---
title: "Input Actions and Mappings"
description: "Bind keyboard, gamepad and steering wheel controls to actions your Blueprints hear"
category: "game-dev"
position: 31
icon: "Keyboard"
lastUpdated: "2026-12-25"
---

# Input actions and mappings

An **input action** is something the player can do, such as sound the horn. An **input mapping** says which keys, buttons or axes do it. Blueprints listen to the action, so you can change keys without touching a graph.

This guide makes a `horn` action on the H key.

## 1. Create the action

Open the Files panel (**Ctrl+Space**), right-click an empty area and choose **New > Input > Input Action**.

![The New > Input menu](/docs/assets/input/01-new-input-menu.png)

Open the new file. A banner saying the action was given an id is expected for a new one.

![The action editor](/docs/assets/input/02-action-editor.png)

## 2. Name it and choose when it fires

Set **Script name** to `horn`. **Reports** stays **Bool** for a button. Press **Add trigger** and choose **Pressed**, so it fires once per press. With no trigger it fires every frame the key is held. The Preview shows what will happen.

![The trigger list](/docs/assets/input/03-add-trigger.png)

Press **Save**.

![The saved action](/docs/assets/input/04-action-saved.png)

## 3. Create a mapping

Right-click again and choose **New > Input > Input Mapping**, then open it. The left list holds every action in the project and its plugins.

![The empty mapping editor](/docs/assets/input/05-mapping-editor.png)

## 4. Bind a key

Search `horn` and double-click it. A binding appears with no key yet, and the Issues panel says so.

![A binding with no key](/docs/assets/input/06-binding-added.png)

Click **Choose a key**. Search the list, or press **Listen for input** and use the control you want.

![The key picker](/docs/assets/input/07-key-picker.png)

Gamepad and steering wheel controls are in the same list. Searching `wheel` shows the wheel's **Steering**, **Throttle Pedal**, **Brake Pedal** and **Clutch Pedal** (and the mouse wheel).

![Wheel controls in the key picker](/docs/assets/input/08-key-picker-wheel.png)

Pick **H** and press **Save**.

![The finished mapping](/docs/assets/input/09-mapping-saved.png)

## 5. Give the mapping to the player

A mapping is active when an object with a **PlayerInputComponent** names it in **Mapping**. A level's World Settings, or the project default below, can also give one to the player. The [vehicle guide](./vehicles) shows the Mapping field on a car.

## 6. Hear it in a Blueprint

In a class graph, right-click and search `horn`. There are events **On input::horn.started**, **.ongoing**, **.triggered**, **.completed** and **.canceled**, with `value`, `x`, `y`, `z`, `elapsed` and `triggered_for` outputs. The [force feedback guide](./force-feedback) uses `.triggered`.

## Steering wheel settings

**Project Settings > Plugins > Input** holds the default mapping, game controllers on or off, and the wheel: range, steering lock, dead zones, pedal travel, which axis each control uses, and which device to read.

![Steering wheel settings](/docs/assets/input/10-steering-wheel-settings.png)

| Platform | Wheels |
|---|---|
| Windows | Read through DirectInput. Reading has been tried with a Logitech G29; other layouts are untested |
| Linux | Read through `/dev/input` (your user needs the `input` group) |
| macOS | No wheel is read |

## Known limits

- One wheel at a time.
- A generic wheel may put a pedal on the wrong axis; set the axis in the settings.
- Firing the action in Play was not checked for this guide.

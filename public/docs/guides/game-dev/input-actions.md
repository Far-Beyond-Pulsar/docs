---
title: "Input Actions and Mappings"
description: "Bind keyboard, gamepad and steering wheel controls to actions your Blueprints hear"
category: "game-dev"
position: 31
icon: "Keyboard"
lastUpdated: "2026-12-31"
---

# Input actions and mappings

An **input action** is something the player can do, such as sound the horn. An **input mapping** says which keys, buttons or axes do it. An **axis** is a control with a range of positions, such as a pedal or a stick. This guide makes a `horn` action on the H key.

The two are separate assets for a reason. Your Blueprints listen to the action and never to a key, so you can change keys without touching a graph. You make the action first, then the mapping that binds a key to it. Last, you give the mapping to the player.

## 1. Create the action

Open the Files panel (**Ctrl+Space**), right-click an empty area and choose **New > Input > Input Action**.

![The New > Input menu](/docs/assets/input/01-new-input-menu.webp)

Open the file you made. A banner says that the action was given an id. That message is expected for an action you have just made.

![The action editor](/docs/assets/input/02-action-editor.webp)

## 2. Name it and choose when it fires

Set **Script name** to `horn`. Leave **Reports** on **Bool**, which is the choice for a button because a button is either down or not.

A **trigger** is the rule for when the action fires. With no trigger, the action fires every frame that the key is held. A horn should fire once per press, so press **Add trigger** and choose **Pressed**. The **Preview** shows what will happen.

![The trigger list](/docs/assets/input/03-add-trigger.webp)

An action is silent while a script has paused the game. For an action that a pause menu needs, turn on **Works when paused**. The horn does not need it.

Press **Save**.

![The saved action](/docs/assets/input/04-action-saved.webp)

## 3. Create a mapping

Right-click again, choose **New > Input > Input Mapping** and open the file. The list on the left holds every action in the project and its plugins.

![The empty mapping editor](/docs/assets/input/05-mapping-editor.webp)

## 4. Bind a key

To **bind** a key is to attach it to an action. Search for `horn` and double-click it. A **binding** appears with no key, and the Issues panel says so.

![A binding with no key](/docs/assets/input/06-binding-added.webp)

Click **Choose a key**. Search the list, or press **Listen for input** and use the control you want.

![The key picker](/docs/assets/input/07-key-picker.webp)

Gamepad and steering wheel controls are in the same list. Searching for `wheel` shows the **Steering**, **Throttle Pedal**, **Brake Pedal** and **Clutch Pedal** of a steering wheel, and also the mouse wheel.

![Wheel controls in the key picker](/docs/assets/input/08-key-picker-wheel.webp)

A phone or tablet has touch controls instead of keys. The keys that start with **Touch** are the sticks and buttons that a widget draws on the screen (see [Game UI](./game-ui)). **Listen for input** does not hear them, so pick them from the list.

Pick **H** and press **Save**.

![The finished mapping](/docs/assets/input/09-mapping-saved.webp)

## 5. Give the mapping to the player

A mapping does nothing until it is active. It is active when an object with a **PlayerInputComponent** names it in **Mapping**. The World Settings of a level, or the project default described below, can also give a mapping to the player. The [vehicle guide](./vehicles) shows the **Mapping** field on a car.

## 6. Hear it in a Blueprint

In a class graph, right-click and search for `horn`. There are five events: **On input::horn.started**, **.ongoing**, **.triggered**, **.completed** and **.canceled**. Each has the outputs `value`, `x`, `y`, `z`, `elapsed` and `triggered_for`. The [force feedback guide](./force-feedback) uses `.triggered`.

For one press of a key, **.triggered** is the one you want. The others matter when a press takes time, such as a bow that is drawn: **.started** when the key goes down, **.ongoing** while it is held, **.completed** when the action ends after it fired and **.canceled** when the key is let go before it fired.

To test the horn, connect **On input::horn.triggered** to **print_string**, place the class in a level, press **Play in Editor**, click the view and press **H**.

## Let players change their keys

A controls menu lets players choose their own keys. The nodes for it are in the **Input** category of the palette.

An action can have several keys, such as **Space** and a gamepad button for a jump. The player changes one of them at a time. Each is a **slot**, which has a name made of the device and, where the key gives a direction, that direction. A `Move` action on WASD and the left stick has the slots `Keyboard.Up`, `Keyboard.Left`, `Keyboard.Down`, `Keyboard.Right` and `Gamepad`. A second key that does the same has a number, such as `Keyboard.Up.2`.

| Node | What it does |
|---|---|
| **Get Binding Slots** | Lists the slots of an action, by the script name of the action |
| **Get Bound Key** | Gives the key in a slot, such as `Keyboard.KeyJ` |
| **Get Key Label** | Gives the name of a key to show on screen, such as `J` |
| **Get Pressed Key** | Gives the key that the player has just pressed, or nothing |
| **Bind Key** | Puts a key in a slot |
| **Get Key Users** | Lists the actions that already use a key |
| **Get Binding Conflicts** | Lists the other actions that share a key with an action |
| **Reset Binding** and **Reset All Bindings** | Bring back the keys of your mapping |

For one row of the menu, show the label of the bound key on a button. When the player clicks the button, ask **Get Pressed Key** every frame until it gives a key, then pass that key to **Bind Key**. The first question starts the listening, so a key that is already down is not reported.

**Bind Key** answers false when the slot cannot take the key, and the log says why. A slot takes keys of its own device, and the keyboard and the mouse count as one device. A slot for a whole stick takes only another stick.

Two actions on one key both hear it, which players rarely expect. **Bind Key** still puts the key in the slot, so check for a conflict. Before you bind, ask **Get Key Users** which actions have the key. After you bind, ask **Get Binding Conflicts** which other actions now share a key with yours. To undo the change, put the old key back with **Bind Key**. An entry that has its own trigger, such as a hold, is not a conflict, because the trigger tells the two apart.

The choice is saved at once and comes back at the next start, in Play and in a packaged game. It applies in every mapping that uses the action, so a pause key that the player changes on foot is also changed in the car.

## Steering wheel settings

Wheels differ in their range and in how they number their controls, so you can adjust them. **Project Settings > Plugins > Input** holds the default mapping and turns game controllers on or off.

The same page holds the wheel settings. They are the range, steering lock, dead zones, pedal travel, which axis each control uses and which device to read. A **dead zone** is a small range of movement that the engine ignores.

![Steering wheel settings](/docs/assets/input/10-steering-wheel-settings.webp)

Support for wheels depends on the platform, as the table shows.

| Platform | Wheels |
|---|---|
| Windows | Read through DirectInput. Reading has been tried with a Logitech G29. Other layouts are untested |
| Linux | Read through `/dev/input` (your user needs the `input` group) |
| macOS | No wheel is read |

## Known limits

- The engine reads one wheel at a time.
- A generic wheel may put a pedal on the wrong axis. In that case, set the axis in the settings.
- Firing the action in Play was not checked for this guide.
- The nodes for changing keys were checked with automated tests, not with a finished menu.

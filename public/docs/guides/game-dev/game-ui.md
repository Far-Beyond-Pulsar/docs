---
title: "Game UI and HUD Widgets"
description: "Design a widget, give it a parameter and show it on screen"
category: "game-dev"
position: 22
icon: "LayoutDashboard"
lastUpdated: "2026-12-30"
---

# Game UI and HUD widgets

Games show information such as a score or a health bar on top of the picture. This overlay is often called a **HUD** (heads-up display). In Pulsar, a **widget** (`.widget` file) is a piece of screen UI, made of parts such as panels, text, images, buttons and sliders. A **WidgetComponent** on an object puts a widget on screen.

This guide makes a score label. You design the widget, give it a value that the game can change, and then show it.

## 1. Create a widget

In **Files**, right-click and choose **New > UI > Widget**.

![The New menu with Widget](/docs/assets/game-ui/01-new-widget-menu.png)

The editor creates the file in the `ui` folder. Double-click it.

![The widget file](/docs/assets/game-ui/02-widget-file.png)

The widget editor has these areas:

| Area | What it is for |
|---|---|
| **Palette** | The parts you can add |
| **Hierarchy** | The parts in the widget and how they nest |
| **Designer** | The screen you lay them out on, 1920 × 1080 by default |
| **Parameters** | Values that the game can change |
| **Issues** | Problems with the widget |
| **Details** | Settings of the selected part |

![The widget editor](/docs/assets/game-ui/03-widget-editor.png)

## 2. Add text

Drag **Text** from the Palette onto the Designer.

![Text on the designer](/docs/assets/game-ui/04-text-added.png)

In **Details**, set **Content > Text** to `score 0` and **Font > Size** to `64`.

![Styled text](/docs/assets/game-ui/05-text-styled.png)

## 3. Add a parameter

Text that you type into the widget is fixed. A **parameter** is a value that the game can change while it runs, so the label can show the latest score. In **Parameters**, click **+ Add** and choose **Text**.

![Parameter types](/docs/assets/game-ui/06-add-parameter.png)

A parameter does nothing until a property is linked to it. Open the menu (three dots) beside **Content > Text**, choose **Link to parameter** and then your parameter.

![The property menu](/docs/assets/game-ui/07-property-menu.png)

![Linking to the parameter](/docs/assets/game-ui/08-link-to-parameter.png)

Name the parameter `score`, set its default value to `score 0` and click **Save**. The parameter's **Drives** list shows the property that the parameter controls.

![Linked and saved](/docs/assets/game-ui/09-linked-and-saved.png)

## 4. Put it on screen

Go back to the level, select any object and add a **WidgetComponent** with the **+** on Components.

![WidgetComponent](/docs/assets/game-ui/10-widget-component.png)

Under **Widget Asset**, choose your widget. The list also has the example widgets that come with the UI plugin.

![Choosing the widget](/docs/assets/game-ui/11-choose-widget.png)

Tick **Enabled**, which is off on a new component. The label appears in the viewport. Save the level.

![The label in the viewport](/docs/assets/game-ui/12-hud-in-viewport.png)

## Changing it from a game

The widget does not look at your game by itself. Your Blueprint tells it when a value changed:

1. Put the WidgetComponent and a **ScoreComponent** on the same class.
2. Add the event that reports the change, which is **On ScoreChanged** for a score.
3. Connect it to the node **Set Text** of the WidgetComponent. Its **name** is the parameter, here `score`, and its **value** is the new text.

**Set Number** does the same for a number, such as how full a health bar is. The [racing tutorial](./racing-tutorial) builds a lap counter this way and shows the finished graph.

The texts of a widget can be shown in several languages without changing the widget. See [Translate your game](./translate-your-game).

## Menus with a keyboard or gamepad

A player without a mouse needs to see which button is chosen and to move between buttons. The **focus** is that choice. At most one button has it at a time, and a ring is drawn around that button.

To make a menu work with a keyboard or gamepad:

1. In the widget editor, select the button that the menu starts on. In **Details**, tick **Navigation > Focused first**.
2. In your Blueprint, call **Set Input Mode** with `UI` when the menu opens, and with `Game` when it closes. In `UI` mode the game does not read the controls, so moving through the menu does not also move your character.
3. Handle each button's **Clicked** event. A mouse click and a press of the focused button raise the same event.

| Keyboard | Gamepad | What it does |
|---|---|---|
| Arrow keys | D-pad or left stick | Moves to the nearest button in that direction |
| Tab and Shift+Tab | | Moves to the next or previous button |
| Enter or Space | Bottom face button | Presses the focused button |
| Escape | Right face button | Raises **On Back** on the widget |

**On Back** is where you close a menu or return to the one before it.

The editor picks the nearest button for each direction. To choose yourself, set **Up**, **Down**, **Left** or **Right** under **Details > Navigation** to the name of a button. The value `stop` keeps the focus where it is, and `wrap` goes round to the far side. To change how the focus looks, set **Style > Focused** and the **Focus ring** colour and width. Choose **Focused** in the designer toolbar to preview them.

A script can also move the focus. **Set Focus** takes a button name, and an empty name means the first button. **Clear Focus** removes the focus, and **Get Focus** returns the name of the focused button. Outside `UI` mode nothing takes the focus unless a script sets it.

Gamepads are read by the input plugin. A project without that plugin has keyboard navigation only.

## Known limits

- Only buttons can have the focus. A check box or slider cannot be changed with a keyboard or gamepad.

- **Enabled** is off on a new WidgetComponent, so nothing shows until you tick it.
- Sliders, world-space widgets and screen anchoring of the component are not covered here.

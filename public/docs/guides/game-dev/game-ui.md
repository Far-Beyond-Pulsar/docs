---
title: "Game UI and HUD Widgets"
description: "Design a widget, give it a parameter and show it on screen"
category: "game-dev"
position: 22
icon: "LayoutDashboard"
lastUpdated: "2026-12-29"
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

## Known limits

- **Enabled** is off on a new WidgetComponent, so nothing shows until you tick it.
- Buttons, sliders, world-space widgets and screen anchoring of the component are not covered here.

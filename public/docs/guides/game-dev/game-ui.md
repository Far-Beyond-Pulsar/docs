---
title: "Game UI and HUD Widgets"
description: "Design a widget, give it a parameter and show it on screen"
category: "game-dev"
position: 22
icon: "LayoutDashboard"
lastUpdated: "2026-12-25"
---

# Game UI and HUD widgets

A **widget** (`.widget` file) is a piece of screen UI: panels, text, images, buttons, sliders and more. A **WidgetComponent** on an object puts it on screen. This guide makes a score label.

## 1. Create a widget

In **Files**, right-click and choose **New > UI > Widget**.

![The New menu with Widget](/docs/assets/game-ui/01-new-widget-menu.png)

The file is created in the `ui` folder. Double-click it.

![The widget file](/docs/assets/game-ui/02-widget-file.png)

The editor has the **Palette**, the **Hierarchy**, the **Designer** (1920 × 1080 by default), **Parameters**, **Issues** and **Details**.

![The widget editor](/docs/assets/game-ui/03-widget-editor.png)

## 2. Add text

Drag **Text** from the Palette onto the Designer.

![Text on the designer](/docs/assets/game-ui/04-text-added.png)

In **Details**, set **Content > Text** to `score 0` and **Font > Size** to `64`.

![Styled text](/docs/assets/game-ui/05-text-styled.png)

## 3. Add a parameter

A parameter is a value the game can change. In **Parameters** click **+ Add** and choose **Text**.

![Parameter types](/docs/assets/game-ui/06-add-parameter.png)

Open the menu (three dots) beside **Content > Text** and choose **Link to parameter**, then your parameter.

![The property menu](/docs/assets/game-ui/07-property-menu.png)

![Linking to the parameter](/docs/assets/game-ui/08-link-to-parameter.png)

Name the parameter `score`, set its default value to `score 0`, and click **Save**. The parameter's **Drives** list shows the property it controls.

![Linked and saved](/docs/assets/game-ui/09-linked-and-saved.png)

## 4. Put it on screen

Go back to the level, select any object and add a **WidgetComponent** (the **+** on Components).

![WidgetComponent](/docs/assets/game-ui/10-widget-component.png)

Under **Widget Asset**, choose your widget. The list also has the example widgets that come with the UI plugin.

![Choosing the widget](/docs/assets/game-ui/11-choose-widget.png)

Tick **Enabled**. The label appears in the viewport. Save the level.

![The label in the viewport](/docs/assets/game-ui/12-hud-in-viewport.png)

## Changing it from a game

The UI plugin's notes describe Blueprint nodes to set and read a widget's parameters, and `set_number` and `set_text` on WidgetComponent. Updating a label from a running game was not tested for this page.

## Known limits

- **Enabled** is off on a new WidgetComponent, so nothing shows until you tick it.
- Buttons, sliders, world-space widgets and screen anchoring of the component are not covered here.

---
title: "Game UI and HUD Widgets"
description: "Design a widget, show it on screen and make menus with buttons, sliders, lists and text inputs"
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

## Sliders, check boxes, text inputs and lists

An options menu needs parts that hold a value, such as the volume or the name of the player. Five parts in the Palette do this. This page calls them **controls**.

| Control | What the player does | Its value |
|---|---|---|
| **Slider** | Drags the handle, or clicks where it should go | A number between **Minimum** and **Maximum** |
| **Check Box** | Clicks it | Ticked or not |
| **Text Input** | Clicks it and types | Text |
| **Combo Box** | Clicks it and picks an option from the list that opens | The number of the option, from 0 |
| **Scroll Box** | Turns the mouse wheel over it, or drags its scrollbar | How far it is scrolled |

A slider moves smoothly by default. To make it stop at round values, set its **Step** in **Details**. With a step of `5`, a slider from 0 to 100 stops at 0, 5, 10 and so on. To limit how much a player can type, set **Longest text** on the text input. The value `0` means no limit.

A text input supports the usual editing: selecting with the mouse or with Shift, moving by words, and copying, cutting and pasting. A text input with **Password** ticked shows dots, and its text cannot be copied.

Write the options of a combo box in **Options**, one on each line. **Selected** is the option it starts with, and `-1` means none. The list opens under the combo box, or above it when there is no room below, and it shows up to eight options at once. The player can scroll to the others. **Highlight color** is drawn behind the option that the pointer or the keys are on.

A scroll box shows part of a long column or row, such as a list of levels. Add its content as children. It does not scroll further than its content goes.

### React to a change

Each control has its own events in the palette of a Blueprint, under the WidgetComponent. The name of the control comes first, for example **Volume Changed**.

| Event | When it runs | What it carries |
|---|---|---|
| **Changed** | Each time the player changes the value: all along a drag, at each character, and as a box scrolls | The new value |
| **Committed** | Once, when the player is done: lets go of the slider, presses Enter in the text input, or leaves it after a change | The value |

Use **Changed** for something the player should hear or see at once, such as the volume. Use **Committed** for work that should not run many times, such as saving a file. A check box, a combo box and a scroll box have only **Changed**.

If you set an **Action** on a control, the WidgetComponent also raises **On Action** when a slider or text input is committed and when a check box or combo box changes, as it does for a clicked button.

### Read and set the value

The same palette group has a **Set** and a **Get** node for each control. Use **Set** when the menu opens, to show the options that the player has now. It raises no event, so your Blueprint does not react to its own change.

You can also link the value of a control to a [parameter](#3-add-a-parameter): **Value** of a slider, **Checked** of a check box, **Text** of a text input, **Selected** of a combo box or **Scroll offset** of a scroll box. The control then sets the parameter, and everything else that the parameter drives follows. For example, a number parameter linked to both a slider and a progress bar makes the bar follow the slider.

### From Rust

A Rust class reads what the player did each frame with `WidgetComponent::events`. It returns the events of the last frame in order, each with the name of the button or control as it is in the **Hierarchy**. The class below shows the volume it knows when the game starts, and then handles a slider, a button and the back key. See [Writing game code in Rust](../rust-game-code) for how a class is made.

```rust
use crate::plugins::WidgetComponent;
use pulsar::prelude::*;

#[pulsar::class(requires(WidgetComponent))]
pub struct OptionsMenu {
    #[property]
    pub volume: f64,
    closed: bool,
}

impl Class for OptionsMenu {
    fn begin_play(&mut self, cx: &mut Cx) {
        let Some(menu) = cx.component::<WidgetComponent>() else {
            return;
        };
        let _ = WidgetComponent::set_slider_value(cx.world, menu, "Volume".into(), self.volume);
    }

    fn tick(&mut self, cx: &mut Cx, _delta_seconds: f32) {
        let Some(menu) = cx.component::<WidgetComponent>() else {
            return;
        };
        for event in WidgetComponent::events(cx.world, menu) {
            if let Some(volume) = event.changed("Volume").and_then(|value| value.as_f64()) {
                self.volume = volume;
            }
            if event.clicked("Close") || event.is_back() {
                self.closed = true;
            }
        }
    }
}
```

An event is there for one frame only, so ask for the events in every `tick`. `changed` and `committed` return the new value when the named control raised that event. Read it with `as_f64` for a slider or scroll box, `as_bool` for a check box, `as_str` for a text input and `as_i64` for a combo box.

You can also read and set a value at any time. The table lists the functions, which take the name of the control.

| Control | Set | Get |
|---|---|---|
| Slider | `set_slider_value` | `get_slider_value` |
| Check box | `set_checked` | `is_checked` |
| Text input | `set_input_text` | `get_input_text` |
| Combo box | `set_selected_option` | `get_selected_option` |
| Scroll box | `set_scroll_offset` | `get_scroll_offset` |

A value that you set before the widget has loaded is kept until it has.

## Menus with a keyboard or gamepad

A player without a mouse needs to see which button or control is chosen and to move between them. The **focus** is that choice. At most one button or control has it at a time, and a ring is drawn around it.

To make a menu work with a keyboard or gamepad:

1. In the widget editor, select the button or control that the menu starts on. In **Details**, tick **Navigation > Focused first**.
2. In your Blueprint, call **Set Input Mode** with `UI` when the menu opens, and with `Game` when it closes. In `UI` mode the game does not read the controls, so moving through the menu does not also move your character.
3. Handle each button's **Clicked** event. A mouse click and a press of the focused button raise the same event.

| Keyboard | Gamepad | What it does |
|---|---|---|
| Arrow keys | D-pad or left stick | Moves to the nearest button or control in that direction |
| Left and right arrow keys, on a slider | D-pad or left stick, left and right | Moves the slider by its **Step**, or by a twentieth of its range without one |
| Tab and Shift+Tab | | Moves to the next or previous button or control |
| Enter or Space | Bottom face button | Presses the focused button, ticks the focused check box or opens the list of the focused combo box |
| Page Up and Page Down | Right stick | Scrolls a scroll box |
| Escape | Right face button | Raises **On Back** on the widget |

While the list of a combo box is open, up and down move through its options, Enter or the bottom face button picks one, and Escape or the right face button closes the list without a change. **On Back** is not raised then.

A scroll box scrolls by itself to show the button or control that gets the focus. From outside the box, the directions lead only to what it shows at that moment. From inside it, they go through all of its content first. Page Up, Page Down and the right stick work in `UI` mode. They scroll the box that holds the focus, or the first scroll box of the topmost widget when the focus is not in one.

A vertical slider uses up and down instead of left and right. While a text input has the focus, the keyboard types into it. The left and right arrow keys then move inside the text, Space types a space, and Enter commits the text. Use Tab or the up and down arrow keys to leave it.

**On Back** is where you close a menu or return to the one before it.

The engine picks the nearest button or control for each direction. To choose yourself, set **Up**, **Down**, **Left** or **Right** under **Details > Navigation** to the name of a button or control. The value `stop` keeps the focus where it is, and `wrap` goes round to the far side. To change how the focus looks, set **Style > Focused** and the **Focus ring** colour and width. Choose **Focused** in the designer toolbar to preview them.

A script can also move the focus. **Set Focus** takes the name of a button or control, and an empty name means the first one. **Clear Focus** removes the focus, and **Get Focus** returns the name of what has it. Outside `UI` mode nothing takes the focus unless a script sets it or the player clicks a text input.

Gamepads are read by the input plugin. A project without that plugin has keyboard navigation only.

## Make your own loading screen

While a level loads, the game shows a dark picture with a progress bar. You do not have to do anything for it. To show your own picture instead, put a widget on the **game instance**, the object that stays while levels change. Its widgets are drawn over the built-in loading screen, and all other widgets are hidden.

1. Make a Blueprint class, implement the **Game Instance** trait in it, and choose the class under **Project Settings > Game > Game Instance**.
2. Make a widget that fills the screen, with a number parameter named `progress` that drives your progress bar.
3. Add a **WidgetComponent** with that widget to the class. Leave **Enabled** off.
4. In the class's Blueprint, add the event **On Loading Progress**. The engine raises it while a level loads, with the level and a **progress** from 0 to 1.
5. From the event, turn **Enabled** on when **progress** is less than 1 and off when it is 1. Then set the parameter `progress` with **Set Number**.

The last call always has a progress of 1, also when the level could not be loaded, so your screen never stays by mistake. Nothing else in the game runs while the level comes in: **On Tick**, timers and buttons wait. Change your loading screen only in **On Loading Progress**.

Other Blueprints can read the same number with **Get Load Progress**, and **Is Loading Level** says whether a level is loading.

To turn the built-in loading screen off, open **Project Settings > Game** and turn off **Loading Screen**. The game then shows the level while it fills up, and no longer waits for its meshes and textures.

## Known limits

- Your own loading screen appears after the game has prepared its renderer. Before that, a packaged game shows the built-in dark picture with a bar, and a game you run from the project shows a message about the renderer.
- **Enabled** is off on a new WidgetComponent, so nothing shows until you tick it.
- A scroll box cannot be scrolled by dragging its content, only by its scrollbar.
- The mouse wheel also reaches the game when the input mode is `Game`.
- During Play in the editor's Game tab, the editor keeps Tab and Escape: Tab moves on to the next part of the editor, and Escape releases the game. Your game does not hear them there.
- The open list of a combo box is drawn above its own widget, but under a widget that is on top of it.
- The value of a control that is not linked to a parameter is not saved with the level, and it is lost when the object is removed.
- There is no on-screen keyboard, so a player with only a gamepad cannot type.
- Text that needs an input method editor (IME), such as Chinese or Japanese, cannot be typed into a text input.
- Copy and paste work on Windows, macOS and Linux only.
- The **Set** node of a slider does not limit the value to **Minimum** and **Maximum**. The handle stops at the end, but **Get** returns the number that you set.
- World-space widgets and screen anchoring of the component are not covered here.

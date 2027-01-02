---
title: "Game UI and HUD Widgets"
description: "Design a widget, show it on screen and make menus with buttons, sliders, lists and text inputs"
category: "game-dev"
position: 22
icon: "LayoutDashboard"
lastUpdated: "2026-12-31"
---

# Game UI and HUD widgets

Games show information such as a score or a health bar on top of the picture. This overlay is often called a **HUD** (heads-up display). In Pulsar, a **widget** (`.widget` file) is a piece of screen UI, made of parts such as panels, text, images, buttons and sliders. A **WidgetComponent** on an object puts a widget on screen.

This guide makes a score label. You design the widget, give it a value that the game can change, and then show it.

## 1. Create a widget

In **Files**, right-click and choose **New > UI > Widget**.

![The New menu with Widget](/docs/assets/game-ui/01-new-widget-menu.webp)

The editor creates the file in the `ui` folder. Double-click it.

![The widget file](/docs/assets/game-ui/02-widget-file.webp)

The widget editor has these areas:

| Area | What it is for |
|---|---|
| **Palette** | The parts you can add |
| **Hierarchy** | The parts in the widget and how they nest |
| **Designer** | The screen you lay them out on, 1920 × 1080 by default |
| **Parameters** | Values that the game can change |
| **Issues** | Problems with the widget |
| **Details** | Settings of the selected part |

![The widget editor](/docs/assets/game-ui/03-widget-editor.webp)

## 2. Add text

Drag **Text** from the Palette onto the Designer.

![Text on the designer](/docs/assets/game-ui/04-text-added.webp)

In **Details**, set **Content > Text** to `score 0` and **Font > Size** to `64`.

![Styled text](/docs/assets/game-ui/05-text-styled.webp)

## 3. Add a parameter

Text that you type into the widget is fixed. A **parameter** is a value that the game can change while it runs, so the label can show the latest score. In **Parameters**, click **+ Add** and choose **Text**.

![Parameter types](/docs/assets/game-ui/06-add-parameter.webp)

A parameter does nothing until a property is linked to it. Open the menu (three dots) beside **Content > Text**, choose **Link to parameter** and then your parameter.

![The property menu](/docs/assets/game-ui/07-property-menu.webp)

![Linking to the parameter](/docs/assets/game-ui/08-link-to-parameter.webp)

Name the parameter `score`, set its default value to `score 0` and click **Save**. The parameter's **Drives** list shows the property that the parameter controls.

![Linked and saved](/docs/assets/game-ui/09-linked-and-saved.webp)

## 4. Put it on screen

Go back to the level, select any object and add a **WidgetComponent** with the **+** on Components.

![WidgetComponent](/docs/assets/game-ui/10-widget-component.webp)

Under **Widget Asset**, choose your widget. The list also has the example widgets that come with the UI plugin, among them a pause menu (`PauseMenu`) and an inventory (`Inventory`). Both work with a keyboard and a gamepad.

![Choosing the widget](/docs/assets/game-ui/11-choose-widget.webp)

Tick **Enabled**, which is off on a new component. The label appears in the viewport. Save the level.

![The label in the viewport](/docs/assets/game-ui/12-hud-in-viewport.webp)

## Sticks and buttons for touch screens

A phone has no keys, so a widget can draw them. Select a widget node and set **Touch key** to an input key such as `Touch.ButtonA` or `Touch.LeftStick`. A button holds the key down while a finger is on it. Any other widget, such as a round border, is a stick. Then bind the same key in your [input mapping](./input-actions).

On the **WidgetComponent**, tick **Touch Only** to show the widget on Android and iOS only. The default player character already comes with a stick and three buttons. These controls have not been tried on a device yet.

## Changing it from a game

The widget does not look at your game by itself. Your Blueprint tells it when a value changed:

1. Put the WidgetComponent and a **ScoreComponent** on the same class.
2. Add the event that reports the change, which is **On ScoreChanged** for a score.
3. Connect it to the node **Set Text** of the WidgetComponent. Its **name** is the parameter, here `score`, and its **value** is the new text.

**Set Number** does the same for a number, such as how full a health bar is. The [racing tutorial](./racing-tutorial) builds a lap counter this way and shows the finished graph.

Every parameter has a **Set** and a **Get** node in the palette of a Blueprint, under **Parameters** and the parameter's name. A two-number parameter, such as a position or a size, reads as a **Vec2**. A margins parameter holds four numbers, such as the padding of a panel. **Set** takes them as **left**, **top**, **right** and **bottom**, and **Get** returns a **Vec4** in the same order. For corner radii and the offsets of a canvas slot, the four numbers are in the order that **Details** lists them.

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

A vertical slider uses up and down instead of left and right. While a text input has the focus, the keyboard types into it. The left and right arrow keys then move inside the text, Space types a space, and Enter commits the text. Use Tab or the up and down arrow keys to leave it. While it has the focus, no action bound to a keyboard key fires, so typing a name does not move the player.

**On Back** is where you close a menu or return to the one before it. When a sub-menu closes, the focus goes back to the button that opened it. This works for a sub-menu drawn over the menu, one that replaces it and a panel inside the same widget. A sub-menu that you open again starts at its own **Focused first** button. The engine forgets the way back when you call **Set Input Mode** with `Game` or when no menu is left on screen.

The engine picks the nearest button or control for each direction. To choose yourself, set **Up**, **Down**, **Left** or **Right** under **Details > Navigation** to the name of a button or control. The value `stop` keeps the focus where it is, and `wrap` goes round to the far side. To change how the focus looks, set **Style > Focused** and the **Focus ring** colour and width. Choose **Focused** in the designer toolbar to preview them.

A script can also move the focus. **Set Focus** takes the name of a button or control, and an empty name means the first one. **Clear Focus** removes the focus, and **Get Focus** returns the name of what has it. Outside `UI` mode nothing takes the focus unless a script sets it or the player clicks a text input.

Gamepads are read by the input plugin. A project without that plugin has keyboard navigation only.

## Let players change the text size

Some players cannot read small text. Give them two numbers in your options menu, one for the interface and one for subtitles.

| Setting | Range | What it changes |
|---|---|---|
| `accessibility.interface_scale` | 0.75 to 1.5 | Every widget on screen, with its text and controls |
| `accessibility.subtitle_scale` | 0.75 to 2 | The subtitle |

Call **Set Graphics Number** with the name of the setting and the value, where 1 is the normal size. Call **Save Graphics Options** to keep the choice for the next run. **Reset Graphics Options** puts it back. The values that your game starts with are under **Project Settings > Accessibility**.

The change shows in a standalone game. Play in the editor remembers the value but does not apply it. Widgets in the world keep their size. A large interface leaves less room, so check your menus at 1.5.

## Draw lines and curves

Panels, images and text cover most of a menu, but not an underline that draws itself, a route on a map or a gauge of an unusual shape. For these, the Palette has **Path**: a line that you draw point by point.

1. Drag **Path** from the Palette onto the Designer. It starts as a small wave.
2. Drag one of its points to move it. The points are the small squares, and they stop at the grid and in line with each other as widgets do.
3. Double-click the line to add a point. To take one out, hold Alt and click it, or press Delete after clicking it.
4. Hold Ctrl and drag a point to bend the line there. Two round **control points** appear, and the curve leaves the point towards them. Drag one to change the bend. Hold Alt while you drag it to move it without the other.

In **Details**, under **Style**, you choose the colour, the **Width** and whether the ends are round. **Gradient to** fades the colour into another one along the path. Under **Trim**, **Start** and **End** set which part of the line is drawn, from `0` to `1`. When you [animate](#animate-a-widget) **End** from `0` to `1`, the line draws itself. A line can also mark progress: link **End** to a number parameter.

If you have the shape already, paste it into **Content > Path**. It takes SVG path data, the text in the `d` attribute of an SVG file, which drawing programs export. The drawing keeps the size it was made at. To scale it to the box of the widget instead, set **Size** to **Fit**, or to **Stretch** when it should fill the box exactly.

### Move a widget along a path

Any widget can follow a path, such as a marker on a route. In its **Details**, set **Follow path > Path** to the name that the path has in the Hierarchy. The middle of the widget is then on the line, wherever the layout has the widget, and **Position** says how far along it is, from `0` to `1`. Animate **Position** to make the widget travel, and tick **Turn along** to make it point where the line goes. If the line itself should not be seen, set its **Width** to `0`.

## Animate a widget

A menu that appears at once feels abrupt. An **animation** changes a widget over time, such as a menu that slides in and fades up. It is made of **keys**: each key says what a property is at one moment, and the engine fills in the movement between keys. A widget can have several animations, and they are saved in its `.widget` file.

This example makes the panel of a menu slide in from the left. The panel must lie directly on the canvas of the widget, so that it has a position.

1. In the widget editor, click the **Timeline** tab at the bottom, then **New animation**. Type a name for it, here `Show`.
2. Click the ruler at frame `30`, half a second in. The line there is the **playhead**, which marks the moment you see and edit.
3. Select the panel. In **Details**, under **Layout**, click the diamond after its position. This sets a key: at this moment, the panel is where it belongs.
4. Press **Home** in the Timeline to go to the first frame. Drag the panel out of the screen to the left, which sets a second key.
5. Press **Space** in the Timeline to watch it.

The designer now shows the widget at the playhead, and a note at its top left names the animation. To see the widget without the animation, click **Show at rest** in that note.

### Set keys

You can animate most properties, the layout of a widget and its parameters. Properties that are read once, such as **Action** and the navigation settings, cannot be animated.

While the widget has an animation, the button with a diamond stands after each such property in **Details** and after each value in **Parameters**. It adds a key at the playhead with the value shown, or removes the key that is there. **Track** in the Timeline does the same for a property that has no key yet. A **track** is the row that holds the keys of one property.

Once a property has a track, changing it while the animation is shown always sets a key. **Auto Key** decides what happens to the other properties. When it is on, they get a track. When it is off, the widget itself changes.

On the Timeline you can do the following:

| Goal | What to do |
|---|---|
| Select keys | Click one, hold Shift and click more, or drag a box around them |
| Move keys | Drag them. They stop at frames, at markers and at the playhead. Hold Alt to put them anywhere |
| Copy keys to another moment | Press Ctrl+C, move the playhead and press Ctrl+V |
| Add a key | Double-click a track, or press K to key the tracks of the selected widget |
| Delete keys | Press Delete |
| Step through frames | Press `,` and `.` |
| Zoom | Hold Ctrl and turn the mouse wheel. Press F to see all of it |

### Choose how a value moves

With the same speed all the way, a movement looks mechanical. Select a key and choose a shape under **Easing** for the movement from it to the next key:

- **Smooth** goes through the key without a corner. New keys have it.
- **Linear** keeps one speed.
- **Ease in** starts slowly, **Ease out** ends slowly, and **Ease in and out** does both. **Ease out** suits something that arrives, and **Ease in** suits something that leaves.
- **Draw back, then go** and **Overshoot, then settle** go a little past the key and return.
- **Hold** keeps the value until the next key. Text, images, choices and check marks always do this.

### Bring in letters and rows one after another

A title is livelier when its letters fly in one by one, and a list is easier to read when its rows arrive in turn. Keys for every letter would be a lot of work, and they would be wrong again after a translation. One track can move all of them instead, each a little later than the one before.

1. Give the text two keys for what should happen to one letter. For letters that rise into place, key **Translation** under **Render transform** with a value below the text at the start, and with `0, 0` a moment later.
2. Click the name of the track in the Timeline. The bar now has a button that says **As a whole**.
3. Click it and choose **Letters**, **Words** or **Lines**.
4. Set **Delay**, the seconds between one letter and the next.

The same button chooses which part goes first: the first, the last, the middle, both ends, or a mixed order that is the same each time. **Share the delay among all** makes **Delay** the time between the first part and the last. The effect then takes as long for a long word as for a short one, which suits text that is translated.

You can do this with the translation, scale, angle, opacity and colour of a text. For a widget that holds others, such as a vertical box, choose **Children**: each widget inside it then goes through the keys in turn.

The animation must be long enough for the last part to finish. If it is not, **Issues** says so, and its button makes the animation longer.

### Count a number up

A score that counts up says more than one that jumps. Tick **Content > Number** on a text and animate the number. It replaces the text, or stands where the text says `{number}`, as in `Score: {number}`. **Decimals** and **Number format** set how it is written, for example `1,234`.

### Choose how it runs

The right end of the Timeline's bar sets how the animation runs:

- **Length** is its duration in seconds. **Frames per second** only sets the grid that keys land on, and the game always plays the movement smoothly.
- **Play once** stops at the end and keeps the last pose. **Loop** starts again, and **Back and forth** returns the way it came.
- **Game time** slows down with the game. Choose **Real time** for a menu that is open while the game is slowed.
- **Autoplay** plays it whenever the widget appears.

### Play it from a Blueprint

Each animation has its own nodes in the palette of a Blueprint, under the WidgetComponent. They carry its name, here `Show`:

| Node | What it does |
|---|---|
| **Play Show** | Plays from where it was paused, or else from the start |
| **Pause Show** | Holds it where it is |
| **Stop Show** | Ends it, and shows the widget as it is without it |
| **Seek Show** | Puts it at a time in seconds |
| **Set Speed of Show** | Sets how fast it runs: 2 is twice as fast, and a negative number runs backwards |

To close the menu with the same animation, set its speed to `-1` and then play it. It then runs from its end to its start.

The event **On Show Finished** runs when the animation comes to its end. To react to a moment on the way, for example to play a sound when the panel lands, move the playhead there and click **Marker**. Every **marker** is an event of its own in the same group.

From Rust, call `WidgetComponent::play_animation(world, entity, "Show".into())`. `pause_animation`, `stop_animation`, `seek_animation` and `set_animation_speed` work in the same way.

### Animations of widgets placed inside

A badge that pulses, or a button with its own opening movement, keeps its animations when you place it inside another widget. Those with **Autoplay** ticked start together with the outer widget, once for each place the inner widget is used.

The outer widget's Blueprint palette offers the others too, under the name of the placed widget. For a badge named `Left` with an animation `Show`, the nodes are **Play Left/Show**, **Stop Left/Show** and so on, and the event is **On Left/Show Finished**. Each placed widget is played on its own. From Rust, name it the same way: `WidgetComponent::play_animation(world, entity, "Left/Show".into())`. A widget placed deeper is named by every step down to it, as `Panel/Left/Show`.

### Export an animation as a picture or a video

A trailer, a store page or a web site often needs a menu or a logo that you have already animated in the engine. Recording the screen loses the sharp edges and shows what is behind the widget. The Timeline can instead write each frame at the exact size and time you ask for.

1. Open the animation in the Timeline and click **Export** at the right end of the bar.
2. Choose the **Format**:

| Format | Use it for |
|---|---|
| **Picture (PNG)** | One moment. Move the playhead to it first. |
| **Pictures, one per frame (PNG)** | A video editor. The frames go into a folder of their own. |
| **Video (WebM)** | A web page, or a video over something else. It can be transparent. |
| **Video (MP4)** | Everywhere else. It cannot be transparent, so choose a **Background**. |

3. Set the size, the frames per second and the part to show. They start as the design size of the widget and the whole animation. An animation that runs back and forth is exported there and back once.
4. Leave **Transparent background** on to see through where the widget draws nothing. Turn it off to choose a colour.
5. Click **Export** and say where the file goes. An export reads the saved widget, so with unsaved changes the button reads **Save and export**.

The game renderer draws the frames, so they look as they do in the game. You can close the window and go on working: the button in the Timeline shows how far the export is. If you cancel it, no files are left behind.

A video needs [FFmpeg](https://ffmpeg.org), a free program that Pulsar does not include. Install it and add it to the `PATH` of your computer. Without it, only the picture formats can be chosen.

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
## Pause the game

A pause menu is a menu that stops the world behind it. To make one:

1. When the player presses the pause key, call **Set Game Paused** with the box ticked.
2. Call **Set Input Mode** with `UI`, and show the menu.
3. When the player resumes, untick **Set Game Paused**, call **Set Input Mode** with `Game` and hide the menu.

To read the pause key, use a raw key event such as **On KeyDown**. Input actions do not fire in `UI` mode. In `Game` mode, only those with **Works when paused** turned on fire while the game is paused (see [Input actions](./input-actions)). Sounds go on playing while the game is paused. Only the server can pause a multiplayer game.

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
- The Designer shows only the animations of the open widget. The animations of a widget placed inside it are seen in the game and in an export.
- An exported video has no sound, and a Blueprint does not run while it is made. The widget has the values of its parameters that are set in the widget editor.
- When two animations change the same property, the one that started last is seen.
- **Get** returns the value that was set, not the one an animation shows.
- A path is a line. It cannot be filled, and it has no dashes.
- A key on the shape of a path changes it at once, without a movement in between. The trim, colours and width of a path move as other values do.
- The Designer does not turn single letters, and it stretches them evenly. The game draws both as they are.
- A widget follows only a path of the same `.widget` file.
- Moving, turning, scaling and fading a widget costs little. Animating its size, its text or its number lays the widget out again on every frame.
- A widget in the world cannot be pressed through a collider or the ground of the physics plugin. The collider of the widget's own object, triggers and a collider around the camera do not count. Something without a collider hides the widget but does not stop the press.
- World-space widgets and screen anchoring of the component are not covered here.

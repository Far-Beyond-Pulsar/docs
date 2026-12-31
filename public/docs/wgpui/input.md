---
title: "Mouse, keyboard and focus"
description: "Handle clicks, bind keys to actions, decide which part of a window receives them and describe controls to screen readers."
order: 4
lastUpdated: "2026-12-31"
---

This page makes the task list work: a click ticks a task, and keys add, select and tick tasks. It also explains focus, which decides where a key press goes.

## Clicks

An element with an id can receive clicks. Most handlers change the view that they belong to, and `cx.listener` gives them access to it:

```rust
div()
    .id("counter")
    .child(format!("Clicked {} times", self.count))
    .on_click(cx.listener(|this, _event, _window, cx| {
        this.count += 1;
        cx.notify();
    }))
```

Without `cx.listener`, a handler receives only the event, the window and the `App`. That is enough for a handler that does not need the view.

Other methods follow the same pattern, such as `on_mouse_down`, `on_hover`, `on_drag` and `on_drop`.

## Actions instead of keys

You could compare each key press with the letter that you expect. Then the key is fixed in the code, and a menu or a button that does the same thing needs its own path. An **action** separates what should happen from what triggers it. It is a named command that a key, a button or your code can send.

The task list has four of them:

```rust
actions!(task_list, [AddTask, SelectNext, SelectPrevious, ToggleTask]);
```

`task_list` is the namespace, so the full name of the first action is `task_list::AddTask`. Two actions with the same full name make the application panic when it starts.

You need two more steps. First, say which keys send which action, once when the application starts:

```rust
cx.bind_keys([
    KeyBinding::new("n", AddTask, Some("TaskList")),
    KeyBinding::new("down", SelectNext, Some("TaskList")),
    KeyBinding::new("up", SelectPrevious, Some("TaskList")),
    KeyBinding::new("space", ToggleTask, Some("TaskList")),
]);
```

Then say in `render` where the actions are handled:

```rust
div()
    .key_context("TaskList")
    .track_focus(&self.focus_handle)
    .on_action(cx.listener(Self::add_task))
    .on_action(cx.listener(Self::select_next))
```

The handler receives the action itself, which tells WGPUI which one it handles:

```rust
fn add_task(&mut self, _: &AddTask, _window: &mut Window, cx: &mut Context<Self>) {
    // ...
}
```

A button sends the same action with `window.dispatch_action(Box::new(AddTask), cx)`.

## How keys are written

Join modifiers and the key with a hyphen, as in `ctrl-shift-s`. The modifier `secondary` is the Command key on macOS and Ctrl elsewhere, so `secondary-s` is right for saving on every system. For keys that are pressed one after the other, put a space between them: `ctrl-k ctrl-s`.

`KeyBinding::new` panics if it cannot read the key. Use `KeyBinding::load`, which returns an error, for keys that come from a settings file.

## Key contexts

The last value of a binding is its **key context**. The binding applies only while the focus is inside an element that has this name as its `key_context`. This is why the letter `n` can add a task here and still type an "n" in a text field elsewhere. With `None`, the binding applies everywhere.

A context can also be a condition. `Some("Editor && !Search")` applies inside an editor, but not inside its search field.

## Focus

Keys go to the element that has the **focus**, then to the elements around it, until one of them handles the action. An element without focus receives nothing. If a key does nothing, check the focus first.

A view that wants the focus keeps a `FocusHandle`, connects it to an element with `track_focus`, and can ask for the focus:

```rust
let focus_handle = cx.focus_handle();
focus_handle.focus(window, cx);
```

To let people move between elements with a key, give each of them a place in the order with `tab_index(0)`. WGPUI does not bind the Tab key for you. Bind it to an action of your own that calls `window.focus_next(cx)`, and Shift with Tab to one that calls `window.focus_prev(cx)`.

Show where the focus is. `focus(|style| ..)` styles an element that has it, and `focus_visible(|style| ..)` does so only when the person got there with the keyboard.

## Actions with values

An action can carry data, for example the line to jump to. Derive it instead of using `actions!`:

```rust
#[derive(Clone, PartialEq, serde::Deserialize, schemars::JsonSchema, Action)]
#[action(namespace = editor)]
struct GoToLine {
    line: u32,
}
```

`serde` and `schemars` let WGPUI create the action from JSON, which a file with key bindings needs. Add both packages to your project. If you never create the action from JSON, write `#[action(namespace = editor, no_json)]` and leave them out.

## Screen readers

A screen reader reads the interface aloud to someone who cannot see it. It cannot tell that a coloured box is a button, so say so with a role and a label:

```rust
div()
    .id("command")
    .role(Role::Button)
    .aria_label("Run command")
    .track_focus(&self.command_focus)
    .child("Run command")
```

The example [`examples/learn/accessible_button.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/accessible_button.rs) shows a complete window with such controls.

Next, read [Scrolling and long lists](/docs/wgpui/lists).

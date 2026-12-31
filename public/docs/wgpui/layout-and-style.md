---
title: "Layout and style"
description: "Arrange elements in rows and columns, colour them, react to the pointer and turn them into components."
order: 3
lastUpdated: "2026-12-31"
---

A view describes its part of the window as a tree of elements. This page shows how you arrange those elements, how you give them a look, and how you make a component that you can use many times.

## Boxes and children

`div()` is a box without a look of its own. Almost everything is made of it. Add one thing to a box with `child` and a list of things with `children`. Text is an element too, so a string can be a child.

The names of the style methods follow Tailwind CSS, a widely used set of styles for web pages. If you know a class there, such as `rounded-md`, the method is usually its name with underscores: `rounded_md()`.

## Rows and columns

Call `flex()` to let a box arrange its children one after the other. They form a row, or a column if you also call `flex_col()`. The top of the task list is a row:

```rust
div()
    .flex()
    .items_center()
    .gap_2()
    .child(div().flex_1().text_xl().child(format!("{count} tasks")))
    .child(add_button)
    .child(load_button)
```

These are the methods that you need most:

| Method | What it does |
|---|---|
| `flex_1()` | The child takes all the space that the others leave. Here it pushes the buttons to the right. |
| `items_center()` | Centres the children across the direction of the row or column. |
| `justify_center()`, `justify_between()` | Centres the children along the row or column, or spreads them out. |
| `gap_2()` | Leaves space between the children. |
| `p_4()`, `px_4()`, `py_4()` | Leaves space inside the box: on all sides, on the left and right, or at the top and bottom. |
| `size_full()`, `w_full()`, `h_full()` | Makes the box as large as the one around it. |
| `absolute()` | Takes the box out of the row. `top`, `left`, `right` and `bottom` then place it. |

The numbers in the names are steps, not pixels. One step is a quarter of the text size of the window, which is 4 pixels at the usual size of 16. For an exact size, pass a length: `h(px(28.))` is 28 pixels high.

Pixels in WGPUI are **logical** pixels. On a screen that the operating system scales to 200 %, one logical pixel is two pixels of the screen, so a control keeps its size.

## Colour, borders and text

A colour is written as `rgb(0x1e1e2e)`, or as `rgba(0x1e1e2e80)` with its opacity in the last two digits. Set the background with `bg`, the text with `text_color`, and the border with a width such as `border_1()` and a `border_color`. Text colour and text size pass on to the children, so set them once on the outer box.

## React to the pointer

A box can look different under the pointer, while it is pressed or while it has the focus. Each of these states takes a function that changes the style:

```rust
div()
    .id("save")
    .px_3()
    .py_1()
    .rounded_md()
    .bg(rgb(0x313244))
    .hover(|style| style.bg(rgb(0x45475a)))
    .active(|style| style.bg(rgb(0x585b70)))
    .cursor_pointer()
    .child("Save")
```

The **id** lets WGPUI recognise the element from one frame to the next, although `render` makes a new one each time. Methods such as `active` and `on_click` need it and do not compile without it. Ids must differ among elements with the same parent that has an id.

## Show something only sometimes

`when` changes an element only if a condition is true, which keeps the chain of methods in one piece. `when_some` does the same for an `Option` and passes on the value:

```rust
row.when(task.done, |row| row.text_color(rgb(0x6c7086)))
```

## Pictures and icons

`img` shows a picture, and `object_fit` says what happens when its shape differs from that of the box:

```rust
img(PathBuf::from("logo.png"))
    .size_16()
    .object_fit(ObjectFit::Contain)
```

`svg()` draws an icon in the current text colour. Its `path` is not a file on the disk but a name that your application answers. To answer it, implement `AssetSource`, for example with files that you built into the program, and pass that to `Application::new().with_assets(..)`.

## Make a component

A button in the task list is used twice. A **component** gives such a group of elements a name and a few settings. If it only turns its settings into elements, implement `RenderOnce`:

```rust
#[derive(IntoElement)]
struct Button {
    label: SharedString,
    on_click: Box<dyn Fn(&mut Window, &mut App)>,
}

impl RenderOnce for Button {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        div()
            .id(self.label.clone())
            .px_3()
            .py_1()
            .rounded_md()
            .bg(rgb(0x313244))
            .hover(|style| style.bg(rgb(0x45475a)))
            .cursor_pointer()
            .on_click(move |_event, window, cx| (self.on_click)(window, cx))
            .child(self.label)
    }
}
```

Thanks to `#[derive(IntoElement)]`, you can pass a `Button` to `child` like any other element.

There are three ways to make a component, and they differ in how long its state lives:

- **`RenderOnce`** has no state. It is made anew each time its parent is rendered. Start with this one.
- **`window.use_state`** keeps a small value for as long as the element is shown, such as whether a section is open. For the rows of a list use `window.use_keyed_state`, because `use_state` tells values apart only by the line of code that asks.
- **`Render` on an entity** is a view with data that outlives the frame. Use it when others must reach the data, or when the component follows other entities or starts tasks.

Next, read [Mouse, keyboard and focus](/docs/wgpui/input) to make the elements do something.

## Known limits

- A picture from a web address does not load by default, because an application starts without a way to reach the network. Give it one with `Application::with_http_client`.

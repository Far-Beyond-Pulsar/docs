---
title: "Your first window"
description: "Add WGPUI to a Rust project, open a window and handle a computer without a usable graphics card."
order: 1
lastUpdated: "2026-12-31"
---

This page starts a new Rust project, adds WGPUI to it and opens a window that says hello. At the end you know the four parts that every WGPUI program has.

## Before you start

You need Rust, which you install with [rustup](https://rustup.rs/). WGPUI is built and tested with Rust 1.99.1.

On Linux you also need the development packages for windows, fonts and keyboards. The script [`script/linux`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/script/linux) in the WGPUI repository lists the packages for each distribution. Read the list and install the packages for yours.

## Add WGPUI to a project

1. Create a project with `cargo new hello-wgpui`.
2. Open its `Cargo.toml` and add these lines:

```toml
[dependencies]
gpui-ce = { git = "https://github.com/Far-Beyond-Pulsar/WGPUI" }

[dev-dependencies]
gpui-ce = { git = "https://github.com/Far-Beyond-Pulsar/WGPUI", features = ["test-support"] }
```

The package is called `gpui-ce`, and the library inside it is called `gpui`. You write the first name in `Cargo.toml` and the second one in your code. The second entry turns on the tools that [tests](/docs/wgpui/testing) use.

Take the package from this repository. A package with the name `gpui-ce` from another source is the project that WGPUI was forked from, not WGPUI.

Your project's `Cargo.lock` file records the exact commit that you built with, and `cargo update` moves to the newest one. Commit `Cargo.lock` to version control so that the framework does not change without you noticing.

## Open the window

Replace the contents of `src/main.rs` with this program:

```rust
use gpui::{
    App, Application, Bounds, Context, SharedString, Window, WindowBounds, WindowOptions, div,
    prelude::*, px, rgb, size,
};

struct HelloWorld {
    text: SharedString,
}

impl Render for HelloWorld {
    fn render(&mut self, _window: &mut Window, _cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .size_full()
            .flex()
            .items_center()
            .justify_center()
            .bg(rgb(0x1e1e2e))
            .text_xl()
            .text_color(rgb(0xcdd6f4))
            .child(format!("Hello, {}!", self.text))
    }
}

fn main() {
    Application::new().run(|cx: &mut App| {
        let bounds = Bounds::centered(None, size(px(500.), px(500.)), cx);
        cx.open_window(
            WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                ..Default::default()
            },
            |_window, cx| cx.new(|_cx| HelloWorld { text: "World".into() }),
        )
        .unwrap();
    });
}
```

Start it with `cargo run`. The first build takes several minutes, because it compiles the graphics and text libraries as well. A dark window opens with "Hello, World!" in the middle.

## What the program does

Every WGPUI program has these four parts:

- **The application.** `Application::new().run(..)` starts WGPUI and calls your function once it is ready. The call returns when the application ends.
- **The context.** `cx` is how your code reaches WGPUI: it opens windows, creates state and starts tasks. The type tells you what is in reach. `App` is the whole application, and `Context<HelloWorld>` is the application seen from one `HelloWorld`.
- **The view.** A **view** is a piece of state that can draw itself, which means that its type implements `Render`. Each window shows one view, and that view can contain others.
- **The elements.** `render` returns a description of what the window should show, made of **elements**. `div()` is a box, and the methods after it set how it looks and what it contains.

`SharedString` is a string that is cheap to copy, because all copies share the text. Prefer it over `String` for text that you show, since `render` runs often.

## Say so when there is no graphics card to draw with

WGPUI needs a graphics card, or software that stands in for one. Without it, `open_window` returns an error, and the program above stops with a message that few people understand. To tell the person what is wrong, ask before you start:

```rust
let app = Application::new();
if let Some(reason) = app.gpu_error() {
    eprintln!("This program cannot draw its window: {reason}");
    return;
}
```

## When the application ends

On Windows and Linux, the application ends when its last window closes. On macOS it keeps running, as people expect there, until something calls `cx.quit()`. To choose for yourself, call `with_quit_mode` with `QuitMode::LastWindowClosed` or `QuitMode::Explicit` before `run`.

Next, read [State and views](/docs/wgpui/state) to make the window show something that changes.

---
title: "Add an Editor Panel"
description: "How to add user interface to the Pulsar editor, whether a tool window, a file editor or an extension of the level editor."
order: 5
lastUpdated: "2026-12-29"
---

The Pulsar editor is extended by registering new pieces of interface, not by editing its core. This page explains the three kinds of addition and walks through building a tool window. The interface is built with GPUI, the UI framework the editor uses; see [GPUI Patterns](/docs/engine-dev/how-to/gpui-patterns) for its common idioms.

## Choose what you are adding

Each kind of addition has its own way in, and none of them is a line added to the `ui_core` crate.

![The View menu of the editor listing File Explorer, Problems, Agent Chat and the Command Palette](/docs/assets/editor-tour/05-view-menu.webp)

*The View menu, which opens panels of the editor.*

| You are adding | What you register | Example |
|---|---|---|
| A tool window, such as a viewer or an inspector. | A `PulsarWindow`, and an `EditorToolRegistration` for its button on the status bar. | `crates/editor/ui_scene_inspector` |
| An editor for a file type. | A `plugin_manager::PluginEditorProvider`, from the plugin's `build`. | `crates/editor/ui_core/src/builtin_editors.rs` (the Level Editor's own) |
| Something inside the level editor, such as a create entry, a tool mode, an overlay, a section or a panel belonging to a tool. | The types in `ui_level_editor::extend`, from the plugin's `build`. | `plugins/vendor/fog/src/editor.rs` and `crates/editor/ui_level_editor/docs/adding-a-tool-mode.md` |

Interface for one kind of object, or for an optional feature, belongs in a plugin (see [Add a Plugin](/docs/engine-dev/how-to/add-plugin)). The kernel's editor crates may not depend on it, and `just arch` checks this. For the layout and conventions of UI crates, see [UI Crate conventions](/docs/engine-dev/editor/ui-crates). Read [Design system](/docs/engine-dev/editor/design-system) before you draw anything: it has the toolbar, header, empty message, sizes and icons a panel is built from, and `just arch` checks them.

## Background work, loading and logging

Read this before you write any panel. A panel must not start its own background work with a bare `cx.spawn` or `std::thread::spawn`. Anything that loads, scans, builds or waits must run as an *editor task*, so that it appears in the Tasks window with its own log and stall diagnosis. Use `editor_task_queue::global().submit_async(..)`, or wrap work inside `cx.spawn` with `editor_task_queue::tracked(desc, future)`. Log with `tracing` inside the task, and call `ctx.set_phase(..)` at each stage.

The creation of your editor (`create_editor` in the plugin or provider) already runs inside a framework `scope` task, so its `tracing` output is captured in that tab's task automatically and you do not need to opt in. The full rules are on the [Editor Tasks](/docs/engine-dev/foundations/editor-tasks) page.

## What a panel is made of

A panel is a GPUI `Entity<T>` (a piece of state that GPUI manages) which implements four things:

- `Render`, which draws its contents.
- `EventEmitter<PanelEvent>`, which lets the dock focus and close it.
- `Focusable`.
- `Panel` from `ui::dock`, which gives its name, title and tab icon. The name is stored in saved layouts, so never change it.

```rust
use gpui::*;
use ui::{dock::{Panel, PanelEvent}, v_flex, ActiveTheme as _, IconName};

pub struct MyPanel {
    focus_handle: FocusHandle,
}

impl MyPanel {
    pub fn new(_window: &mut Window, cx: &mut Context<Self>) -> Self {
        Self { focus_handle: cx.focus_handle() }
    }
}

impl EventEmitter<PanelEvent> for MyPanel {}

impl Focusable for MyPanel {
    fn focus_handle(&self, _cx: &App) -> FocusHandle {
        self.focus_handle.clone()
    }
}

impl Panel for MyPanel {
    fn panel_name(&self) -> &'static str { "MyPanel" }
    fn title(&self, _window: &Window, _cx: &App) -> AnyElement {
        "My Panel".into_any_element()
    }
    fn tab_icon(&self, _cx: &App) -> Option<IconName> {
        Some(IconName::Cube)
    }
}

impl Render for MyPanel {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        v_flex().size_full().bg(cx.theme().background)
    }
}
```

## Building a tool window

1. **Create the crate** at `crates/editor/ui_my_tool`. Workspace members are matched by the pattern `crates/editor/*`. Copy `ui_scene_inspector/Cargo.toml`, and add your crate to `[workspace.dependencies]` in the root `Cargo.toml`.
2. **Write the window** in `src/window.rs`:

   ```rust
   use gpui::*;
   use ui::{v_flex, ActiveTheme, TitleBar};

   // The content: what the tool shows, and the state it needs.
   pub struct MyToolView {
       clicks: usize,
   }

   impl MyToolView {
       fn new(_window: &mut Window, _cx: &mut Context<Self>) -> Self {
           Self { clicks: 0 }
       }
   }

   impl Render for MyToolView {
       fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
           div()
               .id("count")
               .p_4()
               .child(format!("Clicked {} times", self.clicks))
               .on_click(cx.listener(|this, _, _, cx| {
                   this.clicks += 1;
                   cx.notify(); // the state changed: draw this view again
               }))
       }
   }

   // The window around it: a title bar and the content.
   pub struct MyToolWindow {
       view: Entity<MyToolView>,
   }

   impl Render for MyToolWindow {
       fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
           v_flex()
               .size_full()
               .bg(cx.theme().background)
               .child(TitleBar::new().child("My Tool"))
               .child(div().flex_1().min_h_0().child(self.view.clone()))
       }
   }

   #[window_manager::register_window]
   impl window_manager::PulsarWindow for MyToolWindow {
       type Params = ();
       fn window_name() -> &'static str { "MyToolWindow" }
       fn window_options(_: &()) -> gpui::WindowOptions {
           window_manager::default_window_options(1000.0, 700.0)
       }
       fn build(_: (), window: &mut gpui::Window, cx: &mut gpui::App) -> gpui::Entity<Self> {
           let view = cx.new(|cx| MyToolView::new(window, cx));
           cx.new(|_| MyToolWindow { view })
       }
   }
   ```

   There are two structs on purpose. The window is only a frame. The view does the work, so the same view can later be a docked panel as well.
3. **Register the button** that appears on the status bar and in the Tools menu, in `src/lib.rs`:

   ```rust
   inventory::submit! {
       ui_common::editor_tools::EditorToolRegistration {
           origin: pulsar_plugins::engine_origin!(),
           id: "tool.my_tool",
           label: || "My Tool".to_string(),
           icon: ui::IconName::Database,
           order: 20,
           open: |_, cx| {
               use gpui::UpdateGlobal as _;
               window_manager::WindowRegistry::update_global(cx, |registry, cx| {
                   registry.open("MyToolWindow", cx)
               })
           },
           is_open: None,
           init: None,
       }
   }
   ```
4. **Link it into the engine.** Add a dependency in `crates/core/engine/Cargo.toml` and write `use ui_my_tool as _;` in that crate's `src/main.rs`, beside the other tools. Then list the crate in the `tool` layer of `architecture/layers.toml`.

A plugin submits the same registration from its `build` function with `p.add(..)` and `origin: p.origin()`, and does not need step 4.

## Check your work

```bash
cargo check -p ui_my_tool -p pulsar_engine
cargo test -p ui_my_tool
just arch
```

Then open the window in the editor.

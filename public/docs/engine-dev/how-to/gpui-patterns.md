---
title: "GPUI Patterns for Pulsar Engine"
description: "The GPUI-ce user interface idioms that come up constantly in this codebase."
order: 7
lastUpdated: "2026-12-29"
---

Pulsar's editor is built with GPUI-ce, the Pulsar fork of the GPUI user interface framework. This page collects the patterns you will meet constantly when reading or writing editor code. It starts with layout and styling, then covers interaction, state, asynchronous work, notifications and animation.

Most of GPUI follows from one idea. A view is a struct with a `render` function that describes what the view looks like **now**. You never change a label on the screen. You change a field of the struct and say `cx.notify()`, and GPUI calls `render` again.

```rust
struct Counter { count: usize }

impl Render for Counter {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        div().id("counter").child(format!("{}", self.count)).on_click(cx.listener(|this, _, _, cx| {
            this.count += 1;   // change the state
            cx.notify();       // and ask to be drawn again
        }))
    }
}
```

If a view shows an old value, the missing `cx.notify()` is the first thing to look for. The sections below are the vocabulary: how to arrange, colour and connect the pieces.

## Rendering

GPUI builds an interface from nested elements, each configured by chaining method calls.

### Layout primitives

The three basic containers are a plain block and two flexbox helpers.

```rust
div()          // block container
h_flex()       // horizontal flexbox (ui::h_flex helper)
v_flex()       // vertical flexbox   (ui::v_flex helper)
```

### Sizing shorthands

```rust
.w_full()  .h_full()  .size_full()
.w(px(240.))  .h(px(32.))
.w(relative(0.5))   // 50% of parent
.min_w(px(100.))  .max_w(px(400.))
```

### Flexbox

```rust
.flex_1()          // flex: 1 (fills remaining space)
.flex_col()        // column direction
.flex_row()        // row direction (default in h_flex)
.gap_2()             // gap between children
.items_center()    // align-items: center
.justify_between() // justify-content: space-between
```

### Positioning

For absolute layout:

```rust
.relative()        // position: relative (enables absolute children)
.absolute()        // position: absolute
.top(px(0.))  .right(px(0.))  .bottom(px(0.))  .left(px(0.))
.inset_0()         // top/right/bottom/left = 0
```

### Visibility

```rust
.invisible()              // visibility: hidden (layout preserved)
.group_hover("", |el| el.visible())   // show on parent group hover
.when(condition, |el| el.opacity(0.3))
.when_some(option, |el, val| el.child(render(val)))
```

### Children

```rust
.child(element)                    // single child
.children(iter)                    // iterator of IntoElement
.children(vec.into_iter().map(|x| render(x)))
```

### Text

```rust
.text_sm()  .text_base()  .text_lg()
.font_semibold()  .font_medium()   // titles; the selected item
.text_color(cx.theme().foreground)
.line_height(relative(1.5))
.truncate()   // overflow: hidden; text-overflow: ellipsis
```

### Borders and radius

```rust
.border_1()  .border_2()
.border_color(cx.theme().border)
.border_b_1()   // only bottom border
.rounded(cx.theme().radius)
.rounded_lg()
.overflow_hidden()
```

### Backgrounds and shadows

```rust
.bg(cx.theme().background)
.bg(cx.theme().popover)
.shadow_md()  .shadow_lg()  .shadow_none()
```

### Padding and margin

Spacing values are on a scale where one unit is 4 pixels.

```rust
.p_4()    // padding: 14px (scale: 1 = a quarter of the font size, 3.5px at the default of 14)
.px_3()   // padding horizontal: 10.5px
.py_2()   // padding vertical: 7px
.pt_3p5() // padding-top: 12.25px
.m_2()    .mx_auto()
```

## Theme colours

Always take colours from the theme instead of writing them directly, so the interface follows the user's chosen theme.

```rust
cx.theme().background        // window background
cx.theme().popover           // popover background
cx.theme().group_box         // group box background
cx.theme().foreground        // primary text color ← use this for UI elements that match text
cx.theme().muted_foreground  // secondary/hint text
cx.theme().border            // border, dividers
cx.theme().accent            // interactive accent (blue/teal)
cx.theme().success           // green (confirmed, complete)
cx.theme().warning           // yellow/amber
cx.theme().danger            // red/error
cx.theme().info              // blue informational
cx.theme().popover           // notification/popup background
cx.theme().radius            // default corner radius
cx.theme().radius_lg         // large corner radius
```

## Interactivity

### Hover state

```rust
.on_hover(cx.listener(|this, hovered: &bool, window, cx| {
    this.is_hovered = *hovered;
    cx.notify();
}))
```

### Clicks

```rust
.on_click(cx.listener(|this, event: &ClickEvent, window, cx| {
    // handle click
}))
// or without entity access:
.on_click(move |_event, window, cx| { ... })
```

### The key borrowing rule for `cx.listener`

`cx.listener` gives your closure `&mut Self`. **Never call `entity.update(cx, ...)` on the same entity inside a listener.** Doing so causes a `BorrowMutError`, which surfaces as a panic that cannot unwind at the boundary with the operating system's events (the Objective-C boundary on macOS). See [Debug Compile Errors](/docs/engine-dev/how-to/debug-compile-errors).

**Always defer updates to other entities:**

```rust
cx.listener(|this, _, window, cx| {
    let val = this.some_field.clone();
    let other = this.other_entity.clone();
    cx.defer(move |cx| {
        other.update(cx, |panel, cx| {
            panel.do_thing(val, cx);
        });
    });
})
```

**If you need `&mut Window` inside the deferred closure:**

```rust
let handle = window.window_handle();
cx.defer(move |cx| {
    let _ = cx.update_window(handle, |_, window, cx| {
        // window available here
    });
});
```

## Entity lifecycle

An *entity* in GPUI is a piece of state that the framework owns and that can be redrawn. (It is not the same thing as an entity in the scene's database.)

### Creating

```rust
let entity = cx.new(|cx| MyStruct::new(cx));       // in App/Context
let entity = window.new(|cx| MyStruct::new(cx));    // in Window
```

### Updating

```rust
entity.update(cx, |this, cx| {
    this.field = value;
    cx.notify();  // schedule re-render
});
```

### Reading

```rust
let val = entity.read(cx).some_field.clone();
```

### Weak references

Use a weak reference in closures, so that the closure does not keep the entity alive.

```rust
let weak = entity.downgrade();       // or cx.entity().downgrade()
// later:
if let Some(strong) = weak.upgrade() {
    strong.update(cx, |_, cx| cx.notify());
}
```

## Asynchronous work

A bare `cx.spawn` is only for small pieces of interface plumbing, such as a short timer or showing a result. Work that loads, scans, builds or waits must run as an editor task, so that it appears in the Tasks window with its own log. Use `editor_task_queue::global().submit_async(..)`, or wrap the work inside `cx.spawn` with `editor_task_queue::tracked(description, future)`. See [Editor Tasks](/docs/engine-dev/foundations/editor-tasks).

### Inside `Context<T>` (an entity method)

```rust
cx.spawn(async move |this, cx| {
    // this: WeakEntity<T>, cx: &mut AsyncApp
    cx.background_executor().timer(Duration::from_secs(1)).await;
    this.update(cx, |panel, cx| { panel.done = true; cx.notify(); }).ok();
})
.detach();
```

### Inside `App` (an `on_click` closure, where `cx` is `&mut App`)

```rust
cx.spawn(async move |async_app: &mut AsyncApp| {
    let result = do_async_work().await;
    let _ = async_app.update_window(window_handle, |_, window, cx| {
        window.push_notification(Notification::success("Done"), cx);
    });
})
.detach();
```

### Timers

Use GPUI's executor for timers, not `smol::Timer`.

```rust
async_app.background_executor().timer(Duration::from_millis(250)).await;
```

## Notifications

```rust
// Simple
window.push_notification(Notification::info("Message text"), cx);
window.push_notification(Notification::success("Done."), cx);
window.push_notification(Notification::warning("Caution."), cx);
window.push_notification(Notification::error("Failed."), cx);

// With title + progress bar
window.push_notification(
    Notification::info("Building project… (42%)")
        .title("Build Core")
        .id::<MyNotificationTag>()   // same-ID push replaces existing
        .progress(0.42)              // 0.0 = empty bar+pulse, 1.0 = full green + auto-dismiss
        .autohide(false),            // keep visible until replaced
    cx,
);

// Auto-dismiss delay (default 5s; used when progress(1.0) or autohide(true))
.autohide_delay(Duration::from_secs(3))
```

Pushing a notification with `.id::<Tag>()` replaces an existing notification with the same tag, in place.

## Animations

```rust
element.with_animation(
    "animation-id",
    Animation::new(Duration::from_secs_f32(1.2))
        .repeat()
        .with_easing(cubic_bezier(0.4, 0., 0.6, 1.)),
    |el, delta| {   // delta: 0.0 → 1.0
        el.opacity(delta)
    },
)
```

The function `cubic_bezier`, which shapes how an animation speeds up and slows down, is in `ui::animation`. Two common choices are `cubic_bezier(0.4, 0., 0.2, 1.)`, the standard Material design curve, and `cubic_bezier(0.4, 0., 0.6, 1.)`, which eases both in and out.

---
title: "Animation and drawing"
description: "Change styles gradually, animate elements over time and paint your own shapes."
order: 7
lastUpdated: "2026-12-31"
---

A change that happens at once can be hard to follow, and some things, such as a level meter, are not made of boxes and text. This page shows how to move between two looks, how to animate an element and how to paint.

## Change a style gradually

If a button changes its colour under the pointer, a short **transition** makes the change softer:

```rust
div()
    .id("save")
    .bg(rgb(0x313244))
    .hover(|style| style.bg(rgb(0x45475a)))
    .transition(Animation::new(Duration::from_millis(150)).with_easing(ease_out_quint()))
```

A transition covers the background, the colour of the border, the shadows and the opacity. Everything else changes at once, and so do gradients.

An **easing** is a function that decides how the change is spread over the time. `ease_out_quint()` starts fast and ends slowly. Without an easing the change has the same speed throughout.

## Animate over time

For motion that does not come from a change of style, use `with_animation`. It calls your function for each frame with a number that goes from 0 to 1. This box pulses:

```rust
div()
    .size_16()
    .bg(rgb(0x89b4fa))
    .with_animation(
        "pulse",
        Animation::new(Duration::from_secs(2))
            .repeat()
            .with_easing(ease_in_out),
        |element, delta| element.opacity(0.4 + 0.6 * delta),
    )
```

Without `repeat()`, the animation runs once and then stays at its end.

Icons can also be turned, moved and scaled. This one spins:

```rust
svg()
    .path("icons/spinner.svg")
    .size_8()
    .with_animation(
        "spin",
        Animation::new(Duration::from_secs(1)).repeat(),
        |svg, delta| svg.with_transformation(Transformation::rotate(percentage(delta))),
    )
```

While an animation or a transition runs, its view is rendered for every frame. Put animated elements into small views of their own, so that the rest of the window is not rendered with them.

## Paint your own shapes

`canvas` is an element that you paint yourself. It takes two functions. The first runs before painting and can prepare something, and the second one paints. This meter fills a bar up to `level`, which goes from 0 to 1:

```rust
fn meter(level: f32) -> impl IntoElement {
    canvas(
        |_bounds, _window, _cx| {},
        move |bounds, _, window, _cx| {
            let filled = size(bounds.size.width * level, bounds.size.height);
            window.paint_quad(fill(Bounds::new(bounds.origin, filled), rgb(0xa6e3a1)));
        },
    )
    .w_full()
    .h_4()
}
```

Positions are measured from the corner of the window, not from that of the canvas. Start from `bounds.origin`, as the meter does, or your shape appears in the wrong place.

For shapes that are not rectangles, build an outline with `PathBuilder` and paint it with `window.paint_path`. The example [`examples/learn/custom_drawing.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/custom_drawing.rs) draws stars and arrows, and follows the mouse.

## Known limits

- `with_transformation` exists for `svg()` only. A `div` cannot be turned or scaled in this way.
- The transformation changes how the icon is drawn, not where it takes up space or can be clicked.

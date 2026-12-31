---
title: "Your own GPU rendering"
description: "Show a picture that you render with wgpu inside a WGPUI window, from the interface's thread or from your own."
order: 8
lastUpdated: "2026-12-31"
---

A 3D view, a video or a simulation is drawn by your own code on the graphics card. WGPUI can show such a picture as an element among others. This page explains the **surface** that carries it. You should know the basics of [wgpu](https://wgpu.rs/), the graphics library that both sides use.

## How a surface works

A surface is a set of three textures of the same size. You draw into one of them, the **back buffer**. WGPUI shows another. When you finish a picture you swap the buffers, and WGPUI takes the finished one the next time it draws. Neither side waits for the other, and nothing is copied.

Both sides use the same graphics device. You must therefore create your buffers and pipelines on the device of the surface, not on one of your own. Your project also needs the same version of the `wgpu` package as WGPUI, or the types do not match. WGPUI's [`Cargo.toml`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/Cargo.toml) names it.

## Draw with the interface

The simplest way is to draw while the view renders. Create the surface when you open the window:

```rust
let surface = window
    .create_wgpu_surface(800, 600, wgpu::TextureFormat::Rgba8UnormSrgb)
    .expect("this platform cannot show a surface");
```

Then draw into the back buffer and swap. This picture is only one colour, and your own drawing takes the place of the render pass:

```rust
fn draw(&self) {
    let Some((view, (_width, _height))) = self.surface.back_view_with_size() else {
        return;
    };
    let mut encoder = self
        .surface
        .device()
        .create_command_encoder(&Default::default());
    encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
        label: Some("viewport"),
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
            view: &view,
            resolve_target: None,
            depth_slice: None,
            ops: wgpu::Operations {
                load: wgpu::LoadOp::Clear(wgpu::Color::BLUE),
                store: wgpu::StoreOp::Store,
            },
        })],
        ..Default::default()
    });
    self.surface.queue().submit([encoder.finish()]);
    drop(view);
    self.surface.swap_buffers();
}
```

In `render`, draw the picture, ask for the next frame and show the surface:

```rust
fn render(&mut self, window: &mut Window, _cx: &mut Context<Self>) -> impl IntoElement {
    self.draw();
    window.request_animation_frame();
    div()
        .size_full()
        .child(wgpu_surface(self.surface.clone()).size_full())
}
```

`request_animation_frame` keeps the picture moving. Leave it out for a picture that changes only now and then, and notify the view when it does.

The surface follows the size of its element, in pixels of the screen. The size can therefore change between two frames. `back_view_with_size` returns the texture together with its size, so that both always belong together.

To show the same surface a second time, for example as a thumbnail, call `.mirror()` on the second element: `wgpu_surface(self.surface.clone()).mirror()`. It scales the picture to its own size and never resizes the surface. Without it, two elements of different sizes would create the surface's textures again in every frame.

The example [`examples/learn/wgpu_surface_basic.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/wgpu_surface_basic.rs) draws a spinning cube in this way.

## Draw from your own thread

If a picture takes long to prepare, the interface waits for it. To avoid that, draw on a thread of your own. The handle can be cloned and sent to another thread:

```rust
std::thread::spawn(move || {
    while !surface.is_device_lost() {
        let guard = surface.submit_guard();
        let Some((view, _size)) = surface.back_view_with_size() else {
            continue;
        };
        // ... encode your drawing into `encoder` ...
        let submission = surface.queue().submit([encoder.finish()]);
        drop(view);
        surface.present_synced(submission);
        drop(guard);
    }
});
```

- `submit_guard` must be held from the start of your drawing until after `present_synced`. When a window changes its size, WGPUI needs the device to be idle for a moment, and the guard makes it wait for you. Without the guard, wgpu can end the whole program.
- `present_synced` swaps the buffers and asks the window to draw. WGPUI waits until the graphics card has finished your picture before it shows it.

This loop draws as fast as it can. Add your own limit, or the graphics card is always busy.

## When the graphics card goes away

A driver update or a crash of the driver makes the device unusable. The window recovers on a new device by itself, but your surface stays on the lost one. Check `is_device_lost()`. When it returns true, drop the surface and everything that you made on its device, and create a new surface from the window. The new one can still be on the lost device if you ask too early, so check it again.

## Ask for features of the graphics card

Your drawing may need a wgpu feature that WGPUI does not turn on. Because the device is shared, you ask for the feature when you start the application:

```rust
let options = WgpuOptions {
    additional_features: wgpu::Features::TIMESTAMP_QUERY,
    ..Default::default()
};
Application::with_wgpu_options(options)
```

With `additional_features`, WGPUI does not use a graphics card that lacks them, and cannot open a window if there is no other. Use `optional_features` for those that you can do without, and ask the device whether it has them.

If you create the device yourself, turn on `INDIRECT_FIRST_INSTANCE`. Without it, many drivers skip indirect draws whose first instance is not zero, and it can look as if only the first object of a scene is drawn.

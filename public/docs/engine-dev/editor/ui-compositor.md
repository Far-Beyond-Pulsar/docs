---
title: "UI compositor thread"
description: "How wgpui presents windows from a separate thread so a busy UI thread does not stall the 3D viewport."
order: 51
---

Without a compositor, one thread builds the UI, encodes it, submits it, presents it and hands the viewport its frame. If the UI thread is busy, the 3D viewport stalls with it: the Helio producer cannot have its frame consumed and falls back to a 100 ms wait. The **compositor thread** takes presentation away from the UI thread.

It is **built and off by default**. Turn it on with the editor setting `editor.ui.compositor_thread` (shown as "Compositor thread (experimental)"; needs a restart; Windows only) or for one run with `WGPUI_COMPOSITOR_THREAD=1`. The editor's part is `crates/core/engine/src/compositor.rs`; the framework's part is in `crates/ui/wgpui/src/platform/cross/`.

## Design

One **compositor core** owns every window's swapchain and renderer. It has two drivers, and both run the same code:

- **Inline** runs on the calling thread. It is the default and is used by tests and the web.
- **Threaded** runs on one thread named "UI compositor".

The UI thread hands over an immutable shared scene in a **frame packet**; no primitive is copied. The newest packet wins. The UI never acquires, submits, presents or configures a swapchain, and waits on the compositor only for a bounded time at window close (500 ms), renderer queries (250 ms) and shutdown (2 s).

The compositor **acquires a swapchain image first, then takes the newest packet** (late latch). When only an external surface (such as the viewport) has a new frame, it redraws the packet it drew last. Viewport producers wake the compositor directly instead of going through the event loop, which is what lets frames keep coming while the UI is stalled.

The UI is **paced by the compositor**: it may build a new scene only when it has a credit, meaning the previous packet was taken. Without this, idle redraws would build scenes far faster than the screen shows them.

Feedback (re-record requests, windows that need a new renderer) returns through a queue and an event loop wake.

| Thread | Responsibility |
|---|---|
| UI (winit main) | Windows, surface creation, elements, layout, paint, atlas insert and remove, device loss recovery |
| Compositor | Swapchain and renderer per window, encode, upload, submit, present, export copies, capture readback |
| Helio scheduler | Unchanged; it draws viewports into the surface registry's triple buffer |

One compositor thread serves all windows, so under `Fifo` one window's blocking acquire can delay the others.

## Ownership and safety rules

- **Scenes** are shared through a small pool: a retired scene that no one else holds is cleared and reused. At most three are alive.
- **Atlas pages are retired by epoch.** An emptied page keeps its index and texture and takes no new tiles until the compositor adopts a newer frame, and is destroyed only then, so no frame still being drawn names a destroyed texture. Glyphs and images are rasterised outside the atlas lock. `WGPUI_ATLAS_RETIRE=0` destroys pages at once, as before.
- **A dropped layer bake must not leave stale pixels.** A layer surface carries the content token it expects; a mismatch is treated as a missing texture and requests a re-record.
- **Captures are merged** into the packet that replaces one not yet drawn, and texture export regions are snapshotted into the packet.
- **The triple buffer of external surfaces needs no change.** A producer only writes the rendering texture, and roles move atomically.
- The renderer must never create a surface itself, because that is illegal off the main thread on macOS.

Lock order, from `compositor_thread.rs`: the inbox mutex is held only to move values in and out, never across a wgpu call, wait or event loop send; a window's scene pool is a leaf under it. The renderer takes the atlas, surface registry and submit gate locks with no compositor lock held. Acquire and configure happen outside any read section of the submit gate, submit and present happen inside one, every acquired image is presented, and there is no `PollType::Wait` in steady state.

## What a present can stall

Read from the wgpu fork, not measured:

- A blocked acquire holds only per-surface locks and cannot stall Helio's submit.
- Present holds a device-wide submission lock across the driver's present call, so a Helio submit can wait for one present. Present in turn waits for Helio's longest `finish()` or `submit`, and blocks new readers on all threads while it waits.
- Reconfiguring a surface costs one Helio frame and a GPU drain, for all windows.

The coupling existed before the compositor; the compositor only moves it. If the wait on Helio becomes too long, Helio should split its frame into shorter encoders.

## Failure handling

A panic on the compositor thread is raised again on the UI thread, which ends the process as a renderer panic always has. Setting `WGPUI_COMPOSITOR_PANIC=rebuild` instead drops every renderer and lets each window build a new one; this keeps unsaved work but may hide bugs.

## Debugging tools

| Switch | Effect |
|---|---|
| `WGPUI_PRESENT_TIMING=1` | Keeps a ring of the last 16,384 presents with call duration and new surface frames shown. |
| `WGPUI_DEBUG_UI_STALL_MS=<ms>[:<every ms>]` | Sleeps the UI thread at the start of a window frame (every 500 ms by default). |
| `examples/learn/compositor_gate.rs` | The editor's viewport pattern without the editor; prints the pacing numbers. |

The goal the design must meet is that with the UI thread stalled for 50 ms on purpose, viewport frame spacing does not change. A CI test (`surface_frames_reach_the_screen_while_the_ui_thread_is_blocked`) checks that surface frames are presented while the UI thread is blocked. Before the compositor, an injected 50 ms stall raised the p99 viewport present interval from about 10 ms to 53 ms.

## Not built or not verified

- Making the threaded driver the default. This waits for a gate recording in the editor, then hands-on checks of resize, popouts, device loss, captures, VR panels, IME, live resize, minimise, monitor moves and fullscreen.
- Linux, macOS and web support for the threaded driver (web is always inline). On macOS, surface creation must stay on the main thread.
- Deleting the old UI-side re-present paths once the threaded driver is proven.
- Presenting the viewport as its own operating system composition surface. This is possible only on DX12 (with a composition visual), not on the default Vulkan backend, and would break backdrop blur, texture exports, captures and clipping over the viewport.

The compositor removes only CPU coupling. The GPU queue is still shared, a UI thread that holds a lock the renderer needs still stalls the viewport, and camera input still goes through the UI thread. The retained layers work that would make a composite cheaper is described on [Retained rendering plan](/docs/engine-dev/editor/ui-retained-rendering).

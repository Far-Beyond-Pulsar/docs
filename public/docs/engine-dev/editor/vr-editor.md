---
title: "VR editor"
description: "Editing a level from inside it in a VR headset, with real editor panels placed in the scene."
order: 9
lastUpdated: "2026-12-29"
---

Pulsar lets you edit a level from inside it. You put on a headset, stand in your scene and use real editor panels that float in the world. Two forms exist: the editor in a headset, using **OpenXR** (the open standard for VR hardware) with Vulkan and hand controllers, and a desktop preview that needs no headset.

VR is treated as a core concept of the engine and editor rather than as a plugin, so that every editor and plugin can build on it. It lives in crates of its own, and existing core code gained only small connections to them.

This page explains the interaction design, the settings, how panels are turned into textures, the code, how to add your own content to VR, and how to use both the desktop preview and the headset.

On a screen, a corridor that is 1.80 m wide looks fine. When you stand in it, you notice at once that it is too narrow, that the lamp shines into your eyes and that the door handle is at the height of your knees. With the editor around you, you correct this on the spot: you point at the lamp, hold the grip, move it up and look again.

## Interaction design

The first target is Quest-style controllers on a PC. One hand is **dominant** and does the pointing, and the other, the **off hand**, holds windows and panels. You can choose left-handed or right-handed mode through the setting `editor.vr.dominant_hand`, found on the VR page of Editor Settings and on the preview's card.

The line shown by the dominant hand depends only on where it points, with no button to choose it. Pointing at a panel gives the panel pointer (a solid blue line with a cursor on the panel). Pointing at a selectable object gives the selection line (dashed amber). Otherwise the controller is just a hand. Whatever the ray meets first wins. A hand that holds or touches something shows no line.

The off hand carries a **dock**: small previews of its panels directly above the hand, and above those a main display showing one panel at working size. A shortcut on that hand switches the shown panel, and so does pointing at a preview with the dominant hand and pulling the trigger. Panels attach to hands, and a hand cannot point at the panel it is holding.

Panels are not windows of their own, and there is no second user interface renderer. A panel stays docked in its editor window, and its pixels are copied into a texture.

## Settings

The VR page of Editor Settings has three groups.

![The VR options menu with dominant hand and the placement of the content drawer, hierarchy and properties](/docs/assets/vr-editor/01-vr-options.webp)

*The **VR options** menu: the dominant hand and where each panel sits.*

- **Interface** controls the scale of panels and the hand dock, the distance used when placing a floating panel and the slide animation of the in-view panel. Floating panels that already exist keep their place in the world until you reposition them.
- **Controls** contains the dominant hand and the speed at which the thumbstick scrolls panels.
- **Movement** controls horizontal speed, vertical speed and the snap-turn angle. Set any of these to zero to disable that movement.

Changes apply to a running session. The desktop preview uses the same placement and size settings. Changing the panel scale changes the physical size of the panel's surface and of its pointer target together.

## How panels become textures

The type `gpui::TextureExport` (`crates/ui/wgpui/src/texture_export.rs`) has the renderer copy an element's rectangle out of the window's finished frame into a texture on the same device, after each frame that the window draws. The cost is one GPU copy per exported region per drawn frame, and nothing while the window is idle. The layer cache's texture retention (`layer.rs`) was considered first and does not fit: it holds only one layer's own drawing, refuses a layer with nested layers (which any real panel has), and only bakes on frames that record the layer again.

Copying finished pixels has these consequences:

- A panel must be visible on screen in the editor to be shown in VR. One behind another tab is not.
- A menu opened over a panel appears in the copy, but any part of a menu outside the panel's rectangle does not.
- The resolution of the texture is the panel's size on screen, so a small docked panel gives a small texture.
- Input is simple. A mouse event sent to the same window at the same place reaches the panel, so hover, drags, scrolling and typing work as they do with a mouse.

## The code

The VR code is divided into four crates.

| Crate | What it does |
|---|---|
| `crates/core/pulsar_vr` | The rules: poses, handedness, panels, the hand dock (`dock`), hit tests, pointer behaviour, grabbing and attaching to a hand, the math for the desktop camera, a game's controllers as one gamepad (`gamepad`) and its place in the level (`seat`). It depends only on `glam`, plus OpenXR behind the `openxr` feature (`xr`, which reads controllers and the head), and is unit tested. |
| `crates/core/pulsar_vr_overlay` | `OverlayFrame` (panels, lines and rings), published as the viewport payload `VR_OVERLAY`, and its render pass in the frame's `Display` slot. The pass draws over the final image, so that panel text is not tone mapped or blurred by temporal anti-aliasing. It is used only by the editor and is removed from the render graph while nothing is published. |
| `crates/core/pulsar_vr_runtime` | The headset. `boot` creates the GPU device through OpenXR, `watch` notices runtimes starting, `rig` places the room in the level, `session` runs the headset's frame loop (tracking, controllers, one renderer per eye and the overlay) and `shared` is what it and the editor tell each other. It has no user interface dependency. |
| `crates/editor/ui_vr` | What the editor interface needs: `panels` (any panel as a VR panel), `workspace` (which panels are where), `publish`, forwarding pointer events to panels, the dominant hand setting, the desktop preview, `headset` (the editor while a session draws) and `toolbar` (VR in an editor's toolbar). It registers the overlay pass as the engine's own. |

Existing code connects to these crates in a few places:

- The renderer gained `HelioRenderer::set_eye_view` (to draw from a headset eye), `RayAction` pointer events (select, add to selection and move from a ray), `editor_surface_hit` and `editor_ray_hit`, and an off-centre `FrameProjection::Eye`.
- `render_runtimes` gained `engine_device_descriptor` (the engine's device description for a host that creates the device another way) and a `SubmitGate` (the window's permission to submit work to the GPU, offered by `ui_helio_viewport::SurfaceTarget`).
- WGPUI gained `TextureExport`, `WgpuOptions::gpu_factory` and `WgpuSurfaceHandle::submit_lock`.
- `helio-xr` provides `create_wgpu_device_for` and controller input with analogue trigger and grip, stick clicks and both aim poses.
- The level editor's frame pump moved to `ui_common::frame_pump`. It polls when something has happened, while the headset asks for every frame as long as it is in use (`keep_running`).

## A packaged game in a headset

The module `pulsar_game::headset` (for Windows, Linux and Android) runs a game through OpenXR without the editor. `HeadsetGpu` creates the device through the VR runtime, and `HeadsetGame` paces the game loop on `xrWaitFrame`, draws each eye with its own renderer and publishes the controllers as `GamepadChanged` events. It also gives the game tick the player's head (`head_view`), so that component systems, sounds above all, see and hear from the head instead of from the camera where the player is seated. Android reaches it through `pulsar_game::android::run_headset`, and the Quest platform plugin builds that entry point (see [Platform support status](/docs/engine-dev/building/platform-support), section 6). No desktop entry point calls it yet, and none of it has ever run.

## Building on the VR system

- **Offer a panel in VR.** Any editor, including a plugin's, can pass its content through `ui_vr::panels::exportable` with a `PanelKind` (an id prefixed with its owner, a title and a starting position). The panel appears in the preview's list once it has been drawn. The list is a global on the interface framework's `App`, so panels from a plugin library reach the same list.
- **Show the preview in a viewport** with `ui_vr::preview_card(renderer, mailbox)`. The level editor lists it in its viewport's Overlays menu (`ui_level_editor/src/ui/vr.rs`).
- **Use the rules** of `pulsar_vr` freely, since it has no GPU or interface dependency.
- **Draw in VR** by publishing an `OverlayFrame`. A viewport has only one such payload for now, so two publishers on one viewport would replace each other.
- **Add VR to another editor's toolbar** with `ui_vr::toolbar_button(renderer)`. The headset then shows that renderer's level.
- **Read the headset** with `pulsar_vr_runtime::tracking()`, which gives the head, the hands and the held trigger and grip. `take_actions()` has a single reader, which is the editor.

## What the overlay is anchored to

Each point in the overlay says what it keeps its place against (`pulsar_vr_overlay::Follows`), so that nothing lags behind what it is attached to, however slowly the interface publishes updates.

- `View` points are stored in view space, and the pass's vertex shader places them with the camera of the frame being drawn. The desktop preview's hands and dock use this, so nothing is republished while only the camera moves.
- `Hand` points are stored relative to a hand, and the headset session places them each headset frame with that frame's tracked pose.
- `World` points are floating panels and points on objects.

All of it is drawn by Helio, the engine's renderer, in the `pulsar.vr_overlay` render feature that Pulsar registers. The interface framework only fills each panel's texture.

## The desktop preview

Open the viewport's **Overlays** menu and choose **VR Panel Preview**. The editor camera plays the part of the head, the mouse is where the dominant hand's controller points, and both hands are drawn as rings low in the view. The Hierarchy, Properties and World Settings panels start in the off hand's dock. The preview card chooses the dominant hand and puts each panel in hand, floating or off.

- With the mouse over the viewport, `]` and `[` show the next and previous panel, standing in for the off hand's shortcut. Clicking a preview or scrolling over the row also switches. The preview of the shown panel is framed in blue, and one being pointed at is framed in white.
- Over a panel, clicks, drags and scrolling go to the real panel.
- Over an object, the viewport's normal click selects it.
- The pointer is computed along the mouse's ray from the eye, so what is under the cursor is what is pointed at, although the drawn line starts at the dominant hand.
- Floating panels stand on the dominant hand's side, away from the dock. Choosing "Float" again brings a panel back in front of the camera.

### Limits of the preview

- Level editor panels that share a tab group are not on screen at the same time. A panel behind another tab shows what it last showed (blank if it was never seen) and accepts no input until its tab is in front in the editor. The dock does not yet bring the tab forward automatically.
- Panels and lines are drawn over everything, without being hidden by the scene.
- Changes to a panel's content alone repaint the viewport at most 10 times a second.
- Grabbing a panel is implemented and tested in `pulsar_vr`, but the preview has no gesture for it. Use the card instead.

## In the headset

### Starting VR

OpenXR has to take part in creating the GPU device, so the choice is made when the editor starts. If a VR runtime's server is running and has a headset, the engine creates its one device through it, and the log says `GPU made through OpenXR`. Otherwise, or on any error, the usual device is created. Set the `PULSAR_NO_VR` environment variable to never try. The graphics backend must be Vulkan: choose Vulkan or Automatic under Editor Settings, Renderer / Device, Graphics Backend. On NVIDIA Spark devices, Automatic gives Direct3D 12, because [Vulkan can crash Windows there](/docs/engine-dev/foundations/settings#an-entry-that-changes-the-graphics-backend).

The level editor's toolbar shows nothing about VR until a runtime is running. Then it shows one of these:

| What the toolbar shows | Meaning |
|---|---|
| **VR: switch to Vulkan** | Another graphics backend is chosen. Clicking it chooses Vulkan, after which you must restart. |
| **VR: not safe here** | Vulkan is dangerous on this computer. Clicking it says why. |
| **Enter VR** | Ready. You appear at the viewport camera, facing the way it faces, on the floor of the room. |
| **Exit VR** (put on headset) | A session is running. The part in brackets shows while the headset is not being worn. |
| **VR: restart** | The runtime started after the editor, or startup failed (the tooltip says why). Save, close and open the editor again. |
| **VR options** | The dominant hand, and whether each panel is in hand, floating or off. |

### Controls

The controls are described by role rather than by side, so left-handed mode mirrors them.

| Control | Action |
|---|---|
| Dominant trigger | Use a panel, or select what the pointer is on. Over empty space, clear the selection. |
| Dominant A or X, on release | Add or remove the object being pointed at. |
| Dominant A or X with grip, held | Open the quick menu (see below). |
| Dominant B or Y | Close the quick menu. Otherwise cancel the move, and without a move, clear the selection. |
| Dominant grip | Move the selection, held where the pointer was: moving or turning the hand carries it. The move is one undo step. |
| Dominant stick | Up and down scrolls a panel (over the previews, it steps through them). Left and right turns by 30 degrees in one snap. |
| Off hand stick | Fly in the direction you are looking, at 4 m/s. |
| Off hand grip with stick | Fly up and down. |
| Off hand stick click | Show the next panel in the dock. |
| Off hand X or A | Undo. |
| Off hand Y or B | Redo. |

### The quick menu

The quick menu is a ring of common actions (`pulsar_vr::radial` and `ui_vr::quick`). Hold the dominant A or X and grip together, pressed in either order. A ring opens 55 cm along the hand's ray, facing your head, and stays there. Point into a slice, or push the dominant stick toward it, and let go of either button to perform it. Let go with the hand on the middle, or press B or Y, to do nothing. While the menu is held, and until both buttons are up, the trigger, grip, stick and A or X do nothing else. A move that the grip had started ends as its own undo step.

The level editor offers these actions, clockwise from the top: Duplicate, Turn right 45°, Bigger, Delete, Content Drawer, Undo, Smaller and Turn left 45° (`ui_level_editor/src/ui/vr.rs`). Redo is on the off hand's B or Y. Turning and resizing apply about each selected object's own origin, with one undo step per object. Another editor passes its own actions to `ui_vr::toolbar_button`. The picture of the menu is painted once for each highlighted slice with the editor's font and shown as a translucent overlay panel. It is positioned and highlighted once per window frame, like the panels.

### A panel in view

A panel can be held in view (`Placement::View`, in `pulsar_vr::view`). It stays low in the middle of your view wherever you turn your head, and slides up from below when first shown. It is drawn with `Follows::Head`, which the session places using the newest head pose each headset frame, once for both eyes. The pointer meets the panel where the head was at the last window frame, and the slide advances once per window frame. Only one panel can be in view at a time. Any panel can, through "In view" in VR options and the preview card, and a quick menu entry can toggle one (`QuickAction::toggle_in_view`).

### The content drawer

The content drawer (`ui_vr::panels::CONTENT_DRAWER`) is not normally on screen, so `ui_core` declares it. While VR asks for it (`ui_vr::panels::is_wanted`), the editor window draws it docked under the editor area at 1100 × 440 logical pixels, wrapped with `exportable`. It is docked so that nothing overlaps it or the other exported panels. It replaces the desktop drawer (floating or docked) in the meantime, and the saved layout is not changed. In the headset, two trigger pulls in the same place within half a second count as a double-click. Dragging from the drawer into the scene is not built.

## How the headset runs

### A frame

The session thread (shown as "VR headset" in the Tasks window) is paced by the headset. It locates the eyes and controllers, moves the rig, places the overlay's hand points and draws each eye with its own engine renderer of the level, so that each eye has its own temporal history, into one layer each of the runtime's image. Its renderer runtime is called "Headset (both eyes)". The interface thread reads the same tracking once per window frame (`ui_vr::headset`). Pointer, panel, selection and move events go into the viewport renderer's pointer queue, so they can be undone exactly like mouse edits.

### Threads and the GPU queue

Renderers of one level share its copy on the GPU and are drawn one at a time, so the eyes take turns with the viewports (`render_runtimes::drawing`; the turn logic is in `session/turns.rs`). Beginning, releasing and ending a headset frame also need exclusive use of the window's submit lock, because OpenXR uses the Vulkan queue in those calls, and the interface renderer holds the same lock while it submits and presents. Take the drawing turn first and the lock second. A replaced window device brings a new lock, and `render_runtimes` keeps the most recent lock and device offered.

### Recovering from a lost GPU

When the GPU device is lost, the window system asks for another, and it is also made through OpenXR. The old OpenXR instance is closed before a new one is opened, with retries for a few seconds, because after a real GPU crash Meta's runtime refused the old instance, and the loader allows only one at a time. The editor then enters VR again by itself, where you were, once the level's viewport has been built on the new device and has stayed ready for a few seconds. A session that fails for another reason is entered again in the same way. Both are limited so that a repeating crash does not loop: after three device replacements in ten minutes the editor uses an ordinary device and the toolbar says to restart, and there are at most three re-entries unless a session lasted two minutes in between.

### The Vulkan instance must be version 1.3

The Vulkan instance must be 1.3, as wgpu's own is (`helio_xr::create_wgpu_instance`). wgpu uses features that became core in 1.3 without enabling extensions, judging by the device. With a 1.2 instance, it believed image robustness was on and left shader texture reads unchecked, and every run on such a device lost it while a heavy pipeline was starting, whether in VR or not.

### The desktop while you are in VR

Only the eyes draw the level. The viewport from which VR was entered shows a half-size copy of the left eye about 30 times a second, cropped to fill it (`session/mirror.rs`, `render_runtimes/headset.rs` and `HelioRenderer::set_stand_in`). It still receives the editor's pointer events and commands in those frames. Every other renderer waits, keeps its last frame and builds nothing. When the headset stops drawing (because it was taken off) for a second, and when the session ends, they draw as before. Copying reads the headset's image, so an empty pass then prepares it for drawing again before OpenXR takes it back.

### Timing

While the headset is worn, `engine.log` receives a `VR timing:` line every two seconds. It reports frames drawn compared with the headset's refresh rate, missed refreshes, the time the headset thread spent waiting for the runtime, waiting for the editor's GPU locks, in OpenXR calls and recording the eyes, and each eye's GPU time with its most costly passes (`session/timing.rs`).

### Profiler scopes

The headset thread records under the thread name `VR headset`. The scope `VR::frame` covers one headset frame, from the pacing wait to submission, and contains `VR::wait for headset (xrWaitFrame)`, `VR::wait for GPU locks`, `VR::xrBeginFrame`, `VR::locate eyes (xrLocateViews)`, `VR::read controllers`, `VR::acquire headset image`, `VR::record eyes` (with `VR::record left eye` and `VR::record right eye`), `VR::mirror`, `VR::release headset image` and `VR::xrEndFrame`. The thread also declares what each scope is, marks the "VR headset" frames and their budget, names each eye's GPU lane and reports the runtime's display predictions (`session/report.rs`; see [the profiler](/docs/engine-dev/editor/profiler#headset)).

### Performance

VR draws the level twice per frame at the headset's resolution (1616 × 1648 per eye on a Quest 3S through Meta's runtime). Helio's single-pass stereo (`render_xr`) is not used, because it refuses render graphs that trace rays, and several passes have never run on a headset.

## Tests

The rules are tested in `pulsar_vr` and `pulsar_vr_overlay`. In `pulsar_vr_runtime`, one test draws both eyes into a two-layer image without a headset, and `tests/headset.rs` (ignored by default; see its header) creates the GPU through OpenXR and runs a real session.

## What has not been checked

On a Quest 3S, creating the device and starting and ending a session have been checked, but the headset was not worn. The following have not been checked: frames shown in the headset, tracking, the controllers, panels and moving objects in VR, frame rate and the toolbar in the running editor.

## What is not built

Grab gestures for panels are not built (`pulsar_vr` has the rules), nor are rotating objects, grabbing the world, hiding panels behind the scene, controller models, text entry, file dialogs, menus larger than their panel, haptics or an interface for plugins to react to the controllers. A panel still has to be on screen in the editor to update or take input. The interface side only runs while the editor window draws, so do not minimise it.

One question is still open. With floors and walls selectable, the selection line is visible almost all the time. Trying it in the headset should decide whether to limit its range or let objects opt out.

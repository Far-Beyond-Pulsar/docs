---
title: "Game controller input in the level viewport"
description: "Using a game controller to fly the camera, select objects and move them in the level editor."
order: 8
---

The level viewport, the 3D view in which you build a level, can be driven with a game controller. You can fly the camera, select objects at a crosshair and move the selection. The mouse and keyboard work as before and can be mixed with the controller. This page describes the controls, the behaviour behind them and the code.

![The level viewport of a cathedral scene with its camera toolbar](/docs/assets/viewport-controller/01-viewport.png)

*The level viewport that the controller flies through.*

## Controls

What a control does depends on whether an object that can be moved is selected.

| Control | Nothing selected | With a movable selection |
|---|---|---|
| Left stick | Fly the camera level with the ground (or, high above it, where the camera looks). | Move the selection over the ground, relative to the camera. |
| Right and left triggers | Move the camera up and down. | Move the selection up and down. |
| Right stick | Turn the camera. | Turn the camera. |
| Left bumper (held) | Nothing. | The left stick and triggers fly the camera, keeping the selection. |
| Right bumper (held) | Triple speed. | Triple speed. |
| A (bottom face button) | Select at the crosshair. | The same. On empty space, clear the selection. |
| X (left face button) | Add or remove the object at the crosshair. | The same. |
| B (right face button) | Nothing. | Revert the move in progress, or otherwise clear the selection. |
| D-pad left and right | Undo and redo. | Undo and redo. |

The layout follows familiar console and editor schemes. Twin sticks fly, with the triggers controlling height. While you hold objects, you move them over the ground relative to the view and the camera stick stays free, as in console level editors such as Halo's Forge. Using B to back out of a move is like grabbing and cancelling in Blender's modal transform.

## Behaviour

**Crosshair.** A crosshair appears while the controller is the input in use. Any key press hides it, and the controller then does nothing until you touch it again: press a button, or push a stick or trigger past 35%. A stick that is already held or that drifts does not count. The button press that brings the crosshair back does nothing else. Mouse input does not affect it.

**A held stick never changes its target.** If you select while flying, deselect or revert while moving, or press or release the left bumper, the left stick and triggers wait until you release them.

**Undo.** A whole move is recorded as one `Move` step. The move ends when the left stick and triggers have rested for 0.15 seconds, or immediately on A or X, a mouse click, a change of selection, a key press, or when the viewport stops taking input. It is reported as a `CompletedDrag`, so it is recorded exactly like a drag of the on-screen gizmo. The renderer queues these moves together with undo and redo from the D-pad in one list (`ViewportEdit`), so the editor applies them in the order in which they happened.

Undo and redo on the D-pad are the same as on the keyboard. They act on the whole history of the level and work in any tool mode. If you press them during a move, the move ends first and becomes the step that is undone. A held stick must be released before it moves anything again.

**Snapping.** Location snapping applies as in a gizmo drag, so the pivot lands on the grid, except that an axis asked to move less than half a step stays where it is.

**Speeds** are measured per second and scaled by the duration of each frame. The camera uses the viewport's camera speed, including its scaling with altitude. The selection moves at 0.6 metres per second for each metre of distance from the camera, and at least 1 metre per second.

**Dead zones.** Sticks ignore the first 15% of movement radially, are rescaled, and reach full strength at 95%. Triggers ignore the first 8%.

**Axis-aligned views.** In views that look straight along an axis, the left stick pans (or moves the selection within the view plane), the triggers zoom (or move it towards and away from you) and the right stick does nothing.

**When the controller is ignored.** It is ignored while the editor window does not have focus, while the viewport is hidden and while a game is playing. In a tool mode other than Level Edit it only drives the camera. Only the primary viewport uses the controller; viewports split off from it do not.

Dead zones, speeds and button bindings are constants in the code, and there are no settings for them.

## The code

| File | What it does |
|---|---|
| `ui_level_editor/src/ui/viewport/controller/mapping.rs` | Pure logic: dead zones, response curves, buttons and which input device is in use. |
| `.../controller/device.rs` | Turns reports from the gilrs controller library into `mapping` events. The editor uses gilrs directly, because it cannot depend on the input plugin. |
| `.../controller/mod.rs` | The service thread, the permission that the interface renews each frame, and the crosshair. |
| `engine_backend/.../helio_renderer/pad_control.rs` | `PadInput` (in `CameraInput.pad`), `PadAction`, speeds, and routing input to the camera or the selection. |
| `.../renderer/pad_move.rs` | Applies input once per frame on the render thread. |
| `.../interaction/nudge.rs` | Moves the targets of a gizmo drag without a cursor. |

## Flying between planets

The same camera (`helio_renderer::fly_camera`) serves the keyboard, the controller and the fly camera in a game. It changes how it behaves with altitude, so that flying works both on the ground and in space.

Near the ground, "forward" is level with the ground and the view turns with the local vertical. High above it, the camera moves where the eye looks. This freedom is computed by `camera_ground::flight_freedom`: it starts at 500 metres and is complete at 5 kilometres. There, looking up continues past the vertical, whatever you are looking at stays in place, and the horizon rolls to match the nearest planet. If you look straight along the vertical, at the planet ahead, there is no level way round, so the horizon waits until there is one. Speed grows with height above the ground.

**Focus.** Pressing F, or double-clicking in the viewport, flies to the selected object (`HelioEditorMailbox::fly_camera_to` and `camera_travel`). The flight takes 0.4 seconds to something in the same room and about 3 seconds to another planet, with a speed that is even on a logarithmic scale at both ends. The path leaves along the vertical of the starting point and arrives along the vertical of the destination, so it passes through neither planet. Any camera input during the flight takes over.

A click on the ground of a planet selects it from any distance (described in [Picking and sub-objects](/docs/engine-dev/geometry/instance-picking), part P1).

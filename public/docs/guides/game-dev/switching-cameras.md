---
title: "Switching cameras"
description: "Move the player's view smoothly from one camera to another, or cut to it"
category: "game-dev"
position: 27
icon: "Video"
lastUpdated: "2026-12-30"
---

A game often shows something other than the player's character for a moment, such as a door that opens far away. This guide shows how to turn the view to another camera and back, from a Blueprint and from Rust. For a planned scene with several shots, use a [sequence](../cinematics) instead.

The object that the player looks through is the **view target**. While a player controls a character, that character is the view target, and its camera shows the game. You change the view by choosing another target.

A change can be a cut or a blend. A **cut** switches at once. A **blend** moves the view from the camera shown now to the next one over some seconds, so the player sees where the new view is. Use a cut when the two places are far apart or have walls between them, because a blend moves in a straight line and goes through them.

## Before you start

Place an object where the view should go, and add a **CameraComponent** to it. Turn the object so that it looks the right way. The view target can also be an object with the camera on an object beneath it.

A level camera can have a higher **Priority** than others, but that does not matter here: the camera of the view target comes before all of them.

## Turn the view from a Blueprint

These nodes are in the **World** group:

| Node | What it does |
|---|---|
| Set View Target | Cuts to the camera of an object |
| Set View Target with Blend | Moves the view there over a number of seconds |

**Set View Target with Blend** has three inputs:

- **entity** is the object to look through.
- **seconds** is how long the blend takes, in game time. With 0 the view cuts.
- **curve** is how the view moves along. **Ease In Out** starts and ends gently and suits most uses. **Linear** keeps one speed, **Ease In** only starts gently and **Ease Out** only ends gently.

To go back to the player, call the same node with the player's character as **entity**.

You do not have to wait for a blend to end. When you choose another target during a blend, the view turns there from where it is at that moment.

## Turn the view from Rust

A Rust class calls `cx.set_view_target`. This class looks through the camera on its own object as soon as it starts:

```rust
use pulsar::prelude::*;

#[pulsar::class]
pub struct Lookout {}

impl Class for Lookout {
    fn begin_play(&mut self, cx: &mut Cx) {
        cx.set_view_target(Some(cx.entity), ViewBlend::over(1.5));
    }
}
```

`ViewBlend::over(1.5)` is a blend of 1.5 seconds with the curve Ease In Out. To choose another curve, add `.with_curve(BlendCurve::Linear)`. `ViewBlend::CUT` switches at once. With `None` in place of the object, the camera with the highest **Priority** in the level shows the game. The function returns `false`, and the view stays as it is, when the object no longer exists.

## What moves during a blend

Both cameras stay live. When the character runs or the other camera rides on a car, the view follows both. If the object that the view leaves is destroyed, the view goes on from where that object was last.

The position, direction and field of view change gradually. The player can still control the character while the view is elsewhere. To stop that, switch the input mode with **Set Input Mode**.

## Cut after a teleport

The picture is drawn with help from the frames before it, which keeps edges steady and noise low. After a cut to another camera the engine starts fresh by itself. It cannot know this when the same camera jumps, for example when you teleport the character that the player looks through. Then the old picture can smear over the new one for a moment.

Call **Camera Cut** (in the **Game** group) right where you teleport. In Rust, call `cx.cut_camera()`. Do not call it for ordinary fast movement, because each cut makes the picture noisier for a moment.

In a multiplayer game, call it on the machine of the player whose view jumped.

## Known limits

- Depth of field, exposure and the other picture settings on a camera change at once, halfway through the blend.
- The view cuts halfway between a perspective camera and an orthographic one.
- The view cuts when no camera in the level shows the game before or after the change.
- There is one view target for the player at each machine. Split screen is not supported.

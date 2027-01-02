---
title: "Staging a cutscene"
description: "How a director locks input, hides the HUD, shows subtitles and changes the speed of game time without knowing the systems that honour it."
---

A **director** is code that stages the game for a while, such as a cutscene or a tutorial. It has to stop the player from acting, clear the screen, show subtitles and sometimes slow time. This page covers the shared state that carries those requests, and which parts of the engine honour each one.

The state lives in `pulsar_scene_model::presentation`, one `Presentation` for each world. The director does not call the input runtime or the UI plugin, so either plugin can be absent.

## Making a request

`presentation::of(world)` gives the `Presentation` and makes it on first use. Each request returns a guard. The request ends when the guard is dropped, so a director that is stopped or skipped cannot leave the game locked. Ending the session withdraws every request.

| Method | Guard | Several holders |
|---|---|---|
| `lock_input(&["Skip"])` | `InputLock` | Input stays locked until the last one is dropped. The named actions of every holder pass. |
| `hide_hud()` | `HudHide` | The HUD stays hidden until the last one is dropped. |
| `show_subtitle(Subtitle)` | `SubtitleLine`, with `set` | The newest line shows. |
| `show_loading(LoadingScreen)` | `LoadingScreenShown`, with `set` | The newest screen shows. |
| `dilate_time(factor)` | `TimeDilation`, with `set` | The factors multiply. |

## Input

While input is locked, the host publishes `GameplayInputSuppressed` to the session, as it does for a menu. The input runtime then reads only the keys bound to the actions you let through, and publishes only those actions. Held actions complete. The free cameras and the late look (the frame's last-moment mouse turn) stand still. Scripts still hear raw key events.

A menu (`InputMode::Ui`) wins over a lock, so nothing passes while a menu is open.

## HUD and subtitles

Hiding the HUD hides every screen widget and does not change `WidgetComponent::enabled`. Set **Stays In Cutscenes** on a widget that must remain, such as a skip prompt or a pause menu. Widgets in the world are not affected.

A `Subtitle` has a text, a speaker name (empty for none) and a safe area, which is the part of each edge of the picture it keeps clear (0.05 is 5 percent). The UI plugin draws it over the widgets, and sizes it from the height of the picture and the project's screen scale. The text and the name are looked up in the [translations of the game](/docs/engine-dev/gameplay/localization), so a script passes them in the source language.

## Loading screen

The tick loop asks for the [loading screen](/docs/engine-dev/scene-data/level-loading#the-loading-screen) through the same state. A `LoadingScreen` has a progress from 0 to 1 and a list of objects. The UI plugin covers the picture and hides every screen widget, except the widgets on those objects, which it draws over the screen.

## Time dilation

The factor is limited to the range 0.0001 to 100. 0.5 is half speed. The tick multiplies its delta before systems, components, scripts, animation, physics and the renderer's animation clock see it. Play time in saves and level streaming use the clock's delta. A director that must keep its own pace reads `unscaled_delta_seconds`.

Sounds follow the factor too: they play slower and lower, or faster and higher, within the range a voice can play. Voice chat does not. A script sets a factor of its own with [Set Time Scale](/docs/engine-dev/gameplay/gameplay-framework#change-the-speed-of-game-time-from-a-script), and the two multiply.

A multiplayer game does not replicate the factor.

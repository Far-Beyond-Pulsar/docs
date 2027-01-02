---
title: "Play a sequence in your game"
description: "Start, control and skip sequences with a component, Blueprints or scripts"
category: "cinematics"
position: 8
icon: "Gamepad2"
lastUpdated: "2026-12-29"
---

A sequence plays in the game when something starts it. You can use a component for a sequence that starts with the level, and Blueprints or scripts for everything else.

## Start with the level

Add a **SequencePlayerComponent** to an object in the level.

![The settings of the sequence player component](/docs/assets/cinematics/player-component.webp)

| Setting | What it does |
| --- | --- |
| **Sequence** | The `.sequence` file to play. |
| **Play On Start** | Plays the sequence when the game starts. It is on by default. |
| **Roles** | Gives an object to each role of the sequence. |

The component plays once in each game session. In a multiplayer game the server starts it and the players follow. A disabled component does not play.

## Start from a Blueprint or script

Blueprints have these nodes in the **Sequence** category, and scripts have functions of the same names.

| Function | What it does |
| --- | --- |
| `sequence::play(path)` | Starts a sequence and returns its identifier. |
| `sequence::play_bound(path, binding, object)` | Starts it with an object in a role. |
| `sequence::preload(path)` | Loads a sequence before you need it. |
| `sequence::stop(id)` | Stops it. |
| `sequence::skip(id)` | Skips to the end. |
| `sequence::skip_current()` | Skips the sequence that is playing. |
| `sequence::set_paused` | Pauses or continues. |
| `sequence::seek(id, seconds)` | Jumps to a time. |
| `sequence::goto(id, marker)` | Jumps to a marker. |
| `sequence::choose(id, option)` | Picks an option at a choice. |
| `sequence::choices(id)` | Lists the options that are open. |
| `sequence::release(id)` | Ends a loop. |
| `sequence::is_playing(id)` | Says whether it still plays. |
| `sequence::outcome` | Says how it ended: finished, skipped, interrupted or stopped. |

The sequence player component sends these events: `SequenceStarted`, `SequenceMarker`, `SequenceChoice` and `SequenceEnded`. Use them instead of asking every frame.

## Set how it plays

Click **Playback** in the toolbar of the sequence editor. A tick marks each setting that is on.

![The Playback menu](/docs/assets/cinematics/playback-menu.webp)

| Setting | What it does |
| --- | --- |
| **Layered (does not interrupt)** | Plays beside other sequences. |
| **Can be interrupted** | Lets a later sequence take its place. |
| **Can be skipped** | Lets the game skip it. |
| **Loop** | Starts again at the end. |
| **Restore values at the end** | Puts changed values back after it ends. |
| **Lock input** | Blocks the player's input, except the `Skip` action if the sequence can be skipped. |
| **Hide the HUD** | Hides the heads-up display. |
| **Blend in** and **Blend out** | Moves the view smoothly from the game camera and back, over 0 to 2 seconds. |
| **Blend** | Sets how the blend speeds up and slows down. |

A sequence that is not layered is exclusive. When a new exclusive sequence starts, it interrupts the one that plays and the engine logs a warning. An interrupted sequence counts as skipped.

## Let the player skip

The engine does not skip a sequence by itself. Make an input action named `Skip`, and call `sequence::skip_current` when it is pressed. A skipped sequence follows the default option at each choice.

## Known limits

- The editor cannot change the name of the `Skip` action.
- The steps on this page come from the engine's behaviour and were not tried in a packaged game.

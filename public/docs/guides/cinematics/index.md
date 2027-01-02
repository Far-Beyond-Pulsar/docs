---
title: "Cinematics"
description: "Make cutscenes with the sequence editor, play them in your game and render them to movies"
category: "cinematics"
position: 2
icon: "Clapperboard"
lastUpdated: "2026-12-29"
---

A **sequence** is a timeline that moves objects, changes their properties, plays sounds and switches between cameras. You use sequences for cutscenes, scripted moments in a level and movies you share outside the game. These guides show how to make a sequence, play it in your game and render it to image files.

![The sequence editor with a sequence of eight shots](/docs/assets/cinematics/overview.webp)

*A finished sequence. The Program panel shows the picture, and the timeline below shows the shots and tracks.*

## The parts of the editor

A sequence is a file with the extension `.sequence`. It opens in its own tab, with these parts.

| Part | What it does |
| --- | --- |
| Toolbar | Plays the sequence, cuts, records, saves and adds objects. |
| **Program** | Shows the picture of the camera that is **on air**, that is, the camera the sequence looks through at the playhead. |
| **Cameras** | Shows a small picture of each camera in the sequence. |
| **Details** | Shows the settings of what you select. |
| **Timeline** | Holds the ruler, the camera cuts and the tracks. |
| **Curves** | Shows the values of keys as lines you can shape. |
| **Render Queue** | Makes movies from the sequence. |

The **playhead** is the red line on the timeline. It marks the time you are looking at.

The first half of the toolbar holds the level of the sequence, the playback buttons and the time.

![The level button, playback buttons and time](/docs/assets/cinematics/toolbar-transport.webp)

The other half holds the buttons for preview, playback settings, recording and adding things.

![Preview, playback, recording and add buttons](/docs/assets/cinematics/toolbar-tools.webp)

## The guides

Start with [Your first sequence](./your-first-sequence). Read the others when you need them.

1. [Your first sequence](./your-first-sequence): two cameras, two shots and one camera move
2. [Objects and tracks](./objects-and-tracks): what a sequence can control
3. [Keys and curves](./keys-and-curves): shape how values change over time
4. [Camera cuts](./camera-cuts): shots, dissolves and camera pictures
5. [Markers and sub-sequences](./markers-and-sub-sequences): loops, choices and reuse
6. [Clips and subtitles](./clips-and-subtitles): animation, sound, particles and text
7. [Recording](./recording): set keys while you work, or record a performance
8. [Play a sequence in your game](./play-in-game): components, scripts and skipping
9. [Camera rigs and shake](./camera-rigs): cameras that follow, ride rails and shake
10. [Render a movie](./rendering-movies): image files, sound and video
11. [Shortcuts and layout](./shortcuts-and-layout): keys, mouse actions and panels
12. [Troubleshooting](./troubleshooting): what to check when something goes wrong

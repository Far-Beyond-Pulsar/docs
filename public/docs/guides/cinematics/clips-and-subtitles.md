---
title: "Clips and subtitles"
description: "Play animation, sound and particles from the timeline and show subtitles"
category: "cinematics"
position: 6
icon: "AudioWaveform"
lastUpdated: "2026-12-29"
---

A **clip** is a piece of an asset that plays for a stretch of time on a track. This page covers animation, audio and particle clips, and subtitles.

## Add a clip

Each kind of clip accepts certain files.

| Track | Files |
| --- | --- |
| **Animation track** | `.animseq` |
| **Audio track** | `.wav`, `.ogg`, `.mp3` and `.flac` |
| **Particles track** | `.particles` |

The quickest way is to drag a file from the Files drawer onto the timeline. Drop it on the row of an object to play it on that object. You can also add an empty track with **+ Track**. That menu adds to the whole sequence, or to the selected object.

![The Track menu](/docs/assets/cinematics/track-menu.webp)

![Audio and subtitle clips on the timeline](/docs/assets/cinematics/clip-lanes.webp)

## Change a clip

Edit a clip with the mouse.

- Drag the clip to move it in time.
- Drag an edge to trim it.
- Drag a top corner to fade the clip in or out.
- Hold `Alt` and drag to **slip** the clip, which changes the part of the file it plays.
- Press `S` to split a selected clip at the playhead.

Two clips that overlap on a track fade from one into the other. The Details panel sets the **Rate** and can loop the asset to fill a longer clip.

![The details of a clip](/docs/assets/cinematics/clip-details.webp)

The first time you add a sound file, its clip can be two seconds long although the file is longer. Drag the right edge to show the rest.

## Add subtitles

1. Click **+ Track** and choose **Subtitle track**.
2. Put the playhead where the line starts.
3. Click **+** on the subtitle row.
4. Select the line and type its **Text** and **Speaker** in the Details panel.

![The details of a subtitle](/docs/assets/cinematics/subtitle-details.webp)

**Safe area** keeps the text away from the edges of the screen, by 0, 5 or 10 percent. The Program panel shows the subtitle as you scrub.

![A subtitle in the Program panel](/docs/assets/cinematics/subtitle-preview.webp)

## Known limits

- The sound of audio clips in the editor preview was not checked for this page.
- The animation and particle clips were not tried for this page.

---
title: "Markers and sub-sequences"
description: "Loop, jump and branch with markers, and build long cinematics from smaller sequences"
category: "cinematics"
position: 5
icon: "Flag"
lastUpdated: "2026-12-29"
---

Markers name moments in a sequence and can change where playback goes next. Sub-sequences put one sequence inside another. Together they let you build long or interactive cinematics from small parts.

## Add a marker

A **marker** is a named point on the timeline. Press `M`, or click the flag button, to add one at the playhead.

![Markers on the ruler](/docs/assets/cinematics/markers-ruler.webp)

Select a marker to name it and to choose what happens when playback reaches it.

| Action | What happens |
| --- | --- |
| **Nothing** | Playback continues. The game still hears about the marker. |
| **Jump** | Playback moves to another marker. |
| **Loop** | Playback repeats the part from another marker until the game releases it. |
| **Choice** | Playback waits until the game chooses an option. |

For **Jump** and **Loop**, click the **to** button and choose the target marker. A loop ends when a script calls `sequence::release`.

![A loop marker](/docs/assets/cinematics/marker-loop.webp)

For a **Choice**, give each option a name and a target. Click **Add option** for more. The game picks an option with `sequence::choose`. Click **On skip** on the option that a skipped sequence follows.

![A choice marker with two options](/docs/assets/cinematics/marker-choice.webp)

## Put a sequence inside another

A **sub-sequence** is a clip on the timeline that plays another sequence file. Use it to split a long cinematic into scenes that you can work on one at a time.

1. Put the playhead where the scene starts.
2. Click **+ Sub-sequence** in the toolbar.
3. Choose a sequence file.

![The list of sequence files](/docs/assets/cinematics/sub-sequence-picker.webp)

The clip appears on its own row.

![A sub-sequence on the timeline](/docs/assets/cinematics/sub-sequence-row.webp)

Drag the clip to move it, or drag its edges to trim it. The Details panel sets its **Rate** from 0.25 to 4 times normal speed. Double-click the clip to open the sequence in it. A sequence cannot contain itself.

![The details of a sub-sequence](/docs/assets/cinematics/sub-sequence-details.webp)

## Keep several takes

A **take** is one version of a sub-sequence. Takes let you try another version without losing the first one. Click **Take 1** on the row to switch takes, or to choose **New take** or **Duplicate take**.

![The take menu](/docs/assets/cinematics/take-menu.webp)

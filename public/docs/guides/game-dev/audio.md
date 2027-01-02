---
title: "Audio"
description: "Make a sound graph and play it from an object"
category: "game-dev"
position: 23
icon: "Volume2"
lastUpdated: "2026-12-31"
---

# Audio

A **sound graph** (`.sound` file) describes a sound as nodes: which recordings play, how one is chosen, and how it varies. A graph lets you give a sound some variety, so that the same footstep does not sound identical every time. An **AudioSourceComponent** plays a sound from an object in a level.

This guide makes a graph with one footstep recording and plays it from an object.

## 1. Create a sound graph

In **Files**, right-click and choose **New > Audio > Sound graph**. The same menu has **Audio mixer** and **Music**.

![The New > Audio menu](/docs/assets/audio/01-new-sound-graph.webp)

The new file appears in **Files**.

![The sound graph file](/docs/assets/audio/02-sound-file.webp)

Double-click it. A new graph is **Random → Vary → Output**. A **node** is one step of the graph. **Random** picks one of the sounds connected to it by chance. **Vary** makes what it receives a little quieter, higher or lower each time. **Output** is what you hear.

A warning at the top says that Random has nothing connected to it. The graph has no recording to play yet.

![A new sound graph](/docs/assets/audio/03-sound-graph-editor.webp)

## 2. Add a recording

Click **+ Add node**.

![Node groups](/docs/assets/audio/04-add-node.webp)

Open **SOUNDS**. **Sound file** plays a file from your project. The other entries are recordings that come with the engine.

![The sounds list](/docs/assets/audio/05-sounds-list.webp)

Add **Step: concrete**. Properties shows its **Volume**, in decibels (dB), and its **Pitch**, in semitones. A semitone is the step between two neighbouring keys on a piano.

![The step node](/docs/assets/audio/06-step-node.webp)

## 3. Connect it

Drag from the output of the step node to the **+** input of **Random**. The warning goes away, and the input shows its share, 100 %. The share is how often Random picks that input. Save.

![Connected](/docs/assets/audio/07-step-connected.webp)

## 4. Play it from an object

In the level, select an object, click **+** on Components and add **AudioSourceComponent**.

![The component list](/docs/assets/audio/08-component-list.webp)

The component appears on the object.

![AudioSourceComponent added](/docs/assets/audio/09-audio-source-added.webp)

Its properties include **Enabled**, **Sound Asset**, **Source Channel**, **Volume** and **Bus**. A **bus** is a channel of the project's audio mixer that the sound plays into, so that you can control groups of sounds together.

![Audio source properties](/docs/assets/audio/10-audio-source-properties.webp)

Under **Sound Asset**, choose your graph.

![Choosing the sound](/docs/assets/audio/11-choose-sound.webp)

The property shows the name of your graph.

![Sound assigned](/docs/assets/audio/12-sound-assigned.webp)

Save the level.

## 5. Hear it

A level that you are editing is silent. Press **Play in Editor** to hear its sounds.

You can replace a sound file while the editor or a game from it is running, for example by exporting it again from your audio program. The new file is heard the next time the sound starts. A sound that is already playing finishes, or loops on, with the old audio.

One recording that repeats still sounds like a machine. To make footsteps sound like walking, add a second and a third step recording and connect each of them to **Random**. The shares then divide between them, and **Vary** makes even the same recording a little different each time.

## Doppler

A sound that moves towards you sounds higher, and lower when it moves away. This is the **Doppler effect**. It is off by default, so that a project sounds as it did before you turn it on.

To turn it on, open the project settings and set **Doppler** on the **Spatial** page. `0` turns it off, `1` is the effect as it happens in air, and larger values up to `4` exaggerate it.

Sounds that share one reading of a file keep their pitch, because the engine cannot bend one of them without bending the others.

## Check what the computer plays

The **Audio Mixer** window shows the number of channels, the sample rate and the sample type of the output. It also counts **Gaps**, the times when the sound was not ready in time and you may have heard a click. A count that keeps rising means that the computer cannot keep up.

## Sounds in a large level

A level that streams takes objects out of the world when they are far away. A sound leaves only if it can come back without anyone noticing:

- An Audio Source leaves when it loops, plays on start and has no **Noise Reach**. It leaves beyond its largest distance, and it starts from the beginning when it returns.
- An ambient zone leaves when it plays on start and has a radius.

Every other sound stays, such as one that plays once or one that a script starts.

## Known limits

- Nothing was listened to while writing this page, so what you should hear is not verified, including the editor's preview button.
- The mixer's buses and saved mixes, music and the Blueprint play and stop nodes are not covered here.
- The Doppler effect and the gap count were checked by tests, not by ear or on a real sound card.

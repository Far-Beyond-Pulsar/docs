---
title: "Audio"
description: "Make a sound graph and play it from an object"
category: "game-dev"
position: 23
icon: "Volume2"
lastUpdated: "2026-12-25"
---

# Audio

A **sound graph** (`.sound` file) describes a sound as nodes: which recordings play, chosen how, and with what variation. An **AudioSourceComponent** plays a sound from an object in a level.

## 1. Create a sound graph

In **Files**, right-click and choose **New > Audio > Sound graph**. The same menu has **Audio mixer** and **Music**.

![The New > Audio menu](/docs/assets/audio/01-new-sound-graph.png)

![The sound graph file](/docs/assets/audio/02-sound-file.png)

Double-click it. A new graph is **Random → Vary → Output**. The warning at the top says that Random has nothing connected to it.

![A new sound graph](/docs/assets/audio/03-sound-graph-editor.png)

## 2. Add a recording

Click **+ Add node**.

![Node groups](/docs/assets/audio/04-add-node.png)

Open **SOUNDS**. **Sound file** plays a file from your project; the other entries are recordings that come with the engine.

![The sounds list](/docs/assets/audio/05-sounds-list.png)

Add **Step: concrete**. Properties shows its **Volume** (dB) and **Pitch** (semitones).

![The step node](/docs/assets/audio/06-step-node.png)

## 3. Connect it

Drag from the step node's output to the **+** input of **Random**. The warning goes away and the input shows its share, 100 %. Save.

![Connected](/docs/assets/audio/07-step-connected.png)

## 4. Play it from an object

In the level, select an object, click **+** on Components and add **AudioSourceComponent**.

![The component list](/docs/assets/audio/08-component-list.png)

![AudioSourceComponent added](/docs/assets/audio/09-audio-source-added.png)

Its properties include **Enabled**, **Sound Asset**, **Source Channel**, **Volume** and **Bus**.

![Audio source properties](/docs/assets/audio/10-audio-source-properties.png)

Choose your graph under **Sound Asset**.

![Choosing the sound](/docs/assets/audio/11-choose-sound.png)

![Sound assigned](/docs/assets/audio/12-sound-assigned.png)

Save the level.

## Known limits

- Nothing was listened to while writing this page, so what you should hear is not verified, including the editor's preview button.
- The audio plugin's notes say that a level that is not being played is silent: play the game to hear an audio source.
- The mixer, music and the Blueprint play and stop nodes are not covered here.

---
title: Known issues
description: Problems in the Pulsar beta that are known and still open, with a link to each report.
order: 5
icon: CircleAlert
lastUpdated: "2026-12-30"
---

This page lists problems that are known and still open in the Pulsar beta. Read it before you report a problem, because yours may already be here. Each entry links to its report on GitHub, where you can add what you saw.

The list does not hold every open report. All of them are in the [issue list on GitHub](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues).

## Play in the editor

- A project with Rust game code plays in a window of its own, not inside the editor. **Pause**, **Step** and the events panel do not reach that window ([#2663](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2663)).
- Play can double the video memory that the editor uses. On a graphics card with 8 GB, a large level can run out of memory and break the editor ([#2349](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2349)).

## Rendering

- Bevels that are thinner than a pixel can break into white dots when you see them from far away ([#2462](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2462)).
- Distant trees made with virtual geometry can be slow to draw and can show floating specks of leaves ([#2227](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2227)).
- With DirectX 12, virtual geometry takes much longer to draw than with Vulkan, mostly for leaves. To compare, choose Vulkan where your computer has it ([#3109](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3109)).

## Large worlds

- An object that play has moved or changed stays loaded until the level ends, so long sessions use more and more memory ([#2831](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2831)).
- Objects with a script do not stream out ([#2844](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2844)).

## Found in the code and not yet reproduced

The developers found the problems below by reading the code. Nobody has reproduced them yet, so what you see may differ.

- Two Rust classes with the same name, in different modules, replace each other ([#3352](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3352)).
- A typing error in `Pulsar.toml` can turn disabled plugins back on, with no message in the editor ([#3349](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3349)).
- The Blueprint file nodes always return an error, in Play and in packaged games ([#3336](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3336)).
- After you duplicate or paste a group, a link inside the copy can still point to the original. An object under a child that a class made can move when you reload the level ([#3328](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3328)).
- Normal maps look inverted on mirrored objects, that is, objects with a negative scale ([#3333](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3333)).
- A walking NPC that follows an object keeps going after the object is gone ([#3340](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3340)).
- A shared editing session that has run for more than an hour may not reconnect after a network drop. Edits that you make while disconnected are not shared ([#3337](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3337)).
- Zone servers built from different game content can lose objects that cross between them ([#3351](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3351)).

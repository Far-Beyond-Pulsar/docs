---
title: Known issues
description: Problems in the Pulsar beta that are known and still open, with a link to each report.
order: 5
icon: CircleAlert
lastUpdated: "2026-12-31"
---

This page lists problems that are known and still open in the Pulsar beta. Read it before you report a problem, because yours may already be here. Each entry links to its report on GitHub, where you can add what you saw.

The list does not hold every open report. All of them are in the [issue list on GitHub](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues).

## Play in the editor

- Play can double the video memory that the editor uses. On a graphics card with 8 GB, a large level can run out of memory and break the editor ([#2349](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2349)).

## Rendering

- Bevels that are thinner than a pixel can break into white dots when you see them from far away ([#2462](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2462)).
- Distant trees made with virtual geometry can be slow to draw and can show floating specks of leaves ([#2227](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2227)).
- With DirectX 12, virtual geometry takes much longer to draw than with Vulkan, mostly for leaves. To compare, choose Vulkan where your computer has it ([#3109](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/3109)).

## Large worlds

- In a level that streams, some objects never leave the world, so they keep using memory. They include objects with a script whose class does not [say that it may leave](/docs/engine-dev/scene-data/level-streaming#objects-with-a-script), and in a multiplayer session all objects with a script ([#2844](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2844)).

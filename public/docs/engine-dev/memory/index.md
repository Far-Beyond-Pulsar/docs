---
title: "Memory and Textures"
description: "How the engine holds, limits and inspects memory, both in main memory and on the graphics card."
order: 9
icon: "MemoryStick"
collapsed: true
---

A game engine can use memory very quickly: a few hundred large textures are enough to fill a graphics card. This section explains how Pulsar keeps memory under control and how you can see where it has gone.

Start with [Memory](/docs/engine-dev/memory/memory), which describes the stages an asset passes through from the file on disk to the graphics card, the rules for holding and freeing memory, and the Memory Explorer tool. Then read [Video memory](/docs/engine-dev/memory/vram), which is about the graphics card only: how every allocation is tagged with its owner, and the VRAM Map window that shows the result. Finally, [Texture streaming](/docs/engine-dev/memory/texture-streaming) explains how the engine decides how much of each texture to keep in video memory, using a budget, measurements of what is visible and, optionally, tiles.

## Plans and records

The document below is not kept as a description of the engine as it is today, so it remains in the engine repository.

| Document | Kind | About |
|---|---|---|
| [RAM_ATTRIBUTION](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/RAM_ATTRIBUTION.md) | Record | Where the process's memory is, and how to look. |

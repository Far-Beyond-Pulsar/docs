---
title: "System requirements"
description: "What a computer needs to run the Pulsar editor, which platforms work and what has not been measured."
category: "getting-started"
order: 5
lastUpdated: "2026-12-30"
---

This page helps you to find out whether your computer can run the Pulsar editor. It lists what the editor asks of a graphics card, which platforms work and what has not been measured.

## Platforms

A **platform** is an operating system on one kind of processor. Pulsar supports games on Windows x64. Linux x64, macOS on Apple Silicon and Android are previews, and every other target is experimental. A preview has not been verified from end to end. An experimental target has never run, or cannot build a game. [Platform support status](/docs/engine-dev/building/platform-support) says what has been tried on each.

## Graphics card

The editor draws with one of the graphics interfaces in the table. A **graphics interface** is what a program uses to talk to the graphics card, through its driver.

| System | Interface |
|---|---|
| Windows | Vulkan, or Direct3D 12 when no card offers Vulkan or when the settings ask for it |
| Linux | Vulkan |
| macOS | Metal |

Having the interface is not enough. The card and its driver must also offer the features below. The names are those of the graphics library that the engine uses, and they appear in the error message.

| Feature | Needed on |
|---|---|
| `TEXTURE_BINDING_ARRAY` and `SAMPLED_TEXTURE_AND_STORAGE_BUFFER_ARRAY_NON_UNIFORM_INDEXING` | Windows, Linux and macOS |
| `PRIMITIVE_INDEX` and `INDIRECT_FIRST_INSTANCE` | Windows, Linux and macOS |
| `VERTEX_WRITABLE_STORAGE` | Windows, Linux and macOS |
| `MULTI_DRAW_INDIRECT_COUNT`, `TIMESTAMP_QUERY` and `TIMESTAMP_QUERY_INSIDE_ENCODERS` | Windows and Linux. macOS uses them when the card has them. |

The card must also allow 512 entries in a binding array for each shader stage.

If no card qualifies, the editor does not open a window. A message says which card lacks which feature. Install the newest driver from the maker of the card and try again.

**Hardware ray tracing** is optional. On a card without it, the renderer draws without ray tracing.

## Memory and disk

No minimum memory, video memory or graphics card model has been measured, so this page states none. Building the engine from source takes tens of gigabytes of disk in its `target` directory.

## Experimental features and limitations

The guides and engine pages state their own limits, usually in a section called "Known limits", "Current limits" or "Not built". Read that section before you rely on a feature. Platforms have levels, which are listed above.

## Known limits

- The features above are what the editor asks for when it opens. A built game asks for its own set, which this page does not list.
- No list of tested graphics cards or driver versions exists.

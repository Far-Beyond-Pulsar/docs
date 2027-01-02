---
title: "Where the process's memory goes"
description: "How to attribute the editor's main memory to its owners, and why command encoders must not pile up."
order: 50
lastUpdated: "2026-12-29"
---

The editor's working set can be far larger than its video memory use, with neither the SceneDB Inspector nor the VRAM Map showing anything of that size. The usual cause is **graphics driver command memory**. This page explains how to read Windows' numbers, how to measure, what was found on large forest levels and the rules that follow. See also [Memory](/docs/engine-dev/memory/memory) and [Video memory](/docs/engine-dev/memory/vram).

## Memory that nobody seems to own

This happened. The operating system said that the editor used 14.7 GB of main memory. The engine's own data on the heap explained only a part of it, and the graphics card's memory, 6.1 GB, is counted elsewhere. Several gigabytes had no owner that anybody could name.

They belonged to the graphics driver. To draw a frame, the engine writes lists of orders for the graphics card, such as "take this buffer, draw these triangles". Each list is written with a **command encoder**, and a frame needs about ten. The driver keeps memory for each of them.

In normal use a few frames are on their way at any time, and nobody notices. Then somebody takes a screenshot. The code draws 90 frames as fast as it can and waits for none of them, so about 1,000 encoders exist at once. When the card has finished, their work is done, but they were kept in case they were needed again.

The rest of this page shows which tools find such a case, what they found in this one, what was changed, and the rules that keep it from coming back.

## Reading Windows' numbers

- Windows counts write-combined private memory in a process's private bytes. When it is resident it is system RAM handed out by the graphics driver ("shared GPU memory"). When it is not resident it is a CPU window onto video memory and costs no RAM. Private bytes therefore overstate RAM use; the working set does not.
- The driver also keeps CPU objects in the process's default heap, which is the one Rust's allocator uses, so "heap" is not only Rust data.

![The Memory tab of Mission Control with in use, committed and cached system memory](/docs/assets/process-memory/01-memory-tab.webp)

*The **Memory** tab of Mission Control reports the system figures, including committed memory.*

## Tools

| Tool | What it answers |
|---|---|
| MCP `memory_process` | Every committed byte by what backs it and how much is in RAM: heap, GPU memory the driver put in system RAM (grouped by allocation size), windows onto video memory, mapped files and executables, plus DXGI video memory usage and each engine device's wgpu counters (`command_encoders`, buffers, textures, bind groups, allocator bytes). Read-only, a few hundred milliseconds on a 20 GB process. |
| MCP `memory_heap` | The Rust heap by call stack (`start`, `report`, `stop`). In release builds the stacks are good only for sizes, not names. |
| External, read-only | PowerShell with `VirtualQueryEx`, `QueryWorkingSetEx` and `ReadProcessMemory`, and `Get-Counter '\GPU Process Memory(pid_<pid>*)\*'`. |

To tell a cache from a leak, read `memory_process` before a level is opened, with it open, and after its tab is closed. The MCP tool `close_open_editor` closes a tab by its index from `query_open_editors`, so a script can do all three. What stays after the close is the retained memory; do it twice, and what grows between the two closes is the part to look at.

Each editor with the MCP server on writes `<app data>/mcp/endpoint-<pid>.json` and deletes it when the server stops. A closed window can leave a stale file, which a client can ignore by checking the process id.

## How the owners were identified

- Resident write-combined blocks of 32 MiB contain NVIDIA push-buffer methods. They are D3D12 command allocator memory and appear in no wgpu allocator report.
- Heap segments of about 15.6 MiB full of 608-byte objects belonging to `nvwgf2umx.dll` are the command allocators' CPU state. When unused encoders were destroyed (652 down to 43), these segments fell from 103 to 10.
- The driver keeps its 32 MiB push-buffer blocks pooled after the allocators are destroyed, so only avoiding a burst prevents that part.
- Some driver heap memory, from hundreds of megabytes to a few gigabytes after heavy loading, has no identified owner.

## Findings

A healthy editor with the forest level open had a 7.4 GB working set, of which the heap was 4.1 GB and driver command memory about 2.1 GB (67 blocks). A bloated editor after screenshot loops had a 14.7 GB working set with **985 command encoders**: 3.85 GB of command memory and 7.2 GB of driver objects, although video memory use was only 6.1 GB.

Two things caused this. wgpu never freed an encoder, so its pool stayed at the largest number ever in flight. A capture ran its 90 temporal settling frames back to back, putting about 1,000 encoders in flight. Idle editors were stable; growth was a ratchet tied to captures and, less strongly, to renderer rebuilds and loads.

## The fixes in place

| Fix | Effect |
|---|---|
| Captures keep at most two settling frames on the GPU | Same capture time (about 1.2 to 1.4 s at 2560 by 1440) with 35 to 46 encoders, against 544 to 715 without the limit. |
| The wgpu fork trims its free encoder pool by its low-water mark: every 2,048 acquisitions it destroys the free encoders that window never needed, oldest first (`wgpu-core/src/command/allocator.rs`, Far-Beyond-Pulsar/wgpu) | Encoders fall back after bursts (652 down to 43 after captures; 19 to 40 across nine renderer rebuilds). Test: `cargo test -p wgpu-core --lib command::allocator` in the fork. |

Neither has a setting. The trim runs only when encoders are acquired, so an editor that stops drawing keeps its pool until it draws again.

## Rules

- **Never submit many frames back to back without waiting.** Each frame holds about 10 command encoders until the GPU finishes it, and wgpu keeps the encoders it creates. A capture or any other loop must keep only a few frames in flight.
- A screenshot or high-resolution capture keeps at most two settling frames on the GPU (`SETTLING_FRAMES_IN_FLIGHT` in `ui_level_editor/.../helio_viewport/thumbnail.rs`). Viewports are limited by `rendering.frames_in_flight`, 2 unless set (`render_runtimes/in_flight.rs`).

## Still open

- CPU copies of mesh geometry take about 1.3 GB on the forest level. Format-6 `.mesh` files are memory-mapped, so they are clean file pages now, but older project files stay on the heap until rewritten, and packaged games read from their pak onto the heap. The saving has not been measured.
- A renderer rebuild peaks about 2 GB higher while the old and new renderers and compiles exist together.
- The driver's pool of 32 MiB blocks keeps the peak of a burst.

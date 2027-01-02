---
title: "Profiling and the Problems Panel"
description: "See what is wrong with a project and where frame time goes"
category: "game-dev"
position: 22
icon: "Activity"
lastUpdated: "2026-12-29"
---

# Profiling and the Problems panel

This page shows two tools for finding out what is wrong with your game. The **Problems** panel collects warnings and failures in one window. The **profiler** records a running game or the editor and shows where the time of each frame goes. A **frame** is one picture that the game draws.

## Problems

To open the panel, click the problem count in the status bar at the bottom of the editor.

![The Problems window](/docs/assets/profiling-and-problems/01-problems-window.webp)

The window has four tabs, one for each kind of problem. **Code** is about the code of your project. **Project** lists warnings about the project as a whole, such as something that a plugin needs and does not get. It also names each file that objects of the open level use and that cannot be loaded, for example a mesh that was deleted. **Select these objects** then selects the objects that use the file.

![The Project tab](/docs/assets/profiling-and-problems/02-problems-project-tab.webp)

**Editor** lists failed tasks, such as a build that failed, and slow spots in the editor itself. **Performance** holds performance findings.

![The Editor tab](/docs/assets/profiling-and-problems/03-problems-editor-tab.webp)

To read a problem in full, click its row. For a failed build, you see the errors from the compiler, and a button for each of the first five places they point at. The button opens that file at that line.

![A problem's details](/docs/assets/profiling-and-problems/04-problem-details.webp)

To narrow the list, use **All severities** and **Search problems**.

## Record a game

The profiler records something that is running, so start your game first, for example with [Build & Run](./build-and-package). Then click the profiler button in the status bar.

![The profiler button](/docs/assets/profiling-and-problems/05-profiler-button.webp)

Pick your game under **Running on this machine**.

![Choosing what to record](/docs/assets/profiling-and-problems/06-profiler-targets.webp)

The options change what the recording contains.

| Option | What it does |
|---|---|
| Uncap frame rate while recording | Removes the frame rate target and vsync (waiting for the screen to refresh), so timings differ from normal use |
| Capture video memory | Records video memory totals, by owner, each frame |
| Stop automatically after | Off, 5, 10, 30 or 60 seconds |

Click **Record**.

![Recording](/docs/assets/profiling-and-problems/07-recording.webp)

## Read the recording

The recording opens as a timeline, as in the picture.

![The timeline](/docs/assets/profiling-and-problems/08-recording-timeline.webp)

Read it from the top:

- The strip at the top has one bar per frame. Click a bar to go to that frame.
- **budget** sets the frame time you are aiming for. Here it is 60 frames per second (fps), which gives each frame 16.7 ms.
- The timeline shows each thread of the processor (CPU) and the queue of the graphics processor (GPU). A **thread** is a line of work that runs alongside others. Use the wheel to zoom and drag to pan.
- The **Frame** panel on the right gives the CPU time, the GPU time and the longest items.

A **spike** is a frame that takes much longer than the others. Click **Next spike** to jump to one. The tabs at the bottom break the time down: **Functions**, **Call tree**, **Sync waits**, **Scripts** and **Memory changes**.

![A spike and its call tree](/docs/assets/profiling-and-problems/09-next-spike-call-tree.webp)

## From a slow frame to its cause

Suppose the game stutters each time an enemy appears. You can find the reason in a few steps:

1. Record 10 seconds in which an enemy appears.
2. Click **Next spike**. The timeline goes to a frame that took, for example, 40 ms instead of 16.7 ms.
3. In the **Frame** panel, compare the CPU time with the GPU time. The larger one is the side to look at.
4. Look at the longest items in the same panel. If one of them is a script, open the **Scripts** tab. If it is a function of the engine, open **Functions**.
5. Change one thing, record again and compare.

If the GPU time is the larger one and every frame is slow, not only the spikes, start with [Upscaling and frame rate](./upscaling).

## Known limits

- The title of the Problems window reads `Window.Title.Problems` instead of a name.
- A long target name overflows the **Record** button.
- A project you have just made can show two warnings about `mesh_plant_count` and `mesh_plant_list` on the Project tab. You did not cause them.
- Video memory capture, and recording on other devices, are not covered here.

---
title: "Profiling and the Problems Panel"
description: "See what is wrong with a project and where frame time goes"
category: "game-dev"
position: 22
icon: "Activity"
---

# Profiling and the Problems panel

The **Problems** panel collects warnings and failures in one window. The **profiler** records a running game or the editor and shows where each frame's time goes.

## Problems

Click the problem count in the status bar at the bottom of the editor.

![The Problems window](/docs/assets/profiling-and-problems/01-problems-window.png)

It has four tabs. **Code** is about your project's code. **Project** lists project-level warnings, such as something a plugin needs and does not get.

![The Project tab](/docs/assets/profiling-and-problems/02-problems-project-tab.png)

**Editor** lists failed tasks, such as a build that failed, and slow spots in the editor itself. **Performance** holds performance findings.

![The Editor tab](/docs/assets/profiling-and-problems/03-problems-editor-tab.png)

Click a row to read it in full. A failed build shows the compiler's errors.

![A problem's details](/docs/assets/profiling-and-problems/04-problem-details.png)

Use **All severities** and **Search problems** to narrow the list.

## Record a game

Start your game first, for example with [Build & Run](./build-and-package). Then click the profiler button in the status bar.

![The profiler button](/docs/assets/profiling-and-problems/05-profiler-button.png)

Pick your game under **Running on this machine**.

![Choosing what to record](/docs/assets/profiling-and-problems/06-profiler-targets.png)

| Option | What it does |
|---|---|
| Uncap frame rate while recording | Removes the frame rate target and vsync, so timings differ from normal use |
| Capture video memory | Records video memory totals, by owner, each frame |
| Stop automatically after | Off, 5, 10, 30 or 60 seconds |

Click **Record**.

![Recording](/docs/assets/profiling-and-problems/07-recording.png)

## Read the recording

![The timeline](/docs/assets/profiling-and-problems/08-recording-timeline.png)

- The strip at the top has one bar per frame. Click a bar to go to that frame.
- **budget** sets the frame time you are aiming for. Here it is 60 fps, 16.7 ms.
- The timeline shows each CPU thread and the GPU queue. Use the wheel to zoom and drag to pan.
- The **Frame** panel on the right gives CPU and GPU time, and the longest items.

Click **Next spike** to jump to a slow frame. The tabs at the bottom, **Functions**, **Call tree**, **Sync waits**, **Scripts** and **Memory changes**, break the time down.

![A spike and its call tree](/docs/assets/profiling-and-problems/09-next-spike-call-tree.png)

## Known limits

- The title of the Problems window currently reads `Window.Title.Problems`.
- A long target name overflows the **Record** button.
- A new project can show two warnings about `mesh_plant_count` and `mesh_plant_list` on the Project tab. You did not cause them.
- Video memory capture and recording on other devices are not covered here.

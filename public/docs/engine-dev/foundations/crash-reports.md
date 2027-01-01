---
title: "Editor crash reports"
description: "This page explains what the editor saves on your computer when it crashes, how you find it and how engine code adds a report of its own."
order: 12
lastUpdated: "2026-12-31"
---

When the editor crashes, the developers need the log and the place of the crash to fix it. The editor saves both in a **report**, a folder on your computer, and tells you about it at the next start. Nothing is sent anywhere. This page explains what a report holds, how the editor notices a crash and what it cannot capture.

## Send a report

After a run that did not close normally, the editor shows a notification at the next start. To report the problem:

1. Open the Problems panel and find the entry under **Crash reports** on the **Editor** tab.
2. Click **Open report** to read the summary.
3. Click **Show folder**, then look through the files for anything you do not want to share. In `report.txt` and `engine.log`, the editor writes your home folder as `~`, so your user name is not in those paths. The log can still hold other paths and data from your project, and the dump holds what was in memory.
4. Click **File an issue** and attach the files to the new issue.

The reports are in `crash-reports` in the application data folder. On Windows, that folder is `%APPDATA%\Pulsar\Pulsar_Engine\data`.

## What a report holds

Each report is one folder with the files below.

| File | Holds |
|---|---|
| `report.txt` | What happened, the engine version and the ID of the exact build, the system, the graphics card, backend and driver, and the last panic in the log. After a native crash, such as an access violation or a segmentation fault, it also says what the crash was, on which thread, and where in the code. |
| `engine.log` | Up to the last 512 KiB of that run's log, which includes panic backtraces. |
| `editor.dmp` | A minidump, on Windows only and only after a native crash. |

The place in the code is a **stack**, a list of the calls that led to the crash. Each line has a file name and an offset, for example `pulsar_engine+0x1a2b3c`, and the list below it gives the ID of each file's build. To turn the offsets into function names, follow [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports), because a game's report has the same list.

To read function names in a dump or a stack, you need the debug symbols of the same build. [Continuous integration](/docs/engine-dev/building/ci) uploads them for each package. The file `builds.txt` beside them lists the ID of each symbol file, as `report.txt` writes it, and the commit that they were built from.

A problem in a graphics driver often depends on the card and on the driver's version, so `report.txt` names both. It also names the **graphics backend**, the graphics API in use, such as Vulkan or Direct3D 12. The engine records all three before it asks for the graphics device, so a driver that fails there is named too. A run that ends earlier says "unknown".

## How the editor notices a crash

A crashed process cannot be trusted to record anything, so the editor records the opposite. At start it creates a marker file in `sessions` in the application data folder and keeps a lock on it. A normal exit deletes the marker. At the next start, a marker that no process locks belongs to a run that ended without closing. The editor turns each such marker into a report. A second editor that is still running keeps its lock, so it is not reported.

A report therefore also appears when you end the editor from the Task Manager or a terminal, or when the computer loses power. `report.txt` says "ended without closing" in every case, and adds "it crashed" only when a native crash was caught.

The stack and the dump are written by `crash_dump.rs` in the engine crate, from a thread made at start, so that a stack overflow can be written too. They wait beside the marker file, and the next start puts them into the report. The `pulsar_crash` crate catches the crash and wakes that thread. Released games use the same crate (see [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports)).

## Report a failure the editor survives

A lost graphics processing unit (GPU) device does not end the editor, but the developers still want to know. The viewport renderer reports it with `engine_fs::crash_reports::record_incident`, which writes a report at once. Each distinct message is reported once per run. To report another failure of this kind, call the same function with one line that says what happened. The call does nothing in a program that does not record reports, such as a built game.

### Background jobs that panic

A panic is Rust's way to stop on an error. When a job on one of the engine's pools panics, the pool gives up that job and the editor goes on. The work of that job is lost, so you must be told. Three things happen:

- The log says which job failed. For a job of `spawn_background`, it names the source file and line that started the job.
- The editor writes a report, which you find under **Crash reports** in the Problems panel.
- A notification, "Something in the editor failed", stays until you close it. Save your work when you see it. If something looks wrong afterwards, restart the editor.

Code that catches a panic itself must report it in the same way, or nobody learns of it. Call `editor_task_queue::report_survived_panic` with one line that says what failed. A crate that cannot depend on `editor_task_queue` logs an error with the `tracing` target `survived_panic` instead, as the physics plugin does. The logging layer in the engine crate turns each such line into a report. This also works from a plugin's own library, because all libraries share the log.

A job can panic again each time it is started. One run of the editor therefore writes at most eight reports of this kind. The log has every panic.

## Limits

The following are not captured:

- Linux and macOS get no dump, so their reports have the stack and the log.
- After a stack overflow on Linux and macOS, the stack has only the call that ran out of room.
- A crash before logging starts is not recorded.
- On Windows, a crash that ends the process without an exception, such as `abort`, leaves neither a stack nor a dump.
- The loss of a game's own window device is not reported here. A released game keeps [reports of its own](/docs/engine-dev/building/crash-reports).

The disk sweep keeps `crash-reports` within 256 MiB and 20 reports (see [Disk usage](/docs/engine-dev/foundations/disk-usage)).

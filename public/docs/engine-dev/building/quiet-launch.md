---
title: "Quiet launch: scripted runs that stay out of the way"
description: "How to start the editor from a script without it taking the focus from whoever is using the computer."
order: 6
---

Scripts sometimes need to start the editor, for example to run a check through the [MCP server](/docs/engine-dev/building/mcp) or an automated test on a developer's machine. There is deliberately no headless editor (one without windows), because the editor is the runtime, so a scripted run starts the real windowed editor. This page describes two environment variables that keep its windows away from whoever is using the computer (issue #2355). Both are read once per process (through a `OnceLock`) in wgpui, the UI framework, so they must be set before the editor starts.

## The switches

| Variable | Effect |
|---|---|
| `PULSAR_BACKGROUND_WINDOWS=1` | Every window opens at its normal place on the desktop, but behind every other window, and is never activated. |
| `PULSAR_OFFSCREEN_WINDOWS=1` | Every window opens far off the desktop (x = -20000) and is never activated. |

In background mode, each window is created hidden, sent to the bottom of the Z order (the stacking order of windows, with `SetWindowPos(HWND_BOTTOM, SWP_NOACTIVATE)`) and then shown. When winit (the windowing library) first shows a window that was created inactive, it uses `SW_SHOWNOACTIVATE`, so the window never comes to the front. A user can still bring the run forward from the taskbar to watch it.

With either switch on, the application never focuses, activates, raises, maximizes or moves its windows. `CrossPlatform::activate` (the `cx.activate` call at startup), `CrossWindow::activate`, `zoom`, `set_position` and the focus request made when a window opens are all skipped (the `quiet_windows` gate in `crates/ui/wgpui/src/platform/cross/platform.rs` and `window.rs`).

Screenshots still work, because the windows are real and keep drawing, whether off-screen or behind other windows. `PrintWindow` and the screenshot tools therefore work.

## Scope

- Every window of the process goes through the same opening path, so pop-outs, dialogs and the loading screen are covered too.
- The switches live in wgpui, so they apply to any process built on it, including a game started by Build & Run, which inherits the editor's environment.
- Sending a window to the back works only on Windows. On other systems, background mode only skips activation and focus, while off-screen mode still places the window at x = -20000.
- On macOS, an editor started with either switch does not ask for the Accessibility permission. It only logs that the permission is missing.

## Companion flags for scripted runs

- `--skip-compatibility-notice` (or `PULSAR_SKIP_COMPATIBILITY_NOTICE=1`) logs the startup compatibility notice instead of showing it, and starts without asking when the computer has no dedicated graphics card. If the settings ask for a graphics backend that is dangerous on this computer, the editor uses the safe one ([known issues](/docs/engine-dev/foundations/settings#an-entry-that-changes-the-graphics-backend)) (`crates/core/engine/src/args.rs`).
- `--trust-project` opens the `--project-path` project without asking whether it is trusted, for this run only. Otherwise the editor asks once for each project before it loads anything from it ([project trust](/docs/engine-dev/foundations/settings#project-trust)). A run that skips the notices cannot be asked, so it does not open a project that is not trusted.
- `--level <path>` opens that level instead of the one the project would open. The path is absolute or relative to the project.
- `PULSAR_MCP=1` and `PULSAR_MCP_PORT` turn on the MCP server for one session; see [MCP server](/docs/engine-dev/building/mcp).

## What has been verified

- The switches have been used for every scripted editor and game run on the reporting machine since 2026-12-17 (WGPUI pull request #297). Windows open behind the user's windows and never take focus, and screenshots and `PrintWindow` still render them. Off-screen mode worked in two runs.
- On Linux and macOS there is no code path beyond skipping focus and activation, and this has not been verified there.

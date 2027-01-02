---
title: "Live edits of the engine"
description: "How to change the engine's own code while the editor is running."
order: 5
lastUpdated: "2026-12-29"
---

**Live edits** let you change the engine's own code while the editor runs. The command `just live --project-path <project>` builds the editor, starts it and keeps watching the Rust source of every crate in your checkout: core, editor, plugins and Helio. When you save a file, the running editor does the new thing, with its project, camera and selection where they were. Only the edited crate is compiled, and only the functions that changed are replaced.

This page covers hot reload of the editor and engine. This is a developer's tool (`tools/live_edit`). Nothing that patches code is inside the editor or a packaged game: the tool changes the editor's memory from outside, as a debugger does. Shader edits do not need it, because the editor reloads WGSL by itself. A game's own Rust code has a separate mechanism, [hot reload](/docs/engine-dev/building/hot-reload).

For example, you look for the right width of a panel. Without live edits you change a number, build for two minutes, start the editor, open the project, open the panel, look, and change the number again. With live edits you save the file and look.

## What happens to an edit

| Edit | What happens |
|---|---|
| The body of a function or method, a closure, a constant, or a new function | **Live.** The tool says how long it took and asks the editor to redraw. |
| A struct, enum, trait, implementation of a trait, `static`, macro, or a new or removed file | **New start**, with the reason given. The editor continues with the old code. |
| Code that does not compile | The compiler's errors are shown. The editor continues with the old code. |
| A function that is generic, `#[inline]` or (in optimised builds) short, and that other crates use | **New start**, because those crates have their own copy. |
| Formatting, comments and tests | Nothing happens. |

Pressing **Enter** in the terminal running `just live` starts the editor again, for an edit that needs it, with your open work (see "A new start" below).

Some things stay as they are after a live edit:

- A closure or future that already exists keeps running the old code, while the next one created has the new code. An event handler of a panel is created each time the panel draws, so it changes with the next frame.
- Statics and thread locals keep their values.
- What ran at startup (registrations and constructors) does not run again.

## The Reload Code button

The button sits at the right end of the status bar (`crates/editor/ui_live_edit`, a tool crate registered through `StatusBarItemRegistration`). It shows how many crates are waiting, applies them, switches between applying on every save (the default) and applying only when asked, and offers a new start. Compile errors appear in the Problems panel under the source `Live edits`. The button's action, `live_edit::ReloadCode`, has no default shortcut. In an editor that `just live` did not start, the button is muted in a source build (`DevContext`, which only recognises a target folder named `target`) and absent otherwise.

The button's colour and label show the state the tool reports (`ui_live_edit/src/look.rs`):

| State | Label | Colour | A click |
|---|---|---|---|
| The tool is recording how crates are compiled | Preparing live edits | muted | does nothing |
| Nothing waits | Reload Code | muted | says "Up to date" |
| Crates are waiting | Reload Code and the number | primary | applies them |
| Some of them did not compile or could not be applied | Reload Code and the number | danger | tries again |
| Everything that waits needs a new start | Restart to apply | warning | opens a dialog with the reasons |
| The editor is being built for a new start | Building the new editor | muted | does nothing |
| One crate is going in | Applying, and the crate's name | muted | does nothing |

A right click opens a menu with **Reload Code**, **Apply on save** and **Restart with my work**.

The messages are few. The editor sends `Apply`, `OnSave` and `Restart`. The tool answers with its whole state (the phase, the waiting packages and the latest result of each), so a new editor needs no history.

The tool owns the state, because it lives longer than the editor. It listens on the loopback address and gives the editor `PULSAR_LIVE_EDIT="<address> <token>"`. The messages are defined in `crates/core/live_edit_link`. One connection is accepted for each editor that is started. Enter and the terminal work as before.

An edit that is held back waits while its code differs from what the editor runs. Comments, formatting and an edit that was taken back do not wait. An edit that needs a new start does not stop the others from going in: the button offers the new start once nothing else is waiting, and the menu can apply edits at any time. If the connection ends while edits are held, nobody could ask for them any more, so the waiting edits are applied, and every later save is applied too.

A crate is compiled against the others as they were built, so an edit cannot use something that another edit added to a dependency. The errors then tell you to start again.

Not built: opening an error goes to the file but not the line (the row shows the line and column); there is no entry in a developer menu; and there is no window for a failed build during a new start on Windows.

### What it looks like

These pictures come from one edit of a panel title in `ui_level_editor`, in a release editor on Windows.

Right-clicking the button opens its menu.

![The menu of the Reload Code button with Apply on save ticked](/docs/assets/live-edit/01-menu.webp)

With **Apply on save** off, a saved file is only counted.

![The status bar button reading Reload Code 1](/docs/assets/live-edit/02-waiting.webp)

Pressing the button compiles the crate and applies it. The label names the package.

![The status bar button reading Applying ui_level_editor](/docs/assets/live-edit/03-applying.webp)

The panel then shows the new title, and a message says how long it took.

![The edited panel title and the message that ui_level_editor is live in 36.9 seconds](/docs/assets/live-edit/04-live.webp)

## A new start

Press Enter in the tool's terminal. The next editor opens the same project with the same tabs, panels and windows (the layout; see [Editor layout](/docs/engine-dev/editor/layout)), and each open level as it was, including unsaved changes, camera and selection. The level files are not written, and the levels are still marked as unsaved.

- On Linux, the new editor is built while the old one keeps running, and if it does not build, the old one stays. Windows does not allow anyone to replace the files of a running program, so there the editor ends first and starts once the build works.
- The editor refuses, gives the reason and continues if another tab (a class, a script or a material) or a settings window has unsaved changes, or if an unsaved level is being played. Save or stop, then press Enter again.
- Undo histories, a running game and a shared editing session are not kept.

On the editor side this is the MCP tool `editor_hand_over` (`ui_core/src/app/hand_over.rs` and `ui_level_editor/src/core/hand_over.rs`). It writes the levels into a folder and ends the editor. An editor started with `PULSAR_CONTINUE_FROM` naming that folder continues with them. The tool uses `target/<profile>/live_edit_work`, which keeps the last two.

## How it works

1. `cargo build` runs with the arguments given in `--build`. The compiled crates are kept as links in `target/<profile>/live_edit_build`, so that a later build cannot remove them (`snapshot.rs`). The folder is emptied at every start. It costs what the edits compile, plus the old crates once another build has replaced them.
2. Cargo runs once more on the kept copy with the tool standing in for the compiler, in order to record how each crate is compiled. Nothing is compiled by this step.
3. When you save, `source_changes` compares the source with what the editor runs, item by item, and finds nothing, a code change or a need for a new start.
4. The crate is compiled on its own from a copy of its folder, with the recorded arguments (`compile.rs`).
5. The old and new libraries are compared function by function (`library.rs`), and `plan.rs` decides for each function between two methods. A function can be **redirected**, where a jump at the start of the old one leads to the new one, or **replaced**, where the old one stays for whoever holds it and its users are brought in again. In an optimised build, the compiler may give a function that only its own crate calls different arguments from what the source says, and not the same ones in every build. Such a function is never redirected, and new code never calls the old one (`Library::agreed`).
6. `link.rs` assembles the new functions for an address near the program or library they belong to. What they use is taken from the running editor, and what the linker had left out of the editor is taken from the crate that has it.
7. `process.rs` writes them into the editor's memory, stops its threads, writes the jumps and lets it continue.

The two supported platforms do some things differently:

| Task | Linux (`elf.rs`, `process/linux.rs`) | Windows (`coff.rs`, `process/windows.rs`) |
|---|---|---|
| Names of functions | The program's own list | The debug file (`.pdb`) for what crates share; functions private to a crate are found by following references in the program's code |
| A static that cannot be found | It is not in the program (debug builds), or the optimiser took it apart and the edit needs a new start (optimised builds) | It may be present, so the edit needs a new start |
| Stopping the threads | `ptrace` | `SuspendThread`, given up after 60 ms and tried again |
| Unwind tables | `__register_frame` | `RtlAddFunctionTable` |

The tool is a Cargo workspace of its own. As a member of the engine's workspace, it would load, and hold, libraries that the build replaces. Set `RUST_LOG=live_edit=debug` to print what is compared, planned and linked.

## Tests

Running `cargo test` in `tools/live_edit` runs the whole tool on a small program of three crates, in development and release builds (divided into many parts, as the compiler does with a large crate). It exercises functions, statics, thread locals, closures, panics through new code, constants, compile errors, a changed struct and a new start (the small program answers the way the editor's tool server does). The workflow `.github/workflows/live-edit.yml` runs this on Linux and Windows.

## Measurements

These were measured on 2026-12-24 on the real editor with every plugin linked in, from saving a file to the new code running. They exclude the first edit of a crate, which takes about twice as long.

| Edit | Linux, debug, 4 processors, software rendering | Windows, release, RTX 3060 |
|---|---|---|
| A render pass (`helio-pass-postprocess`) | 1.3 s | 4 s |
| `helio-core` | 8 s | 17 s |
| An editor panel (`ui_level_editor`) | 9 s | 68 s |
| Time the editor stands still | 3 to 37 ms | 6 to 10 ms |
| Edits in one session, all applied | 22 | 28 |
| New start, from Enter until the next edit can go in | 2 min (the old editor runs for the first 1.5) | 2 min |

For a plugin (`plugins/vendor/physics_plugin`) on Windows in release, an edit took 17 seconds, or 43 for the first one. A debug build on Windows has not been tried on the real editor.

## Limits

- Only x86-64 Linux and Windows are supported.
- The memory of replaced functions is never given back; a patch is a few kilobytes.
- A build with full link-time optimisation has no separate crates to compare with, so it cannot be used.

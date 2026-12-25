---
title: "Hot reload of a game's Rust code"
description: "How to change a game's Rust code while the game is running, and how patches are built."
order: 4
source: ".agents/HOT_RELOAD.md"
sourceCommit: "90f65749d"
---

**Hot reload** lets you change a game's Rust code while the game runs. A game started with Build & Run can be set up so that you save a file in `src/`, and about two seconds later the running game does the new thing, with every object where it was. This is a switch in the build configuration ("Hot reload"), off by default. A **Shipping** build never has it.

This page covers only games made by Build & Run. Play in Editor loads and unloads the game's library, which is a different mechanism described in [Building a game](/docs/engine-dev/building/game-build). Changing the engine's own code while the editor runs is a third mechanism, described in [Live edits of the engine](/docs/engine-dev/building/live-edit).

## What happens to an edit

An edit is handled in one of two ways. A **patch** adds new code to the running game without restarting it. A **new start** saves the game's state, ends it, builds it again and continues from the save.

| Edit | What happens |
|---|---|
| The body of a function, a new function, an import, or a constant that no type depends on | **Patched.** The new code is linked as a small library, the game loads it between two ticks and calls the new functions. Nothing in the game's memory is touched. |
| A class's fields or attributes, a type, a trait or its implementation, a `static` or `thread_local!`, a macro, a new or removed file, or code in `scripts/` | **New start.** The game saves where it is, ends, is built and continues from that save. |
| Code that does not compile | The game continues with the old code. The errors are in the game's log and the Problems panel. |
| Formatting and comments | Nothing happens. |

A new start also happens when a patch turns out to be impossible while it is being built (see "What a patch cannot do"). In every case, the new code is compiled **before** the running game is touched.

The state that a new start keeps is a saved game, and it follows that system's rule for what is kept: a class's `#[property]` fields and the scene, but not private fields (see `.agents/SAVE_GAMES.md`).

## Where the code is

| Crate | What it does |
|---|---|
| `pulsar_hot_code` | Holds the table of replaced functions and `current(function)`, which returns the address to call for a function pointer. The class lifecycle (`pulsar_world_registry`) and component methods called by scripts (`pulsar_script_vm`) go through it. It is always compiled in, and without a patch it costs one relaxed atomic load per call. |
| `pulsar_hot_reload` | The messages between the editor and a game, sent over `pulsar_game_link` (one JSON value per line, over loopback TCP). With the feature `game` it also provides the game's end and the loader (`subsecond::apply_patch`). |
| `pulsar_game`, feature `hot-reload` | `src/hot_reload.rs`: at the start of a tick, loads a patch, saves or quits; at the start of the game, continues from a save. |
| `hot_patch` | The editor's end, with no user interface. `changes` decides between a patch and a new start from the source (the comparison is in the crate `source_changes`), `Program::patch` builds the patch, `Game` represents the running game, and `Session` covers all of this for one game. |
| `ui_build` | `runner/hot_reload.rs`: the switch, the log and notifications, and running the configuration again. |
| `pulsar_platforms::entry` | The generated entry package has the feature `hot-reload` and a build script that sets the linker's arguments. |
| `tools/hot_reload` | Build & Run with hot reload without the editor, for trying it out and measuring: `cargo run -p hot_reload -- <project> [--debug] [-- <the game's arguments>]`. |

The editor starts the game with the environment variable `PULSAR_HOT_RELOAD="<address> <token>"`. The game connects and sends the token, so that another program on the machine cannot take its place, and it reports where its `main` function is in memory. A game started without the variable, or built without the feature, does nothing.

## How a patch is built

1. **Compile.** The tool runs `cargo build` with the same arguments as the game's own build, plus `--package game_code --lib`. The other packages of that build are named too, so that every crate keeps its features; nothing is linked. If Cargo has to compile any other crate as well (because the engine's source changed since the game was built), the new code is for a different engine than the one running, and a new start happens. If a file is saved again while Cargo runs, the result is thrown away and the newest source is examined and compiled, because Cargo may have compiled a changed type that the earlier decision did not see.
2. **Take the object files** out of the `.rlib`. Their initialisers (`.init_array`, `.CRT$XCU`) are switched off, because they would register every class a second time.
3. **Create stand-ins.** The patch uses the engine that is already in the program. An object file defines every symbol that the patch needs as its address in the running process, which is the address in the program's file moved by where the system loaded it. What the program does not have comes from the shared libraries it links (`scenedb_api`, `profiling_api`, `reflection_dylib` and `std`).
4. **Link** with `rustc` as the linker driver, producing a `cdylib`.
5. **Build the table.** For each function of the crate, the table records its old and new addresses by name. The game loads the library and installs the table between two ticks.

For this to work, the program is linked with `main` exported, with every function kept, and on Windows with a PDB and without folding identical functions together, because folded functions share an address (`BUILD_SCRIPT` in `entry.rs`). The option `/INCREMENTAL:NO` goes with these: `/OPT:NOREF` together with debug information turns on MSVC's incremental linking, which adds padding between parts of a section, and then `linkme` finds its lists duplicated and the game panics at start.

Only calls that go through `pulsar_hot_code::current` reach new code, which means the class functions and the methods that scripts call. Everything they call in turn is new code calling new code. For this reason, `subsecond`'s own `HotFn`, which does nothing without debug assertions, is not used, and the game's build profile is unchanged. Step 3 is adapted from `dioxus-cli` 0.7.12 (licensed MIT or Apache-2.0); `stand_ins.rs` explains the differences.

## What a patch cannot do

- **Use an engine function that is not in the program.** Generic functions are compiled into the game's crate, so this is rare and only happens for a function of a crate that the linker had no reason to include. A new start happens.
- **Replace functions that the compiler merged.** In an optimised build, two functions with identical code can become one. If their new versions differ, one address would need two replacements, so a new start happens.
- **Reach what the game stored.** A closure or function pointer that the game keeps, a `dyn Trait` object and a running thread keep the old code. A patched body is reached the next time the engine calls the class.
- **Be removed again.** No library is ever unloaded, so that nothing can point into a hole. A patch costs its size in memory, and after 200 patches the game is started again.

## Measurements

The following were measured in December 2026 on Linux with 4 cores, using a generated project with one class and every plugin, without a window (`tools/hot_reload`).

| Measure | Debug | Release |
|---|---|---|
| Time from saving to running, median over about 47 edits in a row | 1.9 s | 1.9 s |
| The same, longest | 2.3 s | 3.2 s |
| Memory of the game after them | +6 MB | +6 MB |
| New start, from saving to running again | 9 s | 10 s |
| Reading the program's symbols, once per start | 3.4 s | 1.4 s |

The next table is the same project in release on Windows 11, on a computer that another build kept at 100% load. It is therefore not a fair measure of speed.

| Measure | Release, computer fully loaded |
|---|---|
| Time from saving to running, median over 21 edits in a row | 21 s |
| The same, longest | 57 s |
| New start, from saving to running again | 3 min 28 s |
| Reading the program's symbols, once per start | 1.2 s |
| Size of the program and of its PDB | 149 MB and 58 MB |

A debug build on that machine took 15 edits in a row with a median of 52 seconds; its new start after a changed class was not followed to the end. In one edit that took 47 seconds, Cargo spent 34 seconds before it began to compile, using 5 seconds of processor time. How long an edit takes on an idle Windows computer has not been measured.

Most of the time for a patch is Cargo examining about 700 crates and compiling the one that changed. The game itself stops for less than a millisecond.

## Limits

- Hot reload works on Windows and Linux, on the same machine as the editor. It does not work on macOS (whose loader refuses the stand-ins) or on a device.
- Only one copy of the game is supported. If the multiplayer settings ask for more, hot reload is off for that run, and the log says so.
- Changes to `scripts/` crates are not followed.

## Not yet tried

- The switch in a running editor has not been used. The measurements above used `tools/hot_reload`, which uses the same `hot_patch` and generated project. The part in `ui_build` (the notifications, the Problems panel and running the configuration again) compiles and its plan is tested, but nobody has clicked it yet.
- A game with a large amount of its own code, and a game with a window and a GPU.

## Files on disk

The folder `<target>/pulsar/hot-reload/patches/` holds the patches of the last game (at most 200) and is emptied when the next one starts. The folder `<target>/pulsar/hot-reload/save/` holds one save, replaced each time.

## Related pages

- [Live edits of the engine](/docs/engine-dev/building/live-edit)
- [Building a game](/docs/engine-dev/building/game-build)

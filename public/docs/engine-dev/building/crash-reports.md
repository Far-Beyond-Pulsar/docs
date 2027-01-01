---
title: "Logs and crash reports of released games"
description: "What a released game writes when it crashes, how a crash is caught, and how to read a report."
order: 13
lastUpdated: "2027-01-01"
---

A released game on Windows has no console, so without a file its log is lost, and a crash closes the window without a word. A released game therefore writes a log of each run and a report of each crash to the player's computer. This page explains what is written and when, how the engine catches a crash, and how you turn a report into function names.

The game sends nothing. A report is a text file that the player can read first and then send.

The code is in three places:

| Part | Location |
|---|---|
| Catching a native crash and walking the stack | `crates/core/pulsar_crash` |
| The log file, the report and the message to the player | `crates/core/pulsar_game/src/crash_report` |
| The project settings | `crates/core/pulsar_settings/src/project/crash_reports.rs` |

## What is written, and where

Both kinds of file are in the player's data folder for the game, which is named after the project. On Windows this is `%LOCALAPPDATA%\<game>\data\`, on Linux `~/.local/share/<game>/`, and on macOS `~/Library/Application Support/<game>/`.

| Folder | What it holds | Limit |
|---|---|---|
| `logs/` | The log of each run, `<time>_<process id>.log`. A long log is split into a start, a previous and a current file. | The project's **Log Limit**, 50 MB unless changed. One run takes at most half of it, and the runs before it share the other half. |
| `crash-reports/` | One file for each crash, `crash_<time>_<process id>.txt` | 20 files or 16 MiB, and three for each run |

The log starts before the game has found its content, and only the content says what the game is called and whether it wants a log. The first lines therefore wait in memory. If the content is missing or damaged, the game uses its program's name and the default settings, so that a game that cannot start still leaves a report.

A run leaves nothing in these cases:

- The game runs from its project folder instead of from packed content.
- The editor started it. The editor shows the game's output and writes its own report into the project.
- It has no window, renders a movie or was started by a tool.
- It is a dedicated server, which has its own `--log` option.

When the reason is that no graphics card can draw the game, the player gets a different message, even when the project turns the messages about crashes off. It says what they can do and why the card could not be used. On Linux the message needs `zenity`, `kdialog` or `xmessage`; without any of them, the reason is only printed and in the log.

Two other endings have a message of their own in the same way, in place of the one about a crash. When the graphics card runs out of memory, the message says so and what helps: closing other programs, or lower graphics settings. When the graphics driver stops again and again, or does not come back, the message says that. A crash report is still written for a crash.

To see the files for any other run, set `PULSAR_CRASH_REPORTS_DIR` to a folder. The run then writes there, and no message is shown.

## Send the log somewhere else

A game may need its log in a place of its own, such as an on-screen console or a service that you run. The code of the game can add such a place with `pulsar_game::log::add_sink`. It takes anything that implements `std::io::Write`, and it needs no editor.

```rust
let sink = pulsar_game::log::add_sink(my_writer);
```

- Each write is one line of the log, without colours. `RUST_LOG` picks what is logged, as for standard output.
- The sink gets lines until the returned `LogSink` is dropped, so keep it for as long as you want them.
- You can add a sink before or after the log starts. A dedicated server feeds the sinks too.
- A thread of the log writes the lines. A slow sink therefore does not stop the game, but it delays the other sinks. A sink must not add or remove a sink.
- A game that plays inside the editor logs to the editor, and its sinks get nothing. In a browser, the sinks get the lines that go to the console.

## What counts as a crash

A game ends early in four ways, and each one leads to a report:

- **A panic that nothing caught.** A panic is Rust's way to stop on an error. Many panics are caught, for example when the graphics device is lost, and the game goes on. The engine writes all of them to the log, but makes a report only when the game ends. A background job that panics is such a case: the work of that job is lost and the game goes on.
- **A panic on the tick thread.** That thread runs the game's logic. Without it the window would stay open and stand still, so the game writes the report and closes.
- **A native crash**, such as reading memory that does not exist. This happens in drivers and libraries, or in unsafe code.
- **An error that the game cannot start with**, such as missing content or no usable graphics device.

The report is written while the game ends, and not at its next start, because a player may not start it again.

### Catching a native crash

The thread that crashed may have no stack left or may hold a lock, so it must not write files. `pulsar_crash::watch` installs a handler that does as little as possible: it wakes a second thread, which was started for this purpose, and waits for at most 30 seconds. The second thread writes the report. Then the program ends as it would have, and the system's own error reporting still runs.

The editor catches its own crashes with the same crate. It writes the same stack and, on Windows, a memory dump for [its reports](/docs/engine-dev/foundations/crash-reports). A game never writes one, because a dump can hold a player's data. A process has one handler: a second call to `watch` returns `None`.

On Windows the handler is the process's filter for unhandled exceptions, and the second thread reads the stack of the first. On Linux and macOS it is a signal handler, and the thread that crashed walks its own stack.

The report is written twice. The first version has no log, because writing to the log needs memory and locks that the crashed code may hold. The second version replaces it and has the log.

## What a report says, and what it leaves out

A report holds the error, the thread, the game's version and build, the engine's version, the time, the system's version, the stack, and the start and end of the log. Once the game has chosen a graphics card, the report also names the card, the driver and the graphics backend (the graphics API, such as Vulkan). Drivers differ, so a problem in one often shows on only one card.

Three lines say what exactly crashed:

- **Game version** is the version in `Pulsar.toml`, which you may forget to change between two builds.
- **Game build** is the ID that the linker gives each program, so two builds of one version have different IDs. The debug symbols of a build have the same ID. After the stack, the report lists the ID of every program and library in it.
- **Engine** is the version of the engine that the game was built with. A game built with a released engine also names the engine's commit.

The log begins with the same three.

It must not hold more about the player than it needs. Two decisions follow from this rule:

- **There is no memory dump.** A dump shows more to a programmer, but it holds whatever was in memory, such as names, passwords and paths. The stack is a list of file names and offsets instead, for example `game.exe+0x1a2b3c`.
- **The player's folder is replaced by `~`** in the log file and in the report, in every way that Windows writes such a path. A path often contains the player's real name.

The log also holds what the game's scripts print and the address of a server that the player joins. Do not print anything about a player that you would not want in a file they send.

## Read a report

To turn offsets into function names, you need the debug symbols of the exact build that crashed. On Windows they are in a `.pdb` file, which a build puts beside the program that Cargo made, at `target/release/<project>_game.pdb`. The package does not include this file, and the next build overwrites it. For every version that you release, keep a copy of the `.pdb` file and of the `.exe` file next to it, together in one folder.

A Shipping build makes the `.pdb` file too. On Linux and macOS the symbols are inside the program, and a Shipping build removes them, so its offsets cannot be read. A Release build keeps them.

To find out which copy belongs to a report, compare the ID in its **Game build** line with that of each copy:

| System | Command | What to compare |
|---|---|---|
| Windows | `llvm-pdbutil dump --summary game.pdb` | `GUID` without its dashes and braces, followed by `Age` in hexadecimal |
| Linux | `readelf -n game` | `Build ID` |
| macOS | `dwarfdump --uuid game` | `UUID` |

The tool `llvm-symbolizer`, which is part of LLVM, answers with a function name for each offset. It takes the `.exe` file and finds the `.pdb` file beside it. This command asks about one offset of a Windows game:

```
llvm-symbolizer --obj=star_fall_game.exe --relative-address 0x1a2b3c
```

The same command reads a Linux program. The offsets are ready to use: the engine has already moved each one from the return address to the call.

## Known limits

- Some failures skip every handler of a Windows process: `abort`, a damaged heap, and ending the process from outside. They leave a log that stops, and no report.
- The message about a crash is shown only on Windows, and only in English.
- A game on Android, iOS or the web writes neither file. Android's own log has the game's output.
- A crash before the content is found leaves no report unless it is a panic or an error.
- The names in the stack of a Release or Shipping build have no line numbers. A panic always names its source file and line.

## Related pages

- [Building a game](/docs/engine-dev/building/game-build)
- [Disk usage](/docs/engine-dev/foundations/disk-usage)
- [Settings](/docs/engine-dev/foundations/settings)

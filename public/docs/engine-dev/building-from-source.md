---
title: Building Pulsar from Source
description: Get the engine's code, install what it needs, and build and launch the development editor.
order: 1
icon: Terminal
lastUpdated: "2027-01-02"
---

This page takes you from an empty folder to an editor that you compiled yourself. You need it if you want to change the engine. To make a game, a released copy from [Pulsar Hub](../getting-started/index) is enough.

There are three steps: get the code, install the tools and build. Plan some time and space for the last one. The first build compiles the whole engine and takes long, and the build folder `target` grows to tens of gigabytes. Later builds compile only what changed.

![The level editor after it has started with a project open](/docs/assets/editor-tour/01-overview.webp)

*The editor after a successful build and launch.*

## What you need

These tools are the same on every system:

- **Git**, to download the code.
- **The Rust toolchain**, installed with [rustup](https://rustup.rs). You do not choose a version. The repository names the one it needs in `rust-toolchain.toml`, and rustup installs it the first time you build.
- **[Just](https://github.com/casey/just)**, a command runner. It reads short commands, called **recipes**, from a file named `justfile`. A recipe such as `just build` stands for a longer command that you would otherwise have to remember.

Each system also needs a few things of its own.

### Windows

Install the C++ build tools of Visual Studio, which contain the linker that Rust uses. Then install Just and PowerShell 7, in which the recipes run:

```powershell
winget install Casey.Just Microsoft.PowerShell
```

### Linux

These commands are for Ubuntu 24.04. Install Just, get the code as the next section shows, and run this from its folder:

```bash
bash scripts/install-linux-deps
sudo apt install -y pkg-config libasound2-dev libudev-dev libclang-dev cmake
```

### macOS

Install the Xcode command line tools and then the rest with Homebrew:

```bash
brew install just cmake pkg-config
```

### sccache (recommended)

[sccache](https://github.com/mozilla/sccache) keeps the crates that it has compiled. A build in a new worktree, after a clean or on another branch then takes many of them from there. Install it:

| System | Command |
|---|---|
| Windows | `winget install Mozilla.sccache` |
| macOS | `brew install sccache` |
| Any | `cargo install sccache --locked` |

Then add this to the `.cargo/config.toml` in your home folder, not to the one in the repository:

```toml
[build]
rustc-wrapper = "sccache"
```

`sccache --show-stats` shows whether it is used and where its folder is. Two environment variables change the folder and its size:

| Variable | Meaning |
|---|---|
| `SCCACHE_DIR` | The folder, for example on a larger disk |
| `SCCACHE_CACHE_SIZE` | The most it may hold, `10G` if not set. The oldest entries go first |

Run `sccache --stop-server` after you change one of them.

sccache does not speed up a rebuild after a small edit. Cargo compiles the engine's own crates incrementally in a debug build, and sccache skips those. It does not keep programs and shared libraries either.

## Get the code

The plugins and the renderer of the engine are repositories of their own. The engine repository, [Pulsar-Native](https://github.com/Far-Beyond-Pulsar/Pulsar-Native), points to them as git **submodules**, which are repositories inside a repository. Download everything at once:

```bash
git clone --recursive https://github.com/Far-Beyond-Pulsar/Pulsar-Native
cd Pulsar-Native
```

Without `--recursive` the plugin folders stay empty and the build stops at once, because it cannot find them. If that happened, or if a later `git pull` moved a submodule, fetch what is missing:

```bash
just submodule-init
```

Run all of the following commands from the root of the engine repository.

## Build and launch

To build the editor, run:

```bash
just build
```

When you want to open a project with your development build, run:

```bash
just run --project-path "/path/to/MyGame"
```

The `run` recipe first builds the engine libraries that the editor requires, sets the paths where they can be found and then starts the editor with the arguments you supplied.

On macOS, the camera of the viewport needs the **Accessibility** permission, which lets a program read the held keys and hold the pointer in place. Without it, everything else works, but the camera does not react to the mouse and the keyboard. The editor asks for the permission when it is missing, at most every 12 hours. You can also give it under **System Settings > Privacy & Security > Accessibility**. If you start the editor from Terminal, allow Terminal there. That also lets every other program that you start from Terminal control the Mac. A permission for the editor itself is usually lost at the next build, because macOS recognises an unsigned program by its content.

If you have no project yet, the repository contains some in `assets/examples`. Give the folder of one of them as the path.

## Build plugins

Lights, meshes, physics and everything else that you can put into a level come from plugins. A released editor loads each one from a library file. To make a release build of the editor together with its plugins, run:

```bash
just plugins
```

The plugin builder places the editor's plugin libraries in `plugins/editor`, and places the shared libraries beside the release executable in the build output.

Keep the editor and its matching plugin libraries together. If you build the editor separately with different Cargo features, the libraries may no longer be compatible with it. After `just plugins`, start the program that it built, `target/release/pulsar_engine`, from the root of the repository. A plain `cargo run` builds the editor again with another set of features.

### One program without plugin libraries

You can also build all plugins into the editor itself. There are then no library files that could be out of step, which is practical while you change a plugin and the editor together:

```bash
just build-linked
just run-linked --project-path "/path/to/MyGame"
```

## Which command to use

The table sums up the choices.

| You want to | Command |
|---|---|
| Check that a change compiles | `just check` |
| Build the editor | `just build` |
| Build it and open a project | `just run --project-path <folder>` |
| Build a release editor with its plugin libraries | `just plugins` |
| Build and run one program that contains every plugin | `just run-linked --project-path <folder>` |
| Change the engine's code while the editor runs ([Live edits](./building/live-edit)) | `just live --project-path <folder>` |

For the exact commands and any platform-specific behaviour, read the repository's [justfile](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/justfile). The [Architecture](./architecture) page explains how plugins fit into the editor.

## Compile faster with sccache

[sccache](https://github.com/mozilla/sccache) stores each compiled crate and returns it when the same crate is compiled again. It is optional. It helps after a clean, in a second copy of the repository and with release builds. CI uses it too.

Install it with `cargo install sccache --locked`, or with your package manager. Then add this to your own `~/.cargo/config.toml` (`%USERPROFILE%\.cargo\config.toml` on Windows):

```toml
[build]
rustc-wrapper = "sccache"
```

Do not add it to the repository's `.cargo/config.toml`: every build on a computer without sccache would then fail.

These environment variables change where things are kept:

| Variable | Meaning | Default |
|---|---|---|
| `SCCACHE_DIR` | Where sccache keeps its cache. Put it on a disk with room | Linux `~/.cache/sccache`, macOS `~/Library/Caches/Mozilla.sccache`, Windows `%LOCALAPPDATA%\Mozilla\sccache` |
| `SCCACHE_CACHE_SIZE` | The most the cache may use. The least recently used entries go first | `10G` |
| `CARGO_TARGET_DIR` | Where Cargo puts build folders. This one is Cargo's, and one folder can serve several copies of the repository | `target` in the repository |

sccache runs as a background server that reads its variables when it starts. After you change one, run `sccache --stop-server`. `sccache --show-stats` shows the hits, the folder in use and the size limit.

sccache does not help with everything:

- It skips crates that Cargo compiles incrementally, which in a debug build are the crates of the repository itself. It therefore does not speed up rebuilding after an edit.
- It does not keep programs, shared libraries, plugin libraries or procedural macros. Cargo builds and links those again.
- By default, a crate is found again only if the paths in its compilation are the same. A second copy of the repository with its own `target` folder misses some crates.
- The value of each variable that starts with `CARGO_` is part of what sccache compares. A build with a different `CARGO_TARGET_DIR` than before finds nothing. A shared folder that you keep set to the same value does not have this problem.

## Free disk space

Do not clean while a build is running.

| To remove | Command | Afterwards |
|---|---|---|
| Nothing, only show what uses the space | `just disk` | |
| Old copies of crates | `just clean-stale`, then again with `--apply` | Nothing that the newest build uses is removed |
| Debug builds | `cargo clean --profile dev` | The next debug build compiles everything |
| Release builds | `cargo clean --release` | The next release build compiles everything |
| The whole build folder | `cargo clean` | The next build compiles everything |

With sccache, the builds after a clean are shorter. `just disk` and `just clean-stale` need PowerShell 7 on every system.

## Known limits

- The time that sccache saves on an editor build was not measured. Its behaviour with other folders was tried on a small Linux project with sccache 0.15.0.

## If something goes wrong

- **Cargo says that it cannot find a crate or a `Cargo.toml` under `plugins/vendor`.** The submodules are missing. Run `just submodule-init`.
- **The disk is full.** See [Free disk space](#free-disk-space). [Build lessons](./building/build-lessons) explains why old files pile up.
- **The editor starts without some tools or components.** Its plugin libraries do not match it. Run `just plugins` again, or use the linked build.

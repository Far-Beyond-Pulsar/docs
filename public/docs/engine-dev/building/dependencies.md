---
title: "Dependencies and how to reduce them"
description: "What makes the dependency tree large, which removals are safe, which cost a feature, and how to keep the count down."
order: 52
lastUpdated: "2027-01-02"
---

The workspace depends on a large number of crates, which affects build time, disk use and supply-chain risk. This page records what an analysis of the tree found, so that a future cleanup does not have to repeat it. The numbers were measured on one commit in late 2026 on Windows (`x86_64-pc-windows-msvc`), and the lockfile has grown since (it now holds about 1,950 packages). Re-measure before acting on any figure.

Two short examples show what "dependency" costs. To show an image, the engine uses a crate that reads PNG files. This crate brings 6 others, and they are compiled once. That is a good trade. For a single function that shortens a string, somebody adds a crate which brings a second version of a large library that the engine already has. Now both versions are compiled, by everybody, for each kind of build. The page lists cases of both kinds, and says which can be removed without losing anything.

## Adding or changing a dependency

A version that two crates write separately soon differs between them, and then Cargo compiles the library twice. Every version therefore lives once, under `[workspace.dependencies]` in the root `Cargo.toml`, and a crate writes `{ workspace = true }`. This includes the crates of the plugins. A crate states its own version only when it needs an incompatible one, or needs the default features off. The same rule applies to lints, with `[lints]` and `workspace = true`.

`cargo repo-check manifests` checks both rules, as part of `just arch` and of CI. `cargo deny check bans sources` fails on a second version of a crate that `deny.toml` does not already list.

After a dependency changes, regenerate the workspace hack and commit it with `Cargo.lock`:

```bash
cargo run -p hack_gen
cargo run -p hack_gen -- --check
```

The second command fails when the hack is out of date, and CI runs it. [Build lessons](/docs/engine-dev/building/build-lessons#the-workspace-hack) explains what the hack is for.

## What the tree looked like

| Measure | Count |
|---|---:|
| `[[package]]` entries in `Cargo.lock` | 1,763 |
| Unique package names | 1,522 |
| Packages the editor (`pulsar_engine`) compiles on Windows | 972 |
| Packages the game (`pulsar_game`) compiles | 508 |
| `plugin_builder` | 136 |
| Each of the shared libraries | 39 to 710 |

The six shared libraries share one closure by design, because of the workspace hack (see [Build lessons](/docs/engine-dev/building/build-lessons), section 2). Most of the weight is real engine capability: wgpu and naga, the `windows` crate generations, gpui with its text layout, proc-macro crates, 28 tree-sitter grammars, the TypeScript toolchain (oxc), physics (rapier and parry) and image codecs. A reduction of 40% or more is not possible without removing features.

## How the findings were measured

- **Lock count:** the lockfile that `cargo metadata --offline` writes for a scratch copy of the manifests after an edit. This counts every platform and optional dependency.
- **Tree count:** `cargo tree -p <root> -e normal,build --target x86_64-pc-windows-msvc`, which is what a build of that root really compiles.
- **Unused dependencies:** the compiler's `unused_crate_dependencies` lint, checked against a text search of each package's sources. The lint is stronger than a text search alone.

```
cargo metadata --locked --offline --format-version 1 [--filter-platform x86_64-pc-windows-msvc] > meta.json
CARGO_TARGET_DIR=<scratch> RUSTFLAGS="-W unused-crate-dependencies" \
  cargo check --workspace --all-targets --keep-going --locked --offline --message-format json > check.json
cargo tree -p <root> -e normal,build --prefix none --target x86_64-pc-windows-msvc --locked --offline | sed 's/ (\*)//;s/ (proc-macro)//' | sort -u | wc -l
```

Do not put `-W unused-crate-dependencies` into the `RUSTFLAGS` of normal builds, because changing the flags changes every crate hash. Use a separate target directory.

## Removals that lose no feature

| Removal | Lock packages saved | Notes |
|---|---:|---|
| Give `pulsar-relay` (a server the editor never links) its own workspace | 83 | Needs updates to `release.yml`, `deploy/rancher` and the allow lists in `architecture/` |
| Move the plugins' `examples` crates and the web and Android demos out of the root workspace | 55 | Together with the relay, 139 |
| Delete the dead PebbleVault `World` in `engine_backend` | 31 | Already done |
| Move SceneDB's `bevy_ecs` and `criterion` benchmark dependencies out of the crate | 31 | Change in the SceneDB repository |
| Drop `rust_decimal` from the `ui` crate, whose only use is one trait implementation | 15 | Only visible after the relay and PebbleVault leave |
| Delete declared but unused dependency lines (285 of them were compile-checked) | about 2 independent of the relay | Mostly build-graph hygiene |
| Gate `clap` in `pulsar_package` behind a feature used only by its command-line binary | 4 (13 in the editor) | The editor links the library and never runs the binary |

Some of these are still pending in the current tree: the relay is still a workspace member, the examples are still members, `rust_decimal` is still in `ui`, and `pulsar_package` still depends on `clap` unconditionally.

## Removals that need forks or version unification

These keep behaviour but require small ports:

- In the WGPUI fork: drop the HTTP client dependency if nothing loads images from URLs, remove `log`'s `kv_unstable_serde` feature (which pulls 14 packages that nothing reads; three Zed utility crates also request it), update `device_query` to 4, and choose one of the two clipboard libraries (`arboard` or `clipboard-rs`). Never push these to the upstream GPUI CE repository.
- Bump `ureq` 2 to 3, `toml` 0.8 to 1, `dirs` and `directories`, `html5ever`, `notify`, the mocap crates' `nalgebra`, and unify the two revisions of the Mockaco and Solid3D git dependencies.
- Choose one `pollster` version.

Together with the removals above this was estimated at roughly 17% to 19% fewer packages, without removing anything an engine user can do.

## Removals that cost a feature

Each of these needs an explicit decision.

| Item | Saves about | What is lost |
|---|---:|---|
| `mathjax-svg-rs` in `ui` | 28 | LaTeX math in rendered Markdown |
| The agent chat's built-in web tools (ToolbeltRS) | 18 | Web and HTML tools in the chat |
| `rodio` in `ui_build` | 28 | Build sound playback (the Windows `PlaySound` API could replace it) |
| Trimming the tree-sitter grammars to the languages the engine edits | up to 29 | Syntax highlighting for the dropped languages |
| The TypeScript plugin | 27 | TypeScript scripting |
| Physics, mocap and gamepad support | 16, 16 and 3 | Those capabilities (mocap and gamepad are already optional features) |

## Unused dependencies and duplicate versions

A typical unused dependency is a crate such as `pulsar_reflection`, `serde_json` or `glam` still listed in a component crate after the SceneDB and Reflection migration, or `parking_lot` listed in a dozen crates that do not use it. A normal dependency that only tests or examples use should be a dev-dependency.

Duplicate versions come mostly from third-party crates that nobody here can change: the `windows` family, `syn` 1, 2 and 3, `hashbrown`, `getrandom` and the two RustCrypto generations. `wgpu`, `naga` and `ash` have exactly one version each. The controllable ones are fixed by one-line manifest bumps.

## Guards that would keep the count down

Continuous integration (CI) checks these on every pull request into `staging` and every push to it (`.github/workflows/ci.yml`):

- `cargo shear` fails on an unused dependency. The crates of submodules are left to their own repositories.
- `cargo deny check bans sources` fails on a new duplicate version. `deny.toml` lists the duplicates that are already there.
- `cargo repo-check manifests` fails when a crate writes its own version of a dependency that the workspace lists.
- `cargo run -p hack_gen -- --check` fails when the workspace hack is out of date.

Two more guards do not exist yet:

- A shrink-only lockfile budget in CI, in the style of `architecture/kind-names.txt`.
- A `just deps` command that prints the lock count, duplicates and per-root tree counts.

## Order of work, because shared libraries are involved

1. Make hash-neutral changes first (dev and bench dependencies, examples, the relay, plugin-only crates).
2. Make every change inside a shared library's closure in **one coordinated release**. Any change to the graph renames the shared library files (see [Build lessons](/docs/engine-dev/building/build-lessons), section 5), and every plugin must be rebuilt. Small separate changes would break plugins repeatedly.
3. Merge dependency-first across repositories: the leaf libraries (profiling, reflection, SceneDB), then WGPUI and WGPUI-Component, then Helio, then the plugins, then the engine (re-pin, `cargo run -p hack_gen`, update the lock, `just check-submodule-pins`). Read `git diff Cargo.lock | grep '^[+-]source'` before committing a lockfile.
4. A feature removed in one manifest changes nothing if another crate still requests it, and the workspace hack must be regenerated to reflect it.

Compile time and binary size were not measured; package counts and C compilations are the proxy.

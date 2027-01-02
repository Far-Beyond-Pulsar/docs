---
title: "Build lessons: why builds went wrong, and what not to do"
description: "The causes behind real build failures, and the patterns to avoid before changing linking, features or CI."
order: 1
lastUpdated: "2027-01-02"
---

Building Pulsar is unusually demanding. The editor's plugins were moved out of the executable into separate DLLs (one per plugin); the user interface, reflection, profiling, SceneDB and Helio crates were placed in shared Rust dynamic libraries; and releases are built for every plugin on five platforms. This page records the problems that this work actually ran into, why each one happened and how it was diagnosed.

Read it before you change how anything is linked, how Cargo features are chosen, or how a CI build is run. The mechanism itself is described in [Plugin system](/docs/engine-dev/foundations/plugin-system) and in [Continuous integration](/docs/engine-dev/building/ci). The sections are numbered because other notes refer to them by number.

## The mistake behind most of these mistakes

A small story shows the kind of problem that this page is about.

The engine keeps a list of all component classes in a static variable. The editor reads the list. A plugin, which is a separate DLL, adds its class to the list. You start the editor, the plugin is loaded without an error, its log line says "class registered", and the class is not in the menu.

Both sides are right. The code of the list was compiled into the editor, and it was compiled into the plugin as well, because both use the same crate. So there are two static variables with the same name, one in each file. The plugin wrote into its own, and the editor reads the other.

The cure is to put the crate into a third file, a shared library that both load. Now there is one list. But this works only if the editor and the plugin agree exactly on that library, down to a hash that Cargo computes from the version, the features and the flags of every crate below it. Change one feature in one build command and the hash changes. The plugin then asks for a library that the editor does not have.

Lesson 1 is the first half of this story and lesson 2 the second half. Most of the others are ways in which the hash changed when nobody expected it.

## 1. One copy of everything that is shared

This is the rule underneath most of the other lessons. A Rust `dylib` or `cdylib` has no stable ABI (binary interface), and every binary image (the executable, each plugin DLL and each shared library) that links a crate statically gets **its own copy of that crate's static variables**. Registries built on `inventory`, `OnceLock`, `thread_local!`, parking-lot tables, id counters and "run once" guards are all split into one copy per image.

This produced the following symptoms:

- Every Helio component was registered twice, once for each image that linked `helio_component`. The Extensions window reported "registers two `component.class` contributions with id `CameraComponent`" 21 times.
- Plugin objects did not render, because asset loaders were installed under a `Once` guard that had already been used before a DLL's registrations arrived.
- Meshes did not load, because `engine_state::get_project_path()` read a context static that nothing sets inside a plugin DLL, so every mesh reported "no project path".
- `Transform::translate` was registered 34 times, once by each plugin DLL.

Avoid the following patterns:

- **A crate that holds process-wide state and is linked statically into more than one image.** Put it in one shared library, or hand the host's state to every other copy through `attach_*` entry points (settings, event bus, profiler, Helio runtime, world runtimes, plugin view and engine context), and make that the *only* way the state is read.
- **A `Once` or `OnceLock` guard around "register what is linked".** Registrations can arrive later, from a library loaded after startup. Make registration incremental and keyed by identity (`pulsar_plugins::Handled`).
- **Depending on an implementation crate (`engine_backend`, `ui_common`) for a few types.** Every plugin then links a private copy of it and its statics. Depend instead on a thin API crate that holds only the types. About 40 engine crates were measured to be duplicated into most of the 34 plugin DLLs, and the dependencies of Blueprint's DLL would shrink from 842 to about 745 crates if it depended on thin crates.
- **Trusting that an attach hook exists.** A library built before a hook existed returns `None`. Log the refusal loudly (`refused the host engine context`), and never fall back silently to the private copy.
- **Counting memory with a `#[global_allocator]` in a test.** Each image allocates and frees through its own shims, so a block allocated in the executable and freed in a library counts as leaked, and a block allocated in a library and freed in the executable counts as freed twice. The test `memory_over_ticks` once reported a block per event and twenty per light toggle this way, and negative totals elsewhere, although nothing leaked. Count below Rust, in the platform's allocator (`plugins/installed/tests/memory_over_ticks/heap.rs`).

The structural goal is a shared engine library that holds these crates once; the attach hooks are a stopgap until then.

## 2. Cargo feature unification decides every hash

The file name of a crate's output, and the symbol names inside it, are derived from the compiler's `-C metadata` value, which Cargo computes from the crate's source, **features**, profile, target, flags and the hashes of all its dependencies. A plugin DLL imports symbols by name, and those names contain the hash of every crate it links from a shared library.

Cargo unifies features across everything selected in one command. So `cargo build -p pulsar_engine` (editor only) and `cargo build -p pulsar_engine -p <every plugin> --features <plugin>/dll` give shared crates different features, therefore different hashes, therefore different shared libraries. Plugins built by one command then fail to load against libraries built by the other.

### The workspace hack

The fix is a generated "workspace hack" crate, `tools/workspace_hack`, written by `cargo run -p hack_gen` and checked with `--check`. It depends on every crate inside the shared libraries with the union of the features that anyone asks for, both as a normal dependency and as a build dependency (resolver 2 unifies the copy a build script or procedural macro uses separately from the copy that target code uses), for each platform (`[target.<triple>.*]`). A build that does not select it or a crate that depends on it, such as `pulsar_engine`, gets other features. Select it when you build or test something else: pass `-p <crate> -p profiling_impl -p scenedb_impl -p pulsar_workspace_hack --features scenedb_impl/gpu`, as `just test-crate` does. Without that, the shared libraries get other features, and because their file names carry no hash, each switch overwrites them and rebuilds everything above them.

The hack also pins a few crates outside the libraries: those from a registry or a Git repository that the editor compiles with other features when the plugins are built beside it. Cargo builds such a crate, and every crate above it, once for each set. `symphonia` was one, because one plugin's audio engine asks for more decoders, so `just build` and `just plugins` each compiled the level editor and the editor core for themselves. The crates are listed by hand in `ALSO_PINNED` in `tools/hack_gen/src/main.rs`; add one there when such a split appears. A crate that already has a second feature set for build scripts is left alone, because one pin would merge the two.

- Regenerate it whenever a dependency changes anywhere in the workspace. CI runs `--check` and fails when the hack is out of date. After regenerating, run any cargo command and commit `Cargo.lock` together with it.
- The union covers the whole workspace, including development dependencies. It once covered only the editor and the plugins, so a test build asked the target copy of a shared library for more features than the pins gave the copy used by a build script. Cargo built the library twice under one file name, and the second build overwrote the first (errors E0463 and E0460, and on Windows LNK1104 and LNK1120).
- Profiles matter as much as features. The copy of a shared library that a build script or procedural macro links must have the same settings as the editor's copy, so `[profile.dev.build-override]` and `[profile.release.build-override]` follow their profiles. To check a build for libraries built twice, run `RUSTC_BOOTSTRAP=1 cargo build ... -Z unstable-options --unit-graph`. An environment override has the same effect: `CARGO_PROFILE_DEV_DEBUG`, which CI sets, needs `CARGO_PROFILE_DEV_BUILD_OVERRIDE_DEBUG` and `CARGO_PROFILE_TEST_BUILD_OVERRIDE_DEBUG` set with it.
- Because of this union, test features ship. A feature of a crate inside the libraries must therefore only add code. A `test-support` feature of WGPUI (the GPUI UI framework fork) once replaced `block` (which panicked without a test dispatcher), reported 4 CPUs and tracked every entity handle. It now changes behaviour only once a test dispatcher exists (`test_mode`). Keep it that way, and do not enable a feature of a registry crate that swaps behaviour (`gpui_util/test-support`, for example, fakes the home directory).

### How the generator went wrong

The generator made three mistakes before it was right, and each was invisible until a different build method was compared with it:

1. It decided what was "inside the libraries" from a graph of the libraries alone. A feature that a pinned crate has only in the union (the `approx` feature of `glam`) makes more dependencies reachable. `approx` was never pinned, a plugin enabled `approx/std`, and every hash above it changed. Decide membership from the union resolve.
2. It trusted `cargo tree --target`, which lists optional dependencies that a platform does not build (such as a Windows-only crate on Linux). Use `cargo metadata --filter-platform <triple>`, which is exact.
3. It resolved with the previous hack file in place, so the hack's own pins fed back into the answer. Resolve with the hack emptied.

These were found by building both the editor-only way and the plugin-builder way into two fresh target directories with `CARGO_TERM_VERBOSE=true`, and then comparing every compiler invocation crate by crate: same features, same flags, same dependency hashes? The crates whose own inputs differ are the origins of a difference, and everything else is inherited from them.

## 3. Build scripts read the environment, and tools that launch Cargo leak it

The build script of the `ring` crate declares `CARGO_MANIFEST_DIR`, `CARGO_PKG_NAME` and `CARGO_PKG_VERSION_*` as `rerun-if-env-changed` inputs, and Cargo compares them with **its own** process environment. `cargo run -p plugin_builder` sets those variables for the tool, and the child `cargo` that the tool started inherited them. As a result, every switch between `just plugins` and `cargo run --release` reran `ring`, which rebuilt everything above it (about 130 crates, including the shared libraries).

- A tool that spawns Cargo must remove `CARGO_MANIFEST_DIR`, `CARGO_MANIFEST_PATH`, `CARGO_PKG_*`, `CARGO_CRATE_NAME`, `CARGO_BIN_NAME`, `CARGO_PRIMARY_PACKAGE` and `CARGO_BIN_EXE_*` from the child's environment.
- Cargo decides whether something is stale from file modification times *and* declared environment variables. When something rebuilds although nothing changed, read the fingerprints: `target/<profile>/.fingerprint/<unit>/run-build-script-build-script-build.json` lists each tracked variable with the value from the last run. Two runs with different values are the answer.
- Different shells have different environments (a developer command prompt sets `INCLUDE`, `LIB` and `CC`). Alternating between shells can cause the same problem, so keep to one way of building.

## 4. Git dependencies float, and a lockfile refresh can move them

A Git dependency on a branch (such as `wgpu` with `branch = "helio/v31.0.1"`) is stable only while the lockfile pins the commit. Running `cargo metadata` without `--locked`, running `cargo update --workspace`, or even adding one more crate from the same source to a manifest made Cargo resolve the branch to its newest commit. In one case the new commit broke the Windows build (`windows` 0.54 against 0.62 in `wgpu-hal`), and the broken lockfile was pushed.

- Always pass `--locked` to `cargo metadata`, `tree` and `build` in scripts and CI. Never commit a `Cargo.lock` produced by a command that was allowed to change it without reading the difference (`git diff Cargo.lock | grep '^[+-]source'`). Restore a source that has floated with `cargo update -p <crate> --precise <rev> --offline`.
- Pin Git dependencies by `rev`, not by `branch`.
- Every Git dependency of a shared library also changes the file name of that library, as the next section explains.

## 5. Shared library file names carry a hash when the source is not a workspace path

Cargo adds `-C extra-filename=-<hash>` to the outputs of packages that are not workspace members. When `scenedb_api` came from a Git dependency (it is now the submodule `crates/external/scenedb`, used by path), a plugin DLL imported `scenedb_api-<hash>.dll`, while Cargo reported, and the build tool installed, only the plain `scenedb_api.dll`. When the program was launched by `cargo run`, the `deps/` folder was on `PATH` and it loaded. Launched directly, every plugin failed with Windows error 126 (module not found).

- Install a shared library under every name that something imports. The tool now also installs `deps/<name>-<hash>.<ext>` when its content equals that of the plain file.
- Prefer path dependencies for shared libraries, so that their names are stable.
- Read the real cause of a load failure. Error 126 from `LoadLibraryExW` means a missing dependency file, and 127 means a missing export (a hash or layout mismatch). `dumpbin /dependents plugin.dll` lists the exact file names that the plugin needs. Under Git Bash, set `MSYS2_ARG_CONV_EXCL="*"`, or the `/dependents` flag is rewritten into a path.

### What breaks a plugin when a library is rebuilt

A plugin imports a shared library by file name and its symbols by mangled name. This was tested on Windows with the six shared libraries. Rebuilding the five libraries that are workspace members (with changed source but unchanged versions) left every already built plugin loadable. What broke plugins was a change of the **dependency graph**, which Cargo hashes into the file name of a library that comes from a Git dependency. Bumping `ui_dylib` from 0.1.1 to 0.1.2 changed the hash of `scenedb_api` (the workspace hack puts every library among the dependencies of every other), and every plugin then asked for a file that no build produced. The symbols inside were the same: patching only the import name, byte for byte, in a copy of each plugin (same length, 16 hex digits) made all 34 load and render the scene. This has these consequences:

- A version bump of any shared library renames a library whose name carries a hash. Bump them together and rebuild the plugins, and keep shared libraries as path dependencies so that their names are stable.
- In the meantime the engine carries a fuzzy renamer (`plugin_manager::imports::compat_copy`). It reads a plugin's import table, and when a library with a hash in its name is missing, it loads a copy of the plugin whose import names the library the engine itself linked (Windows only; cached under `plugin_compat` in the application data folder; the integrity manifest still checks the original). The renamer assumes that the symbols are the same. A layout change under unchanged symbol names would still misbehave, and the plugin API version is the gate against that.
- Two file names for one library mean two copies in the process, with split statics. Never make both names exist beside the engine. Rename the plugin's import, not the library.

### Path libraries have no hash, so builds overwrite each other

`wgpui_dylib.dll`, `ui_dylib.dll` and `reflection_dylib.dll` keep one name for every feature set and every worktree that shares the target directory. A build without `-p pulsar_workspace_hack` can give a crate inside them a different hash and write its library over the one that pinned builds use. In one measured case, `getrandom` 0.2 received `["std"]` instead of the pinned features, so `ring` became a second copy. Cargo may still consider the pinned library fresh. The next link then fails with unresolved symbols of a crate that the library holds, referenced from an rlib that is linked statically (seen as `ring` from `librcgen`, in the `latency_chain` tests of `pulsar_game` and in `fog_plugin.dll`). No source change causes this.

- To check, run `dumpbin /exports deps/wgpui_dylib.dll`, which shows the `ring` hash the library holds (`Cs..._4ring`), and run `llvm-nm -u` on the `librcgen` rlib, which shows the one that was wanted.
- Pass the hack to every `cargo build` and `cargo test` in a shared target directory, including crate tests (`just test-crate`).
- To recover, delete that library's `.dll` and `.dll.lib` from `deps/`, or run `cargo clean -p` on it, with no other build running. Cargo then builds it again.

## 6. Prebuilt crates: what a Cargo SDK must contain

Cargo recompiles the crates inside a shared library for every consumer, because the Rust compiler needs their metadata. The [Cargo-SDK](https://github.com/Far-Beyond-Pulsar/Cargo-SDK) wrapper serves stored compiler outputs by crate name and hash, which was measured to cut one plugin build from 640 seconds to 222. The following mistakes were made at first:

- Stub rlibs that hold only metadata break build scripts and procedural macros, which link the same crates and need the code. Store whole rlibs.
- A procedural macro compiled again in another target directory has different metadata (the paths of build script output are part of it), and `rustc` then refuses stored rlibs that recorded the original ("can't find crate"). Store and serve procedural macros too.
- macOS archives (BSD `ar`) name their members in the member data, Cargo moves the final dynamic library out of `deps/`, and GNU `tar` reads `D:\path\x.tar.gz` as a file on a host named `D`. Test on all three operating systems, as the toy workspace in Cargo-SDK does.
- An SDK serves a crate only when the hash matches, so every difference listed in sections 2 and 3 silently disables it. The build still succeeds, only slowly. The pipelines print how many crates the SDK served and warn when it is only a handful.

## 7. Platforms differ exactly where you did not test

None of the following showed up on Windows x86_64.

**macOS linking.** macOS treats undefined symbols in a dynamic library or plugin as an error, and a Rust dylib exports only Rust symbols. SQLite, zlib and tree-sitter live as static C code inside the shared libraries. The Windows build exports them with `/EXPORT` directives, while macOS needs `-Wl,-exported_symbol,_name`, which is done in each library's `build.rs`. System frameworks that a dependency names (such as `IOSurface`) are not carried into a dylib link, so name them on the library.

**Linux.** Linux compiled a Windows-only crate (`windows-future`) because the hack listed it for every platform. Linux on arm64 links with lld (configured in `.cargo/config.toml`), because GNU ld refuses the version script that the shared libraries add to the one from `rustc`; x86_64 already uses lld.

**32-bit targets.** `usize` overflowed in `1 << 36` (the parking-lot layout fingerprint), so use `u64` for fingerprints.

**Windows i686** does not build. `mach-dxcompiler-rs` (wgpu's static DirectX 12 shader compiler) ships no 32-bit binaries, and our wgpu fork's `wgpu-hal` still depends on it there (it excludes only aarch64). The library and plugin build matrices leave it out, and the editor is not packaged for this one.

**`-D warnings` in `RUSTFLAGS`** is part of every crate's hash, and it turned a deprecated `i64::max_value()` into a failed Unix release. Setting `RUSTFLAGS`, even to an empty value, also replaces the flags of `.cargo/config.toml`. The action `setup-rust` therefore leaves it unset, and `scripts/clippy.sh` denies warnings through `CARGO_BUILD_WARNINGS=deny` instead.

**The pinned toolchain.** The toolchain in `rust-toolchain.toml` of the checkout is not the one a setup action installs in another directory. `rustup target add <triple>` must run inside the checkout, or the standard library for a cross target is missing.

**Statics that hide in plain sight.** `helio_mats::graph_registry` kept compiled material graph shaders in a `static`. The materials library registered them, and the G-buffer pass in the mesh library read its own empty copy, so every graph material drew as the default. A registry that two libraries both use lives in the host's engine state store (`EngineContext::global().store`), which a library reaches through the attached host context.

**A load is refused before the version check.** Missing imports with hashed names, a stale shared library beside the engine, a manifest entry that is not listed and the layout fingerprints all refuse a plugin before, or beside, the API version check. `plugin_manager::imports::explain` now says which import is missing and what to run. A game library that Play-in-Editor cannot load gets the same diagnosis (`explain_load_error` in `pie_host/loader.rs`), with the crates the missing symbols belong to.

**The splash screen and editor must resolve the plugin directory the same way.** The splash screen prewarmed the relative path `plugins/editor`, so an editor started from outside the install folder loaded no plugins. Use `InstallLayout::of_running_engine()`.

**A derived data cache smaller than one scene thrashes.** The 4 GiB default limit for cooked textures was below the 11 GiB that a large scene cooks, so each launch evicted textures and then compressed them again on the CPU (taking minutes and blocking the user interface). The default is now 32 GiB.

**Prebuilt native libraries decide the platforms.** ONNX Runtime has no build for Intel macOS or for 32-bit x86 and ARM, and the linked editor holds every plugin, so one plugin's prebuilt native library decides which platforms the editor can be released for. The `mocap` plugin declares `ort` in a target table and builds without body tracking on those platforms. A new dependency on a prebuilt binary needs the same check: `cargo tree --target <triple> -p pulsar_engine --features link-plugins -i <crate>`.

**A shared library served from an SDK can be older than its source** (issue #2064). `code_editor` did not link on macOS (`Undefined symbols _tree_sitter_rust`). The grammar lives in `ui_dylib`. A dylib has no hash in its file name, so Cargo-SDK identifies it only by crate name and `--extern` list, not by version, source or the link arguments of its build script. Plugin builds take Helio's SDK, which was cut when `ui_dylib` was 0.1.1, so they linked that old library while Cargo reported that it was compiling 0.1.2 (the log says `sdk-rustc: served ui_dylib`). No change to `ui_dylib` could reach those builds.

- The problem appeared only on macOS because `rustc` hands the macOS linker (ld64) an `-exported_symbols_list` containing the Rust symbols, so a C symbol leaves a dylib only when it is named with `-exported_symbol`, and ld64 requires every symbol of a plugin to be resolved at link time. On Windows the grammar objects export themselves (`TS_PUBLIC` is `__declspec(dllexport)`). On Linux a shared library links with undefined symbols, and the version script of `ui_dylib` exports the grammar for the load.
- Now the `build.rs` of `ui_dylib` takes the grammar out of its archive and exports it (`-u`, `-exported_symbol`), and macOS plugin builds use no SDK. Neither can be run without a Mac, so the next macOS plugin release is the check.
- This remains open for the other platforms: Windows and Linux plugin builds still use the SDK and can link older shared libraries than the editor ships. The fix belongs in Cargo-SDK (identify a unit by its source), and until then a library change needs a release of the Helio library.

Build and run each platform's real pipeline early, on one library, before you launch all of them. Each failure cost one cycle of about 45 minutes, and the pipelines are identical for every library.

## 8. Checklist of patterns to avoid

The numbers in parentheses refer to the sections above.

- Do not link a crate that holds state statically into more than one image (1).
- Do not keep two ways of building the same thing, such as `cargo run --release` for the editor and a separate tool for plugins, unless a test proves that they give the same hashes (2, 3).
- Do not write a tool that spawns Cargo without removing the `CARGO_*` variables (3).
- Do not run Cargo in a script without `--locked`, commit a lockfile without reading its difference, or depend on Git by branch (4).
- Do not assume that a shared library's file name is its package name (5).
- Do not use `cargo tree` to answer platform questions; the filters of `cargo metadata` are exact (2).
- Do not treat the Windows build as evidence for the other platforms (7).
- Do not let a feature set depend on what else is in the command. If a crate's features can change with the build command, it needs a pin (2).
- Avoid silent fallbacks, such as a missing attach hook, an SDK that serves nothing, or a plugin that loads without its settings. Each of these cost hours because it appeared to work. Log it, and warn in CI.
- Do not use timestamps or file names as compatibility checks. Compatibility is the layout fingerprint plus the API version that the library exports. A rebuild with unchanged inputs must produce an identical hash, and when it does not, that is the bug to find (compare the compiler invocations, as in section 2).
- Do not judge a rendered frame after a fixed number of frames. Pipelines compile off the frame, and a test binary that the GPU driver has not run before compiles all of them from nothing, so it fails on its first runs and passes on later ones. Wait on `helio_core::compile::in_flight()` after each frame. An old binary rerun from another target directory is not a baseline either, because its shader cache is only as warm as the number of times it has run. Compare builds of two commits, each run more than once.

## 9. Diagnostics that worked

| Question | Tool |
|---|---|
| Why did Cargo rebuild? | `.fingerprint/<unit>/*.json` (features, profile, hashes of `deps`), `run-build-script-*.json` (`RerunIfEnvChanged` values) and `CARGO_LOG=cargo::core::compiler::fingerprint=info` |
| Which crates differ between two build methods? | Two fresh target directories with `CARGO_TERM_VERBOSE=true`, comparing `-C metadata`, features and flags for each crate |
| Why will a DLL not load? | The `LoadLibraryExW` error code (126 or 127), `dumpbin /dependents` and the application's log |
| What is a crate's real platform graph? | `cargo metadata --filter-platform <triple>` |
| Did a lockfile refresh float something? | `git diff Cargo.lock \| grep '^[+-]source'` |
| Which units must an SDK serve? | `cargo sdk exec --verbose`, which lists what was served |

## 10. Disk: why a target directory grows without bound

Cargo never deletes the outputs of a unit that it no longer builds in the same way, so every distinct hash is a permanent extra copy. One long-lived `target/` directory reached 570 GB (488 GB in `debug` and 79 GB in `release`), although the repository needs only about 30 GB for each build shape.

### Where the space went

These were measured on that directory on Windows on 2026-11-25.

| Location | Size |
|---|---|
| `debug/deps` | 454 GB: `.pdb` 198, `.rlib` 120, `.exe` 78, `.rmeta` 50 and `.dll` 8 |
| `debug/incremental` | 25 GB |
| `debug/build`, `.fingerprint` and `examples` | 3.8, 0.7 and 0.7 GB |
| `release/deps` | 75 GB: `.rlib` 47, `.rmeta` 17, `.dll` 5, `.pdb` 3 and `.exe` 2 (release has no debug information problem; the growth is all hash churn) |
| The `plugin_compat` cache | 1.7 GB (136 folders, one for each plugin and state of the engine libraries, never removed by the engine) |

The folder `debug/deps` held 162,974 files in 47,789 distinct unit hashes for 1,305 crates, and 1,268 of those crates existed under more than one hash (`ui` under 246, `gpui` under 235, `engine_backend` under 301 and `pulsar_scenedb` under 354). About 437 of the 451 GB in those crates was older copies. Each integration test of `pulsar_package` (smoke, blueprint_compile and others) existed under 78 to 88 hashes, each an 80 MB executable with a 700 MB PDB (debug symbol file), for a total of 962 executables and 1,750 PDBs.

The reasons for so many hashes, taken from `.fingerprint/*/lib-*.json`, were these:

- A crate's own features were the same in 213 of the 216 variants of `ui`, so the variants were inherited from its dependencies.
- 250 crates were built with more than one feature set (`windows-sys` with 73, `windows` with 23, `syn` with 13, and also `smallvec`, `serde_json`, `wgpu`, `reqwest` and others), because each `-p` selection, `--features` option and test target unifies a different set (section 2). The workspace hack covers only what is inside the shared libraries.
- 1,137 crates were built under more than one profile hash (`windows-sys` under 16), caused by `CARGO_PROFILE_*`, `--config profile`, build overrides and host versus target units.
- 774 crates were built under two sets of `rustflags` (before and after `prefer-dynamic` was added to `.cargo/config.toml`).
- 190 crates were built from more than one source path (crate versions and Git revisions).

Every one of these multiplies everything above it. The same applies to scratch directories: 26 directories with a `CACHEDIR.TAG` on `D:\` (`tb*`, `bench-*`, `ta`, `pin-test`), the `target` directories of two worktrees (12 GB and 2 GB), `target-sdk-src` (11 GB) and `target-spike` (13 GB) were each a cold copy of the graph.

### Configuration choices that were measured

The measurement used one test binary (`cargo test -p pulsar_package --test smoke --no-run`), an empty target directory and 8 jobs while another build ran on the machine, so the times are only indicative.

| Variant | Disk | Clean build | Rebuild after touching `pulsar_package` |
|---|---|---|---|
| Before (`debug = "limited"`) | 27.6 GB (deps 21.5, incremental 5.9, PDB 10.2) | 448 s | 41 s |
| `debug = "line-tables-only"` with dependencies at `debug = false` (**adopted**) | 22.2 GB (PDB 5.4) | 439 s | 61 s (noise, because the build ran beside another) |
| The same without incremental builds (`CARGO_INCREMENTAL=0`) | 16.7 GB | 406 s | 163 s |

- The adopted choice is the first reduction (20% less per build, with PDBs 47% smaller). A backtrace still names every frame. Functions of dependencies keep their names and lose only their file and line, which was checked with `std::backtrace` through a dependency at `debug = false`. The log viewer's caller tracking, allocation profiling and the profiler therefore read the same symbols. The change only affects debug information and has no runtime effect. A debugger that needs local variables or types can build once with `CARGO_PROFILE_DEV_DEBUG=limited` in a scratch directory.
- Turning off incremental compilation for development was rejected. It gives the largest further saving (25%), but a rebuild after an edit then takes 163 seconds instead of 41 to 61, and a developer waits for this dozens of times a day. Its growth is bounded by `just clean-stale` instead. CI already sets `CARGO_INCREMENTAL=0`, and release builds are not incremental.
- The `[env]` table in `.cargo/config.toml` sets variables for the processes Cargo starts, not for Cargo itself, so putting `CARGO_INCREMENTAL` there would do nothing. The relevant key is `[build] incremental`.
- `strip` and `lto` were not changed, because release size is bound by rlibs and not by debug information (the comment on `[profile.release]` explains why `panic = "abort"` stays off). `split-debuginfo` was not changed either, because an MSVC PDB is always a separate file.

### What keeps it bounded

The script `scripts/target-disk.ps1`, run through `just disk` and `just clean-stale` (and described in the "Disk and target directories" section of `AGENTS.md`), bounds the growth. It groups the files in `deps` into units (`name-<hash>`) and keeps the newest three of each family, where a family is a crate name plus its source identity, so that two versions of a crate never count against each other. It removes the rest together with their `.fingerprint`, `build` and `incremental` entries. It never touches anything modified in the last 30 minutes. It does the same for `plugin_compat` (keeping the newest folder for each plugin file), for idle Build & Run game targets and, on request, for idle scratch target directories. It only reports what it would do unless you pass `--apply`.

The script cannot know which of the newest three copies a particular build wants, so a command shape that has not been used recently rebuilds once. The real cure for growth is to have fewer hash variants: one shared target directory, the same commands, and no improvised profile overrides. The script only bounds the cost of the variants that remain.

## Related pages

- [Continuous integration](/docs/engine-dev/building/ci)
- [Building a game](/docs/engine-dev/building/game-build)

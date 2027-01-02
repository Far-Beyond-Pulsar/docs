---
title: "Platform support status"
description: "Which target platforms work, which are untested or unfinished, and what a web or Quest build still needs."
order: 50
lastUpdated: "2026-12-30"
---

A target platform is a plugin that knows how to check, build, package and start a game on one kind of device. How those plugins work is described in [Gameplay: Build & Run](/docs/engine-dev/gameplay/gameplay) under "Entry points", "Target platforms" and "Devices". This page records how far each platform has actually got, so that nobody takes "the code exists" to mean "it works". A game can compile for a phone, be packed and be installed, and then show a black screen because the file with its content was too large for the phone's memory. This did happen, and only a real phone could show it.

In this page "written" means that the code exists. A platform counts as done only when a build of a real project has been started on that platform from the editor and its log arrived back in the editor. The status below was recorded in December 2026. Parts of it may have been verified since, so check the code and test on the device before relying on it.

## Where each platform stands

Each platform has one of three levels. The build configuration editor shows the level beside the platform, and `TargetPlatform::maturity` (`engine_state`, `build_config.rs`) is where it is set.

| Level | Platforms | Meaning |
|---|---|---|
| Supported | Windows x64 | The platform of the beta: games are built and run on it. |
| Preview | Linux x64, macOS on Apple Silicon, Android ARM64 | The code is written, but has not been verified from end to end. |
| Experimental | Every other target, including iOS, Meta Quest and Web | It has never run, or cannot build a game yet. |

Raise a platform's level only after a build of a real project has run on it. Change `maturity`, the table in the repository's `README.md` and the [Build and Package](/docs/guides/game-dev/build-and-package) guide together. The level does not replace the evidence below: Windows is the beta target, and some of its packaging work still has to be checked on a second machine.

| Platform | Written | Evidence that it works | Main gap |
|---|---|---|---|
| Android | Entry point, APK, install, launch, logs, backgrounding, exit reason, icon, target SDK | Built, installed and started from the editor on a Galaxy S25, and its log arrived. Android killed the game 38 seconds after its content loaded because it ran out of memory. | The game's memory use |
| Windows | Entry point, package folder with the C++ runtime, console setting, signing, launch, logs | A package folder was built from the editor (before the runtime, console and signing work) | Verification |
| Linux | Entry point, link flags, package folder, launch, logs | `pulsar package` built the example Two Zones on Linux, and the game ran on a virtual screen with a software graphics adapter and joined a server. Nothing has been started from the editor. | Verification from the editor and on a graphics card |
| macOS | Entry point, link flags, `.app` bundle, signing, notarisation, launch, logs | `pulsar package` built the example Coin Run on a Mac. The program loaded its level there, built the default render pipeline and ran for 100 seconds without a rendering error. Nobody has compared the picture in its window yet. Voxel worlds did not draw in that run and have since passed their drawing tests on an Apple M4. | The picture, voxel worlds in a packaged game, the `.app` bundle, signing, and launch and logs from the editor |
| iOS | Entry point, `.app` bundle, signing settings, install, launch, console | None; it has never been built on a Mac | All verification, touch input and the app lifecycle |
| Meta Quest | The Android APK under Quest's name; with the OpenXR loader it becomes a VR app | None; never compiled or run in VR | Verification and an in-headset UI |
| Web | The plugin reports the tools a build needs and then refuses the build before Cargo runs; a content provider exists | None | The engine's renderer does not run in a browser |

![The Platforms list of a build configuration, grouped by operating system](/docs/assets/build-and-package/02-configuration-editor.webp)

*The platforms a build configuration can name.*

## Permissions for devices such as the microphone

A game may use a microphone only when the app declares it and the player agrees. The plugin whose components need a device registers which projects need it and why, through `pulsar_platforms::DeviceUseRegistration`. The audio plugin does this for projects that contain a Voice Chat component. Each platform reads `pulsar_platforms::device_uses` while it packages and declares the use in its own way.

| Platform | What is declared | When the player is asked |
|---|---|---|
| Android, Quest | The permission `RECORD_AUDIO`. The hardware is not marked as required, so a device without a microphone can still install the game. | By the audio plugin, when the microphone would open |
| iOS | `NSMicrophoneUsageDescription` | By the system, as the microphone opens |
| macOS | `NSMicrophoneUsageDescription` and the entitlement `com.apple.security.device.audio-input` | By the system, as the microphone opens |
| Windows, Linux | Nothing | Not asked |

Adding a camera or location permission means adding one more `DeviceUse`; every platform's `match` then fails to compile until it says what it declares. The files that each platform writes are checked by tests. None of the permission prompting has been run on a phone or a Mac.

## Android

The crashes and black screen seen on the phone came from the pak containers being read whole into memory, because `ContentFsProvider` lacked `open_read`. That is fixed. Two costs remain: the game unpacks every packed asset to a cache before it starts (`ContentRoot::asset_root`), so the content occupies its space twice on the device, and a build packs more of the project than the startup level needs (see [What a build includes](/docs/engine-dev/building/cook-reference-graph)).

Backgrounding is written: the surface is recreated on return (and retried if that fails), the simulation pauses, and on a low-memory callback the asset budgets are halved and unused payloads are dropped. Audio is held 500 milliseconds after ticks stop, including the voice chat microphone. These need checking on a device.

Touch input is limited. The first finger acts as the pointer (`pulsar_game::touch`), so menus and buttons work, a drag looks around and a press is the primary button. The default character draws a move stick and buttons for walking on Android and iOS, which have not been tried on a device.

For release, a release keystore is required for Shipping builds. An `.aab` bundle for store upload is not produced. The target SDK stays at 30 unless the project says otherwise.

## Windows

The icon and version resource is written into the packaged program before signing by `platform_windows`'s `resources.rs`. The version comes from `Pulsar.toml` and the `.ico` file from the project setting `project.windows.icon`; an empty setting means no icon. The `pulsar package` command line does not add these resources. To verify Windows, build and run on this machine, then copy the package folder to a machine without Rust or Visual Studio and start it there, which confirms that the carried C++ runtime is complete.

## Linux

Nothing has been started on Linux from the editor. A code review fixed three problems: a build for the host machine and `pulsar package` were not given the Linux link flags, the flags replaced a user's own `CARGO_TARGET_<TRIPLE>_RUSTFLAGS`, and users sharing `/tmp` shared one asset cache. One limit remains. Windows cannot mark a file as a program, so a game packaged for Linux on Windows needs `chmod +x <game>` after it is copied, and the build says so. A packaged game unpacks its assets into `~/.cache/pulsar-asset-cache` (or under `XDG_CACHE_HOME`), which keeps the last four builds or games that ran; `PULSAR_ASSET_CACHE` names another folder.

## macOS and iOS

Both need a Mac, and iOS also needs a device and a developer account.

The Rust compiler names a shared library by the folder it was built in, and a program looks for the library under that name. A packaged game would therefore start only on the machine that built it, and only while the build folder exists. The macOS plugin adds the compiler flags `-Crpath` and `-Clink-arg=-Wl,-rpath,@loader_path`, so that the program and its libraries look in their own folder. It adds them after your own `RUSTFLAGS` with `BuildSettings::with_rust_flags` (`pulsar_platforms`), as the Linux plugin does with its flags.

Only the folder that `pulsar package` makes has been started on a Mac. The steps that make the `.app` bundle, with their `install_name_tool` and `codesign` calls, have never run. For iOS, `pulsar_game`'s entry is a plain `main`, so how winit starts there, where content is read from inside the bundle and where writable files go all need checking.

## Meta Quest

The Quest VR support has not been compiled or run, because no headset was available.

| Part | How it is built |
|---|---|
| Choosing VR | The project setting `project.quest` (Project Settings, Quest, VR; `platform_quest/src/vr.rs`) has "Runs As": Automatic (the default: VR when the loader is in the project, otherwise a flat panel), VR (the build fails without the loader) or Flat. |
| OpenXR loader | The engine does not carry `libopenxr_loader.so` and nothing links it. The loader requirement offers an **Install** button in the build window, which fetches `openxr_loader_for_android` 1.1.65, refuses anything but the pinned size and SHA-256, writes the arm64 library to the loader path with its Apache-2.0 licence beside it, and never replaces an existing file. To do it by hand, take `arm64-v8a/libopenxr_loader.so` from `org.khronos.openxr:openxr_loader_for_android` on Maven Central and put it at `platforms/quest/libs/arm64-v8a/`. A VR package carries the licence as `assets/licences/openxr_loader.txt`: the `libopenxr_loader.so.LICENSE` beside the loader, or Khronos's Apache-2.0 text when there is none. |
| Manifest | VR and `IMMERSIVE_HMD` categories, head-tracking feature, supported devices (Quest 2, Pro, 3, 3S), OpenXR permissions and service queries, `singleTask`, landscape, not resizeable |
| Entry point | `entry::headset_activity`: `android_main` calls `pulsar_game::android::run_headset`. A user's own `platforms/quest/pmain.rs` that does not do this stops the build. |
| Session and frames | `pulsar_game::headset`: OpenXR creates the Vulkan device, there are two eye renderers, `xrWaitFrame` paces the game, and the session states pause, unfocus and end it. |
| Controllers | `pulsar_vr::gamepad` turns both controllers into one pad, which the input plugin reads as `Pad` controls. |

Not built for Quest: screen UI and menus are not drawn in the headset and there is no pointer; walking follows the character's body and not where the head looks; hand and controller poses do not reach gameplay; each eye has its own renderer, which doubles cost and video memory (multiview is not used); a lost device ends the game; the system recentre is not handled; the menu button has no binding; and frame rate has not been measured.

To try a headset, stop at the first failure and read its log: run the flat app first (no loader, or "Flat"), then add the loader and look for `OpenXR ready` in the log, then check a frame in both eyes and head tracking, then the controllers, then the system menu and quitting, and finally memory and frame time.

## Web

The game without its renderer (`pulsar_game` without the `client` feature) builds for `wasm32` and runs in Chromium and Firefox; `tools/page_player` uses it to join a server (see [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game), "Players in a browser"). With the renderer it does not build yet, so the platform plugin refuses the build. Sound waits for this too, because the engine's audio needs the client and its mixer needs a clock that browsers do not provide through `std::time::Instant`. The goal is a standalone game, not the editor.

The web plugin's requirement checks report each missing tool.

| Tool | Why it is needed | Checked by |
|---|---|---|
| `wasm32-unknown-unknown` standard library | The target | `std_target` |
| `clang` with a wasm32 backend (`CC_wasm32_unknown_unknown`, else `PATH`, else LLVM's install folder) | `zstd-sys` and `ring` are written in C | `clang --print-targets` |
| `llvm-ar` (`AR_wasm32_unknown_unknown`, found the same way) | Archives the compiled C | `llvm-ar --version` |
| `wasm-bindgen`, the exact version in the project's `Cargo.lock` | Generates the page's JavaScript | `wasm-bindgen --version` |

To check that the game without its renderer still compiles for the browser, run `just check-web`. It runs `scripts/check-web.sh`, which checks `tools/page_player` through the compiler wrapper described below. Continuous integration (CI) runs the same script, because nothing else there compiles for `wasm32`.

### Rules for web-compatible code

What a browser lacks is a target-specific dependency of the crate that owns it, so native dependency graphs stay unchanged. The test `pulsar_game/tests/integration/web_dependencies.rs` checks this for `pulsar_game` and for `page_player`. For example, `engine_fs` has no SQLite file index on the web, `profiling_api` has no database module, `engine_backend` uses only tokio's channels, `pulsar_core`'s `TaskPool` runs on the browser's event loop, `helio_component` cooks only RGBA8, `pulsar_script_vm` loads no libraries, and `pulsar_game` writes its log to the page's console (`log_web.rs`) because `tracing-appender` does not compile for a browser.

A tool that runs a game without its renderer names `pulsar_game` and `engine_backend` by path, with `default-features = false`. With `workspace = true`, Cargo turns their default features on, and the renderer and the editor's interface join the build. The same test fails when that happens to `page_player` or `net_bots`.

`std::time` panics in a browser. Crates of the game's graph read the clock through a `clock` module (`std::time` natively, `web-time` on wasm32), and new code in those crates must use `crate::clock`. Helio, SceneDB and `pulsar_std`'s node bodies have not been converted (the node bodies can be copied into generated code, where `crate::clock` does not exist).

A browser loads no shared libraries, so the web entry installs `profiling_impl` and `scenedb_impl` statically (`install_static`), using `crates/profiling_impl_web` for the profiler. The crates `scenedb_api`, `profiling_api` and `reflection_dylib` are `dylib`s, which `cargo build` refuses for wasm32. A web build therefore runs Cargo with a `RUSTC_WRAPPER` (the web plugin's `rustc_wrapper.rs`, compiled into `<target>/pulsar/tools`) that compiles a `dylib` as `rlib` for wasm32 only. Note two traps. A plain `cargo check` for wasm32 accepts a `dylib` dependency, then fails to find it (`E0463`), and Cargo treats the empty output as fresh, so set the wrapper for a check too. After a run without it, delete only the target directory's `wasm32-unknown-unknown` folder; `cargo clean --target` has emptied a whole shared target directory.

Script natives, Blueprint nodes and type constructors register through `inventory`. On wasm32 the module's constructors run only if the entry calls `__wasm_call_ctors`, which `page_player` does.

Packaged content without a disk uses `engine_fs::PackagedFsProvider`, which holds the content folder in memory, read-only, behind `virtual_fs`. It fetches the files listed in `content.index` (one content-relative path per line). The web package step still has to write `content.index`. The whole content is held in memory.

### Not built for the web

The remaining work, in order: finish the Rust errors the check reports; convert Helio and SceneDB to the clock module; create threads and the graphics adapter and device without blocking (threads fail to spawn and `pollster::block_on` cannot wait in the browser); handle settings, saves and caches without a disk; package the game (entry, `content.index`, `wasm-bindgen`, a page, a local server, and the console relayed as the log); and fit the renderer within WebGPU's limits, with no WebGL fallback. Whether a rendered web build is wanted at all has not been decided; it was estimated at weeks of work.

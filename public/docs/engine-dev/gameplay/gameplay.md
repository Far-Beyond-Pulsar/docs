---
title: "Gameplay: Build & Run, role spawning, the player character"
description: "This page explains how a game is built and launched, how a level's roles become actors, how the game instance and level switching work, and how the default player character and input latency behave."
order: 3
lastUpdated: "2026-12-31"
---

This page follows a game from the editor's Build & Run button to a character walking around in a level. It explains how the editor packages and launches a game, how the gameplay roles that a level names become actors and what their scripts hear, how the game instance persists across levels, how the default player character works, and how long it takes for input to appear on screen. It ends with the problems that are known and not fixed.

Related material is in the [traits page](/docs/engine-dev/gameplay/traits), which covers the role machinery ("What runs when a level plays"), and in the [component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) page and the [MCP](/docs/engine-dev/building/mcp) page, which describes the tools that drive and observe everything here. Measurements of the built game are in [the game performance log](/docs/engine-dev/gameplay/performance).

## From the button to a walking character

You press **Build & Run** in a project with one level. A window opens and a character stands in it. A lot has happened in between, and each step has a section on this page.

1. **The editor writes a Rust project around yours.** Your project has levels, Blueprints and perhaps a `src/` folder. It has no `main` function. The editor generates one ([Build and Run](#build-and-run)).
2. **It packs the content.** Blueprints are compiled, levels are cooked, and all of it goes into pak files beside the game's executable. A Blueprint that does not compile stops the run here.
3. **Cargo builds the executable**, if anything changed that it depends on. Content is not part of the executable, so after you move a crate in the level this step is skipped.
4. **The game starts and loads the level.** The level's settings name a class for each **role**: a Game Mode with the rules, a Game State with the score, a Player Controller and a Player Character. The game creates one object for each ([Roles in a session](#roles-in-a-session)).
5. **The controller takes over the character.** This is called possession. From now on, input reaches the character's script ([The default player character](#the-default-player-character)).
6. **You press W.** The key is read, becomes the action Move, moves the character in the next step of the simulation, and shows in the next picture ([Input latency](#input-latency)).

Play in the editor does steps 4 to 6 in the same way, on the level that is open. It is faster because it needs no executable. When something behaves differently between the two, the cause is almost always in steps 1 to 3.

## Build and Run

The toolbar's Build split button runs the selected build configuration, which is defined in `.pulsar/build_configurations.toml` (`engine_state::build_config`; `Build & Run` is one of the defaults), through `ui_build::run_configuration`. The whole run is one editor task named `Build: <name>`, whose log is the build output, shown live in the Build Dashboard. It has four steps.

![The Build Dashboard during a Build and Run, with the Cargo log, the progress bar and the build processes](/docs/assets/build-and-package/06-building.png)

*The Build Dashboard while a game builds.*

1. **Regenerate the core project files** (`pulsar_project::sync`). The engine SDK is mirrored into `.pulsar/sdk/`, and the generated crates are written under `.pulsar/build/` (the game, the Play library and the crate of `src/`), along with the root virtual-workspace `Cargo.toml` and `Cargo.lock`. You write only `Pulsar.toml`, `src/` and `scripts/`. A project from the previous builder is migrated first, and its old files move to `.pulsar/trash/old-build/`. See [game builds](/docs/engine-dev/building/game-build).
2. **Pack the content** (`pulsar_package::pack_content`, through the `pulsar_content::ContentPacker` registration). Every class is compiled with each language plugin (`ScriptLanguage::compile_project`), and every module is verified and linked against the engine's native functions and the project's declared events. Levels and classes are cooked, the plugin folders are snapshotted (`plugins/<Name>/`, including the Gameplay plugin's `PlayerCharacter.class`), and the pak set is written to `<target dir>/<profile>/Content/`, next to where the game binary will be.
3. **Build** with `cargo build` the package that the target platform made around the project (see "Entry points" below). `CARGO_TARGET_DIR` and `.cargo/config.toml` are honoured, so the output folder is whatever Cargo says it is. This step is skipped, without starting Cargo, when nothing it reads has changed since the last build of this machine's target (see [game builds](/docs/engine-dev/building/game-build), "When Cargo does not run"), and the log names what caused a build to run.
4. **Run**. The platform plugin starts the game, watches it and collects its output, wherever it runs. The engine starts no game itself.

Running `cargo run` in a project folder does not start the game.

### Running the game

The platform's `ship` function receives a `LaunchRequest` (arguments, variables, number of copies and a `GameOutput` sink) and answers `ShipOutcome::Running` with a `RunningGame`. This is a future that passes output lines along until the game ends, and dropping it stops the game (the Stop button or `build_stop`). `ui_build` (in `runner/game.rs`) writes those lines into the build task's log, after the build's own output and a line that says "Running the game on <device> now", so the Build Dashboard shows one log. A failure keeps the last error output as a crash report in `.pulsar/crash-reports/`.

How a game is run depends on the platform.

- **This machine** (`pulsar_platforms::ship_here`, for Windows, Linux and macOS): the program runs with its libraries' folders on the library path, once for each multiplayer instance, with standard output and standard error piped.
- **Android and Quest** (`platform_android_api`): the app is installed and started with `adb`, and `adb logcat` (the main, system, crash and events buffers) is followed from before the install. The watch records every line logged under the app's user (the game's, Android's and the graphics driver's), every other line that names the app, its user or its process (install, start, windows and end), and a native crash report. The game's standard output and error appear among these lines under `RustStdoutStderr`, forwarded by the native activity's glue code. The game writes how it ended (`pulsar_content::device_log`), and a crash or a vanished process is detected too. When the watch ends, the app is force-stopped. The run step's arguments are not passed.
- **iOS**: `simctl launch --console-pty` or `devicectl ... --console`. This has never been run.

There is one important shader rule for Adreno GPUs. On the Galaxy S25 (Adreno 830), a pipeline whose shader passes a large struct to a function **by value** can fail with `VK_ERROR_UNKNOWN` ("Failed to link shaders"), either every time or only sometimes, and the device is then lost. `Camera` and `SkyFrame` did this. Pass only the fields that the function reads instead, as `helio_view_clipped`, `gbuffer_motion`, `cloud_layer_params` and `sky_has_clouds` do. The SPIR-V is valid, so only the device reveals the problem.

### What a game prints

A print node runs on the game's tick. If the node wrote its line itself, the tick would stand still for as long as whatever takes the output does, such as a full pipe or a busy disk. A standalone game, a dedicated server and the editor therefore start a writer thread (`pulsar_std::console::start`), and a print only hands its line to that thread. Lines are written in the order in which they were printed. When 16,384 lines are waiting, further lines are dropped rather than the game being made to wait, and a warning reports how many are missing.

The game's log works the same way, with a writer thread of its own (`pulsar_game::log::start`), in a standalone game and in a dedicated server. Up to 16,384 lines wait for it. When more come, they are dropped and the game goes on, and the log says at its end how many are missing. That note waits up to 500 ms for room, so it can be lost too when nothing reads the output for longer than that. The end of the game waits at most two seconds for the remaining lines. A game in the browser has no such thread.

The generated start of a game calls `log::start`. A project that keeps its own `platforms/<platform>/pmain.rs` from before still compiles, but its log is written from the game's own threads until that file calls `pulsar_game::log::start()` and keeps what it returns until the game ends.

The library that Play in Editor loads writes each line where it is printed, because no thread may still be running its code when it is unloaded.

The nodes that end the process, Process Exit and Process Abort, first give the waiting lines a limited time, about a second for printed lines, to get out. The blocked output and dedicated server cases have not been tested.

### When something fails

Failures are never silent. A failed step shows the failure dialog, with one card for each compiler error, and records a **finding** in the Problems panel (`ui_build/src/findings.rs`, with the sources `Build` and `Game`, replaced by the next build or run). A finding is created for a failed build, a game that could not start and a game that crashed. The task log stores a multi-line error as one row per line (`editor_task_queue::TaskLog::push`), so the dashboard shows all of it.

### Entry points

A project contains no `main` function. Before every check or build, the target platform's `prepare` creates a small package in `<target dir>/pulsar/entry/<platform>/` (`pulsar_platforms::entry`) and passes it to Cargo with `--manifest-path` and the project's `--target-dir`. The package is a minimal `pmain.rs` around the generated game library (`.pulsar/build/game`), using the project workspace's patches, profiles and lockfile with paths made absolute. Desktop, web and iOS platforms build a program named `<package>_game`, while Android and Quest build a `cdylib` with `android_main`. `pmain.rs` also holds the content key.

`pmain.rs` is normally hidden in that folder. The project setting "Entry Files" (Project Settings, Build) writes it to `platforms/<platform>/pmain.rs` instead, and removing its generated marker keeps your edits. The `pulsar_package` command line builds the game through the same `prepare`, so it needs a platform plugin for its target.

The shared APIs load their implementations at run time (`scenedb_impl` and `profiling_impl`, listed in `entry::IMPLEMENTATION_LIBRARIES`), and nothing links to them. `prepare` therefore adds them to the generated manifest, from the same source as each API and with the API's features, and `Preparation::cargo_args` names them with `--package` next to the game. Every package carries them.

### Target platforms

The engine knows no platform's tools. A platform is a plugin that makes one `PlatformSupport` registration (`crates/core/pulsar_platforms`). It states which targets it handles, the requirements for building them, the settings Cargo needs and, optionally, how to package a finished build, find devices and put the package on one. One plugin each (`plugins/vendor/platform_*`) ships for Windows, macOS, iOS, Linux, Android, Meta Quest and Web. A target that no plugin handles (BSD, Solaris, Redox, Fuchsia or consoles) is built with plain Cargo and is not checked. Consoles cannot be built at all, because their SDKs are under non-disclosure agreements. Code that two platforms share is in a plugin's `api` crate: `platform_android_api` for Android and Meta Quest, and `platform_macos_api` for macOS and iOS.

Before the first step of a build, and before Play in Editor compiles a game's Rust code, what the machine lacks is collected (`pulsar_platforms::missing_requirements`). That is the toolchain of the game's language, which its plugin registers as a `ToolchainCheck` (the Rust plugin checks Cargo and the Rust version the project pins), followed by what each target platform needs. If something is missing, a window names it and says how to get it, and offers an **Install** button where the editor can install it. The configurator lists the platform checks under the selected platforms with the same buttons.

Nothing is installed until you press the button, which first shows what will run or be downloaded and under which licence. The editor can install rustup and the pinned Rust version, the Visual Studio C++ Build Tools on Windows, the Xcode Command Line Tools on a Mac, and on Linux the compiler and development packages through `apt-get`, `dnf` or `pacman`, which asks for an administrator's password. A check never downloads anything itself. The Rust target is checked with the toolchain the **project** builds with (`rustup`, run in its folder), which need not be the engine's. The editor puts Cargo's folder (`~/.cargo/bin`) on its own `PATH` when it starts, so a Rust installed while it runs is found without a restart.

| Platform | What is checked | Build settings |
|---|---|---|
| Windows | The Rust target; Visual Studio C++ tools and the Windows SDK (MSVC), or MinGW-w64 (GNU) | None |
| Android, Meta Quest | The Rust target, the SDK, an NDK with the target's compiler at API level 26, `cargo-apk`, and a JDK (`JAVA_HOME`, else Android Studio's) | Exactly the compilers and flags that `cargo-apk` gives its own Cargo run, `CARGO_TARGET_DIR`, `ANDROID_NDK_HOME`/`ROOT`, `ANDROID_HOME`, `JAVA_HOME`, and the NDK tools first on `PATH` |
| macOS, iOS | A Mac, the Xcode SDK and the Rust target | None |
| Linux | The Rust target; on Linux, `cc` and `pkg-config`; elsewhere a cross linker, which is reported but not required | Linker flags: search the program's own folder (`$ORIGIN`), the engine's `--allow-multiple-definition`, and `lld` on arm64 |
| Web | The Rust target and the "Web runtime", which is always reported as missing | None |

**Web cannot be built yet.** The runtime loads shared libraries (the API dylibs and their implementations), reads content from disk, links SQLite and native code, and runs its own threads. The platform therefore reports a missing "Web runtime", and a build stops before Cargo runs. The list of targets is still `engine_state::build_config::TargetPlatform`, and plugins cannot add to it.

### Devices

Next to the Build button, the toolbar has a target device control (`ui_build::device`), set to "This device" by default. Each platform plugin looks for its own devices: `adb` (from which the Quest plugin takes the headsets), and `xcrun` on a Mac. On other systems, Apple devices connected by USB are listed but greyed out, because iOS builds ship from a Mac. Each answer joins the list as it arrives, a device reported by two plugins under one id is listed once, and the list is scanned again when it is opened.

A device is greyed out, with the reason shown, unless the selected configuration's platform checkboxes include a platform it runs (a configuration with none checked means this machine). If you run a configuration that this machine cannot run and exactly one connected device can, it goes to that device without you choosing it; with several, you are asked to choose. When another device is chosen, a successful build is followed by a `Shipping to <device>` task, in which the platform plugin installs the game and starts it if the configuration has a run step. Installing and starting are part of the build: the Build Dashboard keeps running until the device has the game, and a failure counts as a failed build, with the failure dialog and a finding.

### Packaging

What a device installs is decided by the platform. After each successful Cargo build of a target, `ui_build` calls the platform's `package` function, if it has one, with a `PackageRequest`: the build folder, the game package as Cargo describes it, the profile and Cargo arguments, the packed content (when the build packed it) and an output folder (`<target dir>/<triple>/<profile>/package/`). It returns the artifact that `ship` is given, or the error that fails the build. `ui_build` itself knows no package format.

- **Desktop packages** (`pulsar_platforms::folder`, for Windows and Linux) are a folder `package/<game>/` with the program, the shared libraries it names (followed from the program and implementations through the build folder, `deps/` and the toolchain's libraries) and `Content/`, hard linked where the disk allows. A Run starts that program with `ship_here`. The `pulsar_package` command line copies the libraries next to the program only for this machine's target. A Windows MSVC package also carries Visual Studio's redistributable C++ runtime. The project settings `project.windows` say whether release builds open a console window (by default they do not; this is the entry's `windows_subsystem`), and name a certificate thumbprint and timestamp server that `signtool` uses to sign the package's own files.
- **Apple packages** (`platform_macos_api::bundle`) are `<game>.app` with an `Info.plist`, the libraries found next to the program (`@loader_path`) and the content. macOS apps keep the program and libraries in `Contents/MacOS` and the content in `Contents/Resources` (the macOS entry sets `PULSAR_CONTENT_DIR` to it). They are signed ad hoc for this machine, unless the project settings `project.macos` name a signing identity (with hardened runtime and secure timestamp, and optional entitlements) and a `notarytool` keychain profile (the app is submitted, waited for and stapled). iOS apps are flat. A simulator build is signed ad hoc, while a device build needs the project settings `project.ios` (bundle id, signing identity and provisioning profile).
- **Android app settings** (`project.android`) include the app icon (a PNG, packaged as `mipmap-xxxhdpi/ic_launcher`) and the target SDK (if unset, the manifest's value, otherwise `cargo-apk`'s 30). When a game's process vanishes without reporting that it ended, it is looked up with `dumpsys activity exit-info` (Android 11 or later), so a kill for running out of memory is reported as such.

An Android game is set up (the game library's `setup`) only after its content is unpacked, and it ends by returning from `android_main`. Ending the process instead made Android restart a failed game endlessly.

### Android packages

Android and Meta Quest share `platform_android_api::apk`, which makes packages with `cargo-apk`, a tool that wraps the game's library in a `NativeActivity` app.

A project needs nothing specific to Android: the entry package is built as a library. `cargo-apk` reads only `[package.metadata.android]` and runs Cargo itself, so packaging adds what it needs to the generated manifest, never to the project's. The build step uses the same compilers, `CARGO_ENCODED_RUSTFLAGS` and target directory (`sdk::build_settings`), so the second run compiles nothing. The first build after an NDK or settings change compiles the whole game.

The shared libraries that the game loads (`libscenedb_api.so`, `libreflection_dylib.so`, `libprofiling_api.so` and `libstd-<hash>.so`) remain shared. `cargo-apk` does not look in the Rust toolchain, so the standard library is handed to it, and the finished APK is checked for every library the game needs and every content file.

The project settings `project.android` (Project Settings, Plugins, Android) choose where content goes (automatic, inside the APK or beside it; automatic puts it inside up to 2048 MiB), the package id, the app's name and the orientation. Whatever a manifest's `[package.metadata.android]` already says is kept unless a setting says otherwise. Debug and Release builds are signed with the Android debug key (`~/.android/debug.keystore`, created if missing), which `CARGO_APK_RELEASE_KEYSTORE` and `CARGO_APK_RELEASE_KEYSTORE_PASSWORD` can replace. A Shipping build requires them.

### Measurements of a running game

`LaunchRequest::metrics` takes `GameSample`s: the game's memory (resident and swapped) and processor use, and the device's. Every field is optional. `ship_here` samples the copies it started (with `sysinfo`), the Android plugins read `/proc` over `adb`, and the iOS plugin reports none. Once the game of a build is running, the resource charts of the Build Dashboard show these samples in place of the build's, and a chart for which nothing is reported says so. Graphics memory is not included.

### Content on Android

Content inside the APK is stored as assets with an index (`pulsar_content::bundle`). The first time the game starts, it unpacks the content into its own storage on a separate thread while the event loop runs (`pulsar_game::android`), and it does so again after an install that has different content. The assets are unpacked once more for the file-based loaders (`ContentRoot::asset_root`), and what earlier content had unpacked is removed first (`remove_other_assets`). As a result, content can take up to three times its size on the device, including the compressed APK.

When content is placed beside the APK, installing from the editor pushes `Content/` to `/sdcard/Android/data/<id>/files/Content` (changed files only) and opens it to the game with `chmod -R a+rX`. A folder created by the shell is closed to the app, which then finds no content in it; this was seen after a fresh install. In this case the APK alone does not run. An APK holds at most about 4 GB.

A game compiles and links for `aarch64-linux-android` with NDK 28. It needs winit's `android-native-activity` feature (in `pulsar_game`), SQLite exported by the profiling library (`profiling_api/build.rs`, as on Linux) and LLVM's C++ runtime for `meshopt` (`helio-vg-build`'s build script; the NDK's `libstdc++` is a stub).

### Background and pause

On Android and iOS, when the app is suspended, the window drops its surface and the tick loop stops simulating (`GameControl::in_background`). On return, it creates a new surface on the same device, and the time spent away does not count as game time. Sounds stop half a second after the ticks stop. Gameplay code is not told about this.

`TickLoop::set_paused(true)` calls every `game_hooks::PauseRegistration`, which handles whatever a plugin runs outside the tick; audio, for example, holds its sounds immediately. The next tick is the resume, and there is no separate hook for it.

### What is not yet verified

A project was built, installed and started on an Android phone from the editor, and its log arrived. Android then stopped the game because it used too much memory. The Quest package has not been compiled or run in a headset, a desktop folder has been built only on Windows, and the Apple packages have never been built on a Mac. [Platform support](/docs/engine-dev/building/platform-support) keeps the full record for each platform.

### Logos

Each platform plugin's icon (`icon.svg`) shows the platform's logo to identify the target it builds for. They are drawn in the repository and are not the owners' artwork, except for Meta's, which is the Simple Icons 16.38.0 tracing (CC0 artwork). The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License. The other marks belong to their owners and are used without a licence from them, and nothing implies their endorsement.

## Troubleshooting builds

### A missing event or native function during packing

The pack step compiles the project's classes against what the **loaded plugin libraries** registered. A class from one library that uses an event or native function from a library of an older build therefore produces errors such as "no event `input::IA_Jump.triggered` is declared" or "no native function ... is registered". The error message ends with the library load report (the directory, the libraries that did not load and why, and those much older than the newest one) and the command that fixes it (`ui_build::runner::pack::with_library_hint`).

The failure needs libraries from different builds in the directory that the engine loads, and it has happened with old libraries left in `target/release/plugins/editor` and `plugins/editor`. Packing right after launch and packing after a full `plugin_builder` run both succeed.

### Multiple versions of SceneDB

SceneDB is a submodule at `crates/external/scenedb` and is used by path. `pulsar_project` writes a game's manifest from the engine's own manifest (see [game builds](/docs/engine-dev/building/game-build)), so a game uses the engine's SceneDB, and nothing in the game tooling names a revision. If a game build reports "Multiple versions of crate `pulsar_scenedb`", the engine that wrote the manifest is older than the sources, so rebuild the engine.

### Files of a project's own plugins

A plugin library has its own copy of `engine_fs`, without the host's mounts. Code in a plugin that lists or reads a project's files must mount the project first (`pulsar_class::find_class_dirs` does), otherwise it cannot see `plugins/<Name>/`.

## Roles in a session

A level names gameplay **roles** (Game Mode, Game State, Player Controller and Player Character), and `ScriptDriver::start_roles` spawns each one as an entity of its class through the world command path (see the [traits page](/docs/engine-dev/gameplay/traits)). This has been verified in a packaged game from its live log:

```
Game Mode spawned class=RoleProbeMode
Game State spawned class=RoleProbeState
Player Controller spawned class=RoleProbePad
Player Character spawned class=PlayerCharacter
Starting script instances (begin_play) instances=3   (then 1 for the character)
```

The character spawns at `world_settings.player_start` (`[x, y, z]`, in meters). The other roles do not occupy the world's space and spawn at the origin. With no key, the character also spawns at the origin. The key is an ordinary level setting, and World Settings has a field for it (`ui_level_editor/src/ui/world_settings/player_fields.rs`).

Packaged games, headless games and Play-in-Editor (PIE, running the game inside the editor) all call `start_roles` in the first script phase after a level is in the world, once per level (see "The game instance and level switching"). The editor's edit mode spawns no roles, because a level in the editor is data, and roles are session objects that are never saved.

A role's script receives its trait methods (such as `GameMode.on_game_start`) through the one dispatcher, then `begin_play`, `tick` every frame, and `end_play` when the session ends (the Blueprint nodes `begin_play`, `on_tick` and `on_end_play`). The possessed pawn (the character a player controls) also receives `input::<Action>.<phase>` events on its own channel.

### The role probe fixture

The fixture `crates/core/pulsar_package/tests/fixtures/role_game` is a level with no objects whose roles name three probe Blueprints and the Gameplay plugin's character. The test `tests/role_spawn.rs` packages it through the real path and runs the packaged content headless, the way a game's `main()` does. It then checks the probes' counters (hooks heard, `begin_play` and ticks), the four role entities, that an `IA_Jump` event reaches the pawn's Blueprint, and that no role entity outlives the session. The probes were generated by a script (`mkprobe.js`, which is not part of the repository) that keeps counters in class variables and logs one `log_info` for each event.

## Overlap and hit events

The events `On BeginOverlap`, `On EndOverlap` and `On Hit` (with scope `self`) are object events: any object hears them, whichever of its colliders was touched.

Only the physics plugins (3D and 2D) raise them. Each plugin reports the shape pairs that started and stopped touching with `EventHub::report_contacts` (`pulsar_events::contacts`, the neutral contract) and registers a `ContactProducerRegistration` (`engine_backend::scene::game_hooks`). The hub publishes once for each pair of objects, however many shapes or plugins report it, and only where someone is listening. Nothing runs per frame.

- **Overlap** happens when either shape is a trigger or sensor. Both objects get `BeginOverlap` and later `EndOverlap`, with `other`. An overlap also ends when a shape is destroyed, disabled or removed, or its simulation goes away, and `other` may then be a destroyed object. A collider that is rebuilt in place (such as a resized trigger) does not end and begin again.
- **Hit** happens when two solid shapes start touching. Both get `impulse`, `point_x/y/z`, `normal_x/y/z` (pointing from `other` into the object), `speed` (in meters per second, at which they met), and `surface` and `other_surface` (the surface types of the two physics materials, or what a voxel terrain is made of where it was hit; 2D has none and leaves them empty). The event arrives one physics step after the touch, with the impulse of both steps. In 2D, z is 0. There is no generic "stopped touching" event; `collision_exit` on the collider serves that purpose.

Two cases are not reported, just as for the collider events: two shapes that never move (with no body on either), and a character controller walking into static geometry, since no contact is solved. Solid ground provided by other plugins is reported when it belongs to an object (a voxel terrain does), as that object. With no physics plugin enabled, these three nodes are not in the palette, and a graph that uses them fails to compile with a message naming the missing plugin.

The collider component events (`On Trigger Enter (ColliderComponent)` and the others) still exist. They say which component was involved, and in 3D `trigger_enter` is heard only by the trigger.

To act on everything that is inside a trigger, you do not have to record the enter and exit events yourself. The **In Trigger** node (`physics::in_trigger`, in Rust `Physics::inside`) returns the objects that are in a trigger collider of an object now, each object once. A trigger is filtered by its collision layer as a solid collider is, so an object whose layer does not collide with the layer of the trigger is never in the list. There is no event that repeats while an object stays inside.

## The game instance and level switching

### What a project declares

The file `Pulsar/project.json` is the single source, read by the game, the packer and the cooked content. Project Settings > **Game** edits its two keys in place and keeps every other key (`ui_settings::utils::game`, `pulsar_content::edit_project_file`).

| Key | If absent | If `""` | Meaning of a value |
|---|---|---|---|
| `startup_level` | The editor's `project.default_map` (dev builds), else `scene/default.level`, `scenes/default.level` or `scenes/default_level.json` (`pulsar_content::default_level`) | **No level**: nothing loads until a script asks, with no fallback, in the editor, packer and game | That level (a missing one falls back to the default with a warning, and the packer refuses it) |
| `game_instance` | No game instance | No game instance | A class folder (`classes/Main.class`); cooked content names it by class id |

The cooked settings keep `""` as `""`. A third key, `loading_screen`, is a boolean and on when absent. It decides whether levels load behind a [loading screen](/docs/engine-dev/scene-data/level-loading#the-loading-screen).

The packer checks the game instance and fails otherwise: it must be a project class, with a compiled module, that the trait index lists as implementing `pulsar.GameInstance`. This check happens at pack time because shipped content carries no trait index, so the game could not check it itself.

### The game instance

The **game instance** is a Blueprint class that implements the Game Instance trait (`pulsar.GameInstance`, in `plugins/Pulsar/traits/game_instance.trait.json`). Its methods are `on_init()`, `on_loading_progress(level: String, progress: f32)`, `on_level_loaded(level: String)` and `on_shutdown()`, and all of them have default bodies. It is **not** a level role: World Settings does not list it, and switching levels does not end it (`pulsar_game/src/scripting/driver/game_instance.rs`). In this way it is similar to objects that survive scene loading in other engines.

`TickLoop::start_game_instance` is called by every host after the project's setup has enabled scripting. It spawns the object `pulsar_game_instance` with its prefab components, and its script starts immediately (`begin_play`, then `on_init`) before any level is read. The `begin_play` of native components and the component systems (widgets and audio) start with the first tick, as for every component. While no level is in the world, the level roles and `LevelLoaded` wait (`ScriptDriver::hold_level_roles`).

The game instance owns its object, everything parented under it and their components. Everything else in the world belongs to the level, **including objects that the game instance spawns at the root**. To keep an object across levels, spawn it as a child of `Get Game Instance`; root objects spawned before the first level leave with that level. The game instance's variables, timers, event subscriptions, global scripts and native script actors also persist.

`on_loading_progress` runs while a level is on its way, each time at least one hundredth more of it is loaded, with a progress from 0 to 1. It is the only part of the game that runs while the level is partly in the world, so a loading screen is changed there. World changes that it asks for are applied at once, while requests to the host, such as Load Level or Quit Game, wait for the next script phase. The last call has a progress of 1, also when the level could not be loaded. A blocking load does not call it.

`on_level_loaded` runs in the new level's first script phase, after the `begin_play` of its objects and the roles' hooks (possession completes a frame later). The startup level raises it too.

At shutdown (`TickLoop::end_session`), the level ends first, as in a level switch. Then `on_shutdown` runs while the game instance's components are still live, followed by its script's `end_play`, and finally the components end. Requests to the world made from `on_shutdown` are dropped. Without a game instance, the session ends as before.

### Loading and switching levels

The same flow (`pulsar_game/src/tick/levels.rs`) serves every host: the windowed game, headless runs and Play-in-Editor. It is started by `TickLoop::request_level` or the `game::load_level` native function. A new request replaces one that is still being prepared, so the latest wins, and loading the current level restarts it.

1. **Prepare**, on the `level-prepare` worker, while the current level keeps running. The file is read, parsed, migrated and **validated** (`PreparedLevelFile::validate` checks the version, ids and parent order, and that every registered component's data decodes), classes are scanned, and roles and the render pipeline are resolved. A failure leaves the current level as it is; it is logged and reported as a script problem (`Load Level 'x' failed: ...`, in the PIE Problems panel or a headless run's `problems`).
2. **Commit**, at the start of a tick. `TickLoop::end_level` performs, in order: unpossession, `GameMode.on_game_end`, `GameEnded`, level scripts' `end_play` (while components are still live), removal of role entities, the level components' `end_play` (`Session::end_owned`), removal of objects (sublevels and GPU rows go with them), and the plugins' level state (`game_hooks::LevelEndRegistration`: physics drops its simulation and thread, and audio stops what the level's objects play while the game instance's sounds continue). It never calls `end_session`. Requests to the world made by the leaving scripts' `end_play` are dropped. Then the new pipeline is selected and the hosts follow it (`SceneRenderer::follow_level_pipeline`). The same pipeline is not rebuilt, and the old one keeps drawing until a new one is built.
3. **Hydrate**, which means building the level's objects, at `HYDRATION_BUDGET` (4 ms) per tick. While the level is only partly loaded, **no gameplay ticks**: no system, component, script or timer runs, and the game instance is paused too, but for its `on_loading_progress` (input is still flushed to the hub and rendering continues). Behind a [loading screen](/docs/engine-dev/scene-data/level-loading#the-loading-screen), gameplay then also waits for the level's meshes and textures. Then the level's roles and `world_settings` become the session's, so that gravity is set before any physics component begins, and the next tick runs. Physics starts a fresh simulation for the level, so it again waits for mesh collider geometry (`holds_for_geometry`).

Headless runs and tests load in a blocking way: the whole switch happens in the tick that finds the request, so a run behaves the same on any machine. A failure of hydration after the commit, which validation cannot foresee, is reported, and the game runs with whatever loaded.

### When no level is loaded

Before the first level, or when none loads, the renderer runs the fallback pipeline that a plugin offers (`pipelines::FallbackPipeline`; `pulsar.default_pipelines` offers `Deferred.rendergraph`, which includes the widget nodes), so the game instance's widgets draw. The packer cooks this pipeline when the project has a game instance or starts with no level. A loaded level that names no pipeline still shows the "No render pipeline assigned" screen.

### Saving and loading

The `save::` nodes and `TickLoop::save_game` and `load_game` are described on the [saved games page](/docs/engine-dev/gameplay/save-games).

### Game script nodes

These nodes are available to every Blueprint, in the palette category Game, and are implemented in `scripting/game_natives.rs`.

| Node | Native function | Pins |
|---|---|---|
| Load Level | `game::load_level` | `level` (a string; the pin editor is the `.level` picker, `pin_type.level = LevelPath`). A level the player left is as they left it, and loading the current one restarts it |
| Set Input Mode | `game::set_input_mode` | `mode` (`Game` or `UI`; a dropdown, `pin_type.mode = InputModeName`) |
| Set Cursor Free | `game::set_cursor_free` | `free` (a boolean) |
| Set Spectating | `game::set_spectating` | `spectating` (a boolean): the free camera takes over from the player's view and the character hears no input, until it is set off or a level loads. A headset view keeps following the player |
| Set Cursor Held | `game::set_cursor_held` | `held` (a boolean) |
| Set Frame Rate Cap | `game::set_frame_rate_cap` | `fps` (an integer; 0 removes the cap) |
| Set Time Scale | `game::set_time_scale` | `scale` (a number; 1 is normal speed). See [Change the speed of game time](/docs/engine-dev/gameplay/gameplay-framework#change-the-speed-of-game-time-from-a-script) |
| Get Time Scale | `game::time_scale` | Result: the factor that Set Time Scale set, 1 until then |
| Quit Game | `game::quit` | None |
| Get Game Instance | `game::instance` | Result: the game instance's entity (null without one) |
| Get Load Progress | `game::load_progress` | Result: how much of the level on its way is loaded, from 0 to 1. It is 1 while no level is on its way |
| Is Loading Level | `game::is_loading` | Result: whether a level is on its way, also while the one before it is still played |

All of these except Get Game Instance, Get Load Progress and Is Loading Level are queued like `world::spawn` and applied by the tick loop after the script phase. Blueprint pin editors honour any native function's `pin_type.<pin>` attribute, which names a reflected type that has a property editor. The rest of the gameplay nodes (roles, respawning, match and finding objects, score and interaction) are on the [gameplay framework page](/docs/engine-dev/gameplay/gameplay-framework).

#### Frame rate cap

The cap applies only to standalone windows, not the editor or Play-in-Editor. It comes from the project setting `graphics.frame_rate_cap` (Project Settings > Graphics > Frame Rate; 0, the default, means no cap, so vertical sync is the only limit) and can be replaced at run time by the node or by `GameControl::set_frame_rate_cap`. Each window's next redraw has a deadline from `host_pacing::StepPacer::frame_drawn`, and a late frame is not made up. A profiler recording with `uncap_frame_rate` lifts the cap. The cap is also the frame time that [dynamic resolution](/docs/engine-dev/rendering/upscaling#dynamic-resolution) aims for. The unfocused throttle used when several copies run (`PULSAR_INSTANCE_COUNT`) also applies to a window that never had focus.

#### Window options

A standalone game can change its window while it runs through `GameControl`: `set_window` (windowed, borderless or exclusive, the display and the size), `set_vsync`, `set_hdr` ([HDR output](/docs/engine-dev/rendering/hdr-output)) and `set_unfocused_frame_rate_cap`. `displays`, `window_display` and `has_focus` say what a menu needs to show. They apply over the project's settings until the game ends, and do nothing in Play-in-Editor. Blueprints reach the same calls through the graphics options nodes below.

#### Graphics options nodes

An options menu uses the nodes of the palette category Graphics (`scripting/graphics_natives.rs`). Unlike most host requests, they act on the shared `GameControl` at once, so a script reads back what it just set. Two things are queued instead. Set Frame Rate Cap is applied after the script phase. Save Graphics Options is queued too, so that it saves a cap set just before it.

| Node | Native function | Pins and notes |
|---|---|---|
| Set Window, Get Window Mode, Get Window Resolution | `graphics::set_window`, `window_mode`, `window_resolution` | `mode` is `Windowed`, `Borderless` or `Exclusive`. `resolution` is text such as `1920x1080`, empty for the display's size. `display` is a name from Get Displays, empty for the current one |
| Get Displays, Get Window Display, Get Resolutions | `graphics::displays`, `display`, `resolutions` | The choices of a menu. All are empty before the window exists, so read them when the menu opens |
| Has Window Focus | `graphics::has_focus` | A boolean |
| Set VSync, Get VSync | `graphics::set_vsync`, `vsync` | A boolean |
| Set HDR, Get HDR, Is HDR Available | `graphics::set_hdr`, `hdr`, `hdr_available` | A boolean. HDR is available while the window is on a display that has it on, in the system's settings too |
| Set Unfocused Frame Rate Cap, Get Unfocused Frame Rate Cap, Get Frame Rate Cap | `graphics::set_unfocused_frame_rate_cap`, `unfocused_frame_rate_cap`, `frame_rate_cap` | Frames a second, 0 for no cap |
| Get Graphics Settings, Get Setting Choices | `graphics::settings`, `choices` | The names of the settings, and the values of a choice setting |
| Set and Get Graphics Toggle, Number and Choice | `graphics::set_toggle`, `set_number`, `set_choice`, `get_toggle`, `get_number`, `get_choice` | `setting` is a `group.key` name such as `rendering.tsr_quality`, picked from a list in the editor |
| Save Graphics Options, Reset Graphics Options | `graphics::save`, `reset` | None |

The settings are those of the project's rendering groups (`pulsar_settings::project::rendering::groups`), so the groups that enabled plugins add are included, and the two bloom settings of `graphics`. Colours are left out. A number outside its range is taken to the nearest end, and a value that a setting does not take is refused with a warning. A setting of the renderer's graph rebuilds the graph off the frame, while the old one draws.

Save Graphics Options writes the window, vsync, HDR, frame rate caps and chosen settings to `player_graphics.json` (`player_graphics.rs`). A packaged game keeps the file in the player's data folder, beside the folder of the saves. A game run from its project keeps it in `.pulsar/`, which Git ignores. A standalone game reads the file before the game instance starts, so `on_init` already sees the choices. The settings are applied again in the order they were chosen, because one setting can change what another follows.

Reset Graphics Options puts the settings back to the project's and deletes the file. The window, vsync, HDR and frame rate caps return to the project's values at the next start.

In Play-in-Editor, and on a dedicated server, the settings are the project's own. A choice is therefore remembered for the run, so that a menu shows it, but it is neither applied nor saved.

#### Input mode

The input mode (`game_control::InputMode`) is kept across levels. In **UI** mode in a windowed game, the cursor is released and a click does not capture it; the free camera and the late look (described below) stand down; and the input runtime reads no device (`GameplayInputSuppressed`: held actions complete, and a key held across a menu counts again only when pressed again). Raw key and mouse events still reach scripts (so a pause menu can use Escape), and widgets receive the pointer. In **Game** mode, while a widget's text input has the focus, the widgets publish `GameplayKeyboardTaken` to the session. The input runtime then reads every keyboard key as released. The mouse, controllers and wheels work as before. Widgets also take the keyboard and the gamepad to move the focus between their buttons, sliders, check boxes, text inputs and combo boxes, and to change them (`widget_component::interaction`). The mouse wheel, Page Up, Page Down and the right stick scroll their scroll boxes. In Play-in-Editor, the Game tab keeps Tab and Escape for the editor, so a widget receives neither. What the player types reaches a text input as the event `TextTyped`: the characters that the keyboard layout makes of the keys, once more for each repeat of a held key. The window publishes it after the `KeyDown` of the same key, and Play-in-Editor forwards it to the game as the input kind `TEXT`. The input runtime publishes every controller change as `ControllerChanged` in every mode for this. Switching back to `Game` captures the cursor at once if the window has focus. A session starts in `Game`, and the cursor is captured on the first click. The Esc key frees the cursor in every mode. Headless runs ignore the cursor, but input suppression still applies. In Play-in-Editor, the Game tab never grabs the operating system's cursor, and UI mode suppresses gameplay input and the free camera in the same way.

#### Leaving the game with a key held

A window without the focus is not told when a key or a mouse button comes up. When a standalone window loses the focus, it therefore publishes the release of everything that is held (`windowed_app/held_input.rs`). An on-screen button that is held then is released without a click. The Game tab in the editor does the same when another window comes in front, and it hears a mouse button that comes up outside the tab.

#### The player's keys

The input plugin keeps the keys that a player chose over those of the mappings (`input_plugin::runtime::bindings`). A **slot** is one key of an action, named by its device and direction (`Keyboard.Up`, `Gamepad`). The name is made from the mapping's own entry, so it stays the same whatever key the player puts there. A choice belongs to the action's id and holds in every mapping that binds the action. The entry keeps its modifiers, triggers and chords, and only its key changes.

The choices are saved in `player_keys.json` in the player's folder, beside the folder of the saves: the player's data folder for a packaged game, and `.pulsar/` for a game run from its project, Play-in-Editor included. The host tells component systems where that folder is through the session resource `PlayerFolder`. A server that keeps its world publishes none, so nothing is saved there. The file is read and written off the tick, and each change is saved at once. A choice made before the file has been read wins over the one in the file.

Scripts use the `input::` functions (`input::binding_slots`, `bound_key`, `key_label`, `pressed_key`, `bind_key`, `reset_binding` and `reset_all_bindings`). `pressed_key` reads the devices beside the game's own key state, because that state reads nothing in `UI` mode. When no active mapping binds the action, as in a main menu, the slots are those of the project's mappings. The event `input::RebindAction` binds the slot on the key's device. It is refused with a warning for an action whose keys there give different directions, because it names no slot.

A rebind binds the key even where another action uses it, and reports the conflict. `rebind_action` and `Driver::bind` return the names of the other actions on that key, and `input::bind_key` and `input::RebindAction` log a warning. The rule is the one the mapping editor warns by (`model::validate`): two actions of one mapping on one key conflict unless an entry is off or has its own trigger or chord. To ask at any time, use `input::key_users` (the actions on a key) and `input::binding_conflicts` (the actions that conflict with an action). `key_users` answers from the active mappings, or from those of the project when none is active. In Rust, `key_users` in `input_plugin::runtime` does the same.

#### Pointing with the mouse

A standalone window captures the cursor on a left click in `Game` mode, and on Windows a hidden, captured cursor sits in the middle of the window. A game whose player points at things turns **Set Cursor Free** on (`GameControl::set_cursor_free`): gameplay input stays on, a click leaves the cursor alone, and `MouseMoved` carries its position. For the length of a camera drag, **Set Cursor Held** (`GameControl::set_cursor_held`) hides the cursor and holds it where it is (`CursorGrabMode::Locked`, or `Confined` and put back afterwards where a platform has no lock), while `MouseMoved` goes on with `dx` and `dy`. The window drops a hold when its focus changes, on Escape, on a switch to `UI` and when a level loads. The cursor then reappears where the drag began, unless the window has lost focus, in which case it is left where it is so that it does not move under another application. Play-in-Editor never grabs the cursor, so neither node changes anything there.

While the cursor is captured or held on Windows, a mouse that reports absolute positions (remote desktop, some virtual machines and pen tablets) moves the view by the difference between its reports (`pointer.rs`).

#### Flying in Play-in-Editor

A level with no player is shown through the free camera (`game_control::GameControl::is_ejected`, `embed.rs`), which takes the panel's keys (WASD, Space and Shift, and dragging with a mouse button to look). When there is a player, the F8 key (`freecam::EJECT_KEY`) ejects from the character's view to the free camera. The character stays where it is and receives no input (`GameplayInputSuppressed`). Pressing F8 again puts the character down where the camera is (`GameControl::land`, applied to its `Transform` by the next tick), which lets you visit distant places of one level (another planet, for example) in one run. The camera flies faster the higher it is above the ground, and loading a level ends the flight. Packaged games do not have this key.

What depends on the place of the player follows the free camera while it shows the game. Sounds are heard from there, and the sky makes its storms, lightning and thunder round it. Component systems read that place as `ViewPose` from the session's resources. The host publishes the free camera through `TickLoop::free_view`, in Play in Editor and in a game's own window. A host of your own that draws through a free camera has to do the same in every frame. Otherwise a level without a camera has rain, but no storm clouds, no lightning and no thunder.

#### Quitting

Quit Game closes the window and ends the session in a windowed game, stops a headless run (`HeadlessReport::quit`), and stops Play in Play-in-Editor (PIE ABI v6 `control::QUIT_REQUESTED`).

### Levels in Play-in-Editor

Play-in-Editor plays the level that the editor has open, not the default level. The game instance starts first, and a Load Level in its `on_init` replaces the open level as it would the default one. An open level that [streams](/docs/engine-dev/scene-data/level-streaming) is loaded from the Play snapshot instead of being played in the editor's world. Loading the open level reads the Play snapshot (`target/pie/play.level`, including unsaved edits; the ABI passes the open level's name). Stop restores the editor's world from its snapshot taken before Play, whatever levels were loaded. Saving is refused while Play runs, because the world belongs to the game. The fast path reuses a built game library only if this editor build made it (recorded in `<library>.engine-stamp`, which holds the PIE ABI and the editor executable) and no source file is newer.

The test `plugins/installed/tests/integration/game_instance.rs` covers these behaviors with packaged and headless runs: event order, a level not existing before a widget click, two switches and a reload, state surviving, nothing left behind, gravity per level, a failed load, Quit, `on_init`'s Load Level over the default, hydration across ticks with gameplay held, and Play-in-Editor switches with Stop restoring the world.

### Not built

- The game instance does not tick while a level hydrates or waits for its assets. Its widgets change only in `on_loading_progress`, and nobody can click them.
- There is no seamless or additive travel. Sublevels are provided by `SubLevelDisplayComponent`, but a second level cannot be streamed in beside the current one.
- The input mode's `Game` state has no option to capture the cursor without a click at the start.

## The default player character

The plugin `plugins/vendor/gameplay` ships `PlayerCharacter.class`, mounted read-only at `plugins/Gameplay/classes/`. It is a Blueprint that implements the Player Character trait, on an object with a `CharacterComponent`, a `CharacterControllerComponent` (the capsule, with reflected properties `radius`, `height`, `skin_width`, `step_height`, `slope_limit_degrees`, `snap_to_ground` and `gravity_scale`), a `PlayerInputComponent` (using the mapping `IMC_Default`), a `CameraComponent` and an `InteractorComponent`. Its graph is generated by `plugins/installed/tests/plugin_contracts/regenerate_player_character_graph.rs` (with `REGENERATE_PLAYER_CHARACTER=1`).

### Movement, crouching and using things

The input actions `IA_Move`, `IA_Jump` and `IA_Sprint` drive `CharacterComponent` through `set_move`, `request_jump` and `sprint` (which walks at `sprint_speed`). Its system `pulsar.character.move` turns these into the controller's desired velocity and vertical speed. The character reaches its speed, and stops, at `acceleration`, which is 20 m/s² unless set (a walk of 4 m/s is reached in a fifth of a second). It also tells an animation that asks where it is going (see Pose Search on the [animation page](/docs/engine-dev/gameplay/animation)).

`IA_Crouch` (held, on the C key or the right face button) sets `CharacterComponent.crouch`, and the component handles the rest. The controller's `height` becomes `crouch_height`, the walk speed becomes `crouch_speed` (whether or not sprinting), the camera's `eye_offset` moves down with the top of the capsule, and a jump is ignored. The controller changes size with its feet and its object's origin staying in place, and grows back only where it fits (`capsule_height` is what it currently has), so a character that lets go of crouch under a ceiling stays crouched until it is out. The example humanoid's locomotion graph has crouch, swim and falling states for it (see the [animation page](/docs/engine-dev/gameplay/animation)).

### On-screen touch controls

A phone or tablet has no keys, so the shipped character draws its own. Its `WidgetComponent` shows `ui/TouchControls.widget`: a move stick at the bottom left, with **Jump**, **Crouch** and **Sprint** buttons at the bottom right. A drag anywhere else turns the view. The component has `touch_only` on, so the controls appear on Android and iOS only. To try them with a mouse on a desktop, clear `touch_only` in a copy of the class.

A widget node is a control when its **Touch key** (`touch_key`) names an input key. A button holds the key down while a finger is on it. Any other node is a stick. The stick reads how far the finger is from its centre, and reaches 1 at the edge of its shorter side. Each finger holds its own control, so the stick and the buttons work at once. The UI plugin publishes the values as the `VirtualKey` event, and the input plugin reads it as the keys `Touch.LeftStick`, `Touch.RightStick`, `Touch.ButtonA`, `Touch.ButtonB`, `Touch.ButtonX`, `Touch.ButtonY`, `Touch.ButtonL`, `Touch.ButtonR` and `Touch.Menu`. `IMC_Default` binds the left stick to `IA_Move`, the right stick to `IA_Look`, and A, B and X to Jump, Crouch and Sprint.

The game also hears every finger as the events `TouchDown`, `TouchMoved` and `TouchUp`, each with a `finger` number. Mouse events come from the first finger only. Gestures such as pinch and swipe are not built. These controls have not been tried on a device.

`IA_Interact` (pressed, on the E key or the left face button) calls `InteractorComponent.interact`, which uses the object in front of the character (see Interaction on the [gameplay framework page](/docs/engine-dev/gameplay/gameplay-framework)).

### Looking and the control rotation

`IA_Look` feeds only the character's **control rotation**, the direction the player is aiming, through `CharacterComponent.add_look(x, y)`. The shipped Blueprint passes the two axes of the look value. `add_look` turns the yaw by `look_degrees_per_unit` and clamps the pitch between `view_pitch_min` and `view_pitch_max`, so the Blueprint needs no axis math. The separate reflected methods `add_control_yaw` and `add_control_pitch` are also available to scripts.

The control rotation (`control_yaw`, `control_pitch`, `control_roll`, with the pitch limits) is what the camera and the body read. It is stored on `CharacterComponent`, in the character plugin, and not on a separate controller object, because the Player Controller role is a Blueprint entity at the origin, and a rotation owned by it would need a link from pawn to controller that the role system does not yet have.

Movement is relative to the control yaw. `set_move(x, y)` (right and forward) moves along the right and forward directions derived only from the control yaw (`movement_direction`: yaw 0 looks along -Z, +X is right, and a positive yaw turns left), so looking up or down never tilts the walk. `add_movement_input(x, y, z, scale)` adds a world direction for one frame.

### Rotation options

These reflected options appear in the Properties panel and on the Blueprint node. `use_controller_rotation_yaw`, `_pitch` and `_roll` make the body take the control rotation on that axis. `orient_rotation_to_movement` with `rotation_rate` (degrees per second) turns the body the short way to face its walking direction while the camera keeps the control rotation. The demo defaults are third-person style, with orientation to movement on and controller yaw off. For first-person or strafing play, turn `use_controller_rotation_yaw` on and `orient_rotation_to_movement` off. The character writes a rotation only when it changes, because a transform write makes the physics step take the body's position from it.

### The camera

`CameraComponent.use_pawn_control_rotation` is on in the shipped character's prefab. The view's yaw then comes from `control_yaw_deg`, which the character writes each frame, and the pitch from `pitch_deg`, which is the control pitch; the owner's own rotation is ignored. With the option off, the view uses the owner's rotation and the camera's own pitch. There is no separate spring arm component: the camera's `arm_length` is the boom. It inherits nothing from the body, so there are no options to inherit pitch, yaw or roll.

The camera rig is `helio_component::CameraComponent`, with `eye_offset` (in owner space; the character's is 0.7 m above the capsule center), `arm_length` (0 gives first person, and more gives third person behind the eye), and `pitch_deg` with its limits, all reflected properties. The host builds each frame's camera from the owner's pose and this rig (`pulsar_game::camera_selection::render_camera`).

### The view target

The **view target** is the object that the local player looks through. The best enabled `CameraComponent` on it, or on an object beneath it, is the game's camera. Possession sets it to the possessed character. When the possession ends, the engine clears the target only if it is still that character, so a camera that gameplay chose, such as one that watches the character die, stays.

A change of target is a cut or a **blend**, in which the view moves from the camera shown to the next one over some seconds. `pulsar_game::view_target` holds both the target and the blends. The table lists how each caller changes them.

| Caller | Cut | Blend |
|---|---|---|
| A Rust class | `cx.set_view_target(target, ViewBlend::CUT)` | `cx.set_view_target(target, ViewBlend::over(1.5))` |
| A Blueprint or script | `world::set_view_target` | `world::blend_view_target` |
| A host | `ScriptDriver::set_view_target` with `ViewBlend::CUT` | The same with `ViewBlend::over` |

A blend follows these rules:

- Both cameras are live. The position, direction and field of view are mixed from where each camera is in that frame. The field of view that a lens sets is mixed too.
- A blend that starts during another one starts from the view as it is then. The older blend goes on underneath, so the picture does not jump. At most four run at once. One more makes the oldest stand still, and the next one leaves from the picture it showed.
- A camera that is destroyed while the view leaves it stays where a tick saw it last.
- A blend to the target that the view already has changes nothing, so a script may ask for it in every tick.
- Blends advance by game time at the start of the component phase (`ViewTargets::advance`). They stop while the game is paused.
- A perspective and an orthographic camera cannot be mixed. The view then cuts halfway.
- The host's free camera is not a camera of the level, so the view cuts when it is on either side.

The renderer drops what it keeps from frame to frame when the view changes to another camera. It does not do so during a blend, because the picture moves continuously: `engine_backend::scene::Shots` counts the cuts, and the renderer is given that count instead of the camera. A sequence that blends to or from the player's view with `ViewOverride` follows the same rule.

### Helper nodes

A graph often needs a direction, such as where to fire or which way to push. `CharacterComponent` has the nodes `get_control_rotation`, `get_view_vector` (where the player aims, pitch included), `get_forward_vector` and `get_right_vector` (the walking directions, from the yaw only). A Transform has `forward_vector`, `right_vector` and `up_vector` for the object itself. `CharacterControllerComponent` has `launch` and `teleport`. `launch` throws the character at a velocity in metres per second, and `teleport` puts it at a place. A character that a multiplayer peer pilots is not launched, and a grounded character needs an upward speed to leave the ground.
A camera that jumps without changing is not seen as another camera: its object is teleported, or gameplay pushes a camera of its own to another place. The code that moves it says so with `cx.cut_camera()` in a Rust class, or `game::camera_cut` (**Camera Cut**) in a Blueprint or script. Both count on the world (`pulsar_scene_model::camera_cuts`). Choosing the frame's camera copies the count into `RenderCamera::cuts`, so it reaches the renderer with the position it belongs to, and `Shots` starts a new shot when it changes. The call is made on the machine whose view jumped, so a server's call does not cut a client's view. A level that begins cuts by itself, because it shows another place even where gameplay keeps the same camera. The engine does not guess a cut from the distance moved.

## Collision with a level's geometry

A `ColliderComponent` with the shape `TriangleMesh` (or `ConvexHull`) and an empty `mesh` field is built from the geometry that its object shows **and that of every object under it** (`physics_plugin/src/components/collider_geometry.rs`). One collider on a level folder therefore makes everything in it solid. It reads the engine's content geometry (`engine_backend::scene::content`, which meshes register with), places each object's triangles through the hierarchy (`world_matrix_of`), and goes through the triangles and builds the shape on the physics thread. For the Bistro level, that is 2.8 million triangles in 0.8 s.

- The simulation does not start while such a collider's level is still loading assets (`holds_for_geometry`, capped at 30 s), because the packaged game streams meshes in after play begins.
- A collider that appears during play, spawned or [streamed in](/docs/engine-dev/scene-data/level-streaming#ground-under-bodies), is made once everything under its object is loaded. Bodies wait for a streamed one. They do not wait for a spawned one, so a body that lands there first falls through.
- Geometry that appears after that does not rebuild the collider until the collider itself changes.
- An object under another one that has such a collider of its own belongs to its own collider only.
- Every triangle collides, including foliage.

A collider that names a `.mesh` file in `mesh` is made from that file instead, placed by `center` and `rotation` and as large as the object's scale makes it (`physics_plugin/src/components/collider_asset.rs`).

- Physics names no kind: the plugin that owns a file format registers an `AssetGeometryRegistration` (`engine_backend::scene::asset_geometry`) for its extension, and the meshes plugin does so for `.mesh`. The navmesh reads the same registration, so such a collider is also ground for NPCs.
- Every collider of one file, kind and scale holds the same Rapier shape. The shape is keyed by the file's content id, so a re-imported file gives a new shape to the next collider that is made.
- The first use of a file reads it and builds its shape on the physics thread, which holds up that step. Nothing is cooked at import yet.

### A simple shape and the scale of its object

A box, sphere, capsule, cylinder or cone has sizes in metres, and the scale of its object does not count. Levels are built that way: the built-in cube is 200 m at scale 1, so the 1 m cube has a scale of 0.005 and a box of 0.5 m half extents. With `scale_with_object` on, the sizes and `center` are in the object's own units and take its scale. The setting is off by default and in files that do not have it, so a level saved before it plays as it did.

Rapier has no ellipsoid and no slanted box, so each shape stays the kind it is. `physics_api::collider::Placed::scaled` decides how, and it is the only place on the CPU that does. The simulation, the lines in the viewport and the navmesh all read its result.

- An edge of a box grows by what the object grows in the direction of that edge. This is exact for a box that is turned by right angles or not at all.
- A sphere takes the largest of the three scales.
- The axis of a capsule, cylinder or cone goes where the scale takes it. The length takes the scale along the axis, and the radius takes the largest scale across it. A capsule is measured from tip to tip and is never shorter than it is wide.
- A negative scale mirrors the shape, which turns a cone over.

The scale is that of the object in the world, so the scales of its parents count too.

A parent with a scale of 0 on any axis leaves no way back from the world to the objects under it. The 3D physics plugin therefore ignores an object under such a parent. It also ignores an object whose `Transform`, or that of a parent, has a value that is not finite, and a collider whose sizes are not finite. The log names the object, and physics takes it once you correct the value.

A new scale makes the Rapier collider again, so scaling an object every frame costs more than moving it. For the graphics card, a [collision source row](/docs/engine-dev/scene-data/collision-sources) says that it follows the scale, and the placement applies it.

### Colliders under other objects

A collider is where its object is in the world, under any number of parents, and it goes along when one of them moves. The simulation decides what takes it along (`carriers::holder` in the physics plugin). It is the nearest of these:

- **A body** on the collider's own object or on an object above it. The collider becomes a part of that body. It adds to the mass, unless the body sets one, and it never collides with the other colliders of the body. A character controller counts as a body.
- **An object without a body that something moves**, such as a folder that a script slides or a planet. The simulation gives that object a kinematic body of its own (`carriers.rs`) and hangs the colliders under it on that body. What stands on them is taken along.
- **A physics grid**. The collider belongs to the grid's interior. See [physics grids](/docs/engine-dev/scene-data/physics-grids).

A collider under objects that never move stays fixed scenery.

The game thread keeps a list of the colliders under each object (`hierarchy.rs`). An object that moves is one message to the simulation, however many colliders are under it. The colliders are read again only when an object gets another parent or another scale. The simulation thread still updates every collider under a parent that moves, so its work grows with their number.

### Rigid bodies under other objects

A rigid body starts where its object is in the world, under any number of parents. Its colliders take the scale of the parents as described above. When something above the body moves, the body type decides what happens.

| Body type | When something above it moves |
|---|---|
| Dynamic | Stays where physics has it, awake or asleep |
| Kinematic | Goes along, and takes along what stands on it |
| Static | Goes along in the same way as a kinematic body |

A dynamic body belongs to the simulation, so its parent cannot drag it. Its `Transform` is still relative to the parent. The plugin therefore writes the `Transform` again whenever the body or something above it moves (`apart.rs` in the physics plugin). A script that writes the `Transform` of the body puts the body at that place, relative to the parent.

A kinematic or static body follows its parent whether a script or the simulation moves that parent. For example, a kinematic turret stays on a tank that is a dynamic body. The two do not collide with each other (`borne.rs`), because the turret would push the tank away and then follow it. The same holds for a body under a character. A dynamic body does collide with the bodies above it.

Giving a body another parent puts the body where its `Transform` says under that parent. To keep its place in the world, use `reparent_keeping_world`.

A physics grid has rules of its own for the bodies under its object. See [physics grids](/docs/engine-dev/scene-data/physics-grids).

Bodies under parents at rest cost nothing extra. Under a parent that moves, each kinematic or static body is one message to the simulation in every frame, and each dynamic body is one write to its `Transform`. In an unoptimised build, 5,000 bodies under one moving parent took 28 to 35 ms of the game thread in each frame, and about 2.5 ms while the parent was at rest. For scenery that moves in large numbers, use colliders without rigid bodies.

### Characters under other objects

A character controller starts where its object is in the world. From then on it behaves like a dynamic body. When something above it moves, the character stays where it stands and keeps the way it faces. Its `Transform` is written again relative to the parent (`apart.rs`). A script that writes the position of the `Transform` puts the character at that place, relative to the parent.

What the character stands on still takes it along, whether or not that object is its parent. A child of a ship with a physics grid is therefore aboard like any other character in the grid.

Three things stay as they are in the world, whatever the parent does:

- `desired_velocity` and the control rotation are directions in the world. `CharacterComponent` turns the body in the world as well, so a character under a turned folder faces where it walks.
- The capsule keeps its `height` and `radius` in metres. No scale changes it, neither that of its own object nor that of a parent.
- A character that another machine moves (`Mirrored`) is put where the scene shows it, so it does go along with its parent.

### Force fields under other objects

A force field is centred where its object is in the world, and it goes along with its object and with everything above that. Its axes turn with the object too. A `Directional` field pushes along `direction` in the axes of the object, and a `Vortex` field turns around the object's Y axis. The `radius` is in metres and ignores every scale.

On a body, or under one, the field is where the simulation has that body (`stands` in `force_field.rs`). The scene is a frame behind, which at 60 m/s is a metre. On or under a character the field uses the scene, because the capsule does not turn with the object.

## Input latency

Input latency is the time between a player doing something and the screen showing the result. This section describes how it is measured, what was done to reduce it and what remains.

### The latency probe

A probe is always running (`pulsar_game::latency`). It logs at most four debug lines per second with the target `pulsar_game::latency`, which you can see with `RUST_LOG=pulsar_game::latency=debug`. One sample follows the oldest input not yet shown through ten time stamps and nine stages: the operating system event (stamped on the raw input thread the moment the system delivers it); `wait_for_tick` (until the next tick starts); `input_and_systems` (the schedule and component phase, where input is drained, the character moves and physics is handed off); `scripts`; `scene_write` (the change window closes); `wait_for_frame` (until the frame reads the world); `sample` (the scene step and camera); `extract_upload` (scene flush and camera); `render_submit` (recording and submitting the graph); and `present`.

While the profiler records, every sample is also published as scopes on the `Input latency` track (root `Latency::input_to_present`, one child per stage), so it appears in the same recording as everything else. The MCP tool **`profile_latency`** returns each stage's mean, p50, p95, p99, worst and share (see the [MCP page](/docs/engine-dev/building/mcp), "Profiling"), and `latency::summary()` gives the mean and worst of the last 240 samples.

The stamp after `present` is the earliest the display could show the frame, since the present queue (`max_frame_latency`, 1) and the scan-out come after it, and the monitor itself is not measured. The time from the operating system to the event handler used to be invisible, because the first stamp was taken when the handler ran, and the winit loop answers events between frames, so an event arriving during a 7 ms frame waited for it. It is now inside `wait_for_tick` and also measured on its own as `Latency::os_to_handler` (the time raw input waited for the event loop: a mean of 3 to 9 ms in captures, 9 ms when the frame took 15 ms). A total from before this change is therefore not comparable with a new one, which includes a wait that the old one missed.

### Measurements

These were measured in the packaged release game (RTX 4090, 144 Hz display, the Bistro level, with the mouse turning and the same capture each time).

| Change | Mean | p95 | `wait_for_tick` | `wait_for_frame` | `render_submit` |
|---|---|---|---|---|---|
| Before (60 Hz tick, blocking GPU timestamp readback) | 29.6 ms | 38.9 ms | 9.9 ms | 5.8 ms | 12.7 ms |
| Readback no longer blocks | 19.8 ms | 29.8 ms | 7.7 ms | 4.6 ms | 6.6 ms |
| Tick follows the display (`simulation.tick_rate_hz`) | 14.5 ms | 16.8 ms | 3.3 ms | 3.5 ms | 6.0 ms |

The first cause was that the render graph read GPU timestamps with `device.poll(wait_indefinitely)` every frame whenever it owned its device (in the packaged game), so the CPU waited for the whole GPU frame before starting the next. The second was that a fixed 60 Hz tick made every input wait for the next tick, up to 16.7 ms on a 144 Hz display. Earlier work removed delay from the shipped `IA_Look` action, which had had a `smooth` modifier (a 55 ms time constant), an exponent curve of 1.6 and an actuation threshold that dropped slow movement. It now has no modifiers (`gameplay_defaults::the_look_action_adds_no_delay_and_drops_no_slow_movement`).

Of the remaining 14.5 ms, in order: `render_submit` takes 6 ms (3.3 ms of which is the command buffer finish of the Shadow pass); `wait_for_frame` takes 3.5 ms and `wait_for_tick` 3.3 ms, because the two loops run at different phases (a late-latched look would remove both for the camera); and the display takes the rest.

### Input is sampled at the operating system

The files `pointer.rs` and `frame_pacer.rs` contain the pieces that keep input fresh.

**A raw input thread** (`pulsar-raw-input`, on Windows; `pulsar_game::pointer`) owns the process's raw mouse and keyboard registration, using a message-only window with `RIDEV_INPUTSINK`. It declares `user32` functions directly, so no `windows` crate feature set, and with it no feature hash, changes. It adds mouse motion to a lock-free accumulator and stamps arrival on the latency probe's clock. Because a process has one raw registration per device, winit no longer sends `DeviceEvent::MouseMotion` while the thread runs, so the free camera takes the same motion from the sampler (`take_view_motion`, drained in `about_to_wait`), where the event loop's wait is measured too.

**The sample point** is where the tick drains the accumulator, when it reads input (`TickLoop::sample_pointer`, before the after-input flush), and publishes one `MouseMoved` with the sum. The data is as fresh as the tick, with one publish per tick however fast the mouse reports. Non-Windows builds feed the same accumulator from the event loop's device events.

**The frame reads the world after the previous frame's present, and records before it acquires.** An earlier version acquired the surface first (the wait for the display) and then read the world, so the frame was recorded while the GPU was idle, and the frame period was the CPU time plus the GPU time. `GameWindow::render` now steps the scene and takes the camera (`Game::step_scene` and `Game::camera_for_frame`) at the start of the frame, records and submits into its own texture, and only then acquires (the display wait) and copies into the image. Input-to-present with vertical sync off improved from a mean of 13.2 ms to 9.8 ms. With vertical sync on and a windowed game, the mean went from 10.4 ms to 12.0 ms (p95 from 17.4 to 14.6 ms): the camera is now as old as the display wait, which is the price of the CPU running ahead.

**The tick is placed just before that read.** Tick `k` is due at `start + k * step` and may run any time within one step of it. `FramePacer::next_start` picks the moment that ends the tick just before the predicted frame read (the last read plus the smoothed frame period, minus the high-water cost of a tick, the error of the prediction and 0.2 ms). The due times never drift, so the simulation runs at its rate on average. Previously each tick slept `step - elapsed`, and the game ran slower than real time by the tick's overhead. A loop that falls four steps behind starts over. When frames stop (hidden or occluded) or there is none yet, the tick keeps its own timer.

**Age of the world when the frame reads it** (from the end of the last tick to `Game::camera_for_frame`, same machine, 8 ms frames) fell from a mean of 3.3 ms to 1.8 ms (p50 from 3.3 to 1.3 ms). With 15 ms frames under GPU contention, it fell from 3.3 to 2.7 ms. The p95 stays near 6 ms, which is a mispredicted frame. In the same capture, input-to-present was 16.3 ms mean before (its first stamp at the handler) and 14.4 ms after (its first stamp at the operating system), with `wait_for_frame` down from 4.9 to 2.5 ms.

### The late-latched look

To make turning the view feel immediate, the view shows what the last tick wrote plus the mouse motion that no tick has consumed yet, applied just when the frame reads the camera, right before its uniforms (`late_look.rs`, `pointer.rs` and `camera_selection::turned_rig`). The frame never writes to the world. It asks the plugins how much the pending motion turns the view and turns the camera rig. The next tick drains the same motion and applies it through its own look path, so it is counted once.

The contract is defined in `engine_backend::scene::game_hooks`. `ControlRotationRegistration` (from the character plugin) says which action turns the control rotation, gives `ViewTurn` (degrees of yaw and pitch for an action value) and the pitch limits. `LookSourceRegistration` (from the input plugin) gives the value that an action takes for pointer motion alone. The kernel names neither plugin. The handler calls `CharacterComponent::add_look(x, y)`, as the shipped `IA_Look` Blueprint does, and the character owns `look_degrees_per_unit` and the limits, so the tick and the frame use one rule (`ViewTurn::pitched`).

A character receives a late look only after a graph has driven it with `add_look` (`look_driven`), so a project whose own class maps the look another way keeps the tick's view. The input plugin provides a value ahead of time only when the mapping is linear (scale, negate and swizzle on the entry and action), no trigger or chord shapes it and no other device (such as a stick) moves the action; otherwise the frame shows the tick's view. The rig is turned only when the camera follows the control rotation (`use_pawn_control_rotation`), and the body (`use_controller_rotation_yaw`, `orient_rotation_to_movement`) is still updated only by the tick.

**Each motion is applied exactly once.** `PointerSampler` keeps monotonic totals. The tick takes the difference at its sample point and marks its start and its end (`begin_tick` and `end_tick`). What no finished tick has applied is `total - applied`. The frame reads it in its turn with the scene (`frame_turn::FrameTurn`), which begins between two ticks: the frame waits at most 2 ms for a running tick, and a tick starts only in a turn of its own. When the tick does not end in time, the frame shows the tick's view. A motion is never counted by both the frame and the world, and never by neither.

The tests check that the pending turn equals what the tick writes, in the same units (`character`: wrapping, each pitch limit, inverted pitch and a motion split across a tick; `camera_selection`: a turned pawn camera, including one with an arm, equals the camera the tick writes); that `InputSystem::pointer_value` equals the value that evaluation reports and is `None` for smoothing, a dead zone or a pushed stick; and the sampler and tick protocol (`late_look::tests`).

The setting is `simulation.late_look` in `Pulsar/project.json` (on by default). A packaged game reads `Pulsar/project.json` (`pulsar_content::ProjectSettings`), where `window.present_mode` and `window.hdr_output` also live, and the project's settings files (`.pulsar/project/*.toml`, loaded by `prepare_engine`); editor settings never ship (see [settings](/docs/engine-dev/foundations/settings), "In a built game").

In a packaged game on a 165 Hz display, running the same scenario each time, the mouse look reaches `present` in a mean of 6.1 ms (p95 9.0) from the operating system, compared with 10.6 ms (p95 16.8) for the tick path of the same build and 13.7 ms (p95 18.7) for the previous build. `Latency::look_to_present` is its own root on the `Input latency` track. Of the remaining 6.1 ms, about 2 ms is spent until the frame reads the camera (the frame cadence), 3.8 ms in `render_submit` and 0.4 ms in extract and present; the display scan-out is not measured. Keys and mouse buttons still go through the event loop (`os_to_handler` mean 3.7 ms) and the tick (`wait_for_tick` 3.5 ms).

Two further improvements are not done. Interpolating the character's pose between ticks would help smoothness (the tick follows the display, so a frame sees a new pose every frame, but physics steps at 60 Hz and its pose changes every 2.75 frames at 165 Hz; interpolating it renders it a step behind, which trades latency for smoothness and belongs to the physics plugin). Patching the camera again after the frame is recorded, to cover the 4 ms between the frame's read and its submit, would be a Helio camera late update.

## Known problems

These problems have been found and not fixed.

- **A large static floor may still let the capsule fall through** (`installed tests character`). A box collider with half extents 500 × 0.5 × 500 under a capsule falling from 1.5 m let it pass the floor and end at y = -0.3. Half extents of 150 left it resting 0.4 m low. The character controller used the sweep of the physics library, which loses precision against large faces. It now uses `sweep::Sweeps`, as queries and wheels do. The test for floors of many sizes (`a_character_stands_on_a_floor_of_any_size` in the physics plugin) has not been run, so the fix is not confirmed.
- **The voxel project's default level uses one flat box** for its floor rather than the geometry it shows (see "Collision with a level's geometry").
- **Each plugin library has its own `engine_fs` mount state** (`engine_fs/src/virtual_fs/mounts/projects.rs:36` and `tree.rs`), so code in a plugin library that reads under `plugins/<Name>/` must mount the project first. Three call sites do so now. The structural fix would be an attach hook (`_plugin_attach_engine_fs`), like the engine-state and settings hooks, so that the mounts are the host's.
- **The input plugin reports "the input mapping is not in this project"** while a Blueprint compile discovers asset events for `plugins/Gameplay/input/mappings/IMC_Default.inputmap` (`blueprint_editor_plugin::features::events::asset_events`), with a warning on every pack. The compile still succeeds and the events resolve at run time. This has not been traced.
- **The game's file watcher floods the game log** with "Applying file changes" for the asset cache folder (thousands of lines per second at startup, `editor_task_queue::shared`), pushing real lines out of the 20000-line live log buffer. For now, filter with `exclude_text`.
- **Compiling a class takes 10 seconds or more per Blueprint** in the pack step (the project's world generation class), which blocks the first minute of the build.
- **Only one local player has a view target** (`pulsar_game::view_target`, `camera_selection`). The state is keyed by player, but the hosts read only `LOCAL_PLAYER`, so there is no split screen. There is also no node that gives the camera shown now.
- **A view that blends takes its camera post-process and the elements and flare of its lens from the nearer camera**, so those change at once halfway through the blend (see "The view target"). The rest of the lens moves smoothly.
- **There is no MCP tool to focus an object** in the viewport, although camera and screenshot tools exist (see the [MCP page](/docs/engine-dev/building/mcp)).
- **Over MCP you cannot add a variable to a Blueprint class or define a custom event in one.** You also cannot compile a single class or send input to the game. A TypeScript class is a text file, so the `code_editor_*` tools can propose changes to it, which you accept or reject in the editor. In a Blueprint, you can add an event node that the open Blueprint offers, such as an event of the class, a component, an input action or a trait. Find its id with `blueprint_search_node_definitions`, giving at least one word to search for, and then pass the id to `blueprint_add_node`.

The following problems were found while making a small game with Blueprints only, and have not been checked again since, so some may already be fixed.

- Play-in-Editor crashed once with `HLSL: MissingValue("STAT_BATCHES")` while building the Deferred pipeline, although the packaged game built the same pipeline.
- `Send <Event> to Class` goes nowhere, with no warning, unless a handler has the `class` scope.
- When two MCP tools have the same name, only the first is offered: the engine's own, then those of the plugin whose id sorts first. The log names both (`plugin_manager/src/tool_bridge.rs`).
- The packer may leave out assets referenced by id or by type: skeletal meshes, animation graphs, and sky and cable textures.
- The `SM_Torus` shape is about 100 times too large.
- A reflected property write of the wrong type is ignored but reports success.
- Every build opens another Build Dashboard window.
- The saved layout holds absolute paths, so a copied project can open files of the original.
- A Blueprint graph stays blank until the mouse moves over it.

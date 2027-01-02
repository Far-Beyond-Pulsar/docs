---
title: "Building a game: what the engine generates, and how it builds"
description: "How the engine turns a project's code, scripts and content into a playable program."
order: 3
lastUpdated: "2027-01-01"
---

A user of the engine writes code in the project's `src/` folder and scripts anywhere in the project, and then presses Play or Build. They never edit a file that the engine generates. This page explains what happens in between: what the engine generates, how it copies itself into the project, how Rust classes work, when Cargo actually runs, and how content is cooked and packed. To learn how to *write* a game in Rust, read [Rust game code](/docs/guides/rust-game-code) instead.

## The pipeline at a glance

```mermaid
flowchart LR
  A["<b>sync</b><br/>Pulsar.toml,<br/>src/, scripts/<br/>-> .pulsar/build/"]
  B["<b>scripts</b><br/>each language<br/>compiles its<br/>classes to modules"]
  C["<b>cargo</b><br/>the game, only<br/>when something<br/>it reads changed"]
  D["<b>cook and pack</b><br/>Content/ beside<br/>the program"]
  E["<b>run</b><br/>the program<br/>reads its content"]
  A --> B --> C --> D --> E
```

![The Build Configurations window with the list of configurations and the settings of the Build configuration](/docs/assets/build-and-package/02-configuration-editor.webp)

*The build configurations of a project.*

To *sync* a project is to generate the Cargo workspace it needs. To *cook* content is to convert assets into the form the game reads, and to *pack* is to put them into container files. The steps have these owners:

| Step | Owner |
|---|---|
| Generate the Cargo workspace | `pulsar_project::sync` |
| Compile scripts to modules | The compiler of each `Language` (see [Script languages](/docs/engine-dev/gameplay/script-languages)) |
| Decide whether Cargo runs | `pulsar_project::native`, driven by `ui_build/src/runner/reuse.rs` |
| Cook and pack the content | `pulsar_package` and `pulsar_content::pak` |
| Order the steps | Three callers, each with its own order: Build & Run (`ui_build/src/runner`), Play (`pie.rs` in `ui_level_editor`) and `pulsar package` (`pulsar_package`) |

### What you wrote and what is built

A small project has these files that you made:

```
Pulsar.toml            the project's name and its plugins
src/door.rs            a class Door, in Rust
scenes/main.level      a level with three doors
blueprints/Lamp/       a Blueprint
```

A Rust program needs a `main` function, a `Cargo.toml` and a list of its dependencies. You wrote none of these. When you press Build:

1. The engine writes the missing part into `.pulsar/build/`: a crate `game` with a `main` that starts the engine, and a manifest that names your crate, the engine and the plugins that you turned on.
2. It compiles the Blueprint `Lamp` to a script module. This is data and not Rust code.
3. It runs Cargo. Your `Door` is compiled, and everything is linked into one program.
4. It packs `main.level`, the module of the lamp and all assets into the folder `Content/` beside the program.

Next you move a door in the level and press Build again. Step 3 has nothing to do, because no Rust code changed, and the build takes a few seconds. If you change `src/door.rs`, step 3 runs again, but only for your crate.

The sections below follow the same order. If you want to know why a build was slow, read [When Cargo does not run](#when-cargo-does-not-run) first.

## The project's folder

| Path | Owner | Committed | What it holds |
|---|---|---|---|
| `Pulsar.toml` | User | Yes | Name, version, plugins and `[rust.dependencies]` |
| `src/` | User | Yes | The game's code and script classes; nothing generated |
| `scripts/<crate>/` | User | Yes | Optional extra crates, which refer to engine crates as `{ workspace = true }` |
| `extensions/<plugin>/` | User | Yes | The project's own plugins (see [Plugin system](/docs/engine-dev/foundations/plugin-system)) |
| `Cargo.toml` | Generator | Yes | The workspace; every path is relative, so it is the same on every machine |
| `Cargo.lock` | Generator seeds it, then Cargo | Yes | Starts from the engine's lockfile |
| `rust-toolchain.toml` | Generator, or you | Yes | The Rust version the game is built with |
| `.pulsar/sdk/` | Generator | No | The engine's crates that a game links, copied here on each machine |
| `.pulsar/build/code/` | Generator | No | The package `game_code`, which compiles `src/` (only when it has sources) |
| `.pulsar/build/game/` | Generator | No | The game: its library (setup) and executable |
| `.pulsar/build/play/` | Generator | No | The Play-in-Editor library |
| `.pulsar/build/classes/` | The game, when it runs | No | Class folders written from Rust classes |
| `.pulsar/build/generated.json` | Generator | No | What was generated, with hashes |

Generated files have no marker comments and there is no way to opt out. A user who wants a different build setting sets it in `Pulsar.toml`. The file drawer hides the generated files (`pulsar_project::generated`), and compiling `src/` skips them. The generator adds its folders to the project's `.gitignore` once.

**The Rust version.** A newer Rust can reject code that the engine compiled cleanly with. The generator therefore writes the engine's version to `rust-toolchain.toml`, and `rustup` builds the game with that version. The first build downloads it if your machine does not have it. A compile target that you added to another version, such as Android or the web, must be added to this one too; the build settings show the command. To choose another version, replace the file with your own, without the generated comments, or run `rustup override set <version>` in the project folder. The generator leaves your own `rust-toolchain.toml` or `rust-toolchain` file alone. Without `rustup`, the file has no effect.

**Module rule.** Each `.rs` file directly in `src/`, and each folder with a `mod.rs`, is a module of the game's crate. Below that level, ordinary Rust rules apply.

A project made before this layout is moved to it on its first sync. The files that the old builder generated go to `.pulsar/trash/old-build/` (`pulsar_project/src/legacy.rs`).

## Generation

`pulsar_project::sync` copies the SDK (the engine's crates), reads the project into a `ProjectModel`, renders every file in memory and writes only what differs. It knows no plugin and no language. A language that compiles to native code registers `pulsar_language::native::NativeLanguage` (for Rust, `plugins/vendor/rust/src/native.rs`), and the generator writes what it is given. When nothing has changed, it writes nothing and costs only a walk over file timestamps. Build, Play, `pulsar package` and the hot reload tool therefore all call it first.

### Writing the files

When the generator applies its result, it follows these rules:

1. Each file whose content differs from what is on disk is written atomically.
2. Each file in the old record that is no longer generated is deleted, together with any folder that this leaves empty.
3. A generated file that was edited by hand is overwritten, and this is reported.
4. A file that exists, differs and is **not** in the record was not written by the generator, so the sync fails with `SyncError::Unowned` before writing anything.
5. The record is written last, so that an interrupted sync is redone by the next one.

### The engine's crates in a project

No Cargo file in a project holds a path that is specific to one machine. The engine crates that a game links are copied into `.pulsar/sdk/`, and every Cargo path points there. Three things are involved.

**The SDK index** (`sdk::SdkIndex`) lists the engine's local packages that a game's dependency graph activates, each with its directory relative to the SDK. It also holds the name of every crate in that graph; the engine workspace's `[workspace.package]`, `[workspace.dependencies]`, `[patch]` and `[profile]` tables; the descriptors of the installed plugins; the engine's `Cargo.lock`; and the Rust version that the engine pins. A fingerprint (a hash of all of this) identifies the engine that a project was generated from.

- Cargo itself computes the graph, rather than a reimplementation of its resolver: the index runs `cargo tree --locked -e normal,build --target all` from the engine dependencies of the game crate and every installed runtime plugin root. Features, targets, optional dependencies and `[patch]` redirects are therefore Cargo's own answer. It was verified first that Cargo reads no manifest of an *inactive* optional path dependency of a package that is not a workspace member, which every mirrored package is, so the editor-only side of a plugin (the crates of its `editor` feature) is never mirrored.
- Each package inherits from its own workspace, found the way Cargo finds it (`package.workspace`, or else the nearest `[workspace]` at or above it that does not exclude it). This is not always the engine's workspace. Helio is a workspace of its own, excluded from the engine's, and its crates inherit from it. The index carries the tables of every such workspace (`SdkIndex::workspaces`) and of each package (`SdkPackage::workspace`).
- The installed plugins are the normal dependencies of the engine's `installed_plugins` crate (the set the editor links), not every workspace member that has a descriptor, because the workspace also holds test fixture plugins.
- For a source checkout, the index is built on demand and cached in the mirror's record, keyed by a hash of the workspace manifest, the lockfile, and the manifest and descriptor of each indexed package (a package can only become reachable through a change to one of these). For an exported SDK it is the file `pulsar-sdk.json`, written by `EngineSdk::export` from the same code. The release packaging calls it through `pulsar-sdk-export`. `EngineSdk::export` removes whatever else is in its destination, so it refuses a folder that is not empty and is not an earlier export.

**The SDK source** on the machine is found by `EngineSdk::locate()`. It uses `PULSAR_SDK` when set, then an install's `sdk/` folder (`InstallLayout::sdk_dir`, which is part of the contract between the Hub and the engine, or `Contents/Resources/sdk` in a signed macOS app), and then the source checkout, found by walking up from the running executable to a workspace root whose `[workspace.dependencies]` has `pulsar_game` at a path. It never uses `CARGO_MANIFEST_DIR`. If no source is found, you get a clear error and nothing is written. That happens when you build the engine into a target folder outside the checkout, such as a folder that you share with `CARGO_TARGET_DIR`. Set `PULSAR_SDK` to the checkout's folder.

**The mirror** (`.pulsar/sdk/`, ignored by Git) holds each indexed package copied under its SDK-relative directory, so that the index's relative paths only need a `.pulsar/sdk/` prefix. Everything in a package directory is copied except `target/`, dot-files and dot-directories, the package's top-level `tests/`, `benches/` and `examples/`, and nested packages (which are mirrored on their own when the game uses them). Each manifest is **normalized** in the way `cargo package` does it: inherited `workspace = true` values are resolved (with path dependencies rebased onto the package), and dev-dependencies, lints, test, bench and example targets, and workspace root tables are removed. Optional dependencies on packages that a game does not get, such as editor crates, are removed too, and a feature that turned one on is no longer a default feature. That way a package's plugin or a scripts crate can take an engine crate as `{ workspace = true }`, which cannot turn default features off, and still compile. The lints of an SDK package are not the game's, so its `deny` lints must not fail a game build. Normalizing is idempotent, so an exported (already normalized) SDK mirrors through the same code.

Mirroring is incremental. The file `.pulsar/sdk/sdk.json` records, for each file, the size and modification time of the source and the size of the output. A file is rewritten when its source changed, its output is missing or has a different size, or (for manifests) the index changed. Files that the SDK no longer has are deleted, along with any folder left empty. A fresh clone, a new machine or an engine upgrade rebuilds the mirror on the next sync, and an unchanged mirror costs a walk over timestamps. The mirror is an input to Cargo that is specific to the machine, so it is written to the real disk (`sdk/fs.rs`, the only `std::fs` module of the crate) and never through a remote project's provider.

Scripts crates declare `pulsar_game = { workspace = true }`, which resolves through the root `[workspace.dependencies]`.

### Lockfile and root manifest

Cargo's lockfile records path dependencies without their path, so `Cargo.lock` is portable too. It is seeded from the engine's lockfile when the project has none or the engine fingerprint has changed. The engine's entries win, and the project keeps only the crates that the engine does not lock at all. A second version of an engine crate would make the engine's references by bare name ambiguous, so it is dropped, as is any kept entry that refers to such a crate by bare name. Cargo prunes and extends the lockfile on the next build.

The root manifest carries over from the engine only what applies to the game's graph: a `[workspace.dependencies]` or `[patch]` entry only for a crate that is in the graph (or that the game crate names), a local one only when the mirror has it, and `[profile.*.package]` overrides only for crates in the graph, so that Cargo has nothing to warn about.

## Rust classes

A Rust class is the same kind of thing as a Blueprint or TypeScript class: it is listed, placed, overridden per instance, spawned and called in the same way. The attribute `#[pulsar::class]` (`pulsar_game::class`) makes a component with its lifecycle (`pulsar_game::Class`) and a class definition (`pulsar_class::code`). The attribute `#[pulsar::methods]` makes its methods callable from scripts. A class is made of components and traits, and there is no inheritance.

- **Id.** The id comes from the name, or from `renamed_from`, which keeps the id across a rename. Two classes must therefore not share a name, even in different modules, nor may a new class take the name that another one was renamed from. Objects placed as one class would run the other. `pulsar_class::code::check` finds this when the game starts and when the build lists the game's natives. Both stop with an error that names the two classes, their files and their lines.
- **Components.** `requires(SomeComponent)` takes the type. The generated module `crate::plugins` re-exports the component crate of each enabled plugin (`plugins/vendor/<kind>/component`), which exports its components at its root. A plugin that is a single crate and provides classes (physics and input) is its own component crate.
- **Discovery.** The editor learns the classes when the game first runs (Play or Run), not after a Build alone. A packaged game does not depend on this.
- `end_play` runs before an object is destroyed with `world::destroy` or moved to another zone. It does not run when Rust code despawns the entity itself, when a region streams out, or on a multiplayer client following the server.
- **Panics.** A method that panics stops that one instance. It is not called again until the next session, its value is kept, and the other objects go on. The log and, in Play in the editor, the problems panel name the class and the method.

A script class whose `compile_target` is `rust` is generated as Rust into the game crate and compiled, but the game still runs its module, because nothing yet binds a placed object to the compiled form.

## Script natives from the project's own code

Natives are functions that a program offers to scripts. The packager links neither `src/` nor `scripts/`. So when scripts do not compile against the engine alone and the project has its own code, `pulsar_package` builds the game for the current machine, runs it with `--export-natives <file>` (`pulsar_script_vm::NativeManifest`, written to `target/pulsar/natives.json`) and compiles the scripts again with what the game lists. A name found in neither fails. Play in the editor still compiles against the editor's natives, and component events declared only by the project's code are not listed.

## When Cargo does not run

Build and Build & Run (but not Publish) start no Cargo process for a platform's Rust build when nothing that Cargo would read has changed. `pulsar_project::native` makes this decision and `ui_build/src/runner/reuse.rs` drives it. The record of the last successful build (the stamp) is `<project>/.pulsar/build/stamps/<target>-<debug|release>.json`, one file for each pair. It is deleted before Cargo runs and written after Cargo succeeds. The log (target `build`) says either `Cargo is not run` or `Running Cargo: <what differs>`.

The following are compared:

- the command and its variables;
- the output of `rustc -vV`;
- the editor executable and plugin libraries;
- the variables that Cargo and its tools read (by name prefix, plus every `rerun-if-env-changed` and `env!`);
- every `.rs` file and `Cargo.toml` under `src/` (excluding generated Rust beside classes), `scripts/`, `platforms/`, `.pulsar/build/`, `.pulsar/sdk/` and each local package compiled (and every file of a package that has a build script);
- the dependency information of local packages (the files of a shared library are recorded in that of the program that links it);
- the `rerun-if-changed` files of build scripts, in both Cargo's older (`<out>/../output`) and newer (`<out>/../run/stdout`) build folder layouts;
- `.pulsar/project/`, `.pulsar/plugin/`, `Pulsar.toml`, the root `Cargo.toml`, both lockfiles, the content key, `rust-toolchain(.toml)` and Cargo configuration files;
- the size and time of the built programs and libraries.

Cargo does run when anything differs or cannot be read, when a file changed while Cargo was running, for a target other than the current machine, with the `Update` or `Clean` steps, with `--config` or `-Z` arguments, on a remote project, and when a configuration file uses `include`. Registry and Git dependencies are taken as the lockfiles pin them. The lockfile of the entry package is the project's lockfile plus the engine's entry for every crate that the project does not lock (`scenedb_impl`, `profiling_impl` and what only they use). As a result, a build that runs Cargo looks nothing up online for these crates and uses the engine's versions (`pulsar_platforms::entry`). A `Clean` step forces a build.

Play has its own, simpler check. It reuses its library when the engine's stamp matches and no `.rs` or `.toml` file under the project is newer (`any_source_newer` in `pie.rs`). A project with no code of its own needs no library, so Play just compiles its scripts and starts.

**An editor built on shared libraries runs a project with Rust code in its own window.** Such an editor cannot load the project's code. The names of the symbols in the shared libraries depend on the Cargo workspace that a crate is built in, and a project builds in its own workspace ([Pulsar-Native#2663](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/2663)). For a project for which `pulsar_project::has_code` is true, Play therefore does not build a library. It writes the open level, unsaved edits included, to `target/pie/play.level`. Then it runs Build & Run on this machine with hot reload (`ui_build::run_for_play`) and passes the game `--play-level` and `--play-level-name`. The editor stays in edit mode, and **Stop** closes the game. **Pause**, **Step** and the Game tab's events panel work on it too: the game connects to the editor over the game line (`engine_backend::services::game_line`), Build & Run opens that line with `open_for_play`, and the game's tick loop answers the question `host.play` (`services::game_play`) between ticks, paused or not. The editor asks it a few times a second, and the toolbar's controls stay dimmed until the first answer. A static editor, which has no shared libraries, still loads the library itself.

The editor never unloads a game library it has loaded (`pie_host/loaded.rs`). The library is a second copy of the engine, and after it has run, threads, thread-local destructors, `inventory` registrations and component data point into it, so freeing it crashes the editor. Pressing Play again on an unchanged build uses the loaded copy, which means the game's `static` variables keep their values between those Plays. A rebuilt library is loaded as another copy, as is the library of a Play that follows the loss of the GPU device, and every copy stays in memory until the editor is closed. Restart the editor to release them.

**A generated project must not build into the engine's target directory.** It compiles the engine from the copy, and the shared libraries have the same names, so each build would overwrite the other's libraries. Play and the tests set their own target directories. Build & Run and `pulsar package` honour `CARGO_TARGET_DIR`, so an editor started with that variable pointing at the engine's target would damage the engine's build.

## Ask what the game can do

Game code asks with `pulsar_game::capabilities::report()`, and a tool runs the game with `--capabilities`, which prints the same report as JSON and exits. The report names the operating system and processor, how many threads run at once, whether the build draws, whether it takes hot reloads, and the graphics card.

The card's part says its name, backend, kind and driver, whether shaders can trace rays, whether the card's time can be measured, and the longest side of a texture. Inside a game it describes the device that the game draws with, so it is empty until there is one. With `--capabilities` no game starts, so it describes the card that the system offers by itself.

## Run the runtime inside your own program

A packaged game lets `pulsar_game::standalone::run` own the program and its loop. A program that wants to own them, such as a tool or a test bench, calls the runtime itself. The example `crates/core/pulsar_game/examples/embed_runtime.rs` is the smallest such host, and it draws nothing:

```text
cargo run -p pulsar_game --example embed_runtime -- <project folder> [frames]
```

Its comment says what the host owns and in which order: install the content and prepare the engine once for the process, make and start a `TickLoop`, call `tick_once` for each frame, and call `end_session` before you drop the loop. Without `end_session`, components and scripts do not hear that they end, and saves that are being written are not waited for. The test `tests/embed_example.rs` runs the example.

## Content: cook and pack

The build step `BuildSteps::pack_content` is on by default, shown in the configurator, and runs as `Step::PackContent` before each platform's build. The runner calls the host's `pulsar_content::ContentPacker`, which `pulsar_package` registers and the editor binary links. It cooks and then packs into a `Content/` folder beside the program in Cargo's own output folder, where both `cargo run` and the built program find it (`ContentRoot::discover`). The log appears under the `pack` target in the build's task, so it shows in the build dashboard. `pulsar package` uses the same cook and writer, and writes the same set into `<out>/Content`.

### The pak format

The format is defined in `pulsar_content::pak`. A set consists of `Content/game.toc` and containers named `game_NNNN.pak` of about 256 MiB each. An entry never spans two containers, and one larger than the limit gets its own.

- Entries are cut into 128 KiB blocks. Each block is compressed with zstd (level 3 for development, 15 for shipping; stored raw when compression does not make it smaller) and encrypted with ChaCha20 using its own keystream (the stream is the container and offset), so any block can be decoded on its own.
- Paths exist only inside the encrypted and compressed table of contents, and container names say nothing about their contents.
- Every entry carries an XXH3-128 hash, which every read checks. A key check in the header distinguishes a wrong key from corrupted data.
- **Updating.** `write_pak_set` reuses every entry whose hash is unchanged. Changed and new entries go into new containers numbered after every existing one. The table of contents is replaced with a single rename, and only then are containers that nothing references deleted. When dead bytes would exceed 35% of the set (0% for shipping), the whole set is rewritten. An interrupted or cancelled write leaves the previous set working.
- **Key.** There is one key per project, `.pulsar/content.key`, created on first use. The platform's entry program (`pulsar_platforms::entry`) compiles it in and installs it (`pulsar_game::standalone::install_content_key`) before content is found. `ContentRoot::packaged` refuses a pak set without it.

The same project packages into the same bytes, wherever the project is and whenever it is built: the table of contents and the containers of a pak set, and the files of a loose `Content/`. A test in `pulsar_package` (`tests/smoke.rs`) packages one project twice and compares them, so a cook handler or an export that writes things in the order of a hash set fails it. The copies have to share the project's content key, which encrypts the pak. The compiled program and libraries are the same too when the project is built twice in the same folder (checked with two Shipping builds on Linux; no test does this, because it takes two full builds). From a different folder they differ: the entry package that a build makes is a Cargo workspace of its own under `target/pulsar/entry/`, the engine crates are outside it, and Cargo hashes the full path of such a crate into the names the compiler gives its symbols.

### What the cook reads

- **Memory.** A cooked asset is recorded as its length, its hash and where its bytes come from (`pulsar_package::shipped::ShippedFile`): either the source file, or its cook handler run again, which must then produce the same bytes (`CookCallback`), or the pack fails and names the asset. The bytes are released once they have been hashed and searched for ids and machine paths, except text that a handler wrote (which is small and the most likely to differ between calls). `pulsar_content::write_pak_set_from` loads only the entries it writes, in batches of 64 MiB, and checks each against its hash. A file edited in between fails the pack (`PakError::Changed`), and the previous set stays.
- **Unchanged files.** The file `.pulsar/build/cook/hashes.json` records the size, time and hash of each binary file whose handler is `copy_file_for_cook`. A file whose size and time are the same is not read again. The handler, ids and references are worked out on every cook, so the record does not depend on any engine, plugin or profile. It is rewritten in place with the files of the last cook, and dropped when a file is not what it says.
- **Always read.** Text files are always read (their content decides what else ships, and whether they may), as are render graphs and assets with their own handler (`.mesh`, `.material`, `.particles`), because a handler does not say what it read.
- Shipping builds use no record.

The effect was measured with `pulsar package --skip-build` on 2,423 files totalling 4.2 GB on Windows, with the files in the disk cache. An unchanged project packed in 4.2 seconds before and 2.0 seconds after. Peak memory was 8.9 GB before and 0.05 GB after (0.2 GB for a first pack, which takes as long as before).

### Textures ready for the GPU

A graphics card reads a texture fastest in a block-compressed format, with a chain of smaller copies (mips). Making that form from a PNG or JPEG file is slow, and a game that does it on the player's computer has a long first start. A shipping build therefore does it while it packs (`pulsar_package`, `content/textures.rs`), and the game reads the result.

- **When.** Textures are prepared when the build's profile is shipping, or when `pulsar package` runs with `--optimization optimized`, which is its default. A development build from the editor leaves the work to the game. So does a build for a phone or the web, because those devices may not be able to sample the BC formats, and a server build, which draws nothing.
- **What.** Each shipped image is cooked for every size that the project's texture quality can ask for, including the small first version. With the `auto` preset, that covers all three device tiers. A size that is a mip of a larger one needs no file. An image whose sides are not multiples of 4 is stored uncompressed, as the game would hold it.
- **For which use.** A normal map is cooked differently from a colour. A plugin whose assets sample textures says which is which through a `TextureUseReader`, as the materials plugin does for material graphs. An image that no reader mentions is cooked as a colour.
- **Where.** The files are in `assets/.textures/` in the package. A name is a hash of the image's path and length, the size, the format, the use and the version of the cook, so there is no index. `helio_textures::shipped_textures` owns both the names and the lookup.
- **When a file is missing.** The game cooks the texture from the image, as a game run from the project does. This also happens for a file that is damaged, and for a use that packaging did not foresee, such as a decal's roughness texture. The images therefore still ship, and a shipping package is larger than one without prepared textures.

The packer reads what the editor already cooked from the project's derived-data cache (`.pulsar/cache/derived`), so only textures that nobody has opened are cooked during the build.

The effect was measured on a forest level packaged as loose files, on a 16-core Ryzen 9 9950X3D with an RTX 4090. Both packages were the same, except that one had its prepared textures removed (88 files, 259 MB). These are medians of three first starts, each with an empty game cache. The level loaded after 5.0 seconds with prepared textures and after 5.8 seconds without them. Without them, the game went on making textures until 8.9 seconds. The processor time of the first 13 seconds was 36.5 seconds with prepared textures and 81.3 seconds without them, added up over all cores. A processor with fewer cores has not been measured.

The project's settings for single textures (`.pulsar/texture_groups.json`) ship too, and the prepared sizes follow them. The packager writes a file for the game, because an image has another path there: `textures/ui/a.png` in the project is `assets/textures/ui/a.png` in the game, and a rule for `textures/ui/**` would match nothing. The game's file therefore has one entry for each shipped texture that an entry or a rule of the project applies to, and no rules. The build gives a warning when the project's file cannot be read, or when the game's file is over the limit in **Streaming > Texture Overrides File Limit**.

### Secrets in what ships

`pulsar_package` looks for private keys and access tokens (`secrets.rs`). `ShippedFile` records what each file seems to hold as its bytes are hashed, and `hashes.json` keeps that for files that are not read again. `cook_content` refuses a Shipping game that is not a server with `PackageError::Secrets`, and warns otherwise. After `package` builds the program, it also reads the output folder, apart from `Content/`, and only warns, since an engine library is not the project's to change. The editor's build runs the content check, not the output check.

## A Linux game packaged on Windows

Linux starts a program only when the file is marked as executable. Windows file systems have no such mark, so a folder made on Windows does not carry it. When the editor packages a Linux game on Windows, it therefore also writes `<name>.tar.gz` beside the folder, with the program and its shared libraries marked (`pulsar_platforms::folder`). The build's log names the archive. Copy the archive to the Linux machine and run, with your game's name:

```bash
tar -xzf "My Game.tar.gz"
./"My Game/My Game"
```

If you copy the folder itself instead, mark the program first with `chmod +x "My Game"`.

## What makes a build a Shipping one

Build & Run and `pulsar package` both build Shipping as the release profile plus the variables of `BuildProfile::cargo_env_for` (`engine_state::build_config`): fat LTO, one codegen unit, and stripped symbols. A program built for an MSVC target is not stripped, because its symbols are in a `.pdb` file beside it, which a crash report needs, and it is built without LTO: a game links libraries that stay separate files, and with LTO the link fails there with unresolved external symbols (LNK2019). Change these settings there, so that the two builds stay the same.

## Prefabs saved in an older form

A packaged game cannot write its files. The packager saves a project's old prefabs in the current form before it cooks them, and writes a plugin's or package's old prefabs in the current form into the game. In the repository, `plugins/installed/tests/shipped_prefabs.rs` fails when a prefab that ships with a plugin or an example is old.

## Folders of the maker's machine

A compiler writes source paths into a program, for example the place a panic happened. A path below your home folder contains your user name, and players receive it. A Shipping build (in the editor or with `pulsar package --profile shipping`) therefore does three things:

1. It tells the compiler to write other text for your folders (`--remap-path-prefix`). The home folder reads `~`, the Cargo folder reads `cargo`, the folder of the Rust toolchain reads `toolchain`, and the project reads `game`.
2. It sets `PULSAR_NO_SOURCE_PATHS` while it compiles. The compiler does not remap `env!("CARGO_MANIFEST_DIR")`, so engine code that looks for its own sources uses `helio_core::source_dir!()`, which is empty when the variable is set. Use it, or `option_env!("PULSAR_NO_SOURCE_PATHS")`, in any new code of that kind.
3. It reads the built program and its libraries for your folders, and warns about each file that still names one. The content has its own check.

The first two steps are in `pulsar_platforms::keep_paths_out`, and the check is in `pulsar_platforms::maker_paths_in`. C and C++ compiled during the build get the same treatment through `CFLAGS_<target>` and `CXXFLAGS_<target>`: `/d1trimfile` with MSVC, which cuts the folder off `__FILE__`, and `-ffile-prefix-map` with GCC and Clang. A native library that a plugin ships ready-built is not remapped. The check names it.

## What is not built

- **A single owner of the whole order.** The three callers share generation and packing, but not the sequence.
- **Rust code that reloads as a library while Play runs.** Such a library would have to share the editor's framework DLLs, which requires identical crate hashes, and a game compiled from the SDK copy hashes differently. Play therefore rebuilds its whole library after a code change. A game started with Build & Run does change its code while it runs; see [Hot reload](/docs/engine-dev/building/hot-reload).
- **A program that says what it can run.** Nothing checks that a module's natives exist in the program before it starts, so a mismatch is a link error at play time. The intended design was for the program to list its natives, components and events in a record beside it, written after each build.
- **Play states** ("ready", "needs a build", "the last build failed") shown on the button before it is pressed.
- **A cook cache for what handlers produce.** An asset with its own handler is cooked on every build, because a handler does not say what it read.
- **Triggers.** Generation does not run when a project opens or when `Pulsar.toml` changes, only before a build. There is no command for it.

## Known problems

- **A path from the engine's machine can end up in a game.** `helio_component/src/subsystems.rs` looks for built-in assets under `CARGO_MANIFEST_DIR/../../../assets`, which in a game is `.pulsar/sdk/assets`. Files that a crate embeds from outside its own folder must be listed in the root `Cargo.toml` (`[workspace.metadata.pulsar] sdk-files`), and the SDK gate (`cargo repo-check sdk`, part of `just arch` and CI) fails when one is not.
- **Native extension crates** (`native/<crate>/`, `native_libs.rs`) are a second convention for user Rust code, outside the workspace. The game loads their libraries only after you allow the project in the Extensions window (see [Plugins in a project](/docs/engine-dev/foundations/plugin-system)). A packaged game does not include these libraries, and packaging warns about it. Put code that a shipped game needs in `src/`.
- **A game's build prints the engine's warnings**, because the copied crates are path dependencies and Cargo does not cap the lints of path dependencies.
- **The first sync on a machine needs the network**, because `cargo tree --target all` downloads the crates of other platforms.
- **A remote project** has no local folder for its SDK copy, and where that copy should live is undecided.
- **Android's `[package.metadata.android]`** section has no replacement now that `Cargo.toml` is generated.
- A `--target-dir` or `--profile` in a build configuration's extra arguments is not seen by the pack step, which then writes `Content/` to the wrong folder.
- `PakSet::read` locks the container it reads from, so parallel readers of one container wait on each other. Cooked levels stay in memory until they are packed.

## Related pages

- [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports)
- [Hot reload of a game's Rust code](/docs/engine-dev/building/hot-reload)
- [Build lessons](/docs/engine-dev/building/build-lessons)
- [Continuous integration](/docs/engine-dev/building/ci)

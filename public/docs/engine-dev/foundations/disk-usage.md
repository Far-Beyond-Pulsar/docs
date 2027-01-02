---
title: "Disk usage"
description: "Everything the engine writes to disk has a declared limit, and this page explains how to give a new cache, log or database one."
order: 6
lastUpdated: "2026-12-31"
---

Pulsar follows one firm rule about the disk: **everything the engine generates has a declared limit.** This page explains how that rule is applied, how it is checked, and what the limits are for the main kinds of files. Read it before you add a cache, a log, a database or anything else that writes to disk.

The rule exists because of real experience. One project once held a 27 GB texture cache, 7.8 GB of profiler recordings, a 4.3 GB database write-ahead log beside a database of 47 MB, and 1.2 GB of engine logs from 389 runs. Nobody had decided that any of these should be that large.

The folders and their limits are declared in the `disk_locations` crate (`crates/core/disk_locations`), and `engine_fs` enforces them (`engine_fs/src/disk_budget*`). Only the program's top level depends on `disk_locations`, so declaring a folder does not rebuild the crates that sit on `engine_fs`. The editor calls `disk_locations::register` when it starts. A program that does not call it has no declared folders, so it sweeps, lists and clears nothing.

None of these was a bug in the usual sense. Each file was written for a good reason, and each time somebody thought "it is only a few megabytes". A cache of 40 MB for each project becomes 27 GB after a year in which nobody deletes from it. So the question that you have to answer is not "how much do I write?" but "what makes it stop growing?".

For example, you add a cache of small preview pictures. You decide that 200 MB are enough and that the picture that was not used for the longest time goes first. You write these two facts into one declaration. The engine does the deleting, the test sees that your folder has a limit, and the user can look it up.

## Adding something that writes to disk

What you need to do depends on what you are adding:

| You are adding | Do this |
|---|---|
| A folder or file under `.pulsar/` or the application data folder | Declare it in `disk_locations/src/lib.rs` with a `Policy`. |
| A log or other stream that grows while the engine runs | Write it through `disk_budget::CappedLog`. |
| A SQLite database in write-ahead logging (WAL) mode | Set `journal_size_limit` next to `journal_mode`. |
| A file that is written to a temporary name and then renamed | Name the temporary (staging) file `*.tmp`. The sweep removes stale ones under `.pulsar/cache/`. |
| A rescan that updates a database | Do it in one transaction, and write only the rows that changed. |

### Choosing a policy

A `Policy` states how the size of a location is kept under control.

| Policy | Meant for | Enforced by |
|---|---|---|
| `Capped(Budget)` | Caches and disposable output | The sweep, which deletes the oldest entries |
| `LimitedByOwner(why)` | A writer that has its own limit | That writer |
| `PrunedByOwner { by, warn_bytes }` | A writer that removes what is superseded and keeps what may still be wanted | That writer; the sweep only warns |
| `UserData { warn_bytes }` | What the user made, or may want back | Nothing is deleted; the sweep only warns |
| `DoesNotAccumulate(why)` | Settings and records that are rewritten in place | Nothing needs to be enforced |

Never choose `Capped` for something that a user would miss.

### When the sweep runs

The sweep is the pass that enforces these budgets. `sweep_user` runs when the editor starts (from `engine/src/logging.rs`), and `sweep_project` runs when a project's first scene is created (from `engine_backend/src/scene/helio_bridge.rs`). Both run off the UI thread. A budget never removes the entries covered by its `keep_newest` setting, or anything written within its `min_idle` period, so that a second editor running at the same time keeps its files.

### The one undeclared file

The world file of a dedicated server, given with `--world` (the `pulsar_world_store` crate), is not declared, because it lives wherever the person running the server says. It holds the current state of the world and no history, so it grows with the size of the world and with the number of players who have ever visited, and its write-ahead log is capped at 64 MB. The exception is what players dig and build in a voxel terrain or an asteroid field. The ground is kept as [the list of all edits](/docs/engine-dev/gameplay/save-games#logs-are-saved-in-blocks), so the file grows with every edit and nothing removes old ones. The store of a zone (`--zone`) additionally holds whatever is on its way to other zones, which is dropped once it arrives, plus one short entry for each player who went on elsewhere and each of the level's objects that is gone.

## The Disk Usage page

The settings windows show every declared location with its size and its limit. **Project Settings > Disk Usage** lists the project's `.pulsar/` folder, and **Editor Settings > Disk Usage** lists the application data folder. The page is `ui_settings/src/components/disk_usage.rs`, and the data comes from `disk_budget::usage`.

Only locations that the engine can make again can be cleared. They are listed, with what each holds, in `PROJECT_REBUILDABLE` and `USER_REBUILDABLE` in the `disk_locations` crate. When you declare a new cache, add it to that list so that people can clear it. Never add a folder that holds something the user made, a save, a backup or a record of what happened, such as a log or a crash report.

Clearing keeps what another running editor may still use: the newest entries that the budget protects, anything written within its `min_idle` period, and the file index `cache/files.db`. A location that is a link is refused.

A location that is both rebuildable and `Capped` also takes a size limit of the user's choice. The limits are kept in `disk_limits.json` in the application data folder and apply to every project. The next sweep applies a new limit. Code that enforces a declared budget itself asks `disk_budget::budget`, which includes the chosen limit.

## The gate

A gate is a test that fails the build when a project rule is broken. The disk gate is two test files that are part of the workspace tests that continuous integration (CI) runs: `crates/core/disk_locations/tests/declared_folders.rs` and `crates/core/engine_fs/tests/integration/disk_budget_gate.rs`. Together they fail on three things:

- A folder named under `.pulsar/` or `appdata_dir()` that `disk_locations` does not declare.
- A WAL database without `journal_size_limit`.
- A new file that opens with `.append(true)`. The permitted exceptions are listed in `architecture/unbounded-appends-allowed.txt`, a list that may only shrink.

The gate works by reading source text, so it has blind spots. It does not see a folder name held in a constant, a path built in some other way, a file written outside these two roots, or a file that is rewritten ever larger. Code review has to catch those.

## Session sync

Session sync (`engine_fs::sync`) keeps project files in step between participants. It declares four locations:

- `.pulsar/sync/` holds the agreed versions, which are rewritten in place. Merge bases are trimmed to 512 MiB.
- `.pulsar/cache/sync/` is a hash cache. Partial transfers are removed after a week without use.
- `.pulsar/cache/level_heads/` holds the descriptors of split levels, one file for each level. Its limit is 256 MiB or 64 levels.
- `.pulsar/trash/sync/` holds what a sync replaced or deleted. Its limit is `sync::TRASH_BUDGET`, which is 4 GiB or 32 runs. The newest run, and anything less than an hour old, is always kept.

The rest of `.pulsar/trash/` belongs to the user and is never trimmed. It holds the sources that a convert-in-place import replaced and the files deleted in the file manager (`ui_file_manager::utils::trash`), each in a folder named after the moment it was moved there. Deleting something from inside the trash removes it permanently.

## Logs

The log of one run is at most three segments of 24 MB each: `engine.log` (the newest lines), `engine.start.log` (how the run started) and `engine.previous.log`. Logs of old runs are trimmed to 30 folders and 256 MB.

Every panic of the editor, and of the libraries that share its Rust standard library, is written to `engine.log` under the target `panic`, whether or not it is caught. The entry holds the message, the place and the thread. A backtrace is added the first time a place panics with a given message, with at most four per place and 64 per run. The file `engine/src/panic_log.rs` writes the entry before the panic unwinds, so it is there even when the process ends at once.

A size cap limits the damage of a flood of log messages but does not fix it, and a flood pushes the useful lines out of the file. For that reason, do not log once per file, per frame or per loop pass at the `info` level. In one 84 MB log, 78 MB came from a file watcher that set the same task phase on every pass. `TaskContext::set_phase` now logs only when the phase changes.

A file watcher must also not wake up in response to files that the engine itself writes. See `ENGINE_OUTPUT` in `watchers.rs`.

### A released game's logs

A released game writes to the player's data folder, which the gate does not read. Its logs take at most the project's **Log Limit** together (50 MB unless changed), and old ones are removed when the game starts. Its crash reports are limited to 20 files or 16 MiB. See [Logs and crash reports of released games](/docs/engine-dev/building/crash-reports).

## The derived-data cache

The folder `<project>/.pulsar/cache/derived` holds derived data: cooked textures, converted mesh geometry and fallback cuts. Its limit is set by `streaming.derived_cache_mb`, which defaults to 32768.

The stand-ins for far places of streaming levels, in `derived/squares/`, have a limit of their own: 8 GiB. Those that neither packaging nor Play in Editor used for longest are removed first, and packaging makes them again. See [Far places](/docs/engine-dev/scene-data/level-streaming#far-places).

The limit is applied when a project opens and also while it is open. When a write would pass the limit, the thread doing the writing removes the least recently used files until the folder is one sixteenth below the limit. Files that are currently memory-mapped stay until they are released, so the folder can be over its limit in the meantime. A write that would leave less than 2 GiB free on the disk is not made at all; the data stays in memory, and the log reports this once. Temporary files (`.*.tmp`) left behind by an interrupted write are removed at the next pruning that happens at least an hour after they were written.

## Vendors' files

The folder `external/` in the application data folder holds the files of other vendors that plugins need, downloaded once the person accepted their license, each version in its own folder. When the editor has loaded its plugins, `pulsar_project::external::prune_superseded` removes a version that no plugin asks for any more: not one built into or loaded by this editor, not one of a project whose plugins the person allowed, and not one of an allowed package in the open project. It removes only other versions of files that one of those plugins still lists, and only 30 days after the version was last asked for or first found superseded, because other engine installs and checkouts share the folder. A small file in each version folder, `~asked`, holds that time. If the list of plugins is empty, or an allowed project's descriptors cannot be read, nothing is removed. The acceptance of a license is remembered, so a version that is needed again is only downloaded again.

Files of a plugin that is no longer installed anywhere stay. Above 4 GiB the sweep warns.

## Downloaded language servers

The folder `tools/` in the application data folder holds the language servers that the person chose to download, shared by every project and Pulsar install. Each server has a folder of its own, with one folder for each version. After an install, `pulsar_language::managed` removes every version except the current one, the previous one and any that a server started from in the last 30 days. It removes the program first, so that a running program that Windows refuses to delete leaves its folder whole. An install that was interrupted leaves a folder whose name ends in `.partial`, which is removed when the editor starts. The footer menu of a server can remove its downloaded versions. Only versions that the server's `state.json` lists are ever removed. Above 2 GiB the sweep warns.

On Linux and macOS a running program can be deleted, so removing the downloaded versions there also removes one that a server is running from.

## Cells of a streaming level

A level that [streams](/docs/engine-dev/scene-data/level-streaming) keeps the objects of its far cells in one file while it plays, in `.pulsar/cache/level_cells/` of the project or in the player's cache folder of a packaged game. The file is about as large as those objects are in the level file. Its name is deleted as soon as the file is open and its space is freed when the level ends, however the program ends, so it does not accumulate. On a file system that refuses to delete an open file, it is deleted at the end of the level, and in a project the sweep removes a `*.tmp` file that a killed process left. A packaged game has no such sweep.

## Saves of split levels

Two things are written beside what a [split level](/docs/engine-dev/scene-data/level-files#saving) itself takes:

- **Locks.** At most 64 empty files in `pulsar_level_locks`, in the folder for temporary files.
- **Journals of saves that were not finished.** At most eight are kept for each level, each about as large as what that save changed. They belong to the user, so nothing deletes them.

## Driver pipeline cache

Helio, the renderer, saves the pipelines that the graphics driver has compiled in the file named by `PULSAR_PIPELINE_CACHE`, with one file per graphics API (`pipeline_cache.dx12.bin` and `pipeline_cache.vulkan.bin`). The location depends on what is running:

- The editor keeps its files in `<target>/pulsar/` or in the user cache folder.
- A game run from its project keeps them in `.pulsar/cache/`.
- A packaged game keeps them in the player's cache folder.

Each file is rewritten in place, through a `*.tmp` file and a rename, after a build that changed it. It is never larger than 384 MiB (`MAX_CACHE_FILE_BYTES` in `helio_core`); a larger file is removed and the cache starts again. Temporary files left by a killed process are removed at the next save once they are an hour old. Note that the editor's two folders lie outside the two roots that the gate reads.

## Packages

The files of a project's [packages](/docs/engine-dev/foundations/packages) are in `.pulsar/packages/`, at most 16 GiB of them. The package manager removes a folder that nothing locks and no editor holds. The repositories they were fetched from are in the application data folder, `packages/`, which the sweep keeps under 8 GiB. To check what a package's plugins compile, the game's crates are copied into `package_review/` there and removed when the check is done; the sweep keeps that folder under 256 MiB.

## Level copies

A file named `<level>.bak` may appear beside a level. It is the level as it was before the first editor save that put into it a class that older editors cannot read (`pulsar_class::records::NewerFormatClassRegistration`). There is at most one per level file, it is the size of that file, and it is never rewritten, so in kind it does not accumulate (the gate does not see project files). It belongs to the user, and nothing deletes it.

## Project backups

When a different engine version opens a project than the one in `.pulsar/engine.toml`, or the project has no such record, the loading screen first copies the project into `.pulsar/backups/<from>-to-<to>-<time>/` (`pulsar_project::engine_record`). The copy leaves out what the engine can make again (build output, the SDK mirror, caches, packages), version control folders and earlier backups. The newest three are kept, up to 20 GiB together, and the newest one stays whatever its size. Nothing inside the folder is indexed, watched or shared in a session.

A newer record also triggers a backup, because an older engine can drop what a newer one saved. Cloud projects are not checked. Two builds of one version number count as the same engine. Command-line tools that generate a project's files (`pulsar_package`) do not check the record.

## Generated files beside assets

Some generated files are written next to the assets they were made from, so that they can ship with them.

### Impostor atlases

An impostor atlas is a set of pre-rendered pictures of a mesh, used to draw it cheaply at a distance. The atlases are written by `meshes_component::impostor_store` beside the `.mesh` file they belong to, one file per mesh and set of materials (`tree.mesh.impostor`, `tree.mesh.<variant>.impostor`). Each is rewritten in place when the mesh, its materials or the bake settings change, so they never accumulate (the gate does not look in `assets/`).

The bake settings bound the size of one file: the 12x12 views are at most `bake_max_resolution` (448) texels a side. With the default texel size (`bake_texel_cm` of 5.5), the file for a 20 m tree is about 440 MB uncompressed, which is about 2.2 times the size of a fixed frame of 256. If the mesh's folder cannot be written, the atlas is kept in `.pulsar/cache/impostor/` instead. That folder is capped by `impostor_store::CACHE` at 16 GB and 1,024 files, enforced after each save.

### Clade files

Clade is the engine's system for drawing and storing plants. It produces several kinds of files, all of which are rewritten in place and therefore do not accumulate.

**Plant sources** (`.plantsrc`, defined in `helio_clade_format::source`) describe a plant's pieces and the transforms that place them. They are the input to the Clade cook, the step that turns a source into the data the renderer draws. They are the user's own assets, written beside the model they come from, or written by the species generator, through a `*.tmp` file and a rename. No budget ever deletes them. Each file is limited to `helio_clade_format::source::MAX_SOURCE_BYTES` (512 MiB), and both encoding and decoding refuse a larger one. For scale, a composed beech of 52 million triangles is 6.3 MB.

**Cooked plants** (`.clade`, defined in `helio_clade_format::cooked`) are written by the meshes' `clade_prepare` step, through `meshes_component::clade_store`, beside their source (for example `beech_B.plantsrc` becomes `beech_B.clade`), and they ship with it. A file is rewritten when the source, the cook revision or the cook options change. Each is limited to `helio_clade_format::cooked::MAX_ASSET_BYTES` (256 MiB), refused on both encode and decode; `beech_B` is 9.2 MB. If the source's folder cannot be written, the cooked file goes to `.pulsar/cache/clade/`, capped by `clade_store::CACHE` at 8 GiB and 1,024 files, enforced after each save.

**Cook reports** (`.cladereport`, `helio_clade_build::report`) are written by `clade_prepare` through `Store::report` beside the `.clade` file. Each is limited to `report::MAX_REPORT_BYTES` (16 MiB); `encode` truncates a longer report and sets a truncated flag. A report whose folder cannot be written goes to `.pulsar/cache/clade/` under the same `clade_store::CACHE`. A stored plant that loads keeps the report it already has.

**Plant edit layers** (`.plantedit`, `helio_clade_build::layer`) are written by the Clade editor beside the source, rewritten in place through a `*.tmp` file and a rename. A file above `layer::MAX_EDIT_BYTES` (16 MiB) is refused on both read and write.

### Data derived from a mesh

A mesh with no plant source beside it gets one derived from the mesh itself (`clade_store::source_for` and `derive`; the [Clade performance plan](/docs/engine-dev/geometry/clade-performance) records the design). Because everything derived this way can be made again from the mesh, all of it is kept in `.pulsar/cache/clade/` under the same cap, and `Store::save` enforces the cap for any file it writes there.

Each mesh has at most five files there, all named by the hash of the mesh's path in the project and each rewritten in place:

- the source (`.plantsrc`, limited by `MAX_SOURCE_BYTES`);
- its stamp (`.cladederived`, a few lines of text, at most 16 KiB);
- the cooked plant;
- the composed plant;
- the cook report.

If a derived cook fails the fidelity gate (the check that the cooked plant still looks like the mesh), only the stamp is left, recording the reason.

### Clade editor files

The Clade editor's viewport writes two files of a few kilobytes each in `.pulsar/cache/clade_preview/`: a layer containing one plant and the level that names it. They are named after the plant, rewritten in place, and held to 4 MiB and 64 files (`preview::CACHE`) after each write. The editor's layout is a single file under 200 bytes, `configs/clade_editor_view.json`, also rewritten in place.

The editor also saves pictures of whole trees (`clade_editor::pictures`): the plant seen at a distance, its original mesh, and the difference between them. These are files in `.pulsar/thumbnails/` named `clade-<hash>.png`, each a few hundred kilobytes at most, and they fall under that folder's own budget of 256 MB and 20,000 entries. There are at most 38 pictures for each plant and size. Each name is a hash of the plant's bytes, its textures and its original, so a changed plant writes new pictures and the sweep removes the old ones. Pictures of individual parts are drawn faster than a file can be read, so they are never written. The file drawer's own 128-pixel thumbnail of a `.clade` or `.plantsrc` file (`clade_editor::thumbnail`) is one more file of the shared thumbnail service, under the same budget.

## Assets unpacked by a packaged game

A packaged game unpacks its assets once for the loaders that open files by path (`ContentRoot::asset_root`). On Linux they go to `~/.cache/pulsar-asset-cache`, one folder for each build of each game. That directory is not emptied at a restart, so a game removes all but the four used last as it starts. On Windows and macOS they stay in the system temporary directory.

## Build recordings

The editor records what its builds do in `.pulsar/nebula/`, as described on the [Nebula](/docs/engine-dev/foundations/nebula) page. The sweep holds the folder to 1 GiB and 64 files. It keeps the three newest recordings, and it does not delete a file that was written in the last hour. The folder is also swept before each new recording. The recorder starts a new file when one passes 128 MiB. Without a project, the recordings go to the temporary folder, which is swept only before each new recording.

## Limits not yet covered

The folder `.pulsar/profiling/` is only warned about, because the recordings in it belong to the user. Older SQLite recordings (`.db`) are far larger than the current `.pprec` format.

Build output (`target/`) is handled separately. See the section "Disk and target directories" in the engine repository's `AGENTS.md`.

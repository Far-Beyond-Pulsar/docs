---
title: "Filesystem"
description: "This page explains the virtual filesystem through which the engine, editor and plugins read and write every file."
order: 5
lastUpdated: "2026-12-29"
---

A Pulsar project does not have to live on your own disk. It can be a local folder, a project on a remote server, or a project shared by a collaborator over a peer-to-peer connection. To make all of these behave the same way, every file that the engine, the editor and the plugins read or write goes through one module, `engine_fs::virtual_fs`, often called the VFS (virtual filesystem). This page explains how the VFS works, how plugins contribute folders to it, and why direct use of Rust's `std::fs` is banned.

For example, a plugin reads `textures/brick.png`. In your project this is a file on your disk. For a colleague who joined your session it comes over the network. In the finished game it is a piece in the middle of a 2 GB pak file. In a project that got the texture from a package, it is under `plugins/acme.bricks/` and may not be changed. The line of code is the same in all four cases:

```rust
let bytes = engine_fs::virtual_fs::read_file("textures/brick.png")?;
```

With `std::fs::read` it would work on your computer and fail in the other three, and you would find out only when somebody else tries. This is the reason for the ban.

## How the virtual filesystem works

The VFS does two things. It routes each request to the active **provider**, which is the backend that actually stores the files, and it lays read-only **mounts** on top of that provider. A mount is a folder whose content comes from somewhere else, such as a plugin.

`std::fs`, and the methods of Rust's `Path` type that query the disk, are disallowed across the whole workspace. The section [The rule: no `std::fs`](#the-rule-no-stdfs) explains how this is enforced.

### The provider trait

A provider implements the `FsProvider` trait:

```rust
pub trait FsProvider: Send + Sync + 'static {
    fn read_file(&self, path: &Path) -> Result<Vec<u8>>;
    fn read_file_prefix(&self, path: &Path, len: usize) -> Result<Vec<u8>>;
    fn write_file(&self, path: &Path, content: &[u8]) -> Result<()>;
    fn write_file_atomically(&self, path: &Path, content: &[u8]) -> Result<()>;
    fn change_files(&self, write: &[(PathBuf, &[u8])], delete: &[PathBuf]) -> Result<()>;
    fn create_file(&self, path: &Path, content: &[u8]) -> Result<()>;
    fn create_executable_file(&self, path: &Path, content: &[u8]) -> Result<()>;
    fn append_file(&self, path: &Path, content: &[u8]) -> Result<()>;
    fn copy(&self, from: &Path, to: &Path) -> Result<()>;
    fn open_read(&self, path: &Path) -> Result<Box<dyn ReadSeek>>;
    fn open_write_stream(&self, path: &Path) -> Result<Option<Box<dyn Write + Send>>>;
    fn delete_path(&self, path: &Path) -> Result<()>;
    fn rename(&self, from: &Path, to: &Path) -> Result<()>;
    fn list_dir(&self, path: &Path) -> Result<Vec<FsEntry>>;
    fn create_dir_all(&self, path: &Path) -> Result<()>;
    fn exists(&self, path: &Path) -> Result<bool>;
    fn metadata(&self, path: &Path) -> Result<FsMetadata>;
    fn canonicalize(&self, path: &Path) -> Result<PathBuf>;
    fn is_symlink(&self, path: &Path) -> Result<bool>;
    fn manifest(&self, path: &Path) -> Result<Vec<ManifestEntry>>;
    fn is_remote(&self) -> bool { false }
    fn label(&self) -> &str { "Local" }
}
```

Some of the newer operations have default implementations built on the core ones, so that a provider does not have to write them. By default `append_file` reads and rewrites the whole file, `open_read` reads the file into memory, and `open_write_stream` returns `None`, in which case `virtual_fs::open_write` buffers the data and writes it when `finish` is called. The local provider performs each of these operations in place.

These providers store or fetch the files:

| Provider | Module | Used for |
|---|---|---|
| `LocalFsProvider` | `engine_fs::providers::local` | The local disk, with an optional sandbox root |
| `RemoteFsProvider` | `engine_fs::providers::remote` | The `pulsar-studio` HTTP API |
| `P2pFsProvider` | `engine_fs::providers::p2p` | Peer-to-peer multiplayer sessions |
| `PackagedFsProvider` | `engine_fs::providers::packaged` | A web game's content, fetched before the start and held in memory |
| `ContentFsProvider` | `pulsar_content` | The pak files of a finished game |

One more, `MountedFs`, is the layer that puts the mounts on top of whichever of these is active.

A provider created with `LocalFsProvider::with_root(path)` canonicalizes every path (reduces it to one standard form) and rejects any path that tries to escape the root.

### The free functions

Most code does not call a provider directly. It calls the free functions in `virtual_fs`, which forward to the active provider:

```rust
engine_fs::virtual_fs::set_provider(provider);   // swap the backend; mounts stay
engine_fs::virtual_fs::read_file(path) / read_to_string(path) / read_file_prefix(path, n)
engine_fs::virtual_fs::save_file(path, bytes)     // whole, or as it was: what somebody would miss
engine_fs::virtual_fs::write_file(path, bytes) / write_file_atomically / create_file / append_file
engine_fs::virtual_fs::change_files(write, delete)  // many files, each whole or not at all
engine_fs::virtual_fs::open_read(path)            // Box<dyn Read + Seek>
engine_fs::virtual_fs::open_write(path)           // FsWriter: write, then finish()
engine_fs::virtual_fs::copy(from, to) / rename(from, to) / delete_path(path)
engine_fs::virtual_fs::list_dir(path) / create_dir_all(path) / manifest(path)
engine_fs::virtual_fs::exists(path) / metadata(path) / is_file / is_dir / canonicalize / is_symlink
engine_fs::virtual_fs::find_by_extension(root, ext)
engine_fs::virtual_fs::provider()                 // the active provider, mounts composed
```

### Save what somebody would miss with `save_file`

`write_file` empties the file and then fills it. When the program is killed or the disk is full in between, the file is empty or cut, and the old content is gone too. For project settings, a class or an asset that means lost work.

`save_file` writes the new content under a temporary name beside the file, waits until it is on the disk, and then gives it the file's name. At any moment the file holds all of the old content or all of the new. A link stays a link, and on Linux and macOS the file keeps its permissions. A read-only file is not replaced. A remote project and a peer-to-peer session have no such operation, so there `save_file` writes as `write_file` does.

Use `write_file` only for what can be made again, such as a cache, a log or a picture that was just taken. A test, `whole_files_gate.rs` in `engine_fs`, reads the source code of the core, the editor, the subsystems and the plugins. It fails when a file calls `write_file` and is not in `architecture/plain-writes-allowed.txt`, where each line says why the written file can be lost. That list may only shrink.

`write_file_atomically` is the same write without the fallback: it returns an error where the provider cannot replace a file in one step.

When one file says that another is up to date, `save_file` alone is not enough, because the program can also stop between the two files. Withdraw the statement first, then write the file, then make the statement again. The tests `killed_compile.rs` in `pulsar_class` and `import_killed.rs` in the meshes plugin kill a compile and an import many times and check what is left.

### Change many files

`change_files` replaces and removes many files with few flushes on a local NTFS disk. Each file is whole or as it was; the set as a whole can be half done. On Windows, anywhere but on such a disk, a removed file can come back after a loss of power.

Each free function takes its own copy of the active layer out of the lock that guards it before calling into it. This means that a provider whose events call back into the VFS, such as the file index refreshing a path, cannot deadlock.

These functions should not be called on the UI thread, where they are reported as blocking calls (see [editor tasks](/docs/engine-dev/foundations/editor-tasks)).

## Shared editing sessions

In a project-wide editing session, several people work on the same project. `engine_fs::sync` is the file synchronisation behind these sessions (the design document is [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions), section 7.2, "Engine API").

For each project file, `engine_fs::sync_status::store()` reports whether this machine is the authority for the file, has a matching copy, lacks it, is transferring it, is ahead or is in conflict, and who is working on it. Outside a session the store is empty. The file manager (`ui_file_manager`) displays this status, and `engine_fs::sync` feeds it from the session's `Replica` (`crates/editor/project_session/src/sync.rs`).

A session adds two behaviours to any write of a shared path. A participant whose copy is not synchronised is refused (`sync::is_edit_locked`), and every accepted write is atomic and is queued to be sent to the others. Outside a session these checks cost one atomic load. The sync system itself writes through `LocalFsProvider` and keeps whatever it replaces in `.pulsar/trash/sync/`.

## Plugin folders

A plugin can **provide files** to every project, such as content packs, templates or default items like the engine's gameplay-role traits. To do so, it registers an `engine_fs::FileProvider` from its root crate (a contribution in the category `fs.file_providers`, recorded with the origin plugin). Every project then shows a folder for that plugin under a virtual `plugins/` folder at the project root (`engine_fs::virtual_fs::mounts`). The feature is opt-in: a plugin that registers no provider has no folder, and the folder of a disabled or absent plugin disappears. The engine provides its own files in the same way, at `plugins/Pulsar/`.

### Folder names

**The visible folder name is the plugin's display name (`PluginDescriptor.name`), and the plugin ID is accepted as a legacy alias.** Folders therefore look like `plugins/Default Pipelines/`, `plugins/Blueprints/` and `plugins/Pulsar/`. Listings, manifests, the file index, `mount_of`, file events and the package snapshot all use the display name.

The ID form (for example `plugins/pulsar.default_pipelines/` or `plugins/pulsar/`) still resolves to the same folder, ignoring case, so that stored references such as a level's pipeline ID, or a trait path inside an implementer, keep working. `virtual_fs::canonical_mount_path` rewrites either spelling to the visible one, `mount_owner_id` maps a folder name back to the plugin ID, and the trait database canonicalizes the paths it is asked about. Everywhere else the owner remains identified by its ID, including `PluginFolder::owner`, `.pulsar/plugins/<id>/` and the trait namespace. `PluginFolder::segment` is the visible name.

Sometimes the display name cannot be used, and the folder falls back to the plugin ID. This happens when the name is not a valid path segment (it contains separators, any of `: * ? " < > |` or control characters, has a leading or trailing dot, is a Windows device name, or is longer than 80 characters), or when another installed plugin, or the engine, shares it as a name or ID in any letter case. The names are computed over the whole installed set (`virtual_fs::folder_segments`), so a folder keeps its name as plugins are enabled and disabled. Write new paths with the visible name; IDs in old data are fine.

### Filling the folder

**The plugin owns its folder and can fill it from any source.** When the folder is first mounted, the engine calls the registration's `open` function with a `PluginFolder`. This value is a *capability*: possessing it is what permits changing the folder, only `engine_fs` can create it, and it is given to the owner alone.

`open` returns the folder's `FolderSource`, a read-only trait that the plugin implements over whatever it likes. Each call names the project that is asking, so a source can present one set of files to every project or different files to each. The files might be embedded in the plugin's library (one option is the `embedded_files!` macro), generated or downloaded data, or the plugin's own cache.

While the engine runs, the plugin can create, write and delete any files and folders in its own folder. It reports each change with `PluginFolder::changed` (or `changed_in` for a single project), which emits the file event that the file drawer and the project watcher listen for.

Two ready-made sources are available:

- `MemoryFolder` keeps files in memory and is the same for every project. It starts with whatever the plugin puts into it (`MemoryFolder::with_files(folder, embedded)`), changes through `write`, `create_dir_all` and `delete`, reports each change itself, and is gone when the program exits.
- `CacheFolder` is kept per project, in `<project>/.pulsar/plugins/<id>/`. This is derived data that version control ignores, like the rest of `.pulsar/`. It is written through the project's own provider, so a remote project keeps it too, and its write operations take the project and report themselves. Anything a plugin writes while running and wants to find again next session belongs here.

```rust
fn open(folder: engine_fs::PluginFolder) -> std::sync::Arc<dyn engine_fs::FolderSource> {
    let files = std::sync::Arc::new(engine_fs::MemoryFolder::with_files(
        folder,
        engine_fs::embedded_files!("content": "traits/light_source.trait.json"),
    ));
    FILES.set(files.clone()).ok(); // to write into it later: FILES.get().unwrap().write(..)
    files
}
inventory::submit! {
    engine_fs::FileProvider {
        origin: pulsar_plugins::origin!(),
        open,
        in_game: engine_fs::InGame::Snapshot,
    }
}
```

**A source never blocks.** Every `FolderSource` method must answer from what the source already holds, because the VFS may call it from any thread, including the UI thread. A slow fetch, such as a download or a generator, runs on the plugin's own task and announces its results through `PluginFolder::changed`. The VFS holds none of its locks while it calls a source (the active layer is cloned out of its lock, and the project table is released before the folders are asked).

### Who may write

**A plugin folder is the plugin's content, not the project's.** A user who wants to own or change one of its files copies it into the project, which counts as reading it from the plugin folder.

**Nobody else writes there.** Every VFS call passes through a layer called `MountedFs`. Paths under `plugins/` are answered by the owners' sources, and everything else goes to the active provider, so the folders look the same whether the project is local, remote or peer-to-peer. Writing, creating, appending, deleting or renaming anything under `plugins/` through the VFS fails with `engine_fs::ReadOnlyMount { mount, path }` inside the `anyhow::Error` (test for it with `virtual_fs::is_read_only(&error)`). This applies to every caller, whether the editor, another plugin or a script. Only the owner's capability can change a folder; a name typed by a caller never can.

The capability prevents accidental writes, but it is not a security sandbox, because a native plugin runs inside the same process as the engine.

A project's mounts are set up with `virtual_fs::mount_project(root)`. This is called by `engine_state::set_project_path` in the editor, by `open_project_file_index` (the loading screen indexes the project before the editor publishes it), and by the trait index's `load`, `rebuild` and `live` functions, so that a game's runtime and tests get the mounts too. A root and its canonical form (the verbatim `\\?\` form on Windows) count as the same project. `virtual_fs::mount_of(path)` names the plugin folder that a path is in, which the file drawer uses to show the read-only state.

If a project has a real `plugins/` folder on disk, the virtual one hides it, and the problem is reported (`virtual_fs::mount_problems(root)`). It is logged when the project is mounted and shown as a banner above the files in the file drawer.

The cost of the mount layer is a lookup over the mounted project roots on each call, and there is usually only one. The design follows the common idea of opt-in mount points layered over a file system, with the difference that the source of each folder is a plugin rather than a directory.

## Package folders

A project can also show the files of a directory on disk under `plugins/`, as `plugins/<package id>/`. Unlike a plugin's folder, which every mounted project gets from the enabled plugins, a package folder belongs to one project and can be added and removed while that project is open. `virtual_fs::set_package_mounts(project, mounts)` sets the whole set at once: what is new appears, what is left out goes, and each change is reported as a file event. It changes nothing when any entry is unusable, for instance when an installed plugin's folder already has the name.

A package folder is read-only unless its mount says it is writable, which is allowed only for a directory inside the project (a [`path` package](packages.md#packages-you-are-writing-path-packages)). Its files are streamed from where they lie (`virtual_fs::open_read`, `virtual_fs::open_disk_file`). Nothing outside the mounted directory can be reached through it: a path with a `..` component is refused, and so is one that a symbolic link or junction leads out of the directory. Listings leave links out.

A packaged game serves the package folders that the packager listed in `plugins/packages.list`, from the game's own content.

Each plugin library has its own copy of `engine_fs`. The editor hands every library its table of mounted projects and packages before the library's code runs, so a path under `plugins/` reads the same everywhere.

## Packaging

Packaging is the process of building the files that ship with a game. A shipped game needs to see the same plugin files as the editor did, without depending on how the editor's plugin obtained them (for instance by downloading or generating them).

For this reason the packager writes a snapshot of every plugin folder whose provider declares `InGame::Snapshot`, which is the default, into the package. It does this with `virtual_fs::plugin_snapshot(project)`, after activating the project's plugin list, and places the files at `plugins/<visible name>/...`. A packaged game serves each such folder from the snapshot, read-only, without calling the plugin (`virtual_fs::serve_packaged_folders(content_root)`, called by `pulsar_content::ContentRoot::install`). Snapshot reads use the package's content root even when a standalone startup points the engine's project path at an extracted asset cache. A package made before the folders were named by display name, holding `plugins/<id>/`, can still be read.

A plugin that builds its folder inside the game as well declares `InGame::Live`. The engine's own folder does this, because its traits are embedded in every binary.

### Cooking assets

Cooking converts assets into their package-ready form. During cooking, the handler registered for each file type returns a `CookOutput` containing the package-ready files plus the paths of the assets that this asset references directly. The packager follows these references with an iterative queue until it has the full set of reachable assets. Visited asset IDs deduplicate shared references and stop cycles, and there is no configured depth limit. An asset made of a folder is resolved and copied as one unit. For example, the native mesh handlers report their assigned materials and the material graph handlers report the textures they sample, so those are cooked transitively as well.

## The rule: no `std::fs`

If any code reads the disk directly, it silently breaks remote and peer-to-peer projects. The ban on `std::fs` prevents this.

The `clippy.toml` file at the root (Clippy is Rust's linting tool) lists the following as `disallowed-methods`: the functions of `std::fs`, `File::open` and `File::create`, `OpenOptions::open`, the `Path` methods that query the disk (`exists`, `is_file`, `is_dir`, `metadata`, `read_dir`, `canonicalize` and others), the same functions in `tokio::fs`, and the file mappings of `memmap2`. Continuous integration (CI) denies this lint for every library and binary in the workspace, whether or not a crate inherits `[workspace.lints]`. Tests (including `#[cfg(test)]` modules), benchmarks and examples may use the disk, and CI lints them with this one lint allowed.

### Exceptions

Code that really must touch the disk says `#[allow(clippy::disallowed_methods)]`, and its file is listed, with a reason, in `architecture/std-fs-allowed.txt`. That list may only shrink. The legitimate cases are the local provider, build scripts, and tools that work on the real machine, such as the packager's output, the native-library loader and the engine's own installation.

Clippy cannot tell that someone has lifted the ban, so a second check reads the source code: `tools/repo_check`, run as `cargo repo-check fs` by `just arch` and by CI's "layer gate" job. Helio runs its own `check_fs.py` with the same rules. The check fails in these cases:

- An attribute lifts the ban in a file that is not listed. This includes `allow`, `expect` or `warn` of the lint itself, of `clippy::all`, of `clippy::style` or of `warnings`.
- A listed file no longer lifts the ban.
- A `clippy.toml` overrides the root one outside the trees named under `[fs]` in `architecture/layers.toml`.
- A method is missing from the root `clippy.toml`.

Code that allows a whole lint group for some other reason, such as generated scripts, restores the ban with `#[deny(clippy::disallowed_methods)]`.

Helio has the same ban, with its own list and the same gate. Its host passes it bytes or readers rather than paths.

### The user interface framework

The crates under `crates/ui` (`wgpui`, `wgpui-base` and `wgpui-component`) are outside the rule. They form a general user interface framework kept in its own repositories, below the engine. They cannot depend on `engine_fs`, and the files they open on their own belong to the machine: theme files and state, the editor's per-user settings, a dictionary and the single-instance lock.

What matters is that a project's file never reaches the framework as a path, because the framework would open that path on the local disk. The root `clippy.toml` therefore bans the framework functions that take a path (`gpui::Resource::Path`, `Svg::external_path`, `CodeEditor::load_file` and `save`, and `UiParser::parse_file` and `parse_document`). Instead, read the bytes through `virtual_fs` and hand the framework an `Image` or the text, as the widget editor's `ProjectImage` does. One gap remains that Clippy cannot express: `img()` also converts a `Path` or `PathBuf`. Do not pass it one.

### Files that belong to the machine

Some files belong to the machine rather than to any project: the user's configuration and credentials, the editor's logs, the Downloads folder, profiling databases and libgit2's checkouts. Access these by naming `engine_fs::LocalFsProvider` explicitly. Using the physical layer directly ensures that the provider of a remote or peer-to-peer project never captures them.

## Choosing files in the editor

`ui_common::file_picker::pick(title, options, cx).await` returns the selected paths, or `None` if the user cancels. Open the picker on the UI thread, then await the returned future in the caller's UI continuation. The File Manager serves as the picker, using its existing window, contents pane, sorting and view modes in a read-only picking mode. The picker's sidebar groups bookmarks, locations, volumes and recent folders. Bookmarks are saved in the File Manager's preferences, and the list of recent folders lasts for the editor session. A sandboxed picker shows the project root and shortcuts within the sandbox. The module `engine_fs::picker` handles scoped listing and validates selections.

The options control where the user may browse and what may be chosen:

- `Scope::Sandboxed(root)` browses the active project's filesystem within the given root, including virtual mounts. Local paths are checked against the canonical root before navigation and again before confirmation.
- `Scope::Unsandboxed` browses the whole machine through `LocalFsProvider`. Use it for sources such as external imports and tools local to the machine.
- `Selection::files(["png", "jpg"])` accepts either extension, ignoring case, and `Selection::Files(Vec::new())` accepts all files. `Selection::Folders` selects folders, and `Selection::FilesAndFolders` selects either. Entries that do not match stay visible but dimmed, and double-clicking a folder browses into it.
- `Options::multiple` enables multiple selection with Ctrl or Cmd and Shift.

The editor installs this window for GPUI's existing `prompt_for_paths` calls. Use the typed entry point when the caller needs to supply a sandbox or file filters.

## File change events

Changes that the editor makes to files are broadcast over a `tokio::sync::broadcast` channel, so that other parts can react to them:

```rust
pub struct FsEvent { pub path: PathBuf, pub kind: FsChangeKind, pub source: FsEventSource }
engine_fs::subscribe() -> broadcast::Receiver<FsEvent>;
engine_fs::events::emit(path, kind) / emit_remote(path, kind) / emit_move(from, to, source)
```

## The project file index

For local projects, `engine_fs::open_project_file_index(project_root)` returns a `ProjectFileIndex`, a disposable SQLite database at `.pulsar/cache/files.db` that is shared by the whole process. The loading screen fills it and reconciles it from `virtual_fs::manifest`, including the mounts.

![The Files drawer listing the top folder of a project](/docs/assets/editor-tour/06-files.webp)

*The Files drawer of a project.*

For each file the index stores the project-relative path, name, extension, registered file type, whether it is a directory, size and modification time. The file type comes from `engine_fs::FileTypeClassifier` registrations. The editor's file-type registry (`plugin_manager`) submits one; without it, files are indexed with no type. Search the index with `FileIndexQuery`.

The index also maps stable asset IDs to paths. `record_asset_id` and `paths_for_asset_id` store IDs that plugins define, and `.pulsar/asset_ids.json` is the durable record of them. Runtime component crates resolve asset GUIDs (globally unique identifiers) through this mechanism. A single resolver for packaged games is tracked as Pulsar-Native#1601. A manifest entry for a file that the index does not list (such as one under `target/`, which the manifest skips) is not restored when the project opens, because `asset_ids.path` refers to `files.path`. A failed attempt to open the index is remembered for 30 seconds, so that callers on rendering paths do not rescan the project every frame.

An ID finds a file only when one file claims it. When two do, the lookup returns nothing and the log names both. Files under `.pulsar/trash/` claim no ID: the sources a convert-in-place import replaced and the files a deletion or a session sync kept there often carry the ID of a file that is still in use. The index keeps their rows, so a file moved back out of the trash has its ID again.

A project's own file also takes an ID over from a file under `plugins/` with the same ID and kind. A copy of a plugin's or package's asset in the project therefore stands in for the original: everything that names the asset gets the copy, and removing the copy gives the ID back to the original.

### The watcher

Opening the index starts the project's file watcher (`engine_fs::watchers`). It keeps the index current when files change outside the engine, and it publishes an `AssetUpdated` event for each changed file that a plugin names a kind for (`engine_fs::AssetChangeKind`): the animation plugin's animation files, and the materials plugin's images and materials.

The watcher also tries to keep asset IDs attached to files that are moved or renamed outside the engine. This behaviour has not yet been verified by running the engine.

- A removal, or the old name of a rename, is held for 500 ms (`REMOVAL_GRACE`) before its IDs are dropped. A new name in the same folder is joined with it into a single move, since Windows reports a rename as two events. A creation in another folder is joined too if its size and time of writing match what the index recorded (`ProjectFileIndex::holds_same_content`; for a moved folder every indexed file below it must match). The creation must either have the same file name or, for a move that also renamed the file, correspond to the only held removal of the same extension that matches.
- A save that renames the original to a backup and writes a new file, or that renames a temporary file over an asset, leaves the IDs where they are.

A plugin's sample tree under `plugins/**/examples` is shown read-only below the project and is not project content. `engine_fs::is_plugin_examples_path` keeps it out of the import scan (`asset_import::scan`). This has also not yet been verified by a run.

## What `engine_fs` no longer contains

`engine_fs` once had an `editor` feature that pulled user interface code into game builds. The feature has been removed, and with it every dependency path from the game library to GPUI (`cargo tree -p pulsar_game -e normal -i gpui-ce` prints nothing). `EngineFs`, `ProjectScanner`, `AssetOperations`, `templates`, `AssetIndex`, `UserTypeRegistry` and a second watcher had no live callers and were deleted. The thumbnail service now lives in `ui_common::thumbnails`, and the chat assistant's file tools in `agent_chat_tools::fs_tools`. Traits, the trait index and roles belong to the `pulsar_traits` crate, described on the [traits page](/docs/engine-dev/gameplay/traits).

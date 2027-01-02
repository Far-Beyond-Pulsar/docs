---
title: "What a build includes"
description: "How a build chooses the levels, classes and assets it ships, how to add files it cannot find, and the record that says why each one ships."
order: 51
lastUpdated: "2026-12-30"
---

A packaged game should ship exactly what its levels can reach, say why each item is there, and fail with a clear reason when a reachable item cannot be cooked. Most of that is true today. This page describes how the build chooses, how a project adds files that the build cannot find, and what is not built yet. For the mechanics of cooking and packing, see [Building a game](/docs/engine-dev/building/game-build).

For example, your project has 3 GB of assets, and the game uses 800 MB of them. If everything ships, players download 2.2 GB for nothing. If too little ships, a door is invisible in the finished game although it is there in the editor. To get this right, the cook has to follow references: the level names a door class, the class names a mesh, the mesh names a material and the material names two textures. A script that builds the name of a texture while the game runs, such as `"door_" + number`, breaks the chain, and no program can follow it. The project has to name such files itself.

## What ships today

**Levels** are selected by reference. `pulsar_package` cooks the levels that the project lists (Project Settings > Game), the startup level, and then every level that those levels or their classes show through a level display (sublevel) component, at any depth. A listed level that does not exist is reported and left out. A startup level that does not exist is an error, and a project with no startup level gets a warning.

![The Game page of Project Settings with the Default Level and Included Levels settings](/docs/assets/project-settings/02-game-page.webp)

*The default level and the included levels decide what is packed.*

**Classes** are not yet selected by reference. The cook compiles and validates every class it finds in the project's class registry. Two safeguards reduce false failures:

- The sample classes under a plugin's `examples/` folder are not project content and are left out of the registry.
- Two classes with the same name are one error that names the folders, because the runtime keys classes by name.

Validation links classes the same way the game does: it runs each plugin's game-session setup hooks (so events declared from project data, such as the input plugin's one event set per action, exist), registers component events, declares every module's events, and then links each class.

**Assets** are found by walking what already ships, starting with the cooked levels, the prefabs and the scripts of the classes.

- **In a level or prefab**, a string names an asset when it is an asset id, when its key is in `ASSET_KEYS` (`crates/core/pulsar_package/src/cook.rs`) or ends in `_asset`, or when its value is a path to an asset. The type of the file decides what counts as such a path, not the name of the key: a registered file type counts, and so does any other file of the project that exists, such as a light's `.ies` profile. A component therefore needs no special key. Levels, render graphs, the files of a class (a level's roles name them) and text that a person writes, such as code and notes, do not count.
- **In an asset**, the cook handler of the file type says what the asset needs, or a reader that a plugin registers for it (`pulsar_content`): an `AssetReferenceReader`, a `PathFileReader` or an `AssetIdReader`. For example, a sprite asks for the sheet image beside it, a `.mesh` file names its materials, a `.foliage` file names the meshes and materials of its plants, and a `.sequence` file names the clips and other sequences that it plays. When nothing knows the format and the file holds JSON, the cook follows each string that is the path of an existing file, in the project or beside the asset. A `.gltf` model ships its buffers and images in this way. A file that is not JSON and has no reader ships alone, and the build cannot warn about what it names. A plugin with a binary format that names assets must therefore register an `AssetReferenceReader`.
- **In a script**, a string counts when it is an asset id, or the project path of an existing file with the extension of an asset or of a registered file type. Trait files and paths in a plugin's own folder do not count. A level that a script names does not ship by that alone, and the build gives a warning when the level is left out.

A path with a folder in it whose file is missing gives a warning when its type is a known one.

**The project can ask for files.** The packager cannot find a name that a script puts together while the game runs, or one that only Rust code holds. The setting **Always Include** (Project Settings > Game, `always_include` in `Pulsar/project.json`) lists what ships anyway. Each entry is the project path of a file or folder, or a pattern, where `*` stands for any part of one name and `**` for any folders:

```json
{ "always_include": ["assets/doors/door_*.png", "assets/ui/**", "data/items.csv"] }
```

What an entry names ships with everything it needs. A level that it names is cooked like an included level. An entry that matches no file gives a warning. The files ship under `assets/`, where the engine also looks for a path that names no file in the project itself. The code is in `crates/core/pulsar_package/src/always.rs`.

**Files of packages** (`plugins/<package id>/`) all ship at first, because a script may name any of them. The project setting **Ship Only Used Package Files** (Project Settings > Game, `only_used_package_files` in `Pulsar/project.json`) treats them like the project's own files instead: only the assets that the walk above reaches ship, and the game then has each of them once, under `assets/`. With the setting off, a package file that a level uses ships twice, as the package has it and as it was cooked.

## Why a file ships

Each cook writes `.pulsar/build/cook/graph.json`, which says why each level and asset is in the game. Look there when a file is missing from a game, or when a large file is in it and you do not know why.

```json
{
  "items": {
    "assets/sprites/hero.sheet.png": [
      { "from": "assets/sprites/hero.sprite", "role": "hard" }
    ],
    "assets/doors/door_1.png": [
      { "from": "Pulsar/project.json", "role": "hard", "via": "always_include assets/doors/door_*.png" }
    ]
  },
  "missing": [
    { "named_by": "scenes/main.level.objects[4].props.effect", "value": "effects/gone.particles" }
  ]
}
```

- `from` is the level, class, asset or settings file that names the item, and `via` is the field.
- A `hard` reference is needed to load. A `soft` one is a text in a script or a setting, which may use it for something else.
- A file that names an item several times is listed once, with the first place, so the record stays small for a level that places one mesh a thousand times.
- Input actions and mappings are not in the record.

The cook makes the graph from the files on every build (`crates/core/pulsar_package/src/graph.rs`). It never reads an editor's cache, so a build is correct whatever the editor did.

## Not built yet

- **Classes by reference.** Every class of the project is compiled and ships, with the assets it names, whether or not a level uses it. A build is therefore larger than it must be, but does not miss a class that a script spawns by name.
- **Script references by parameter.** Natives would declare which of their parameters name a class, a level or an asset, and the cook would follow the constants given to them instead of every string of a module. It could then also report a name that is put together at run time and ask for an Always Include entry.
- **References in Rust code.** The packager does not read them.
- **One graph for the editor and the cook.** "Used By" in the editor still has its own search (below).
- **An incremental cook** that keeps the output of each item, keyed by a hash of its source and the version of its handler.

The animation editor already extracts asset references for the file index, but only when it opens or saves an asset, which is why the cook cannot trust that index.

The editor's **Show References** view and its delete warning do not use the cook's graph. `pulsar_content::references` searches the project's files. It keeps what each file names in memory, for one project at a time, as hashes of the strings. Each search still looks at the size and time of every file and reads again what changed, so it does not depend on a file event arriving. A file whose time may not show another change yet is not kept. The file browser reads the project ahead, when it opens. It counts a string that is another file's id or path, and what an `AssetIdReader` or `AssetReferenceReader` lists for a binary file, and it adds the edges recorded in `asset_deps`. It therefore needs no extractor for a format to be seen. It can list more than the cook would ship, because it does not look at what key a string has.

A rename or a move in the file browser uses the same search. A reference by id needs no change, since the id goes along with its file. A reference by path does, so `pulsar_content::MovedReferences` finds the files that name the old path before the move, and writes the new path into them after it. Only the strings that are the path change, and they keep the way they were written (below `assets/` or not, with `/` or `\`, or in full); every other byte of the file stays. A file that places a class by its name alone, a binary file and a file that cannot be written are left, and the editor lists them.

An open document would write the old path back with its next save. `ui_common::file_tabs` therefore refuses the move while an editor has a user of the file open. The level editor is the exception: it follows its files, so a level only has to be saved first when it has unsaved changes.

---
title: "What a build includes"
description: "How a build chooses the levels, classes and assets it ships, and the planned reference graph that is not built yet."
order: 51
lastUpdated: "2026-12-30"
---

A packaged game should ship exactly what its levels can reach, say why each item is there, and fail with a clear reason when a reachable item cannot be cooked. Today only part of that is true. This page describes the current selection rules and the design that would complete them. For the mechanics of cooking and packing, see [Building a game](/docs/engine-dev/building/game-build).

For example, your project has 3 GB of assets, and the game uses 800 MB of them. If everything ships, players download 2.2 GB for nothing. If too little ships, a door is invisible in the finished game although it is there in the editor. To get this right, the cook has to follow references: the level names a door class, the class names a mesh, the mesh names a material and the material names two textures. A script that builds the name of a texture while the game runs, such as `"door_" + number`, breaks the chain, and no program can follow it.

## What ships today

**Levels** are selected by reference. `pulsar_package` cooks the levels that the project lists (Project Settings > Game), the startup level, and then every level that those levels or their classes show through a level display (sublevel) component, at any depth. A listed level that does not exist is reported and left out. A startup level that does not exist is an error, and a project with no startup level gets a warning.

![The Game page of Project Settings with the Default Level and Included Levels settings](/docs/assets/project-settings/02-game-page.png)

*The default level and the included levels decide what is packed.*

**Classes** are not yet selected by reference. The cook compiles and validates every class it finds in the project's class registry. Two safeguards reduce false failures:

- The sample classes under a plugin's `examples/` folder are not project content and are left out of the registry.
- Two classes with the same name are one error that names the folders, because the runtime keys classes by name.

Validation links classes the same way the game does: it runs each plugin's game-session setup hooks (so events declared from project data, such as the input plugin's one event set per action, exist), registers component events, declares every module's events, and then links each class.

**Assets** are found by walking cooked levels and prefabs, and the string constants and variable defaults of compiled scripts. In a level or prefab, a string is treated as an asset reference when its key is in `ASSET_KEYS` (`crates/core/pulsar_package/src/cook.rs`), ends in `_asset`, or its value has an asset file extension. A plugin whose components name files of its own by path registers a `PathFileReader` (`pulsar_content`) for their extension. The cook then ships each such file that a level names, together with the files it names in turn. The sequencer does this for `.sequence` files, so the clips and other sequences that a sequence plays ship with it. References inside assets (a material's textures, a mesh's materials, an animation graph's clips) are followed only as far as the specific cook handlers do, so an asset that nothing names directly may be left out. In a script, a string counts when it is an asset id, or the project path of an existing file with an asset's or a registered file type's extension. Levels, trait files and paths in a plugin's own folder do not count. A path with a folder in it whose file is missing gives a warning. A name that a script puts together at run time is not found, and neither is a value that a level sets for a script's variable.

**Files of packages** (`plugins/<package id>/`) all ship at first, because a script may name any of them. The project setting **Ship Only Used Package Files** (Project Settings > Game, `only_used_package_files` in `Pulsar/project.json`) treats them like the project's own files instead: only the assets that the walk above reaches ship, and the game then has each of them once, under `assets/`. With the setting off, a package file that a level uses ships twice, as the package has it and as it was cooked.

## Not built: a full reference graph

The planned design replaces the guessing with a graph. Nothing of it exists in code yet (there is no `ReferenceExtractor` and no `graph.json`).

- **Nodes** are cookable items identified by kind and content-relative path: levels, classes, assets (meshes, materials, textures, animation graphs, input maps, render graphs and so on) and the project files every build ships.
- **Edges** are `(from, to, role, via)`. A `hard` edge is needed to load; a `soft` edge is named by a script or setting, is cooked, and only warns when its target is missing. `via` records the field or node it came from. The shape matches the file index's `AssetDep` on purpose.
- **Roots** would be the startup level, the listed levels, every global script, and an "always include" list in `Pulsar.toml` (`[cook] always = ["assets/ui/**", ...]`) for things that scripts load by a name computed at run time.
- **Extractors** would be registered by the owner of each file format, so that core knows no kind. Component properties would be followed by their reflected type (an asset path type), not by key name.
- **Script references** would come from what the natives declare, rather than from every string of a compiled module: natives would declare which parameters name a class, level or asset, and the extractor would take constant arguments as soft edges. A computed name cannot be followed, so the cook would report it and ask for an "always include" entry.
- **The cook** would walk the graph from sources, never from an editor cache, so a build is correct whatever the editor did. It would cook and validate only reachable items, compile a reachable class that has no module in memory without writing to read-only plugin folders, and write `.pulsar/build/cook/graph.json` saying why each item was included. The same extractors would fill the file index's `asset_deps`, so "Used By" in the editor and the cook would agree.
- An **incremental cook** could then cache output per node, keyed by source hash and extractor version.

The animation editor already extracts asset references for the file index, but only when it opens or saves an asset, which is why the cook cannot trust that index.

The editor's **Show References** view and its delete warning do not wait for that graph. `pulsar_content::references` searches the project's files. It keeps what each file names in memory, for one project at a time, as hashes of the strings. Each search still looks at the size and time of every file and reads again what changed, so it does not depend on a file event arriving. A file whose time may not show another change yet is not kept. The file browser reads the project ahead, when it opens. It counts a string that is another file's id or path, and what an `AssetIdReader` lists for a binary file, and it adds the edges recorded in `asset_deps`. It therefore needs no extractor for a format to be seen. It can list more than the cook would ship, because it does not look at what key a string has.

A rename or a move in the file browser uses the same search. A reference by id needs no change, since the id goes along with its file. A reference by path does, so `pulsar_content::MovedReferences` finds the files that name the old path before the move, and writes the new path into them after it. Only the strings that are the path change, and they keep the way they were written (below `assets/` or not, with `/` or `\`, or in full); every other byte of the file stays. A file that places a class by its name alone, a binary file and a file that cannot be written are left, and the editor lists them.

An open document would write the old path back with its next save. `ui_common::file_tabs` therefore refuses the move while an editor has a user of the file open. The level editor is the exception: it follows its files, so a level only has to be saved first when it has unsaved changes.

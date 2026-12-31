---
title: "File format versions"
description: "How the files of a project are versioned, how older ones are migrated and what stops a newer one from being overwritten."
order: 9
lastUpdated: "2026-12-30"
---

The files of a project outlive the engine version that wrote them. This page explains how those files carry a version, how the engine reads an older one and why it refuses a newer one. Read it before you change what any project file holds. What game makers are told is on the [Upgrading your project](/docs/guides/game-dev/upgrading) page.

## The three rules

A reader that meets a file it does not fully know can lose data without a word. It skips the fields it does not know, or falls back to defaults, and the next save writes the loss to disk. Three rules prevent that.

1. **Every file format has a version number.** A file without the number is version 1.
2. **An older file is migrated while it is read.** A **migration** turns the old shape into the one the engine uses. It changes the data in memory, and the file changes at the next save.
3. **A newer file is refused.** The engine does not read past a higher number, and does not write over it.

## When to raise a version

Raise the version when an older engine would lose or misread something in a file that the newer one writes. A new field counts, unless the reader of that format keeps fields it does not know.

The data of a component has a version of its own, marked in the code. To change what a component saves, follow [component versions](/docs/engine-dev/scene-data/component-versions).

For a file format, do these steps in the same change.

1. Raise the number the writer writes and the highest number the reader accepts.
2. Write the migration from the previous shape.
3. Add a test that reads a file of the previous shape, written out in the test as text.
4. Keep every earlier migration.

## Files that earlier builds wrote

A test that writes a file and reads it back in the same build cannot see that a name changed on both sides at once. For the formats below, the repository therefore stores a file that an earlier build wrote, and a test reads it and compares everything in it.

| Format | Stored files | Test |
|---|---|---|
| Saved game | `crates/core/pulsar_game/tests/fixtures/saves/` | `save/store.rs`, `saves_of_earlier_builds_still_load_whole` |
| Packed content (`game.toc` and its containers) | `crates/core/pulsar_content/src/pak/fixtures/` | `pak/tests.rs`, `a_set_an_earlier_build_wrote_still_opens` |
| Compiled script module, JSON and binary | `crates/core/pulsar_script_vm/tests/fixtures/modules/` | `stored_modules.rs` |
| Level with a file for each object | `crates/core/level_files/src/fixtures/` | `tests.rs`, `a_split_level_of_an_earlier_build_is_read_whole_and_saved_unchanged` |

If one of these tests fails, files that people have would no longer load whole. Change the code, not the stored file. After you raise a version, run the ignored test beside it (its name begins with `write_the_`), which adds the file of the new version and leaves the others as they are.

The binary form of a script module is part of a packed game and is read only by the version that wrote it. Its test fails when the bytes change and the version does not.

## Refuse a newer file

`engine_fs::format_version` has the check. A reader calls `check_json` on the bytes before it parses them, because a newer shape may fail to parse with no reason why. A writer calls `check_replaced_json` on the file it is about to replace. The writer needs its own check where the reader falls back to defaults, as the import database and the build configurations do.

```rust
use engine_fs::format_version::{check_json, check_replaced_json};

// Reading.
check_json(&path, &bytes, "version", VERSION.into())?;
// Writing.
check_replaced_json(&path, "version", VERSION.into())?;
```

A level's version is `"<major>.<minor>"` and has its own check, `pulsar_scene_model::level_version::check_level_version`. To raise it, change the accepted versions there and the version that the writers put into the file.

## Formats of the engine repository

The table lists the files whose checks are in the engine repository. Plugins check their own formats.

| File | Number | Older files | A newer file |
|---|---|---|---|
| Level (`.level`) | `version`, `2.2` | 1.x to 2.1 are migrated: parented transforms, classes and component records | Is not opened |
| `prefab.json` | `prefab_version`, 1 | Component records and slot ids are migrated | Is not read and not saved over |
| `*.trait.json` | `schemaVersion`, 1 | Legacy keys are renamed | Is not saved over |
| `.pulsar/import_db.json` | `version`, 1 | Legacy import options are folded in | Reads as empty and is not saved over |
| `.pulsar/import_presets.json` | `version`, 1 | No older shape exists | Is not changed |
| `.pulsar/asset_ids.json` | `version`, 1 | No older shape exists | Is an error |
| `.pulsar/texture_groups.json` | `version`, 1 | No older shape exists | Is not applied and not saved over |
| `.pulsar/build_configurations.toml` | `version`, 1 | No older shape exists | Defaults are used and the file is kept |
| `.pulsar/multiplayer_settings.toml` | `version`, 1 | No older shape exists | Defaults are used and the file is kept |

## Known limits

- A newer `.widget`, `.physmat` or `.physlayers` file opens with a note or a warning. The editor does not save over it.
- `.meshinstances` files of an older version are not migrated. You must import the source again.
- `Pulsar/project.json`, `Pulsar/scripting.json` and `class.json` have no version number.
- The formats of the plugins were surveyed by reading their code, and the survey did not cover every file.

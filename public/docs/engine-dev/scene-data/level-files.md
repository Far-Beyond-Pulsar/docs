---
title: "Level files: one file per object"
description: "How a level that is split into regions is stored, how it is saved, converted, merged and packaged."
order: 55
---

A level is normally one `.level` file. That is simple, but two people who edit the same level always edit the same file, and every save writes all of it. A level can instead be *split into regions*. Each object is then a file of its own, so people who change different objects change different files, and a save writes only the objects that changed. A split level always [streams](/docs/engine-dev/scene-data/level-streaming).

Both forms are the same level. Everything that opens a level goes through the `level_files` crate, which gives either form as the same JSON value, so a component, a plugin or a tool does not need to know which one it has.

## Turning it on

In the level editor, choose **Project, Split into Regions**. The editor saves the level, writes it as many files and opens it again. **Project, Convert to One File** does the reverse. The switch in World Settings, under Level Streaming, does the same two things. Both ask first, because the ids change.

While a level is converted, and while any level loads, it cannot be edited, saved or played. Other windows and tools see the level in its old form or its new one, never half of it. A split that failed half way can be done again: it removes only files of its own. If a converted level cannot be opened again, it cannot be changed or saved until it has been opened.

A project can have every new level split from the start: turn on **Split New Levels into Regions** in the project settings, on the Levels page. It is off by default. The level becomes many files when it is saved for the first time. Levels that exist already stay as they are.

Splitting gives an object a new id when the old one is not unique by itself (`object_12`), because two branches could otherwise both add an `object_13`. Every place in the level that names the object is changed with it. The new id is worked out from the level's name and the old id, so two branches that split the same level get the same objects. Objects that are added later get a random unique id.

Saved games and other levels that name an object by its old id are not changed.

## The files

```text
scene/city.level                      the header
scene/city.objects/3f/3f...e1.object  one object
scene/city.objects/a0/a0...07.object
```

The header has format version `3.0`, the world settings, the plugins' editor data and the level's metadata. It has no objects and no time of the last save, which would make every two saves conflict. An engine that does not know version `3.0` refuses the file, where it would otherwise see an empty level.

In the editor a split level is one file, the `.level` file, as a Blueprint is. The files drawer, its folder tree and the list of files to open leave the objects folder out (`level_files::is_objects_folder`); **Show Hidden Files** shows it. Moving, copying, renaming or deleting the level in the files drawer does the same to the folder. The Git panel lists the changed objects one by one, as version control sees them.

An object's file has three parts:

- `descriptor`: its id, name, parent, place among its siblings, transform, and the classes of its components. It comes first, so that an index can read it without reading the rest.
- `components`: the components with their data.
- `object`: everything else the level stores about it.

The keys are sorted, one to a line, so that the same object is always the same text and version control can merge a change to one value.

An object's place among its siblings is a text key that sorts between those of its neighbours. Moving one object changes only that object's file. When two branches put an object in the same place, both keys can be equal, and the ids decide the order.

## Saving

A save compares each object with what was read, and writes the files of those that differ. A save without a change writes nothing. An object's file is deleted only when the object was in the editor and was deleted there. If an object could not be brought into the editor (its file is damaged, say), its file stays as it is and the log names it.

A save of many files can be interrupted. It therefore first writes what it is about to do to `save.journal` in the objects folder, and deletes the journal at the end. The next open finishes a save whose journal is complete, and drops a journal that is not, in which case no object was touched yet. A save fails, and can be repeated, while the journal of an interrupted save cannot be put aside.

The journal also says what each file held before. If one of them is neither as before nor as the save leaves it (line ends do not count), another branch was checked out or the level was saved since. The files then stay as they are, and the journal is kept as `save.journal.old`, further ones as `save.journal.old2` and so on, up to eight. The Problems panel says so until they are deleted. Add `*.objects/save.journal*` to the project's ignore file.

Only one window at a time writes a level or finishes a save; others wait up to ten minutes. Opening another level waits for a save of the open one.

A copy of the level (Save as Default, or the snapshot that Play in Editor runs) is written as one file.

## Changes from outside the editor

While a split level is open, the editor watches its files, so a git pull or another program shows in the open level:

- An object that was changed, added or deleted outside is followed when it has no unsaved edits.
- An object that was changed on both sides is left alone, in the editor and on the disk. The Problems panel lists it with **Keep the editor's** and **Take the file's**. The level's own settings are treated in the same way.
- Files that cannot be read are listed there too, with a button that opens the file.
- A change in a closed region comes in when the region is opened.
- Undo and redo keep what came from the files. A step that would take it away is dropped, with a notice. A step whose region cannot be read stays until the file is repaired.

The level is not changed while a game plays in it, while it loads or saves, or in a shared session. It catches up afterwards.

A save never writes over a change that nobody has chosen about. It saves everything else and says what it left out, and the level counts as unsaved until all of it is written. A level in one file is not saved over one that was split meanwhile, and Save As does not replace a split level that cannot be read.

## Opening part of a level

The **Regions** tab of the level editor shows a split level from above, as squares of 512 m. A click opens or closes one. An object is in the region its topmost parent stands in, so what belongs together opens together. No file says which region an object is in.

What has no place is in no region and is always open: the sun, a sky, music, a camera or a script on an object with nothing around it. An object has a place as soon as one component on it, or on something under it, says how far it reaches (see [Which objects may stream](/docs/engine-dev/scene-data/level-streaming#which-objects-may-stream)). A save works this out and writes `placeless` in the descriptor of the topmost object.

What is in a closed region is only in its files. The Hierarchy lists it in grey as "not open", and **Open Region** in its menu opens where it is. A region closes only while the level has no unsaved change, so what is closed always equals its file.

- Which regions are open does not show in the files. A save leaves the files of closed objects alone, and a new object gets the place among its siblings that it would get with everything open.
- An undo or redo that needs a closed object opens its region first. If the region cannot be read, the step stays in the history. While a save is running and regions are closed, undo waits.
- Play in Editor and copies of the level (Save As, Save as Default) have the closed regions too. The task that prepares Play reads them into the editor's world first; Stop takes them out again.
- A navmesh keeps its saved tiles where a region is closed, because the colliders to build them from are not there. When the region opens, its tiles are checked again. Something large that stands in a closed region and reaches into an open one is missing there meanwhile.
- No region opens or closes while the level loads, saves or plays, or in a shared session.

Which regions are closed is remembered for each user in `.pulsar/cache/level_regions.json`, for the last 64 levels. Without that file a level opens as a whole, and so does one that was just split or converted.

When a level opens, the files of its closed regions are not read, except for the descriptor at the start of each. The descriptors are kept in `.pulsar/cache/level_heads/`, so the next open reads only those that changed. A closed object whose file is damaged after its descriptor is therefore reported when its region opens, or by the check in the Problems panel. When something else is wrong with the files, the level is read as a whole.

## In the file browser

The folder of objects belongs to its level. Renaming, moving, copying or deleting the level in the editor's file browser does the same with the folder, and restoring a deleted level restores both. A tool outside the editor has to move the two together.

## When the files do not fit together

A merge can leave files that disagree, for example when one branch deletes a folder and the other puts an object in it. The level opens anyway, nothing is removed from the disk, and the Problems panel lists each problem under **Project**, as of the last time the level was opened or saved:

| Problem | What the level has |
|---|---|
| A file cannot be read | Everything but that object |
| Two files have the same object | The one whose file name fits its id |
| An object's parent is not there | The object at the top of the level; its file still names the parent |
| Objects are each other's parents | One of them at the top of the level |

**Convert to One File** is refused while there is such a problem, since it would lose what is in those files.

## Finding objects without loading them

`level_files::Index` lists every object of a split level from the descriptors alone, and can say what is under an object and which objects name another. It keeps what it read in the project's cache with each file's size and time, so opening it again reads only the files that changed. `Index::refresh` does the same after a change from outside, such as switching branches.

## In a package

A game does not need a file for each object, so the packager writes a split level as one file. For any level that streams, it also writes `<level>.cells` beside it: what stays in the world, where every cell is, and the cells. A game that starts such a level reads the first part, and then each cell when it is wanted. It does not read the whole level.

Packaging fails when an object of a level cannot be read, so that no game is shipped without it.

The whole level is still in the package. A saved game and a zone of a server change what is in the cells, so they read all of it and split it as they load. So does a level whose `.cells` file does not belong to it.

## Where it is in the code

| What | Where |
|---|---|
| Reading, saving, converting, the index | `crates/core/level_files` |
| The open files of a level in the editor | `ui_level_editor::scene_edit::split_files` |
| The journal of a save, and the lock of a level | `level_files::journal` and `level_files::lock` |
| Changes from outside | `ui_level_editor::scene_edit::outside`, `state::outside` and `ui::outside_changes` |
| Regions | `level_files::regions`; in the editor `ui_level_editor::state::regions`, `ui::regions` and the `RegionsPanel` |
| The split of a packaged level | `engine_backend::scene::level_streaming::cooked` |

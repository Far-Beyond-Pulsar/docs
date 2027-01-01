---
title: "Level files: one file per object"
description: "How a level is stored in one file or split into regions, how it is saved, converted, merged and packaged."
order: 55
---

A level is normally one `.level` file. That is simple, but two people who edit the same level always edit the same file, and every save writes all of it. A level can instead be *split into regions*. Each object is then a file of its own, so people who change different objects change different files, and a save writes only the objects that changed. A split level always [streams](/docs/engine-dev/scene-data/level-streaming).

Both forms are the same level. Everything that opens a level goes through the `level_files` crate, which gives either form as the same JSON value, so a component, a plugin or a tool does not need to know which one it has.

## A level in one file

The order of the objects in the file is the order of the Hierarchy, and a parent comes before what is under it. The keys of an object's settings and components are sorted. A level that nobody changed is therefore saved as the same text again, apart from the time of the save in its metadata, and version control shows only what somebody did change.

Two branches can leave objects in the file that do not fit together. The engine puts them right when it reads the file, in the editor, in the game and in the packager. No object is dropped:

- An object that comes before its parent is read after it.
- An object whose parent is not there, or that is under itself, is at the top of the level.
- When several objects have the same id, the first keeps it. Each other one gets an id of its own, with its own components. The new id is worked out from the old one, so everybody who opens the file gets the same ids. An object that is there twice without any difference is there once.

The Problems panel lists what was put right under **Project**. The next save writes the level in order, and the problems are gone.

While the level is open, the editor remembers what the file held. When another program changes the file:

- A level without unsaved edits is opened again.
- With unsaved edits the Problems panel offers **Keep the editor's** and **Open the file's**.
- A save does not write over the other version. The editor asks first, and **Save Over It** replaces the file.

Line ends do not count as a change, because version control can rewrite them.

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

- `descriptor`: its id, name, parent, place among its siblings, transform, the classes of its components, and [what streaming needs to know of it](#what-the-head-says-for-streaming). It comes first, so that an index can read it without reading the rest.
- `components`: the components with their data.
- `object`: everything else the level stores about it.

The keys are sorted, one to a line, so that the same object is always the same text and version control can merge a change to one value.

An object's place among its siblings is a text key that sorts between those of its neighbours. Moving one object changes only that object's file. When two branches put an object in the same place, both keys can be equal, and the ids decide the order.

## What the head says for streaming

To split a level into cells, the engine must know how far each object matters and what its settings say. Both are in the object's data, and for the first the components have to be decoded. The descriptor, which is the head of the file, therefore repeats the answers, so that a reader can plan with an object without reading the rest of its file:

| Key | What it holds |
|---|---|
| `props` | The object's settings that the split into cells depends on, as the object has them: `always_loaded`, `layer`, `load_range`, `content_space` and `rigid_frame`. |
| `reach` | How far the object's components matter, by class, in the unit the class declares: the object's own units or metres. When an object has several components of a class, it is the furthest of them. Something solid is only in it when its reach is in metres (`HowFar::Metres`). |
| `assets` | By class, the assets that its reach was read from, such as a mesh and its skeleton, each with a stamp of the version that was read. The stamp is made from the content of the file, so it is the same on every machine. |

A key with nothing to say is left out. A class is left out of `reach` when one of its components on the object has no known reach, or when an asset the reach comes from cannot be read. The object's `classes` still name it, so a reader can tell that something is missing and has to look at the component itself. What a class declares as its `role` is not in the head, because it is the same for all its objects and belongs to the plugin.

The three values are a copy, and the object is the truth. They are worked out when the editor writes the object's file or splits a level, and never cause a file to be written. If only an asset changes, or a plugin is turned off, or a file is from before the head had these values, a save leaves the file as it is. Otherwise a new version of one mesh would change the file of every object that uses it. The values are renewed the next time the object's file is written for another reason. Splitting a level writes them for every object. `placeless` is different: a save writes the topmost object's file when that changes.

A reader must therefore expect a head that says nothing or is old:

- Without a value, it has to read the components, as for a class that is left out of `reach`.
- When the stamp of an asset is not that of the asset's file now (`level_files::stamp_of`), the reach of that class may be old.
- The stamp covers the asset only. It does not show that a plugin has changed how it works out a reach.
- A class can have a reach here and no `assets`, because its reach follows from the component's own values, or because the class does not name its assets.

An engine from before these values does not know them. When it saves the level, it writes the files of the objects it has open without them, also of those that nobody changed.

So far the values are only written. The split into cells still works out every reach from the components, so a missing or old value changes nothing in a level that streams. Opening part of a level uses other parts of the descriptor: the parent, the transform and `placeless`.

A component needs nothing of its own for this beyond the reach it declares. Only a class whose reach is read from assets has to name them, with [`reach_assets`](/docs/engine-dev/scene-data/level-streaming#which-objects-may-stream).

## Saving

A save compares each object with what was read, and writes the files of those that differ. A save without a change writes nothing. An object's file is deleted only when the object was in the editor and was deleted there. If an object could not be brought into the editor (its file is damaged, say), its file stays as it is and the log names it.

A save of many files can be interrupted. It therefore first writes what it is about to do to `save.journal` in the objects folder, and deletes the journal at the end. The next open finishes a save whose journal is complete, and drops a journal that is not, in which case no object was touched yet. A save fails, and can be repeated, while the journal of an interrupted save cannot be put aside.

The journal also says what each file held before. If one of them is neither as before nor as the save leaves it (line ends do not count), another branch was checked out or the level was saved since. The files then stay as they are, and the journal is kept as `save.journal.old`, further ones as `save.journal.old2` and so on, up to eight. The Problems panel says so until they are deleted. Add `*.objects/save.journal*` to the project's ignore file.

Only one window at a time writes a level or finishes a save; others wait up to ten minutes. Opening another level waits for a save of the open one.

Every file of a level is written under a temporary name first, `.<file>.<process>.<number>.tmp`, and then renamed. A save that is killed between the two leaves the temporary file behind. Reading a level deletes those in its objects folder that nothing has written for ten minutes; newer ones may belong to a save that is still running. Other files in the folder are left alone.

On a local NTFS disk the new files are written beside the old ones in batches of 512. The disk is flushed once for each batch, and only then do its files take their places. Elsewhere each file is flushed on its own. After a loss of power each file is therefore whole, and the journal goes only when every file it writes is on the disk.

An object whose file differs only in how it is written, such as spaces or the order of keys, is left as it is. If its descriptor is not first in the file, an index without a cache has to read the whole file.

A copy of the level (Save as Default, or the snapshot that Play in Editor runs) is written as one file.

## Changes from outside the editor

While a split level is open, the editor watches its files, so a git pull or another program shows in the open level:

- An object that was changed, added or deleted outside is followed when it has no unsaved edits. When more than 500 objects changed at once, none is followed. The Problems panel says how many there are, and you open the level again to see them.
- An object that was changed on both sides is left alone, in the editor and on the disk. The Problems panel lists it with **Keep the editor's** and **Take the file's**. The level's own settings are never followed. When they change outside, the panel offers **Keep the editor's**, and you open the level again to get those of the file.
- Files that cannot be read are listed there too, with a button that opens the file.
- A change in a closed region comes in when the region is opened.
- Undo and redo keep what came from the files. A step that would take it away is dropped, with a notice. A step whose region cannot be read stays until the file is repaired.

The level is not changed while a game plays in it, while it loads or saves, or in a shared session. It catches up afterwards.

A save never writes over a change that nobody has chosen about. It saves everything else and says what it left out, and the level counts as unsaved until all of it is written. A level in one file is not saved over one that was split meanwhile or [changed by another program](#a-level-in-one-file), and Save As does not replace a split level that cannot be read.

## Opening part of a level

The **Regions** tab of the level editor shows a split level from above, as squares. A click opens or closes one. **Region Size** in World Settings says how large they are: 512 m unless the level says otherwise, and 64 m at least (`streaming_region_size`). A dense city may want smaller squares than an open landscape. An open level keeps the size it was opened with, so a new size counts from the next time it is opened. An object is in the region its topmost parent stands in, so what belongs together opens together. No file says which region an object is in.

What has no place is in no region and is always open: the sun, a sky, music, a camera or a script on an object with nothing around it. An object has a place as soon as one component on it, or on something under it, says how far it reaches (see [Which objects may stream](/docs/engine-dev/scene-data/level-streaming#which-objects-may-stream)). A save works this out and writes `placeless` in the descriptor of the topmost object.

What is in a closed region is only in its files. The Hierarchy lists it in grey as "not open", and **Open Region** in its menu opens where it is. A region closes only while the level has no unsaved change, so what is closed always equals its file.

- Which regions are open does not show in the files. A save leaves the files of closed objects alone, and a new object gets the place among its siblings that it would get with everything open.
- An undo or redo that needs a closed object opens its region first. If the region cannot be read, the step stays in the history. While a save is running and regions are closed, undo waits.
- Play in Editor and copies of the level (Save As, Save as Default) have the closed regions too. The task that prepares Play reads them into the editor's world first; Stop takes them out again.
- A navmesh keeps its saved tiles where a region is closed, because the colliders to build them from are not there. When the region opens, its tiles are checked again. Something large that stands in a closed region and reaches into an open one is missing there meanwhile.
- No region opens or closes while the level loads, saves or plays, or in a shared session.

Which regions are closed is remembered for each user in `.pulsar/cache/level_regions.json`, for the last 64 levels, together with their size. After a change of the size the level opens as a whole. Without that file a level opens as a whole, and so does one that was just split or converted.

The editor camera is not in the files of a split level either, because everybody who works on the level shares them. Each save remembers it for the user in `.pulsar/cache/level_cameras.json`, for the 64 levels that were saved last, and so does **Split into Regions**. Without that file the camera starts at its default place. A level in one file keeps its camera in that file.

When a level opens, the files of its closed regions are not read, except for the descriptor at the start of each. The descriptors are kept in `.pulsar/cache/level_heads/`, so the next open reads only those that changed. A closed object whose file is damaged after its descriptor is therefore reported when its region opens, or by the check in the Problems panel. When something else is wrong with the files, the level is read as a whole.

### Regions of a sublevel

A level that [shows another level](/docs/engine-dev/scene-data/level-loading) opens and closes that sublevel's regions too, when the sublevel's own level is split. The **Regions** tab has a map for each object that shows one, under the object's name. The map is of the sublevel's own ground, so a region stays the same part of the sublevel when the object is moved or turned.

- A sublevel's objects are never saved with the level that shows them, so nothing has to be saved before a region closes.
- Opening a region reads only the files of that region's objects, and the descriptors of files that changed. What is closed when the level opens is not read either.
- What is closed is for one object: two objects that show the same level can each have other regions open. A sublevel inside a sublevel is shown whole and has no map.
- Which regions are closed is remembered for each user in `.pulsar/cache/sublevel_regions.json`, for up to 64 levels that show sublevels.
- A game has every sublevel whole, and so does Play in Editor. Stop closes the regions again. A game does not stream a sublevel by its cells.
- What is in a closed region of a sublevel is not there for anything in the editor. A navmesh tile that is built while the region is closed does not have its colliders.

The displays are in `engine_backend::scene::sublevel_display`, where `ShownRegions` says what a display shows, and `level_files::read_only` reads the regions that open.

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
| Putting a level in one file right | `level_files::one_file` |
| The open files of a level in the editor | `ui_level_editor::scene_edit::split_files`, and `scene_edit::one_file` for a level in one file |
| The journal of a save, and the lock of a level | `level_files::journal` and `level_files::lock` |
| Changes from outside | `ui_level_editor::scene_edit::outside`, `state::outside` and `ui::outside_changes` |
| Regions | `level_files::regions`; in the editor `ui_level_editor::state::regions`, `ui::regions` and the `RegionsPanel`; of sublevels `engine_backend::scene::sublevel_display` |
| What the head says for streaming | `engine_backend::scene::level_streaming::heads` works it out; `level_files::Heads` hands it to a save |
| The split of a packaged level | `engine_backend::scene::level_streaming::cooked` |

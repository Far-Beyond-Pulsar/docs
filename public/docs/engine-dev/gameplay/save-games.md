---
title: "Saved games"
description: "This page explains how games are saved and loaded, what a server keeps, and how the saving system works."
order: 5
lastUpdated: "2027-01-01"
---

This page explains the engine's saved game system: how a script saves and loads a game, how levels the player has left are remembered, how multiplayer players and dedicated servers keep their state, how a save is stored, and what is not saved. Read it if your game needs saving, or if you are changing the code that does it.

A script calls **Save Game** with a slot name, and **Load Game** to go back to it. Everything that changed since the level loaded is saved: objects that moved, changed, were destroyed or were spawned, the values of their components, and every script's variables, in the level being played, in the levels shown inside it and in the levels the player left. You do not have to mark anything, and you do not have to write code for each class.

The code is in these places:

| Location | Contents |
|---|---|
| `crates/core/pulsar_game/src/save/` | The save itself |
| `tick/saves.rs` and `tick/levels.rs` | When saving runs |
| `tick/saves/left.rs` | Levels left earlier |
| `scripting/driver/restore.rs` | Script variables |
| `crates/core/pulsar_class/src/save_rule.rs` | What is kept |

A plugin takes no part in saving. Components are saved through reflection and serde, just as in a level file. A plugin that keeps state outside components first brings its components up to date (see "State that is not in a component").

As an example, a player opens a chest, takes the key, walks into the cave (another level) and saves there. The save holds that the chest is open and the key is gone, although the first level is not loaded any more, and where the player stands in the cave. It does not hold the 3,000 trees of the first level, because nothing about them changed. If you move one of these trees in the editor next month and publish an update, the player who loads the old save sees the tree at its new place.

A save also holds the game time and the exact pose of each [rigid frame](/docs/engine-dev/scene-data/frames#where-a-frame-is), with its velocity and spin. A planet that was in flight therefore flies on from where it was.

## Using saved games

The nodes are in the Blueprint category Save Game.

![A Blueprint graph in which an On Interacted event is wired to a Save Game node](/docs/assets/save-games/05-wired.png)

*Saving from a Blueprint with the Save Game node.*

| Node | Native function | What it does |
|---|---|---|
| Save Game | `save::save(slot)` | Saves to a slot, replacing what it held |
| Set Autosave | `save::autosave(slot, seconds)` | Saves by itself, with that much play between two saves; 0 stops it |
| Load Game | `save::load(slot)` | Ends the level and goes back to the saved one |
| Delete Save | `save::delete(slot)` | Deletes a slot; an empty slot is not an error |
| Does Save Exist | `save::exists(slot)` | Says whether a slot is in use |
| Get Save Slots | `save::slots()` | Lists the slots in use, newest first |
| Is Save Newer | `save::is_newer(slot)` | Says whether a newer version of the game made the save |
| Get Save Level, Time and Play Time | `save::level_of`, `time_of`, `play_time_of` | Read from the head of the file, for a load menu |
| Describe Save | `save::report(slot)` | Says what a save consists of, as text to read while you make the game |
| Forget Level | `save::forget_level(level)` | The level starts over the next time it loads |
| Forget All Levels | `save::forget_levels()` | Every level starts over; for New Game |
| Get Play Time, Get Loaded Slot | `save::play_time()`, `loaded_slot()` | Information about the running game |

Saving and loading take more than one tick, so two events report how they went: `GameSaved { slot, error }` and `GameLoaded { slot, error }`, where an empty `error` means success. A failed load leaves the game running as it was. A slot name is 1 to 64 letters, digits, spaces, `-` or `_`.

A host written in Rust calls the same operations on `TickLoop`: `save_game`, `autosave`, `load_game`, `delete_save`, `save_store`, and `set_save_dir` to keep saves somewhere else (the tests use this).

### Autosave

`save::autosave(slot, seconds)` saves the game each time that much was played since the last save (`tick/saves/auto.rs`). It goes on from level to level until the game ends or calls it with 0 seconds. A save that the game asks for starts the time over, so the two do not follow each other closely.

An autosave is an ordinary save in the same line as the others. Saves are written one at a time in the order they were asked, and `GameSaved` is sent in that order too, so an autosave never replaces a newer save of the same slot. An autosave waits until no other save is being written. On a slow disk there are therefore fewer autosaves, and they do not pile up.

Nothing is saved while no level is loaded, on a multiplayer client, or on a server that keeps its world. The setting is not part of the save: call the node when the game starts.

### What a save consists of

`SaveStore::report(slot)` reads a save and returns a `SaveReport` (`save/report.rs`). Use it when a save is larger than you expect or when something is missing after a load. The Describe Save node returns the same as text.

| Part | What it says |
|---|---|
| `file_bytes`, `data_bytes` | The size of the file, and of what is in it before it is compressed |
| `families` | Objects of the level, spawned objects by class, and scripts by class, each with its count and bytes |
| `components` | Component classes, with their count and bytes, which are a part of the bytes of the families |
| `regions` | The places: the level played, its sublevels, each level left earlier and each player of another machine |
| `destroyed` | How many objects of the levels are gone |
| `not_saved` | What could not be saved, and why |

A component that cannot be written, or a transform with a value that is not a number, does not stop a save. The rest is saved, and the record is named in `not_saved`, in the log and in the Problems panel. The same holds for a load: a value that no longer fits its component, or a script variable that cannot be read, is left as the level has it and is named in the log and in the Problems panel. Each list stops after 100 entries. A server that keeps its world only writes these to its log.

### Levels the player left

**Load Level finds a level as the player left it.** You do not have to call anything for this, and a save holds those levels too. A level is new again when any of these happen:

- The game forgets it, with **Forget Level** (by name) or **Forget All Levels**. A New Game button should call Forget All Levels before its Load Level; otherwise the first level is as the last game left it.
- It is loaded while it is being played, which restarts it from its file.
- The session ends without a save. Loading a save replaces what the session remembered with what the save holds.

The level is remembered without the things that belong to the player: the **player controller and character**, everything under them, and whatever their scripts spawn as they begin. Those travel with the player and are new in the next level, at its start, as always. So an object in the level that the player carries (one placed under the character) is gone from the level when they come back. Whatever a player should keep from one level to the next belongs in the game instance. The **game mode and game state** belong to the level, so their variables are as they were left.

### Players on other machines

The server's save holds every player, including those who have left. A player who comes back, in the same run or after a load, finds their controller and character with what it carries, where they were, and the variables of its scripts. Players are known by their identity (see [the multiplayer game page](/docs/engine-dev/multiplayer/multiplayer-game), "Who a player is"), and nobody else receives their state.

- **On Player Joined** also fires for a returning player, so ask **Has Played Before** before giving them what everyone starts with.
- Loading an old save takes the players back with it.
- A player's record belongs to the level. In another level they are new, like the player of a game without a network.
- An object that a player owns but does not carry stays in the level when they leave, and becomes the server's.
- Whatever a script takes from the character as it goes (**On Unpossessed**, **End Play**) stays in the level and is not part of the record.

### What is kept, and how to change it

The rule is stated in one place, `pulsar_class::save_rule::SAVED_BY_DEFAULT`. It is `true`, which means that everything that changed is saved. If it were `false`, only what opted in would be saved.

A **Save Game component** (`SaveGameComponent { saved }`) on an object or in a class overrides this for that object and everything under it, and the nearest one decides. Its initial value is the opposite of the default, so merely adding it changes the answer.

Three things are never saved: objects marked `Transient`, objects belonging to a level instance made during play without a file, and the game instance's own objects. The variables of the game instance and of global scripts are saved.

The rules' own state is saved too: the checkpoint (`game::set_spawn_point`), the match clock and the match result (see the [gameplay framework page](/docs/engine-dev/gameplay/gameplay-framework)). This had not been verified by a run when it was written.

## Waits, timers and variables left out

A script often has something pending when the player saves, such as a door that closes in five seconds. A save holds these pending things, so that they happen after a load as they would have without it. The features in this section had not been run when it was written.

A save holds three kinds of pending work for each script:

- Calls that are waiting, including what their local values hold.
- Latent timers, which are the ones that the `schedule` functions make.
- The timers of `timer::set` that belong to an object.

A load puts the saved ones in place of whatever `begin_play` started. It restores all of them or none. If a class changed and a saved call no longer fits its code, the script keeps what `begin_play` started. The same happens when a save holds nothing about pending work. That is the case for a save from an older version and for a script that was stopped at a breakpoint.

Component references in variables and waiting calls are saved like object references. A reference to an object that is not saved is empty after the load.

### Leave a variable out

Some values belong to one run of the game, such as the time of the last click. A variable that is left out keeps the value that the class gives it at the start.

| Language | How to leave a variable out |
|---|---|
| Blueprint | Select the variable and set **Saved with the game** to **No** |
| TypeScript | Put `@dontSave` on the field |

A variable whose name starts with `__` is never saved. A compiler records the other choice in the module, in `Module.unsaved`.

## How saving works

**A save is a patch to the level file, keyed by StableId** (the permanent identifier of an object). It records which of the level's objects are gone, which are new and what they are made from, and which values differ. Loading a save loads the level, applies the patch and lets the ordinary level load do the rest. This has several consequences:

- An object that nobody touched is not in the save, and takes its value from the level as it is now. A level that is fixed after the game shipped is therefore fixed in old saves too.
- A value the player changed takes precedence over a newer level.
- A component field added later has its default value in an old save, and a removed field is ignored.
- Script variables go through the same migration as a script reload (ids, versions and the `migrate` hook).

### Saving

1. `ChangeTracker` (`save/track.rs`) follows changes as they happen. SceneDB journals every write to a component type that somebody reads, and the tracker reads the journals once per tick before the change window closes. The cost therefore follows what changes, not what the level holds. A journal that overflows marks the whole class as changed, which makes the save slower to produce but still exact.
2. After the script phase, `capture` clones the changed objects and script variables. This is the only part that runs on the tick; nothing is encoded or compared there.
3. The `save-game` thread reads the level file again, builds what the level and its classes say (`encode`), keeps only the fields that differ and writes the slot. One job runs at a time, in the order requested. A load waits for the saves before it, and the end of the session waits for them for 30 seconds at most. A save that is not written by then is given up, and its slot keeps what it held.

A game that runs as its own program also ends its session when the system tells it to stop, with Ctrl+C or a terminate signal. It therefore finishes its saves as it does when the player quits. A second signal ends the program at once. A dedicated server does the same. A game that plays inside the editor leaves signals to the editor.

### Loading

1. `load_game` reads the head of the slot at once. An empty, damaged or newer slot is refused at this point, and the game continues.
2. The level loads as for Load Level (`tick/levels.rs`), except that the worker patches the level file: it drops destroyed objects and adds spawned ones. Physics, meshes and voxels never see an object that should not be there. What stays between levels, such as the objects of the game instance, counts its ids from the start of the program and can therefore have an id that an earlier run gave to an object of the save. The object of the save gets that id, and the one that stays gets another (`LevelHydration::taking_ids`).
3. When the level's components are attached, a `Restoring` stage writes the saved values, a portion per tick within the level load's time budget.
4. In the first script frame the variables are put back, `begin_play` runs, and then the variables and values are put back again. This is because `begin_play` sets up a new game and must not undo the saved one. Anything it asked to spawn that the save already has is dropped. Then `GameLoaded` is sent.

### Animation

An **animator** (`AnimationComponent`) keeps three parts of its running state in the component, so they are saved like any other field. The first is every parameter of its Animation Graph that a script or Rust code wrote. The second is the time of its single sequence, when it plays one without a graph. The third is the state that each state machine of its graph is in. The time and the states are copied into the component immediately before a capture. After a load, the animator applies all three as soon as the assets that it plays have loaded. A door that a script opened with a parameter therefore stays open. The rest of the running state is not saved; see [What is not saved](#what-is-not-saved).

### NPCs

A save keeps the part of an NPC (a character the computer plays) that you would miss after a load:

- where each NPC is,
- what its behavior tree remembers, such as the target it chases,
- how many NPCs a spawner has made, so that a destroyed one does not come back.

A patrol goes on around the place where it began, not around the place where the game was saved. Two things do not survive a load. A wait inside a behavior tree starts over. An NPC that only a script sent somewhere, without a behavior tree, stays where it stands. The test `a_saved_game_keeps_npcs_mid_patrol_and_mid_chase` in `plugins/installed/tests/integration/npcs_level.rs` checks these rules. [NPCs](/docs/engine-dev/gameplay/npcs) explains behavior trees and spawners.

### State that is not in a component

A plugin with a simulation of its own registers a `BeforeSaveRegistration` (in `engine_backend::scene::game_hooks`, next to `LevelEndRegistration`). It runs on the tick immediately before a capture: for a save, for a level being left and for each cut of a kept world. The plugin writes its state into components, on its own objects if necessary (with a StableId and not `Transient`), and reads it back from them when its components begin play. It should write only what changed since the last time, because a kept world asks every few seconds, and it should copy rather than encode, because the components are encoded on the worker. It is not called in a zone of several (see [the multiplayer game page](/docs/engine-dev/multiplayer/multiplayer-game), "One world on several servers"), because objects move from one server to another there, and what a simulation knows about its whole world is not such an object.

Four plugins do this. `pulsar.physics` (`plugins/vendor/physics_plugin/src/components/ragdoll.rs`) copies how each ragdoll that is on lies and moves into its `RagdollComponent`, in the object's own axes, and the ragdoll takes it back when the component is loaded. `pulsar.fluids` (`plugins/vendor/fluids/component/src/kept.rs`) costs 11 microseconds on the tick for each 16 m square of moving water. `pulsar.sequencer` (`plugins/vendor/sequencer/runtime/src/state.rs`) keeps the sequences that are playing, so a game saved during a cutscene resumes in it. `pulsar.loose_ground` (`plugins/vendor/loose_ground/component/src/kept.rs`) keeps the footprints and tracks, and writes only the places that changed.

### Levels that stream

A level can hold only the objects near the viewer (see the [level streaming plan](/docs/engine-dev/scene-data/level-streaming)). A save still covers the whole level and is the same whether the level streams or not.

- **Gone is not destroyed.** The tick reads the journals just before and just after cells come and go (`SaveFlow::around_streaming`), so what streaming did is distinguished from what play did. An object that arrived belongs to the level, one that left unchanged is not in the save, and one that play destroyed is in the save, even after its cell has left.
- **What play changed is still there to be saved.** A changed object leaves with its cell and its changes are written down, so a save made far away holds them. This holds for one player, in a multiplayer game and in a kept world. An object stays in the world where what is written down would not be enough. See "What play changes" on the [level streaming page](/docs/engine-dev/scene-data/level-streaming).
- **Scripts that are away are saved too.** An object of a script class can leave with its cell if [its class allows it](/docs/engine-dev/scene-data/level-streaming#objects-with-a-script). A save made while it is away holds its changed values and the variables of its script, as if it were in the world. A variable that is [left out](#leave-a-variable-out) of saves keeps its value while the object is away, but not after a load.
- **What the save mentions is there when it is put back.** Every object whose id appears anywhere in the save (`SaveData::strings`, `split_for_save`) is in the world when the saved values are written onto the level: the changed ones, what hangs under them, what a script variable refers to and every object whose script the save holds. The values are therefore written once. After 5 seconds of game time, those that nobody is near leave like anything else play changed, so a world that has been played for months does not fill the memory after a restart.
- **The game continues from where it was seen.** The save holds the positions the level streamed around (`viewed_from`), and the cells around them are loaded before gameplay starts.

### Sublevels

A **sublevel** is a level shown inside another level by a `SubLevelDisplayComponent`. Its objects are saved like the level's own. Their id is the display's object id together with their own (`door/lamp`), and what they are compared against is the sublevel's file placed under the display's object (`save/sublevels.rs`, `PreparedLevelFile::append_shown`). The save names the sublevels it mentions (`SaveData::sublevels`, from display to level). A load reads those with the level and has them in the world before the saved values are written and before gameplay starts. The others come in as in a new game.

In a game, the tick brings sublevels in and out, and the renderer does not (`sublevel_display::set_game_paced`). Otherwise one could appear while a level is half loaded, or in the middle of a tick. As with the cells of a streaming level, what comes and goes is distinguished from what play did. What a display no longer shows is gone from the world along with its changes, and is as in its file when it is shown again.

### Levels left earlier

When a loaded level is about to replace the one being played (`TickLoop::leave_for`), the old one is captured as for a save, without the player's objects (`scripting/driver/player.rs`), the game instance's objects or the global scripts' objects. The save worker compares it with its file, and the result, a `SaveData`, stays in memory. Loading that level again is loading a saved game from memory, with the same patch and restore, except that there is no `GameLoaded` and the level is entered where it starts. A save writes the previously left levels into `SaveData::left`.

The cost on the tick is that of a save, at the moment of the switch. A level that was left takes memory in proportion to how much it differs from its file.

### Players who left

This is handled in `scripting/driver/returning.rs`. When a player leaves, their objects are captured whole and compared only with their classes (`encode_player`), since no level brings them back. The record is a `SaveData` in memory, and a save holds it in `SaveData::players`, together with the records of players who are present. When they join again, the objects are put into the running level under the ids they had, and the variables are put back around `begin_play` as for a loaded level.

**A thing is in one place.** An object of the level that a player carries is gone from the level in a save and present in the player's record. When they come back and put it down, it is an object created during play with the id it had, and it stands for the level's original from then on. Object ids are never given twice (`SaveData::spawn_serial`), so the objects of an absent player cannot collide with another's.

## A server that keeps its world

`TickLoop::keep_world` (`tick/saves/keep.rs`) is what the `--world` option of a dedicated server calls. It is a saved game that is always up to date. It uses the same capture, comparison and restore, but keeps the result in a store of keys and values (`crates/core/pulsar_world_store`), one entry for each object, player and script, so a save writes only what changed.

1. **The tick** makes a cut every few seconds, when a script saves, and at the end. It clones only what was written since the last cut (`save/news.rs`, fed by the same journals). A cut covers everything when it cannot know what changed: the first cut of a level, after a journal overflowed, and when a sublevel came or went.
2. **The store's thread** (`save/keep.rs`) has a copy of everything captured so far, brings it up to date, compares the changed objects with the level file and writes the differences in one transaction. A value that is unchanged is not written. Only one cut is in flight at a time, so a slow store receives fewer and larger ones.
3. **A cut that could not be written** is kept and goes out with the next one.

An incremental cut must produce the same result as a whole one. The test `save/tests/news.rs` does random things to a world and compares the two after each step, and `PULSAR_NEWS_ROUNDS=500` is about 12,500 comparisons. Run it after any change to `capture.rs`, `news.rs`, `encode.rs` or `track.rs`, because every mistake it has found needed several rare events in a row.

The store's keys are `session`, `level/<n>/about`, `level/<n>/object/<id>`, `.../gone/<id>`, `.../script/<id>`, `.../sublevel/<id>`, `.../log/<which>/<author>/<first>` and `player/<n>/<identity>`. A server that runs one zone of a world shared by several servers (see [the multiplayer game page](/docs/engine-dev/multiplayer/multiplayer-game)) also has `zone/...`, which records what is on its way to the other zones, how far it has gone with each, and who and what is gone (`save/keep.rs`). A level that starts over gets a new number. A world in a newer format is refused and left alone.

### Logs are saved in blocks

Some components keep a [log](/docs/engine-dev/multiplayer/multiplayer-game#logs-what-a-component-keeps-that-only-grows), such as the edits of a voxel terrain. A log only grows. If it were saved as a field, one new edit would write the whole log again, and a world that was dug for months would write more with every save.

A plugin therefore registers how its log can be saved apart from the component (`pulsar_class::replication::SavedLogRegistration`). The component is then saved without the entries, together with how many entries each author has and a digest, which is a number computed from the whole log. The entries follow in **blocks**. A block holds entries of one author, up to 48 KB (`save/keep/blocks.rs`). A new entry goes into the last block of its author until that block is full, so a save writes that block again and no other. After a restart, each author begins a new block.

The registration is optional, and a log without it is saved with its component. The functions work on a component's value and not on a world, because a thread without a world writes the save. The most important rule is that everything in the value is in exactly one of the two parts. What `heads` counts comes from `since`, and everything else is in `rest`. The edits of a terrain that came with the level or from an old save have no author, so they stay in `rest`.

The entries are checked against the digest while the save is read, before anything is loaded. If they do not match, the save counts as damaged and the error names the object. A server that keeps its world then refuses to open it and changes nothing in the store. If a log passes this check but cannot be put back into the world, such a server stops, so that it does not write over what is stored.

## The save file

A save is stored as `<slot>.save`, with the previous save as `<slot>.save.old`. The file has a header with a checksum, a small JSON head for a load menu and a JSON body compressed with zstd (`save/store.rs`). The new file is first written whole as `<slot>.save.new`. Only then does the save become `<slot>.save.old` and the new file take its place. When the disk is full, the save fails with an error, and the slot and its previous save stay as they were. A file with a wrong checksum is not loaded, and the previous one is loaded instead with a warning. A file of a newer format is refused and left alone: the slot is still listed, a game can ask with Is Save Newer, and saving to the slot is an error. To free the slot, use Delete Save. The format is 2 since a save can say that a layer was unloaded, and so is that of a kept world. This version still reads format 1, but a version of the game that only knows format 1 refuses every save and every world that this one has written.

The format is 3 when the save or the kept world contains [a log that is saved in blocks](#logs-are-saved-in-blocks), and stays 2 otherwise. A save slot is one file in both cases. The entries of the logs stand behind the JSON body, compressed in parts of about 1 MB.

| Game | Folder |
|---|---|
| Packaged | `saves/` in the player's data folder for the project's name |
| Play in the editor, `cargo run` | `<project>/.pulsar/saves/` (declared in `disk_locations`) |

A plugin can copy the save files elsewhere through `SaveFilesRegistration` (see the [plugin system page](/docs/engine-dev/foundations/plugin-system)). The Steam plugin keeps them in Steam Cloud in this way. It also moves the saves of a Steam account into a folder of their own, `steam-<account>` inside the saves folder, while another account plays.

The project's name is `name` in `Pulsar/project.json`, or else `name` under `[project]` in `Pulsar.toml`, or else the name of the project's folder. Choose it before you ship: a game that is packaged under another name looks in another folder and does not find the player's saves.

There is one exception. The packager used to skip `Pulsar.toml`, so older packages of a project without a name in `Pulsar/project.json` kept their saves under the folder's name. The packager writes that name into the settings of such a game as `earlier_name`. On its first start, the game copies the player's saves, language, player key, chosen key bindings and graphics options from the old folder (`save/earlier.rs`). It does so only while its own folder has no `saves/`, and it deletes nothing.

Games made in folders with the same name shared that old folder, so the game leaves behind a save that belongs to another one. That is a save whose level the game does not have, or a save that names objects of the level when the game's own level has none of them. A save that names no object of the level is copied, because nothing tells whose it is. A damaged save is left behind.

The engine never deletes a player's saves. The declared limit of `.pulsar/saves` only warns. The file `player.key` next to the saves is what identifies the player to servers (see the multiplayer game page, "Who a player is").

## Files that Blueprints write

The File I/O nodes (`pulsar_std`, `engine/nodes/file_io`) read and write in one folder, `files/` beside the folder of the saves: `<project>/.pulsar/files/` for a game run from its project, and the player's data folder for a packaged one. A game sets it when it makes its script driver (`file_io::set_files_folder`). A program that sets none, such as the editor before the first Play, gets an error from every node.

`file_io/place.rs` decides which file a path is. It refuses a path by its words before it asks the disk, so a path to another computer or a device is never opened: a path that leads above the folder, an absolute one that is not in it, and a name that Windows does not allow or takes for a device. Then it refuses a path with a symbolic link in it. A project can turn the nodes off by leaving `fs` out of `scripting.allowed_capabilities` in its settings.

## Cost

The following was measured on a 4-core cloud machine with a release build and no renderer, for a world of 20,000 objects with one component each (medians of 50 ticks). A "change" is a move plus one property write.

| Objects that change every tick | Following the changes, per tick | Making a save, on the tick |
|---|---|---|
| 0 | 0.001 ms | 1 ms |
| 1,000 | 0.06 ms | 3 ms |
| 20,000 | 1.2 ms | 71 ms |

"Following" means what the journals add to the writes, plus reading them. The cost of a save on the tick is the cloning, which grows with how many objects differ from the level and not with how many there are. A game where tens of thousands of objects differ will have a visible hitch when it saves. Spreading the clones across ticks would require a consistent picture of the world across them, and that is not built. Comparing and writing happen on the worker and were not measured, and no real level was measured.

## What is not saved

- Multiplayer **clients** cannot save or load, although the server can.
- An object of the level that is not replicated and that a returning player brings back exists on the server but not on the players' machines.
- **Timers of global scripts** that were set with `timer::set`. Their waiting calls and `schedule` timers are saved.
- **Variables that are left out** (see "Leave a variable out").
- **The rest of a state machine, and Montages.** A saved state is entered from its start, and a transition that was under way is not resumed: the machine is in the state it was moving to. A state machine inside a state of another one starts in its first state. A Montage that was playing does not go on.
- **The animation time and states on a server with several zones**, because no capture hook runs there. Parameters are saved.
- **What physics keeps for itself**: contacts, stored joint impulses and sleep state. A rigid body's velocity is a field of its component and is saved, so a falling body keeps falling. A ragdoll that is on keeps the place and velocity of each simulated bone (see [State that is not in a component](#state-that-is-not-in-a-component)); a get-up blend that was under way is not resumed. A physics asset that is simulated without a `RagdollComponent` starts from the animation.
- Fields of a **Rust class** that are not `#[property]` and not serialized.
- The position in the component tree of a component **added during play**. It comes back on its object.

There are also some edge cases when loading:

- If `begin_play` changes a value that play later sets back to exactly the level's value, it comes back as `begin_play` leaves it, because the save cannot tell it apart from an untouched value.
- What a Rust component spawns in its own `begin_play` is spawned again.
- An object that was added to the level since the save runs its `begin_play`, but what that spawns is dropped.
- A game saved before the copies of a sublevel had component ids of their own (27 December 2026) names those components by the ids in the file. What it recorded about them is not restored. The sublevel's objects are not affected.
- A sublevel whose file is missing when a save needs it makes that save fail, while a load continues without it. A level whose file cannot be read when it is left starts over.
- Handlers of the `LevelLoaded`, `GameBegan` and `BeginPlay` events run after the restore and can change it. Check Get Loaded Slot, or use `GameLoaded`.
- A character that was dead when the game was saved starts fresh.
- Renaming the project moves the folder of its packaged saves.

## How this compares with other approaches

In many engines, the developer writes a save class and gathers and applies everything by hand, including destroyed and spawned objects, changes to a level after a save and levels left earlier. Other approaches do more automatically, as the table shows.

| | SPUD plugin | Skyrim | Pulsar |
|---|---|---|---|
| What the developer writes | An interface per class and a flag per property | Nothing | Nothing |
| What is in the file | Marked properties of every participating object | Change forms: a patch per object, with flags for what changed | A patch per object, per field |
| Destroyed and spawned objects | Yes | Yes | Yes |
| Level changed after the save | Property by property | Untouched objects keep the new data | Untouched objects keep the new data |
| Levels left earlier | Yes | Yes | Yes, until the game forgets them |

Sources: [SPUD](https://github.com/sinbad/SPUD), [Skyrim's save format](https://en.uesp.net/wiki/Skyrim_Mod:Save_File_Format) and [change flags](https://en.uesp.net/wiki/Skyrim_Mod:ChangeFlags).

## Testing

The tests are in `pulsar_game/src/save/` and `plugins/installed/tests/`.

| Test | What it covers |
|---|---|
| `save/tests.rs` | A level changed in every way a save holds, saved and loaded into another run, over many ticks and in Play-in-Editor; that a save holds only what changed; a newer level; roles; a class that is not saved; failures |
| `save/tests/slots.rs` | The nodes that save, load and delete; several saves of one slot; autosaves among saves by hand; the report of a save, and records that do not fit; a game killed as it writes, a disk without room and a folder that refuses the save; a save with an id that something else has |
| `save/tests/streaming.rs` | A streaming level: cells that left and arrived, a game saved far from the start, what a loaded game had changed leaving again, and a save made before the level streamed |
| `save/tests/scripted.rs` | Objects of script classes that leave a streaming level with their scripts: what keeps them in the world, saves made while they are away, layers, packaged levels and restarts |
| `save/tests/left.rs` | Levels left and entered again, in the same run and from a save; restart and forget; what goes with the player |
| `save/tests/players.rs` | Players who leave and come back, in the same run, from a save made with or without them present and in a level left meanwhile; a save in every tick of their return; that nothing is lost, duplicated or given to someone else |
| `save/tests/keep.rs` | A server that keeps its world: continuing, writing only what is new, absent players, levels left, store failures and a damaged or newer world |
| `save/tests/news.rs` | That a cut of what changed says the same as a whole cut, after random events |
| `save/tests/killed.rs` | A server killed at random moments while its players trade (`PULSAR_KILLS=1000`, plus `PULSAR_TEST_POSTGRES` with the `postgres` feature for a database) |
| `save/tests/served.rs` | The server program with `--world`, started twice |
| `save/tests/sublevels.rs` | Nested sublevels, two displays of one level, sublevels that arrive during play, hidden and shown again, an old file and a missing one |
| `save/earlier.rs` | Saves from the folder's name are copied once, and those of another game are left behind |
| `save/store.rs` | Damaged, truncated and newer files, a save that cannot be written, slot names and the previous save |
| `plugins/installed/tests/integration/save_game.rs` | A packaged game whose Blueprint saves and loads with every plugin and a falling physics body, and one that leaves a level and returns to its sublevel, from a save too |
| `plugins/installed/tests/integration/loose_ground_saved.rs` | Footprints and tracks, which are not in a component either: saved and loaded |
| `plugins/installed/tests/integration/voxel_saved.rs` | Terrain that is dug in every tick while five saves are made: each holds the ground of its own moment, and the level's own edits stay in the file beside it |
| `plugins/installed/tests/integration/fluids_saved.rs` | A flood in progress whose state is not in a component: saved and loaded, in a level that was left and in a kept world |

`cargo test -p pulsar_world_store --features postgres` with `PULSAR_TEST_POSTGRES` tests the stores themselves. `cargo test -p pulsar_game --release --lib what_following_the_changes_costs -- --ignored --nocapture` measures the cost, and `what_a_cut_costs` measures that of a kept world.

## Not built

- Saving a multiplayer client's game.
- State that is not in a component, on servers with several zones.

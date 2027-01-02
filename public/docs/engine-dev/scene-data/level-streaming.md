---
title: "Level streaming: ordinary objects by distance"
description: "How a level can keep only the objects near the viewer in the world, which objects may stream and what it costs."
order: 52
lastUpdated: "2026-12-31"
---

By default a level holds every object in the world from load to end. With **level streaming**, objects far from the viewer wait in cells, and the game brings them in and takes them out while it runs. Terrain (`pulsar.voxel`), foliage and textures stream through their own systems and are not affected. [Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-streaming) keep their copies but release the meshes of far ones.

For example, a town is 4 km wide. With cells of 64 m and a range of 256 m, a player holds the houses of the nearest streets, and a lamp at the other end of town exists only in the file. As the player walks, the cells in front of them come in and those behind go out. What was changed in a cell is kept: a door that was opened is still open when its cell comes back.

## Turning it on

Streaming is chosen per level in its `world_settings`, shown in the World Settings panel under "Level Streaming".

| Key | Default | Meaning |
|---|---|---|
| `level_streaming` | `false` | Whether this level streams. |
| `streaming_cell_size` | 64 m | The side of the smallest cell, or `auto`. |
| `streaming_load_range` | 256 m | How near a source must be to bring in a smallest cell, or `auto`. |
| `streaming_picked_cell_size` | none | The cell size the engine picked. The editor writes it. |

Values below 1 m or non-finite values fall back to the defaults.

### Sizes the engine picks

An empty field in World Settings is stored as `auto`, and the engine picks that size from the level's objects:

- With both fields empty, it takes the largest cells of 64, 128 or 256 m that have at most about 2,000 objects in range at the median of 32 places spread over the land. The range is four cells.
- With only the range empty, the range is four of the given cells, and never under 256 m.
- With only the cell size empty, the cells are a quarter of the given range.

The empty field shows the number that was picked. New levels start with both fields empty. A level without a value has the defaults above, so it plays as it always did.

A level near the limit must not get other cells for one lamp more, because then every cell is made again. With both fields empty, the editor therefore writes the picked size into the level. When the level is opened and after each save, it counts the objects in the file. The size changes only when more than 2,500 objects are in range, or when larger cells would have 1,500 or fewer. The next save writes the new size. A game goes by the size in the file, and picks one itself only when the file has none.

The limit counts objects and not what they cost, so it is a guess. Most of the land decides, so a very dense town in a wide country may load nearly whole. Give such a level numbers.

### A range for one object

A tower may have to be seen from further away than the houses around it. **Load Range** in the Properties panel, below **Always Loaded**, says how near a source must be to bring in that object, in metres. It is stored as `load_range` in the object's `props`. It also goes for everything under the object that sets no range itself.

The grid only knows the level's own range, doubled or halved a number of times, so the number is rounded up to one of those. The shortest is an eighth of the level's range. In a level with a range of 256 m, an object set to 700 m comes in from 1,024 m. The panel shows the rounded range below the field once the level streams and its sizes are known.

A large object or a sound still comes in from as far as its size or its reach asks for, even when that is further than the panel says. Objects that come and go together take the furthest range among them, and count as having the level's range when one of them sets none.

### Scenery distance

**Scenery Distance** in the Project Settings, under **Streaming** and then **Levels**, is how much of the load range the level's scenery gets. Low is half of it, Medium three quarters, High all of it, and Ultra one and a half times as much. High is the default. A change goes for a level that is running too, without a new cook.

Scenery is an object that is only there to be seen: everything on it and under it belongs to classes that say so, and nothing in it or above it is solid. A mesh without a collider or a lamp is scenery. These are not, and come in from as far as before, whatever is chosen:

- a wall with a collider, a sound, or anything that acts by itself. A class that says nothing counts as such. A component that only adds data to an object (`StreamingRole::Passive`) does not count.
- an object that has a [range of its own](#a-range-for-one-object), or is in a group with one that is not scenery. Objects that come and go together are scenery only if all of them are.
- an object that is always loaded.

Once play has changed something in a cell of scenery, that cell comes and goes as far as the rest of the level, so what a player did is seen from the same distance on every machine. It leaves once at the shorter distance and comes back at once. A script finds an object by its name or id only while that is in the world, so give scenery that scripts look for a load range of its own.

Scenery has cells of its own in every level, whether or not the distance is lowered. The setting changes only from how far these cells come in, so machines with different choices divide a level the same way.

How much a lower distance saves depends on how much of the level is loose. In a generated town of 1.2 km, with solid houses of eight parts every 20 m and one lamp for each house, Low took two thirds of the lamps out of the world, but only 12% of all objects. With eight loose things for each house in place of two it was 33%. The houses stay, because they are solid. A project that needs far fewer objects in a dense town should lower the level's load range.

A plugin's class says that it is scenery in its `ClassSpec`, beside its reach:

```rust
.class::<LightComponent>(ClassSpec {
    streams: Some(LightComponent::streaming_reach),
    scenery: true,
    ..Default::default()
})
```

Say it only when the game goes on the same without the object. Static meshes, with the components for their level of detail and virtual geometry, and lights say it. Skinned meshes do not.

## Which objects may stream

A plugin class opts in by declaring a reach in its `ClassSpec`:

```rust
.class::<StaticMeshComponent>(ClassSpec { streams: Some(reach), ..Default::default() })
```

The reach function returns how far the component matters around its object, in the object's own units: a mesh's bounding radius, or a point light's range. Returning `None` keeps the object in the world, which is the case for a directional light and for a mesh that is neither a native `.mesh` file nor one of the engine's basic shapes (`meshes/primitives/`). Static and skinned meshes, LOD groups, virtual geometry and lights declare themselves. A skinned mesh counts as twice as large as it is at rest, because a pose can stretch it. One with an animator stays in the world, because the animator does.

A class whose reach does not follow its object's scale declares `streams_metres` in place of `streams`. The audio plugin uses it, because a sound is heard as far from a small object as from a large one:

| Component | Streams when |
|---|---|
| `AudioSourceComponent` | It loops, plays on start and has no `noise_reach`. Its reach is `max_distance`. |
| `AmbientSoundComponent` | It plays on start and has a radius. Its reach is the radius with the fade. |
| `ImpactSoundComponent`, `FootstepComponent` | Always: they matter where their object does. |

Such a reach does not count as size. What is large is seen from afar and comes in from further away; a sound comes in a little before it is heard, or at the load range if that is further.

Every other sound stays. One that plays once would play again each time it returns, and one that a script starts would lose its place. A looping sound starts from the beginning when it returns. One that a script stopped stays silent when the player returns or a save is loaded, until it is played again. An Audio Source with a Noise Reach never leaves a streaming level, and neither does the rest of its object. Music, sound effects and voice chat stay too.

Water stays in the world. The makers of [stand-ins](#far-places) do not know water, so a lake would vanish in plain sight, and what floats on it would fall. Taking it out would also save little: from reading the code, the water renderer simulates at most 8 volumes, so what it holds on the GPU for them has a limit however much water the level has. The saving has not been measured.

A class whose reach is read from assets, such as a mesh and its skeleton, should also declare `reach_assets`, beside `streams` or `streams_metres`. It returns the paths of all of them in the project, or an empty list when the component has none. The reach must be that of the files as they are when it is asked for, not one that the plugin remembered for a while. The files of a split level [repeat each object's reach](/docs/engine-dev/scene-data/level-files#what-the-head-says-for-streaming), and with `reach_assets` they also say which versions of the assets it came from. Without it, nothing shows that the reach in the file is old once an asset has changed. Static and skinned meshes declare it. It also tells the streaming that asking for this reach may read files, so [the game never asks for it during a tick](#what-play-changes).

A class that bodies stand on or run into declares `solid` in place of `streams`:

```rust
.class::<ColliderComponent>(ClassSpec { solid: Some(collider_reach), ..Default::default() })
```

The function answers with a `HowFar`:

| `HowFar` | The solid part reaches |
|---|---|
| `Metres` | That many metres, whatever the object's scale. |
| `Scaled` | That far in the object's own units, so a larger object is solid further out. |
| `Shown` | As far as what the object and everything under it show, because it is made of that. |

What is solid is also kept in the world around bodies, as [Ground under bodies](#ground-under-bodies) describes. The physics plugin declares these:

| Component | Streams when |
|---|---|
| `ColliderComponent` | It is not a trigger, and one made from meshes is where they are. The reach of a box, sphere, capsule, cylinder or cone is its shape's, with its offset: in metres, or in the object's units with `scale_with_object` on. That of a convex hull or triangle mesh is the size of the file it names, or `Shown` when it names none. |
| `RigidBodyComponent` | Its body type is Static. A dynamic or kinematic body stays, and its colliders and children stay with it. |

A trigger stays because kinematic objects can enter it wherever the viewer is. A convex hull or triangle mesh with a `center` stays, and so does one with a `rotation` that names no file. So does one whose file cannot be read. A solid class whose reach is read from a file names that file with `reach_assets`, as `ColliderComponent` does.

A class without a reach says what it is with `role`:

| `StreamingRole` | Its objects |
|---|---|
| `Passive` | Go where the object goes. For plain data beside something with a reach: a component without behaviour that nothing looks up from elsewhere. |
| `Behaviour` | Stay, because the class acts by itself. |
| `Resident` | Stay, because something looks the class up from across the level. |

A class that says nothing stays too, and the report names it so that someone decides.

The engine treats the **Save Game component** (`SaveGameComponent`) and the Level Streaming component as `Passive`. An object that a [saved game](/docs/engine-dev/gameplay/save-games#what-is-kept-and-how-to-change-it) leaves out can therefore leave the world like any other. It stays out of the save while it is away, and it keeps what play changed in it until the level ends.

The unit of streaming is a whole subtree. It streams only when all of these hold:

1. Every component in it belongs to a class that streams and has a known reach, or to a `Passive` class. At least one has a reach: without an extent, "far away" means nothing.
2. No object that stays names one of its ids anywhere in its data, so no reference can dangle.
3. Nothing in it is a coordinate space of its own, belongs to a content space or is a camera. A [rigid frame](#cells-that-move) stays, and what is under it is considered one by one.

Units that name each other come and go together, as one group in one cell. A group has at most 256 objects, and its box is at most as wide as a smallest cell or twice its widest member, whichever is more. In a larger group, the objects that are named stay in the world. What an object that stays names stays as well, and so on to the end of the chain.

An object can also be kept on purpose: turn on **Always Loaded** beside its name in the Properties panel. It stays with everything under it, whatever its components are. Use it for what a script looks up by id or name from far away. It is stored as `always_loaded` in the object's `props`.

Dynamic bodies, singletons and sublevel displays therefore stay in the world. So do objects of a script class, unless the class [says that they may leave](#objects-with-a-script). An object with no components (a folder) whose subtree cannot stream as a whole, or is wider than half a smallest cell, stays and its children are considered one by one, so a level kept under one folder still streams.

## Objects with a script

An object of a script class acts whether or not anyone sees it, so by default it stays in the world. Many such objects, such as doors and chests, only matter when a player is near. To let them leave, add a **Level Streaming component** (`LevelStreamingComponent`) to the root of the class. Its property `leaves_when_far` is on when you add the component. You can also add the component to one placed object, where it takes precedence over the one in the class.

When the cell of such an object leaves, the object leaves with its components and the variables of its script. When the cell comes back, the script goes on with the same variables. `begin_play` does not run again. Instead, `on_return(away_seconds)` runs with the seconds of game time that the object was away. While it is away, its `tick` does not run and it misses every event that is sent.

The other rules for streaming still apply. Every other component of the class must belong to a class that streams or be `Passive`, and at least one must have a reach. An object whose class has a construction script stays.

An object also stays for as long as leaving would lose something. The engine looks again every 5 seconds of game time. The object waits in these cases:

- A timer of its script runs, a call of it waits or is stopped in the debugger, or a variable holds something that would not come back.
- A script on another object holds the object or one of its components.
- Its own script refers to an object that streams and does not come and go together with it.
- A player controls it, or it plays one of the roles of the level.

Objects that come and go together wait for each other. If the script of one cannot leave, all of them stay.

A server lets these objects leave too, also one that keeps its [world](/docs/engine-dev/gameplay/save-games), which holds the variables of those that are away. Players are told nothing of an object that has no `ReplicationComponent`, so each player's machine keeps its own copy of the object loaded, with its script. An object with a `ReplicationComponent`, or one that a script replicates, stays on the server.

Objects of script classes stay in the world on a player's machine, and on every server of a [world that is divided into zones](#in-a-multiplayer-session), which hands objects on to other servers.

No `end_play` runs for an object that is away when the level ends. An object that is destroyed while it is away does not come back.

## Why an object stays loaded

When a level streams less than expected, the [Problems panel](/docs/engine-dev/foundations/problems) says why. Its Performance tab lists one finding for each cause under a heading that names the level, with the number of objects that the cause keeps in the world and advice on what to change. **Select these objects** selects the objects that the cause is about, which may be children of the subtree that stays.

| Cause | What it means |
|---|---|
| Class does not stream | The component's class declares no reach, so its plugin has not said that it may leave. |
| Class does not say its objects may leave | The script class has no [Level Streaming component](#objects-with-a-script) that lets it leave, or `leaves_when_far` is off. |
| Class has a construction script | The script makes the objects of the class when the level loads, so they cannot be put into cells before that. |
| Class cannot be put into cells | The engine cannot read the class or one of its components, the class is turned off on the object, or the level already has an object that the class makes. |
| No known size | The class declares a reach, but this component has none: a mesh that is neither a `.mesh` file nor a basic shape, or a directional light. |
| Referenced by an object or by World Settings | Something outside the subtree names an object in it. |
| Rigid frames or content spaces | The object defines a coordinate space or belongs to a content space. |
| Old Blueprint bindings | The level still has a legacy binding. Opening and saving the level turns it into a class instance. |

A subtree that stays is counted once, under the reason found nearest to its top, so removing one cause may reveal another. Only objects with components are counted, because the others cost next to nothing.

The findings appear only when at least 500 objects, or 20 percent of the level's objects with components, stay loaded. Both limits are first guesses. Cameras always stay and are not listed or counted towards the limits. The ten largest causes are listed one by one and the rest are summed up. Dismissing a cause hides it for every level of the project.

The editor checks the level as it was last saved, on a worker, when the level is opened and after each save. Changes that have not been saved are therefore not reflected. A level that does not stream, or that was saved before version 2.2, has no findings.

A running game writes a shorter answer to its log when it loads a level: how many units stream, and how many objects each non-streaming class kept in the world.

## Cells

Each unit is a sphere built from its objects' reaches under their world transforms. It goes to grid level `k`, the first level whose cell size `cell_size * 2^k` is at least its diameter, in the cell that holds its centre. A cell is wanted when a source is within `load_range * 2^k` of its box, and released when every source is beyond 1.15 times that distance. Larger objects therefore appear from proportionally further away, so what pops in has about the same size on screen.

A source that moves also wants what it will be near in the next two seconds, or for longer when cells usually take longer to arrive, but never further ahead than its load range. The game measures the speed of the camera, the view target and the players' characters over a quarter of a second, and counts what two measurements in a row have in common. A teleport or a cut to another camera is in one of them only, so nothing is loaded along the way there. Code that adds a source gives its `velocity` itself.

The sources are the renderer's asset focus, the camera the player looks through and what [code asks for](#asking-for-a-place). After the frame's scripts, each tick does the following:

1. It says where the sources, the bodies and the [moving spaces](#cells-that-move) are, under the world's read lock. When nothing has moved more than a sixteenth of a smallest cell since everything was in place, the tick is finished, so the write lock the renderer would wait for is not taken.
2. Otherwise it carries out the orders of SceneDB's streaming grid (`pulsar_scenedb::stream::StreamGrid`), which decides what comes and goes and in which order. The nearest cell comes first. For a source that moves, every cell on its way ahead counts as equally near, and among those the one that is nearest to it now comes first.
3. It hydrates or removes objects within `STREAMING_BUDGET` (2 ms). One cell may span several ticks.

Cells that a body needs come before those a source is near. Between several sources the time is shared, so a player far away gets a part of every step. When a level starts, the cells around the sources, the saved editor camera and every body are hydrated before the level counts as loaded.

The grid finds cells by hashing their place, so a search costs what is near a source, whatever the size of the level.

### Cells that move

An object that is a [rigid frame](/docs/engine-dev/scene-data/frames#rigid-frames), such as a planet or a station, has cells of its own. What is under it is put into cells by its place in the frame, not in the world, and the cells go where the frame goes. A frame that moves with the viewer on it brings nothing in and takes nothing out, however fast it is and however far from the middle of the world. Frames may be inside other frames.

The frame's object itself stays in the world, whatever its class, and its children are considered one by one. Only the frame's scale is part of its content's places; rotation and position are the frame's. A body is looked up in the innermost frame whose content it is near, and its speed is taken over the ground there.

An ordinary object without the mark that moves does not take its children's cells along: they stay where the level has them. Mark a parent that will move as a rigid frame.

### Cells on disk

The worker that splits a level then writes every cell to one file and drops the records from memory (`StreamedCells::keep_on_disk`). A thread that belongs to the level reads a cell when it is wanted, up to eight cells ahead, and the records of a cell are dropped again when it leaves the world. What stays in memory for a cell that is out is its box, its place in the file, and the ids of its objects, which a save needs to tell a streamed-out object from a destroyed one.

An ordinary streaming step does not wait for the disk. While the cells it needs are being read it reports that it is not finished, and the tick does not take the world's write lock (`LevelStreaming::is_reading`). A blocking load, which has an unlimited budget, waits. A body that comes to ground still on disk does not make the tick wait either: only that body waits, as [Ground under bodies](#ground-under-bodies) describes.

The file is in `level_cells/` in the project's `.pulsar/cache/`, or in the player's cache folder for a packaged game. It belongs to one load of the level, because a saved game changes what is in the cells, and its name is deleted as soon as the file is open. When it cannot be written (a full disk, a browser), the log has a warning and the cells stay in memory.

## Far places

What is further away than the load range is not in the world. The game shows simple stand-ins there, so a town on the horizon does not end where its cells do.

A stand-in is one mesh with one small set of textures, made of everything a square of the level shows. It has one material for what is solid and one for what has holes, such as leaves. The smallest squares are as wide as half the load range or a little more, and take over where the cells of ordinary objects end. Each size above is twice as wide, is made of the squares below it and takes over at twice the distance, so what is shown stays about as detailed on screen however far away it is. Every layer and every [moving space](#cells-that-move) has squares of its own.

Packaging a game makes the stand-ins and puts them into the package, except for a dedicated server. Each is named after everything it is made of, so packaging again makes only the squares in which an object, a mesh, a material or a texture changed. They are kept in `.pulsar/cache/derived/squares/` of the project. A square that cannot be made is left out, and the report of the package names it.

Play in Editor shows the stand-ins that are up to date at once, and makes the others in the background while you play. It uses up to half of the processor cores, and those threads let all others go first. The new stand-ins appear together when all of them are done, and the log then says how many were made. Until then their places are empty, as they are without squares. The first time takes longest: what is made stays in the same folder as the squares of a package, and the next time only squares with a change are made again. When you stop playing, the work stops too and goes on the next time.

A square and the objects in it change places only when everything that takes over is loaded, so there is no gap and nothing is drawn twice. For that, all cells of a square come and go together, which loads somewhat more around a viewer: about 28% more area in a town with a load range of 256 m.

A stand-in is only a picture. Nothing collides with it, no ray hits it, navigation and saves do not know it, and it is not sent to other machines.

To turn stand-ins off for a level, set `"streaming_far_squares": false` in its `world_settings`. World Settings has no field for it.

### What play destroyed or changed

A stand-in is made before the game starts, so it shows the level as it was saved. The engine takes single objects out of it when they are not there any more. An object is taken out when play destroyed it, moved it, hid it, or changed one of its components that the stand-in shows. An object that stays in the world although its cell left is taken out as well, because the player sees the object itself.

Each stand-in has a list that says which object every triangle belongs to. A worker makes a copy of the mesh without the triangles of those objects, and the copy replaces the stand-in when it is loaded. No file is written. Only the squares with such an object are made again, one of each size, and only those that are shown or soon will be. A cell that leaves is compared with the level first, so a stand-in is ready without the object before it is shown.

The new place of a moved object is not shown from far away: the object is seen again when its cell comes in. When a layer is unloaded and forgets what play did, the objects are back in the stand-ins too.

### What stand-ins do not show

- Skinned meshes, meshes made while the game runs and lights are not in them, unless [a plugin says what stands for them](#standing-for-your-own-objects).
- Glass and other blended materials are solid, in their base colour.
- Where a square has too many triangles, one closed surface goes round everything in it. Leaves have no holes there. An object that is taken out of such a surface leaves an opening in it.
- Objects that a construction script makes are not in them.
- An object under a parent that always stays in the world is not taken out when play destroys that parent, until the player was near it.
- A game whose world is divided between several servers shows none.

### Standing for your own objects

The makers of stand-ins know static meshes. If your plugin draws its objects in another way, for example as scattered plants, they are missing from far away. Register a `FarPartsRegistration` (`engine_backend::scene::level_streaming::squares::bake`) for the class to say what stands for one of its components: a list of components that can be shown, such as a `StaticMeshComponent`, each with its place in the axes of the object.

```rust
p.add(FarPartsRegistration {
    origin: p.origin(),
    class_name: "OrchardComponent",
    version: 1,
    parts: |project, component| {
        let trees = trees_of(component)?;
        Some(FarParts {
            parts: trees.iter().map(|tree| (tree.at, tree.mesh_component())).collect(),
            files: vec![project.join("orchard.json")],
        })
    },
});
```

`files` names the files that decide which parts there are, so that a square is made again when one of them changes. You do not need to name the files of the parts themselves. Raise `version` when the same component and files give other parts. The class also has to stream, because an object that never leaves the world needs no stand-in.

### Making stand-ins of another kind of content

The meshes plugin makes the stand-ins. The engine decides which squares there are, which are out of date and when each is shown. A plugin takes over the making with a `SquareBakerRegistration` (`engine_backend::scene::level_streaming::squares::bake`): it says which components it can show and which files those are made of, and writes the stand-in of a square as an asset. Beside it, it writes a list of which part belongs to which object. A `SquareCutterRegistration` reads that list in the running game to show a stand-in without some of its objects. A packaged game needs the second registration and not the first. The first registration whose plugin is enabled is used. Raise its `version` when the same input gives another result.

## Ground under bodies

Physics must never step a body over ground that is out, even when nobody is looking. A plugin says what falls or walks with a `StreamingBodiesRegistration`, which lists each body's position, velocity and size every tick. The physics plugin lists dynamic bodies, characters and the loose pieces of other plugins that are falling. A body at rest counts too, so a crate far from the viewer keeps its floor.

For each body, the cells whose solid content lies along its path are treated in one of three ways:

| Path of the body | What happens to a cell on it |
|---|---|
| The next 0.5 seconds, 4 m around the body's size | When its content is in memory, it is in the world before the tick ends, even if that takes longer than the budget. When it is still on disk, it is read before other cells, and the body waits if it would reach it before then. |
| The next 2 seconds, 4 m around the body's size | It is brought in on the budget, before cells that are only near a source. |
| A quarter of a smallest cell further around | It is not brought in, but it does not leave either. |

Bodies normally find their ground loaded by the second rule. The first is for a body that has just appeared, was moved by a script or is faster than the budget allows. If the ground is in memory, that tick takes longer. Half a second is two of the longest steps the simulation takes at once, because a collider that arrives at the end of one tick is solid from the next tick's step.

The game never reads ground from the disk inside such a tick. Streaming reports the ground that is still missing as solid things that are coming (`SolidSource::all_coming` in `pulsar_solids`): for each cell, the box around its solid content and 1 m more. Physics holds a dynamic body or a character that is in such a box or would enter it in the next steps, together with the dynamic bodies that it touches or is joined to. They stay where they are, and when the ground has arrived they go on with the speed they had. All other bodies, and the rest of the game, carry on. The box is that of the whole cell, so a body can also wait beside the solid objects in it.

A cell may belong to something that moves, such as a planet. Its ground is then coming at the place that the planet takes it to, and the source also says which object it goes with (`SolidSource::comes_with`) and where that object is (`SolidSource::spaces`). Physics keeps a body that waits there at its place on the planet, also while the planet flies and turns, and lets it go with the planet's speed added to its own. A source of ground in a plugin that has places to come on moving things should do the same.

If the ground cannot be read, the body stays where it is, because it would otherwise fall out of the level. A piece that broke off a voxel terrain is removed after five minutes without coming to rest, as anywhere else. The cell is tried once and the log reports it once. It is tried again only when it is needed anew, after neither a body nor a source needed it.

A blocking load, such as in a headless run, still waits for the disk.

A solid component that is made of what its object shows (`HowFar::Shown`) is not solid when its cell arrives, because the meshes under it still have to load. Its cell counts as ground that is coming until they have. Whoever makes the shape asks the same question, `engine_backend::scene::content::is_arriving`, so it is there before the bodies go on. Physics makes the collider in the first tick in which nothing under the object is loading any more, and never from half of it. A mesh that fails to load is not waited for. A collider that names a file does not need this: the simulation reads the file when it makes the shape, before the next step.

A plugin whose objects show triangles that load later registers a `ContentRegistration` beside its `PickRegistration`. Its function says for one object that the content is `Arriving`, or hands out triangles that another thread can go through. The meshes plugin does. Without a registration the triangles are copied in the frame that makes the collider, and nobody waits for them.

Only the cells' solid content counts, so a light or a mesh without a collider does not come in for a body nobody sees. A body that has not changed since the last tick is not looked up again.

## Asking for a place

Code that needs a place the viewer is not at yet, such as the target of a teleport, adds a source there:

```rust
use engine_backend::scene::level_streaming::sources;

let there = sources::add(world, StreamingSource::at(target));
// In later ticks, until it is ready:
if sources::area_state(world, there) == AreaState::Ready {
    // Move the player, then:
    sources::remove(world, there);
}
```

`area_state` is `Loading` until a tick has looked at the source, `Ready` when every object the source wants is in the world, and `Failed` when all is there but cells that could not be read. `Ready` does not mean that textures have arrived. In a level that does not stream every place is ready. Sources end with the level.

Scripts have the same as nodes in the category **Level Streaming**: **Add Streaming Source**, **Move Streaming Source**, **Remove Streaming Source**, **Is Area Ready** and **Has Area Failed**. Check **Has Area Failed** as well while you wait, because a place with a part that cannot be read never becomes ready.

Scripts have the same as `streaming::add_source`, `move_source`, `remove_source`, `is_ready` and `has_failed`.

A plugin takes part with registrations:

| Registration | What for |
|---|---|
| `StreamingSourceRegistration` | Lists places where content is wanted, every tick. |
| `AreaReadyRegistration` | Holds a place back from `Ready` until the plugin's own data is there, such as a navmesh or a terrain's ground. Voxel terrain holds a place back until the ground within 4 m of it can be stood on. |
| `CellEventsRegistration` | Is told which cells came and went, at most once a tick and once more when the level ends. |

Once the objects of a place are in the world, every plugin with an `AreaReadyRegistration` is asked each time code asks about that place, also while another plugin is not ready. The answer must therefore be quick. A plugin may begin its part when it is asked, so the plugins prepare a place at the same time and not one after the other.

A plugin that streams data of its own follows `sources::streaming_sources(world)`, which has every source of the last tick whether or not the level streams. The [navmesh](/docs/engine-dev/gameplay/npcs#saved-tiles-come-and-go-by-distance) does so. Cell events are only for data that belongs to the objects of a cell. A listener reads the world and does not write it: a change made there would not be saved as play's.

## What play changes

- An object comes back with the same `StableId`.
- An object destroyed by play is remembered and left out when its cell returns.
- A unit whose objects were moved, renamed, hidden or changed in their components leaves with those changes written down and comes back with them. A save compares what was written down with the level, as it does the objects in the world, so a game saves the same with streaming on and off.
- Such a unit stays in the world until the level ends if what is written down would not be all there is to know: something in it has a class that does not stream or got a parent or child from outside, or it is no longer about where the level has it.
- How far a mesh goes is read from its file, and a tick does not wait for that. The worker that splits the level has read it for every component, and that answer counts for as long as the component keeps its value, so an object that was only moved leaves with its cell. When play gave such a component another value, such as another mesh or material, it is measured in the background. The unit stays in the world until the streaming next looks at it, every 5 seconds of game time. A unit whose value changes before every look stays for as long as it does.
- A layer that is turned off does not wait for this. It takes its units out wherever they are and however far they go. Once the layer is on again, such a unit is asked for both before it leaves by distance.
- A unit stays while a script holds one of its objects or their components, whether or not play changed it. A script holds what its variables refer to, also inside lists, maps and tuples, and what the locals of a waiting call refer to. Every 5 seconds of game time the streaming looks again and takes out what no script holds any more. A script that keeps a list of many objects therefore keeps all of them in the world. References inside a native object are not seen.
- The variables of a script leave and come back with its object if [its class allows it](#objects-with-a-script).
- This is the same for one player, in a multiplayer session and in a [kept world](/docs/engine-dev/gameplay/save-games) (a server's persistent world). In a session, what the server replicates never leaves the server's world. What play changes on the server is told to the [players](#in-a-multiplayer-session). What only a client changes leaves and comes back there, and no other machine is told of it.
- A game that goes on from a save starts with everything the save speaks of in the world, wherever it is, so that the saved values can be put back. From 5 seconds of game time on, what nobody is near leaves by the same rules (`LevelStreaming::bring_what_is_kept`).
- A unit in which play changed a component's own value (such as a light's colour) has changed too. `LevelStreaming` follows the writes to every class that streams in SceneDB's change journals, each tick, and leaves out what it wrote itself. When a cell leaves, only the instances that were written to are compared with the level's record, both as the JSON a save would hold, so an object that no one wrote to costs no comparison. An instance that an engine system wrote to without changing its data (a mesh that shows its fallback geometry) still leaves.
- State that a component does not serialize is not compared, and is as in a new game when the object comes back. A save does not hold it either.
- What a component fills in by itself while it loads is not a change by play. A mesh adds the material slots of its file when the level does not list them, for example. Its class says so with `ClassSpec::as_loaded`, which does the same to the value from the level file before the two are compared.
- Unloading is not destroying. [Save games](/docs/engine-dev/gameplay/save-games) distinguish streaming changes from play changes by reading the change journals before and after each step, and a level loaded from a save keeps the saved objects out of its cells.

## Layers

A layer is a named set of objects that a script turns on and off, such as a burnt variant of a village. An object is in the layer that its **Layer** field in the Properties panel names, with everything under it. A layer that is off is out of the world wherever the viewer is, and what play changed in it comes back with it. It goes also when a script holds one of its objects; the script is then left with a reference to nothing. An object whose [class lets it leave](#objects-with-a-script) goes with its layer and comes back with its variables. If its own script cannot leave yet, the object stays until it can. After `unload_layer`, its script begins anew.

A layer is on when the level starts, unless **Layers Off at Start** in the World Settings lists it. The list has commas between the names. The button beside it lists the layers that the level's objects name, and marks a name in the text that no object has. The **Layer** field of an object has the same list. In a level that is split into regions, the names in closed regions come from the [heads of the object files](/docs/engine-dev/scene-data/level-files#what-the-head-says-for-streaming). A file from before the head had them says nothing, so its layer is missing from the list until the region is open.

An object's own layer cannot have a comma in its name: the field makes it a space. Scripts use:

| Function | What it does |
|---|---|
| `streaming::set_layer(name, on)` | Turns the layer on or off. The next step of the level's streaming does it. |
| `streaming::prepare_layer(name)` | Loads what is near of the layer and keeps it out of the world. |
| `streaming::unload_layer(name)` | Turns the layer off and forgets what play changed in it. When it is turned on again, its objects are as the level has them. |
| `streaming::is_layer_on(name)` | Whether it was asked to be on. False for a layer that is only prepared. |
| `streaming::is_layer_ready(name)` | Whether the streaming has done what was asked last: the layer is on and what is near of it is in the world, it is prepared and that is loaded, or it is off and out of the world. |

Turning on a layer that is off waits for the disk. When it must be there at once, such as behind a door that is about to open, prepare it first and turn it on once it is ready. Saved games and the other players of a multiplayer session know that a layer is prepared, too.

Turning a layer off keeps what play changed in it, and unloading it does not. Use `unload_layer` for a quest that starts over. It takes away every object of the layer that streams, also one that play moved or that a player carries, and brings back those that were destroyed once the layer is on again. This holds in saved games, in kept worlds and for every player.

A player who carries something of the layer loses it, so do not build an inventory out of the level's own objects. When a player should keep something, give them an object made in play in place of the level's: it is of no layer, and unloading does not touch it.

Two kinds of object stay as they are:

- An object that does not stream is not reset, because no layer takes it out. This is so for one that is Always Loaded, and for one with a script whose class does not let it leave.
- An object under which play put something that the level does not have there stays, with what is under it.

Layers work in a level that does not stream too: only they come and go in it. A saved game knows which layers play turned on or off, and so does a server that keeps its world.

An object whose class [does not stream](#which-objects-may-stream) stays in the world also when its layer is off. In a multiplayer session a layer that the server turns on or off is so for every player, also for one who joins later. What a client's own script turns on or off is so only on that machine, until the server says something else of the same layer. In a world of several zones it is so in all of them, as [the next section](#layers-in-a-world-of-several-servers) describes.

### Layers in a world of several servers

The first server of the world decides about its layers. With a zones file that is the zone whose name comes first when the names are sorted by their characters: digits come before letters, capitals before small letters, and `zone10` before `zone2`. In a world whose borders change it is the server the world began with. A script on another server asks it, and nothing about the layer changes anywhere until it has answered, so all players see the same world. While the first server is away, the layer stays as it was until that server is back. Then only the last thing that was asked is done, but an unload that was asked for is not forgotten.

| Function | On several servers |
|---|---|
| `streaming::is_layer_waiting(name)` | Whether something was asked of the layer here that the first server has not answered. Always false in a world with one server. |
| `streaming::is_layer_on(name)` | While the layer waits, how it was before. |
| `streaming::is_layer_ready(name)` | Whether it is done on every server that is running. The first server has to say so. On a server that starts while the first one is away, it is false for every layer until the first is back. |

What is still waiting is stored with the server's world, so a server that asked and stopped goes on asking when it is back.

An object of the layer that went to another zone is not brought back when the layer is unloaded, and it is no longer part of the layer when it returns.

## In Play in Editor

Play in Editor normally adopts the editor's world, with the open level already in it. When the open level streams or has layers, `PieSession::new` takes the level out of that world before anything of it plays (`TickLoop::take_out_streaming_level`) and requests it like any other level. It is read from the Play snapshot, `target/pie/play.level`, so unsaved edits are included, and it starts around the editor camera. As in a packaged game, the game ticks without a level for the moment the snapshot is being read.

Stop restores the editor's world from the undo snapshot taken before Play, so the editor gets its whole level back whatever was streamed out or changed.

Pressing Play while the game runs keeps the Play snapshot the session began with, because the world then holds only part of the level. If the project's native code changed, the new game library starts the level over from that snapshot; a level that does not stream keeps its world across such a reload. Changes to script classes alone reload in place in both cases.

### Seeing the cells in the editor

Open the viewport's **Overlays** menu and turn on **Streaming Cells** to see where the cells of the open level are. The viewport draws the box around every cell: yellow for a cell with objects, blue for one that is only there to be seen. A cell of a rigid frame is drawn turned and placed with its frame. The 256 cells nearest the camera are drawn, and the panel says how many the level has.

The cells are those of the level as last saved. They are worked out in the background when you turn the overlay on and after each save.

### Seeing which cells are in

To see why a part of the level is missing or slow to come, open the **Events** panel of the Game tab while the game runs. Its table **Streaming cells** lists every cell that is in the world, on its way in or leaving. What waits is at the top. The table has these columns:

| Column | Meaning |
|---|---|
| Place | The box around the cell's objects, in metres, and the rigid frame it is in |
| State | Waits to be read, Reading, Waits to enter, Waits for its layer, Entering, Loaded, Leaving or Failed |
| Kept for | What needs the cell: the viewer, another source by its number, a moving object, or a place that a script or plugin asked for |
| Time | How long the cell has been in that state |
| Objects, Size, Layer | How many objects it has, its size on disk once it is read, and its layer |

The table shows at most 64 cells, and the line above it counts all of them. The size is missing for a level whose cells are kept in memory. A game in a window of its own shows the same table in the editor that started it. Rust code reads the same facts from `LevelStreaming::cell_reports`.

## In a multiplayer session

The server streams around the character of every player, wherever they are, so each player has ground and scenery around them on the machine that simulates. A client streams around its own camera and character from its own copy of the level. Which of the level's scenery is in the world is never sent over the network.

What the server replicates is outside of streaming on both sides. An object that a client is told of is never taken out by the client's streaming, and one the server destroyed does not come back with its cell. A server that simulates one zone of a larger world (see the zones of a world directory) streams too. The scenery of a level is the same on every server, so each has what is around its own players. What one zone alone decides about, which is everything that acts or is replicated, stays in the world of the server that has it, and goes to the next zone as before.

### Scenery that play changes on the server

Every machine has its own copy of the scenery. When a script on the server moves a stone or destroys a fence, the server therefore tells the players what became of it. This needs no `ReplicationComponent`. A player who joins late or comes there later sees the same, and so does everyone when the server goes on from a saved game or a kept world.

The server looks every half second at the units that were written to, compares each with the level and sends all of what differs: which objects are gone, and the place, name, visibility and components of the others. Only the newest state of a unit counts. It goes to the players who are within about twice the range from which the unit's cell comes in, and to the others when they come that near. On the player's machine a unit that is out comes in as it was told. One that is in is changed where it stands, and only what differs is written.

A few limits follow from this:

- It is for things that change now and then. An object that moves all the time would jump twice a second, so give it a `ReplicationComponent`, which sends its movement smoothly.
- It covers what streams. An object that [stays in the world](#which-objects-may-stream), such as a dynamic body, needs a `ReplicationComponent`, and so does everything in a level that does not stream.
- Objects that a script makes during play are not scenery. Replicate them.
- When a script changes the same scenery on the server and on a client, the server's change wins when it arrives.
- A unit whose data is larger than about 63 KB after compression is not told. Players keep what they were last told of it, or what their own level has. The server's log says so once for each such unit.
- A unit that got a parent or child from outside is not told while it has one.
- In a world that several servers share, each zone still has its own scenery, and players are not told what changed.

## Where streaming does not apply

- The editor does not stream. It holds the whole level, or the [regions](/docs/engine-dev/scene-data/level-files#opening-part-of-a-level) of a split level that are open. Play in Editor streams it (see above).
- Objects with a trigger stay in the world.
- The box that bodies keep loaded around a mesh-shaped collider without a file holds everything its object shows, a lamp's light too. A collider on a folder with a whole street in it is one object that comes and goes as a whole.
- Ray casts and overlap queries find only the colliders that are in the world. A script or a character that looks further than the load range sees nothing there.
- A script that looks up an object by id or name does not find it while its cell is out. The log names the object, once, and says what to do. Turn on **Always Loaded** for what scripts look up from far away. Nothing is logged for an object that does not exist, that play destroyed or whose layer is off.
- Colliders of the 2D physics plugin are not declared for streaming.
- A level saved before version 2.2 (with world-space transforms) loads whole and logs a warning; saving it again in the editor fixes this.
- The whole level is still read, parsed and split when it loads, and read and parsed again for each save, so load time and the memory peak of both grow with the level. Only the memory held while playing does not.
- Beyond the load range only [stand-ins](#far-places) are drawn, and only in a level they were made for. A light and a sound end there, so choose the range by what may disappear.

## The code

| Part | Where |
|---|---|
| Splitting the level into cells (on the prepare worker) | `engine_backend::scene::level_streaming::plan`, `PreparedLevelFile::split_for_streaming` |
| The sizes the engine picks | `engine_backend::scene::level_streaming::plan::sizes`; `WorldSettingsData::keep_picked_sizes` in the editor |
| The range of one object | `engine_backend::scene::level_streaming::plan::range`; `StreamingSettings::range_for` |
| Saying why objects stay | `PreparedLevelFile::streaming_report` (`plan/report.rs`), which runs the same analysis as the split and changes nothing |
| Listing the reasons in the Problems panel | `ui_level_editor`, in `ui/streaming_findings.rs` |
| Bringing cells in and out | `engine_backend::scene::level_streaming::run`, `LevelStreaming::step` |
| Where the cells are, the sources and the moving spaces | `engine_backend::scene::level_streaming::grid`; `pulsar_scenedb::stream` decides |
| How fast the players move | `pulsar_game::tick::levels::pace` |
| Sources and readiness, cell events | `engine_backend::scene::level_streaming::sources` and `events`; for scripts `pulsar_game::scripting::streaming_natives` |
| Which objects go together | `engine_backend::scene::level_streaming::plan::groups` |
| What bodies need | `engine_backend::scene::level_streaming::bodies`, `LevelStreaming::follow_bodies` and `secure_bodies`; for physics `physics_plugin::streaming` |
| Which bodies wait for ground on disk | `LevelStreaming::hold_bodies`, which reports it through `pulsar_solids`; for physics `physics_plugin::ground` and `holds` |
| What an object shows, and whether it is still loading | `engine_backend::scene::content`; for meshes `meshes_component::mesh_content` |
| Cells on disk | `engine_backend::scene::level_streaming::store`, `StreamedCells::keep_on_disk` |
| Which component values play wrote | `engine_backend::scene::level_streaming::written`; `LevelStreaming::follow` on a tick that brings nothing in or out |
| How far a changed mesh goes | `engine_backend::scene::level_streaming::measured` |
| What play changed, while it is out | `engine_backend::scene::level_streaming::changed`; for saves `pulsar_game::save::track` and `capture` |
| What play changed, for the players of a session | `engine_backend::scene::level_streaming::share` on the server and `heard` on the player's machine; `pulsar_game::net::scenery` sends it |
| What scripts hold | `LevelStreaming::ask_what_is_held`, `ScriptRuntime::each_entity_held` |
| Objects of script classes | `pulsar_class::streaming_rule` for the component; `engine_backend::scene::level_streaming::plan::classes` puts them into cells; `LevelScripts` in `scripted` is the interface to the scripts, which `pulsar_game::scripting::driver::streamed` implements |
| The state of each cell, for the Events panel | `LevelStreaming::cell_reports` (`report.rs`); `engine_backend::scene::debug_tables` makes the table |
| Layers | `engine_backend::scene::level_streaming::layers` |
| Stand-ins for far places | `engine_backend::scene::level_streaming::squares`: `bake` makes them, `cut` picks which are shown, `drawn` puts them into the world; the meshes plugin's `far_squares` makes one mesh of a square |
| In the game loop | `pulsar_game::tick::levels` and its `streaming` module; `TickLoop::level_streaming` |
| In Play in Editor | `pulsar_game::embed::PieSession::new`; the snapshot is written by `ui_level_editor`'s `begin_pie` |
| Declaring a class | `ClassSpec::streams`, `ClassSpec::solid` or `ClassSpec::role`, registered as a `StreamingClassRegistration` or `SolidClassRegistration` that disappears when its plugin is disabled |

## Measurements

On a CPU-only release run with 99,856 objects over 3.2 by 3.2 km and default settings, the world held 1,303 objects at the start and 3,140 at most. Putting the level into the world took 10 ms (after 210 ms of sorting on the worker), compared with 910 ms for the whole level, and a tick while moving at 100 m/s had a p99 of 1.1 ms.

On a laptop GPU (20,667 objects, crossed at 100 m/s), the median frame fell from 28 to 30 ms without streaming to 25.4 to 26.0 ms with it, and frames over 33.3 ms fell from 23 to 29 percent to 0.1 to 0.5 percent. The machine was GPU-limited; a frame in which cells change costs about 2 ms more CPU, and the CPU-limited case was not measured.

An earlier version made the median frame much worse while cells moved. The causes, which are useful to remember, were: a new object that named a loaded asset rebound that asset to every object naming it (now only the new holders), each changed column made its own GPU submit (now one `ScatterBatch`), decoding a mesh component looked its file up on disk while the world was locked, and the write lock was taken on every tick. A step still ends only between objects, so one slow object can overrun the budget by itself.

Two other causes of single slow ticks were the indexes that find objects by id and by parent (see [Indexes](/docs/engine-dev/scene-data/scene-data#indexes)). An index that nothing read while cells moved made the next reader pay for all of them, and one that outgrew its hash table moved every entry at once. Both are now spread over the ticks. What remains is SceneDB's component columns: a column is one contiguous array, so when the number of objects in the world first passes a power of two, the columns are copied in the tick that does it. The ignored test `what_a_streaming_tick_costs` measures all of this.

In a debug build, 1,000 objects of a script class, each with a child object, left the world in 105 ticks and came back in 57. The median tick took 3.0 ms, compared with 1.1 ms for a tick in which nothing streamed. The longest took 11.5 ms. A release build was not measured.

## Not built

- Loading a saved game or a zone of a server from the cells of a package ([level files](/docs/engine-dev/scene-data/level-files)): both read the whole level.
- Telling a client of scenery that was changed on the server and is not replicated.
- Keeping what play changed on disk while it is out. It is held in memory, without its entities.
- A fade between a stand-in and the objects it stands for.
- Stand-ins that show what play moved at its new place.
- Letting objects of script classes leave on a player's machine, or in a world that several servers share.

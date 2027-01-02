---
title: "SceneDB Inspector"
description: "A read-only window for looking inside a live scene's data."
order: 11
---

Pulsar stores a scene in **SceneDB**, a database of **entities** (the things in the scene) and the **components** attached to them. The SceneDB Inspector is a window that lets you look inside a live `pulsar_scenedb::World` while the engine is running. It is useful when you need to see exactly what data an object holds, down to its bytes. The window only reads, and offers no way to edit a scene.

Open it from the Tools menu or the status bar, under "SceneDB Inspector". Its code is in `crates/editor/ui_scene_inspector`, part of the tool layer.

## Which scenes appear

The list of inspectable scenes is kept by `engine_backend::services::scene_directory`. The owner of a scene calls `publish(&shared_scene, label)` and keeps the returned `PublishedScene`. The directory holds only weak handles, so it does not keep a scene alive. The level editor panel publishes its scene, and Play-in-Editor shares that world, so you can inspect a running game there. Anything else that has a `SharedScene`, such as a preview editor or a plugin's editor, appears once it publishes the scene in the same way. A game running in its own process is not listed.

## What the window shows

The window has three panes.

![The SceneDB Inspector with the Directional Light selected, its components listed and the Transform fields shown](/docs/assets/scene-data-index/01-inspector.webp)

*The SceneDB Inspector: objects on the left, the components of the selected entity in the middle and the fields of one component on the right.*

The **Browser** pane lists what is in the scene, in four tabs: **Objects** (the object tree), **Entities** (all of them, by index), **Types** (component types, each of which opens to its entities) and **Archetypes** (the groups of entities that share the same set of components). Its search box matches words against names, stable ids and forms such as `12v1`. `has:Type` or `c:Type` searches by component, and `-term` excludes a term. The arrow keys, Page Up, Page Down, Home and End move the selection, and left and right close and open entries.

The **Components** pane shows the identity of the selected entity (index, generation, bits, archetype, row, stable id and owner), then its components, then the components of each attached component instance.

The **Data** pane shows the selected component as **Fields**, **Hex** or **Binary**.

References to entities that appear in fields, owners and column gutters are links, and the Back and Forward buttons walk through your selection history. "Follow editor selection" keeps the inspector on the level editor's primary selection. When you select another entity, the same component type stays on screen.

## The Fields view

To show a component's value, the inspector uses the first of these methods that applies (`utils::detail::decode`):

1. The scene model's own types have dedicated code in `utils::builtins`, since they register no reflection information. An `UnresolvedComponent` shows its stored payload and the reason it is unresolved.
2. A registered component class is read through its `#[property]` getters, with their categories.
3. Otherwise `RUNTIME_TYPE_REGISTRY` is consulted for the type, in the order its fields were declared. If one member has no serializer, the whole struct cannot be serialised, but every field is still named and the error shown.
4. If none of these applies, only the bytes are offered.

When you add a new component to the scene model, give it an arm in `builtins`. A plugin needs to do nothing, because classes and `Reflectable` types are already covered.

Values are held as JSON next to their `RuntimeTypeInfo`, and `utils::fields::rows` builds rows only for what is open. Lists with more than 100 items open as ranges. Enums, booleans, colours (a name or type containing "color" with 3 or 4 numbers), vectors of 2 to 4 numbers and entities have widgets of their own. Rows and bytes that have changed are highlighted for 1.5 seconds.

## The assets view

Click **Assets** in the toolbar to list the assets of the scene in place of its entities. Each row shows the stage of the asset, its kind and source, how many component fields name it and the size of its data. A failed row shows the message of the loader instead.

| Stage | Meaning |
|---|---|
| Waiting | It is named and not being loaded yet. |
| Loading | A load is in flight and there is no data yet. |
| Resident | The data is here and something uses it. |
| Cached | The data is here and nothing uses it, so it is the next to be dropped. |
| Stale | The data here is being replaced, because a reload is waiting or in flight. |
| Evicted | The data was dropped. A new reference loads it again. |
| Failed | The last load failed. |

The list comes from `World::asset_statuses`, which the window calls on its background read. It covers what the world knows of. Video memory that a renderer holds of its own, such as the streamed pages of virtual geometry, is not in it.

## The byte views

The byte views show a value exactly as it lies in its storage column (using `size_of_val` of `World::get_dyn`). Data held on the heap therefore appears only as its pointer, length and capacity. You can view "This entity" or "All entities (column)", in which case each record starts a new row, read one page of at most 65,536 rows at a time.

Where the memory layout is known (from `RuntimeTypeInfo` struct offsets, or `offset_of!` in `builtins`), bytes are tinted by field and named in a legend. The footer reads the bytes at the cursor as numbers in either byte order. You can click, drag and shift-click, use the arrow keys, Ctrl+A and Ctrl+C, and type an offset such as `31`, `0x1f` or `1fh` into the offset box, which also turns to the right page.

## How the inspector reads a live scene

Reading a scene that the engine is changing must not slow the engine down (`handlers::refresh`). The user interface thread never takes the scene's lock. One job at a time runs on the background executor, and its result is applied on the interface thread.

Scanning the index takes the lock in slices of 2,048 entities, because the renderer writes to the scene every frame. The scan is skipped while `World::revision` has not changed. While the inspector is set to Live, the selected value is read at most every 200 ms and the index every 750 ms. Each is read less often the longer its last read took (20 times and 25 times that duration), so that a very large scene or value cannot crowd out writers. The status line shows both costs. It also shows how many bytes the scene stores and has reserved, and how many queries and changes it had per second since the last read (`utils::usage`, from `World::stats`).

A component's value is serialised while holding one read lock. A very large value holds up writers for that long. The back-off limits how often this happens, and Pause stops it altogether. Every list in the window (browser, components, fields, bytes and legend) is a `uniform_list`, which draws only visible rows.

## Tests

Run `cargo test -p ui_scene_inspector`. The tests cover the data model on plain worlds, plus one headless window test over 40,000 objects. That test draws each view and tab, exercises live and paused refresh, column paging, keyboard handling in the byte grid, a long list, history, despawning an entity and closing the scene. It checks state, not pixels.

## Limitations

GPU mirror buffers (the row buffers and variable-length pools) are not read back. The VRAM Map shows how much memory they take (see [VRAM](/docs/engine-dev/memory/vram)). Values cannot be edited; editing would have to go through the level editor's commands so that it could be undone.

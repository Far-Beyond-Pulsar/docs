---
title: "Hierarchy (outliner) performance"
description: "How the hierarchy panel avoids doing work proportional to the whole level, and what still does."
order: 50
lastUpdated: "2026-12-30"
---

The hierarchy panel lists every object in the level. Its rule is that an action should cost about as much as repainting the rows that changed: proportional to the rows on screen or to the objects that changed, never to the whole level and never quadratic. Selecting an object once froze the editor for about two seconds because the whole tree was rebuilt with quadratic lookups.

![A level with 37 objects, its folders listed in the Hierarchy panel](/docs/assets/hierarchy-performance/01-hierarchy.png)

*The Hierarchy panel of a level with 37 objects, grouped in folders.*

Mature editors achieve this by storing parent-to-children order as data, keeping selection separate from "the scene changed", keeping a persistent row model that is patched from fine-grained events, and building UI only for visible rows.

A level with 20,000 objects makes the difference visible. You click a lamp. What has changed? Two rows: the old one loses its highlight and the new one gets it. About 40 rows are on screen. If the click asks for the parent of each object, and each answer searches through the list of all objects, that is 20,000 times 20,000 steps, 400 million, for two rows. This is what **quadratic** means here, and it is why nobody noticed it in a level with 50 objects.

## How it works now

**Rows for what is shown.** `HierarchyRows` in `ui_level_editor/src/ui/hierarchy/rows.rs` keeps the rows from one render to the next. Only an object you can scroll to has a row: the roots and what is in an expanded object. To list the rows, the panel walks down from the roots and enters only expanded objects, so opening a level costs what is expanded. The number in the header still counts every object.

**An edit reads the rows it changes.** `HierarchyWatch` in `ui_level_editor/src/core/scene_edit/objects.rs` keeps a change cursor on each component a row is built from, and `poll` says which objects were written and what that touches:

| Written component | Rows read again |
|---|---|
| `Name`, `ObjectType`, `RenderProps` | The object's own row |
| `Visibility`, component attachments, level instance members, class instances | The object's row and the rows under it |
| `SiblingIndex`, `InternalPart` | The row that lists the object as a child |
| `StableId`, `Parent` | All of the above |

A row is changed in place and the tree shares it, so a rename needs no new list. Only a change to a list of children walks the expanded tree again, and that walk keeps every row it already has. The panel reads everything again only when a journal overflowed or the world was replaced. The test `rows::tests::following_agrees_with_reading_everything_after_any_edit` compares the kept rows with freshly read ones after random edits.

**Searching by name.** A search also shows objects that have no row, so `HierarchyRows::search` reads the name of every object once, when the text changes. After that, `update` tests only the objects that a change wrote or moved. The walk then enters only the objects that have a match under them, and reads rows only for what it shows. Without search text, none of this runs.

**Values inside components.** A row also shows a value from a component's fields, the movability of a mesh or light. No cursor follows those fields. They change through edits, so when the revision of the undo history changes, the panel reads that value and the icon again for the rows that are shown.

**The tree widget.** `hierarchical_list_view.rs` flattens the items it is given once for each content key. The panel changes the key only when the list of rows changes. A host that gives the widget only some of its items states the full number with `with_item_count`.

**Selection is not a change to the tree.** The watch has a separate cursor on `Selected`. A selection change flips the flags of the rows that joined or left the selection. A gizmo drag, which writes only transforms, does not wake the panel. Multi-selection is world state: each selected object has `Selected { order }`, and the highest order is the primary.

**A playing game.** A game that spawns or removes objects changes the tree on every frame, and each render of the panel also rebuilds every view above it. While a game plays in the editor, the panel shows the game's changes four times a second (`HierarchyPanel::render_due`). Your own selection and edits show at once.

**World Settings.** The panel shows the level's settings, its render pipeline and the components a level holds once, such as its sky. `WorldSettingsWatch` in `ui_level_editor/src/ui/world_settings/watch.rs` follows only those, so a drag, a click or an edit of another object does not draw the panel again. The environment window also lists objects by name, and it draws again when an object is added, removed or renamed.

**Indexes in the scene model.** `pulsar_scene_model` keeps an id index and a children index that follow SceneDB's change journals, sharing `journal_follower`. Following the journals means that a direct write of `Parent` or `StableId`, an undo, a restore or a replicated write cannot bypass them. A separate `Children` component was rejected because it would be a second copy of `Parent` that every writer had to keep in step. `children_of` reads one ordered set, and `SceneWorldExt::descendants_of` replaces the hand-written subtree walks. The test `child_index::tests::agrees_with_a_scan_after_any_edit` compares the index with a full scan after random edits. Timings are on the [Level loading](/docs/engine-dev/scene-data/level-loading) page.

## What still costs too much

- Adding, removing or moving an object walks every expanded row, so it costs more in a level where every folder is open.
- A row that lists many children copies all of their ids when one of them is added or removed.
- Ids are `String`s cloned into keys, child lists, closures and selection sets.
- The selection commands in `ui/selection.rs` and the **Move to folder** menu read every object when you use them.

## Measuring

The test `hierarchy_edit_report` measures one edit from the poll to the drawn frame, in levels of 1,010, 20,200 and 50,500 objects with one folder open, and of 20,200 objects with every folder open:

```text
cargo test -p ui_level_editor --lib hierarchy_edit_report -- --ignored --nocapture --test-threads=1
```

The table shows a debug build on a cloud machine with 4 cores. About 18 ms of each time is drawing the window, whatever the size of the level.

| Edit | Objects | When every row was rebuilt | Now |
|---|---|---|---|
| Rename | 20,200 | 189 ms | 18 ms |
| Rename | 50,500 | 433 ms | 27 ms |
| Add an object | 50,500 | 429 ms | 31 ms |
| Add an object, every folder open | 20,200 | 211 ms | 84 ms |

In the editor, record the `render_stats` scopes `hierarchy: refresh rows`, `hierarchy: walk` and `hierarchy panel: element build` for a click, a rename, a reparent and scrolling. The targets are a selection click under 1 ms at 100,000 objects, constant cost to edit one object and scrolling proportional to visible rows. A selection click or a rename should show no `hierarchy: walk` span at all.

---
title: "Hierarchy (outliner) performance"
description: "How the hierarchy panel avoids doing work proportional to the whole level, and what still does."
order: 50
lastUpdated: "2026-12-29"
---

The hierarchy panel lists every object in the level. Its rule is that an action should cost about as much as repainting the rows that changed: proportional to the rows on screen or to the objects that changed, never to the whole level and never quadratic. Selecting an object once froze the editor for about two seconds because the whole tree was rebuilt with quadratic lookups.

![A level with 37 objects, its folders listed in the Hierarchy panel](/docs/assets/hierarchy-performance/01-hierarchy.png)

*The Hierarchy panel of a level with 37 objects, grouped in folders.*

Mature editors achieve this by storing parent-to-children order as data, keeping selection separate from "the scene changed", keeping a persistent row model that is patched from fine-grained events, and building UI only for visible rows.

A level with 20,000 objects makes the difference visible. You click a lamp. What has changed? Two rows: the old one loses its highlight and the new one gets it. About 40 rows are on screen. If the click asks for the parent of each object, and each answer searches through the list of all objects, that is 20,000 times 20,000 steps, 400 million, for two rows. This is what **quadratic** means here, and it is why nobody noticed it in a level with 50 objects.

## How it works now

**Projection.** `get_hierarchy_projection` makes one query to build the parent-to-children map and walks it depth first, so a rebuild is linear. Each row carries its entity, and object icon registrations are sorted once per rebuild.

**The tree widget.** `hierarchical_list_view.rs` builds its id-to-index map and set of roots once per render and takes a snapshot of the expanded set instead of locking per row. Every tree that uses the widget benefits, including the file manager.

**Selection is not a structural change.** `HierarchyWatch` in `ui_level_editor/src/core/scene_edit/objects.rs` keeps change cursors on the components that define the tree (`StableId`, `Parent`, `SiblingIndex`, `Name`, `ObjectType`, `Visibility`, `RenderProps`, component attachments, level instance members and class instances) and a separate cursor on `Selected`. `poll` reports either a structure change or a selection change. An overflowed journal or a replaced world counts as structure, as does a change to the undo history's revision, which is how edits to component fields reach a row. A gizmo drag, which writes only transforms, does not wake the panel, and a selection change only flips row flags. Multi-selection is world state: each selected object has `Selected { order }`, and the highest order is the primary.

**Indexes in the scene model.** `pulsar_scene_model` keeps an id index and a children index that follow SceneDB's change journals, sharing `journal_follower`. Following the journals means that a direct write of `Parent` or `StableId`, an undo, a restore or a replicated write cannot bypass them. A separate `Children` component was rejected because it would be a second copy of `Parent` that every writer had to keep in step. `children_of` reads one ordered set, and `SceneWorldExt::descendants_of` replaces the hand-written subtree walks. The test `child_index::tests::agrees_with_a_scan_after_any_edit` compares the index with a full scan after random edits. Timings are on the [Level loading](/docs/engine-dev/scene-data/level-loading) page.

## What still costs too much

- A structural change, however small, rebuilds every row.
- Ids are `String`s cloned into keys, child lists, closures and selection sets.
- The properties panel and world settings still wake on every write to the world, because they compare `world_revision()`.

## Not built

- A persistent `HierarchyModel` owned by the panel, with rows keyed by entity and ids as `Arc<str>`, patched per changed entity from the change cursors, with the full rebuild used only on first open or journal overflow. The visible list would be cached and patched on expand and collapse.
- Building rows lazily inside the virtual list's range callback, with class role, movability and icon computed only for visible rows and memoised per entity, and search run on the model.

## Measuring

Use stress levels of 10,000, 50,000 and 100,000 objects, both flat (all roots) and nested. Record the `render_stats` scopes `hierarchy: refresh cache`, `hierarchy: ECS snapshot` and `hierarchy panel: element build` for a click, a rename, a reparent and scrolling. The targets are a selection click under 1 ms at 100,000 objects, constant cost to edit one object and scrolling proportional to visible rows. A selection click should show no `hierarchy: ECS snapshot` span at all.

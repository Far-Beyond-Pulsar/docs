---
title: "Inspector (properties panels)"
description: "How the editor's properties panels show any amount of data through one virtualized list."
order: 5
lastUpdated: "2026-12-31"
---

An inspector, or properties panel, shows the settings of whatever you have selected and lets you change them. Selections can contain very large data, such as an array with a million entries, so Pulsar builds every properties panel on one **virtualized list**. A virtualized list creates only the rows that are on screen. No scroll area is nested inside another and nothing is split into pages: content of any size, with rows of any height, is handled by the single `gpui::list` that the panel owns.

![The Properties panel of a cube that has a transform, an icon slot and three components](/docs/assets/physics/05-collider-added.webp)

*The Properties panel of the selected object: its name and transform, then its components.*

This page explains the parts of the inspector, how to write an editor for a property so that it fits in, and the rules that keep the panel fast.

Imagine that you select an object whose component holds a list of 100,000 points. The panel has room for about 30 rows. It creates those rows and gives the scroll bar the length that it would have if all 100,000 were there. When you scroll, rows that leave at the top are dropped, and others are made at the bottom. The cost depends on the height of your screen and not on the length of the list.

## The parts

| Part | Where it lives | What it does |
|---|---|---|
| `inspector_model` | `ui_common` | A pure data model: `CardDesc` and `PropDesc`, the search `Query`, `CollapseState`, and `flatten`, which produces `InspectorItem`s (`Card`, `Category`, `Property`, `Child`, `Body`). |
| `Inspector<V>` | `ui_common` | The visible panel: search box, collapse-all button, scrollbar, the list, and the card and category frames. The host gives it `CardDesc`s and a `render_row` callback. |
| `VirtualRows` | `pulsar_reflection` | The interface through which an editor offers its content as rows of the panel's list: `row_count`, `render_row`, `on_change(wake)` and `mark_stale`. It is carried by `BoundPropertyEditor::rows` and `.with_rows(..)`. |
| `CompositeEditor` | `ui_common::composite_editor` | The fallback editor for any array, map or struct that has no editor of its own. It shows a tree over the value's JSON (`composite_model`), and only expanded branches become rows. |
| `ReflectedListEditor` | `ui_common::reflected_list` | The editor for a `Vec<T>` of reflected items (`ReflectedListItem` in `helio_component`). It uses the same `VirtualRows` interface. |
| The terrain layer stack | `plugins/vendor/voxel/editor/src/stack_editor.rs` | An example of a plugin's own list editor built on the same interface. |

A *card* is one collapsible section of the panel, usually one component of an object. *Reflection* is the engine's ability to describe a type's fields at run time, which is how the inspector can show a type it has never heard of.

## The shared look

The details views for Blueprint and Material nodes use the same virtual inspector. In a graph, an editable pin that has no wire shows a small value chip drawn by the [graph canvas](/docs/engine-dev/editor/graph-canvas). Activating a chip places one reflected editor at the pin, and it edits the value through the same path as the side panel. The editor scales with the graph zoom while pin labels are visible. A texture input of a Material node that has an asset assigned reserves a preview row below its pin. Graphy lays out the following pins and wires around that row and asks for the thumbnail when the row is visible at a detailed zoom level.

The way a reflected value looks is defined in exactly one place, `pulsar_reflection::prims::style` (behind the `prims-gpui` feature, in the reflection repository). The property editors, the frames of this panel, `CompositeEditor` and the [SceneDB Inspector](/docs/engine-dev/editor/scene-inspector) all share it. It provides `property_row` (the name in a column `NAME_SHARE` wide with the value beside it, at least `ROW_HEIGHT` tall), `control_box` for inputs, and helpers for values drawn according to their kind: `bool_value`, `vector_value`, `color_swatch`, `variant_box`, `heading`, `chevron` and `mono`.

The rules for showing a value as a tree live in `pulsar_reflection::value_tree`. These rules cover which nodes start open, how long containers are split into ranges, how a closed node is summarised and how numbers are written. Change them there, because the properties panel and the SceneDB Inspector both follow them. Each of the two still walks its own tree, since the panel edits values while the inspector only reads them (following entity links, highlighting changed values and copying).

## Writing a new editor

Lay a new editor out with `property_row` (or `prims::editor_row`, which is the same thing) and take its widgets from the same module. Do not build your own row of label and control, or the columns will no longer line up. `Inspector::wrap_row` draws the thin separator lines, the tint on every second property and the hover highlight.

Every number type uses the same editor, `prims/core/number.rs`. It keeps to the limits of the property, moves by its `step` and writes only what somebody typed: the text in a field is rounded, so leaving a field does not write it back. An editor of your own finds the limits in `PropertyEditorArgs::limits`. See [property limits](/docs/engine-dev/scene-data/reflection#property-limits).

## Changed values

A property whose value differs from its default is marked with an accent-coloured bar before it and a revert button after it. This is done by `ui_common::decorate_property_override`, which reserves the space even when the marks are absent, so that nothing shifts. For a component that a class placed on an object, the default is the value in the class slot. Otherwise it is whatever the component declares (`PropertyDefaults`, described in [Reflection](/docs/engine-dev/scene-data/reflection)). Both the properties panel and World Settings show these marks. A value that its class no longer has a place for is listed on the class card, as described in [Values that no longer fit the class](/docs/engine-dev/editor/classes-from-objects#values-that-no-longer-fit-the-class).

The revert button runs `SceneCommand::RevertComponentProperty`. It can be undone, and when several objects are selected and edited as one, it reverts each to its own default. Whether a value differs is worked out when its row is first drawn and is kept until the card's values change, so that a long list is not compared again on every frame.

## Several objects at once

When the selected objects share one archetype (the same type and the same components), an edit goes to all of them. A row whose value differs between them says **Mixed** beside its editor, which shows the value of the primary object. Typing a value gives it to every selected object and the mark goes away. The Transform section does the same for one number at a time: typing Position Y sets Y on every selected object, and each keeps its own X and Z, as one undo step. A number typed digit by digit is one undo step, from the first keystroke until Enter or leaving the field, and each press of a step button is its own. In a shared editing session undo still steps back one keystroke at a time. Its fields show the primary object's values and carry no **Mixed** mark. The object's header (name, layer, visibility, lock and streaming) changes the primary object only. Objects of different archetypes are not edited together: the panel says so and shows the primary only.

**Preview changes**, above the fields, holds edits to a shared selection instead of applying them (`state::batch_preview`). A component field or a transform row with a held edit says **Held** and shows the new value, and the list above names each object with the value it has and the value it would get. **Apply** writes every held edit as one undo step (`SceneCommand::ApplyToMany`). **Discard**, or turning the switch off, drops them, and the level is unchanged. Selecting other objects puts the held edits aside, and the next edit held for them drops the old ones. The preview covers component fields and the transform's typed and stepped numbers: the object's header, the revert button and the viewport gizmo write at once.

## Notes on cards

A card can carry a note under its title. It lists the numbers that are outside their [limits](/docs/engine-dev/scene-data/reflection#property-limits), and what the component needs and does not have: a name in one of its object references that no object in the level carries, and a class it is attached with (`requires` on its registration) that has since been taken off the object. The class reports its references through its `ObjectReferenceRegistration`, so a new class gets the note by registering one. The note is worked out when the card is built and when the component changes. Deleting the object a component names does not change the component, so that note appears the next time the card is built.

## Status lines on cards

Some components do work in the background, such as baking data. A plugin can show the progress by registering a `pulsar_world_registry::ComponentStatusRegistration`. Given the component's value, the registration returns a closure that reads the line to display. `Inspector::set_card_status` shows that line in a muted colour under the card title. The properties section calls the closure when the card is built, and then on a 250 ms interface tick while any card has one. The closure must not read the world. The first user of this is the bake state of the mesh impostor (`meshes_component::impostor_status`).

## Rules

**Keep property rows small.** Anything that can grow large implements `VirtualRows`. For example, the material slots of a static mesh offer one row per slot, and each slot's asset picker is set up only when the inspector asks for that row. In the picker, **Create** is the first result when it matches the search.

**Report row counts to the host.** The host (`ObjectTypeFieldsSection`) reads `PropertyStateManager::virtual_row_counts` on each render and calls `Inspector::set_extra_rows`. Editors can wake the host through `PropertyStateManager::set_wake`.

**Do no per-frame work that grows with the data.** An editor should skip `set_value` unless the address of the value has changed or `mark_stale` has been called. When the host reads a value again, it calls `PropertyStateManager::mark_stale(editor_key)`.

**An editor receives only its own property.** If its choices depend on another property of the same card (for example, the channels of the chosen sound file), it reads that property with `ui_common::card_values::beside`, either while it is being created or when its value is set. The level editor publishes the card's values for this purpose. Where a panel does not, `beside` returns `None`, and the editor must cope with that.

**Things start collapsed.** Cards and sections start closed, as does everything inside a composite value, and field editors are created when first drawn. The exception is a composite property with between 1 and `value_tree::OPEN_BY_DEFAULT` (16) children, which starts open in a host that registered a wake with `PropertyStateManager::set_wake`. This is decided when the editor is built, so later edits never open or close it.

**Large containers are split into ranges.** A composite list or map with more than `value_tree::CHUNK` (100) children is shown as ranges, each of which opens to its items or to narrower ranges. A struct always lists its fields directly.

**Nested scrolling is opt-in only.** It is requested with `composite_editor::request_subscroll` and is never used as a shortcut.

**Read no class files on the user interface thread.** Only a class root, or a generated child of one, can show class variables or slot defaults. For these the panel uses the definition that the instance was last built from, which the world holds, and so do undo capture and the editing of a variable. The project's class registry, which scans every class folder, is consulted only for an instance that was never built. The panel then keeps what the scan found until the class definitions change.

The scene commands that act on a class instance follow the same rule. Reverting a slot, resetting all overrides, duplicating an instance and undoing work from definitions in memory. An undo step keeps the definition each instance was built from, so that it can bring back a deleted instance. It does not use a definition whose class has been updated since, and in that case the class is read again. These two refinements, and the keeping of the scan, have not been compiled or run.

The list of a class's script variables is the exception, because it is part of the compiled module. It is read on an editor task, and the class card appears when it arrives. Only one read runs at a time, however often the world changes. While the variables of the same class are being read again, the card already shown stays.

## While a game plays

A moving object changes on every frame, and showing a change rebuilds the card it is on and every view above the panel. While a game plays in the editor, the Properties panel therefore does not follow what the game changes. It builds again when you select another object, and it shows what you change yourself, so a value you set does not keep its old look. World Settings is held still in the same way (see [Render runtimes](/docs/engine-dev/rendering/render-runtimes)). Once the editor is back in edit mode, both panels read the level again and follow every change at once. A game that plays in a window of its own leaves the editor in edit mode, so the panels behave as they do without a game.

A panel tells your changes from the game's by `SceneDomain::edit_count`, which commands, undo and redo raise. A change made in one of these panels in any other way does not show until the editor is back in edit mode.

## Measuring performance

The inspector has a stress test covering a 1,000,000-leaf array, 200×50 feature spawns, a 300-layer stack and a 20,000-row card:

`cargo test -p ui_level_editor --lib inspector_stress -- --include-ignored --nocapture --test-threads=1`

Tests that draw a window must take `RENDER_LOCK`, because `render_stats` is shared by the whole process.

To measure resizing of the sidebar, run:

`cargo test -p ui_level_editor --lib properties_panel_resize_report -- --ignored --nocapture --test-threads=1`

This test changes the panel width on every frame and prints the views that were rebuilt, the list rows that were built (marked `list: item built (visible)` or `(measure only)`) and the time taken per kind of row (`properties row: ...`). A resize must cost one draw per step and build only the rows on screen. Two behaviours make this true:

- When the width of a `gpui::list` changes, it keeps the heights of off-screen rows as estimates, while rows on screen are measured again every frame anyway. Discarding all the heights would mean measuring the extra rows above and below the viewport on every frame.
- A single-line `InputState` does not send a notification when only its size has changed. A notification sent during drawing would schedule a second frame that rebuilds every parent view.

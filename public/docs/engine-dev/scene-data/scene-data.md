---
title: "Scene data"
description: "How a scene is stored in SceneDB, who writes it, who watches it and how it reaches the GPU."
order: 1
lastUpdated: "2026-12-29"
---

The *scene* is everything in an open level: the objects, their positions and names, and the components attached to them. In Pulsar, a database called SceneDB owns all of that state. This page explains how the scene is stored, who is allowed to write it, how other code watches for changes and how the data reaches the graphics card. Almost every engine feature reads or writes the scene, so these rules matter throughout the codebase.

![The components of one scene object in the SceneDB Inspector](/docs/assets/scene-data-index/01-inspector.webp)

*What one object of a level is made of in SceneDB.*

## What happens when you make a lamp red

You select a lamp, open the colour field and choose red. This is all that happens:

1. The properties panel writes the colour into the lamp's component in the database. It does not send a message and does not tell anybody.
2. The database notices that this field has a copy on the graphics card, and marks its row as changed.
3. At the start of the next frame, all changed rows are uploaded together. This is one row now. If a script changed 500 lamps, it would be 500 rows in one upload.
4. The renderer reads the rows as in every frame. The lamp is red.
5. Whoever shows the colour, such as a second properties panel, had told the database that it wants to know about this lamp. It is told now and draws itself again.

There is no copy of the lamp in the editor, none in the renderer and none in the game. This one fact explains most of the rules on this page. A second copy would have to be kept equal to the first, and sooner or later somebody forgets a case.

## Data flow

Data flows in one direction.

1. An edit (from the properties panel, the gizmo, a command, a script, a plugin, a dropped asset or a placed class) writes the typed value straight into the `World` (SceneDB's store of entities and components), using `insert`, `get_mut`, `insert_dyn`, or a reflected setter through `get_dyn_mut`. There is no intermediate queue, no JSON copy and no "refresh" call.
2. As part of that same write, the `World` mirrors the fields marked `#[gpu]` into rows destined for the GPU. Once per frame, `World::flush_gpu_mirror` uploads the rows that changed.
3. Systems that need data read the `World` or the GPU mirror. Renderers draw from the mirror, and Helio's scene and environment *joins* (operations that combine rows from different components) derive, on the GPU, the rows that its render passes consume.

Nothing in this direction subscribes to anything. Subscriptions run the other way, for views of the data (see [Observers](#observers)).

## Ownership

There is exactly one handle to the scene: `engine_backend::scene::SharedScene`, an `Arc<RwLock<pulsar_scenedb::SceneDb>>`. The editor, the renderer, the game tick and Play in Editor all share it. There is no second scene store, snapshot or metadata database.

Every scene object is a SceneDB entity carrying typed components: `StableId`, `Name`, `Transform`, `Visibility`, and the hierarchy components `Parent` and `SiblingIndex`.

Every component attached to an object is its own *component-instance entity* (defined in `pulsar_scene_model::attachments`). That entity carries three things: the typed value; a `ComponentOwner`, which records the owner object and an enabled flag and is mirrored to the GPU so that render passes can join a component's row to its owner; and a `ComponentMeta`, which holds a stable `ComponentInstanceId`, the class name, the presentation parent (where it appears in the editor's list) and class-slot provenance. The object's `ComponentAttachments` lists its components in presentation order. Because each is a separate entity, an object with several components of one class simply has several entities.

A class that the current build does not know, or a record that fails to decode, is kept as an `UnresolvedComponent`. It holds the original data word for word and is never treated as a live component.

Finally, `RenderProps` holds only the free-form `props` from an object's file. It holds no list of components.

## Components and registration

A plugin's component class is an ordinary `impl Type {}` block marked `#[world_component]`, registered by the plugin's root crate with `p.components().class::<T>(…)` (see the "Component classes" section of the [Plugin System](/docs/engine-dev/foundations/plugin-system)). The few components that belong to the engine itself use `#[register_world_component]`. In both cases `pulsar_world_registry` receives a default factory, a boundary decoder (which reads the component from a file), a clone function and type-erased insert and remove functions. The class name is the Rust type name.

A struct that derives `SceneStore` and has `#[gpu]` fields gets a GPU mirror generated for it. Wrapping data in `GpuHeavy<T>` keeps large GPU data out of the component column, so the column holds only a reference.

A component that has no runtime consumer yet is declared with `declare_unfinished_component!`, giving a reason and a tracking issue. When such a component is attached, it is reported, so it does not look supported when it is not.

Native component lifecycles (`construct`, `begin_play`, `tick`, events and `end_play`) run from the component's lifecycle table (`ActorTable`, registered through `ClassSpec::actor`) on the live typed value, within a session's scope (`SessionScope`, which holds the session kind, level settings and resources). SceneDB itself has no actors or lifecycles: the registry is `pulsar_component_lifecycle`, and `tick_live_components` in `pulsar_world_registry` drives it. See [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle).

## Where JSON is used

JSON appears only at the edges of the system: level files, the offline migration tool, the record API (`pulsar_world_registry::instances`), reflection save codecs and asset files. When a level is loaded, its records are migrated (by `pulsar_class::records`) and decoded once into component-instance entities. After that, history, undo, class instantiation, scripts and the editor all copy and write typed values.

## Hidden objects

An object is **shown** only when it and every one of its parents are visible. Each object stores only its own flag (`Visibility`), and the combined rule is applied in one place, the module `pulsar_scene_model::shown`.

- Code on the CPU that needs to know (picking, the gizmo, the outliner, the ray scene, cables, portals, splines, widgets and foliage) calls `is_shown` or `SceneWorldExt::is_shown`. Nothing else walks the parent chain to work out visibility.
- The result is derived for each world from the change journals of `Visibility` and `Parent`. It therefore costs work only when one of those changes, and only for objects underneath the change.
- The GPU row `object_hidden` comes from a derived marker component, `NotShown`, which `shown::publish` writes. `SceneRenderer::upload` calls `publish` before flushing the mirror. Anything else that flushes a mirror itself (a test or a tool) and hides objects must call `publish` first.
- Code that follows journals watches `Visibility` and `Parent` and asks again when they change.

## Indexes

Finding an object by its id (`entity_for`), a component instance by its id (`attachments::instance_by_id`) or the children of an object (`children_of`) does not scan the world. Each world keeps an index for each of these, which follows the change journals and catches up when it is next read. An index that is not read for a while therefore makes its next reader pay for everything written since, and for a scan of the whole world if a journal has discarded entries. Code that writes many objects over many ticks calls `pulsar_scene_model::follow_indexes` as it goes, so that each tick pays only for its own writes. Loading a level and streaming its cells do this.

## Observers

There are two ways to be told about changes, intended for two different kinds of reader.

**Change-journal cursors** (`World::open_change_cursor` and `read_changes`) are for incremental processing. Each reader owns its cursor and sees every change, no matter what other readers do. The result `ChangeRead::Overflowed` means that the journal discarded entries the reader had not yet read, or that the cursor came from a different `World`; in either case the reader should rescan once. Cursors are used by the renderer's rebuilds that are gated on a cursor, by the script feature `ComponentRefWatch` (`pulsar_world_registry::ComponentWatch`) and by component lifecycle removals.

**Object subscriptions** (`World::subscribe_object`) are for views. A view that displays an object can follow writes made elsewhere (by the gizmo, a script or undo) without polling. The callback runs inside the write and receives the component's complete new value. `pulsar_world_registry::ObjectFeed` copies that value, queues an `ObjectUpdate` and wakes the view. The properties panel follows the selected object this way. Renderers and other code that reads in bulk never subscribe.

The world's change tracker only counts changes (`SharedChangeTracker::counting`). The counter, `World::revision`, is used to slow down frames when nothing is happening. No record is kept of what was written, so there is nothing to drain; code that needs to know reads a change journal.

## How the renderer uses the scene

The renderer holds the `SharedScene` in order to flush the GPU mirror, read the revision for frame pacing and serve picking and selection. It does not scan the scene to discover or convert renderable components.

The module `engine_backend::scene::helio_bridge` attaches the mirror and builds the scene and environment joins. `ensure_gpu_mirror` can attach a mirror late, and SceneDB replays the existing rows when it is attached. Helio has no scene registry of its own; the older `Scene` and `SceneActor` API has been removed.

The editor viewport, a standalone game and the Play in Editor viewport all render through a single construction, `helio_renderer::SceneRenderer`. It includes the joins, the render graph with its voxel passes, the project's settings (including the temporal upscaling preset), the frames of voxel worlds, camera-relative coordinates and clip planes. The editor's `HelioRenderer` adds only gizmos, picking, brushes, billboards and debug views on top.

Bounding boxes for static meshes come from the mesh asset itself. Version 5 of the PMSH mesh format stores an explicit local bounding box (AABB); older versions compute it while decoding. SceneDB components pass a conservative sphere derived from that box to Helio's render rows. Viewport picking queries the live `World`, uses these bounds to reject objects quickly and then tests the resident mesh triangles with a bounding volume hierarchy (BVH) that is cached by content id and limited in size. There is no parallel snapshot of the scene that owns picking data.

## Assets

A mesh loads like every other asset. Writing the `mesh_asset` property stores the mesh's `AssetId` in the component and returns at once. SceneDB loads the file on its loader threads, and the component gets its mesh when the world's *pump*, its regular asset-loading step, applies the finished load. Components that use one asset share one allocation of GPU geometry. When a file is imported again, the event `AssetUpdated` names it. The world then loads the mesh again in the same way (`reload_updated_asset` in `engine_backend::scene`), and every component that shows it gets the new one.

An asset that needs other assets (such as a material that needs textures) declares this with `register_composer`. SceneDB then counts, loads, shares and reloads those dependencies like any other asset, and composes the parent from them on a loader thread. Their GPU forms live in `gpu::shared_textures`. See [One asset system](/docs/engine-dev/scene-data/asset-system) for the model, and what is and is not built.

## Architecture checks

The test file `crates/core/scene_inventory/tests/integration/architecture.rs` fails in the following cases:

- A removed mechanism gets a production call site again. These mechanisms are the shared change queue and its drains, the GPU refresh and render-arming hooks, `PendingWorldWrites`, CPU projection into pass rows, `RenderProps` component sync, runtime-behaviour dispatch and force-resync.
- A JSON record is decoded outside the listed boundary files.
- Renderer code subscribes to an object.
- A renderer file gains a `World::query` call that is not listed together with its reason (the reasons are picking, bake input, cursor-gated rebuilds and the voxel path).

## The closure ledger

To make sure nothing is forgotten, the project keeps a *closure ledger*: one closed row for each component class, GPU schema, buffer, render pass and lifecycle call site. The engine's rows are in `crates/core/scene_inventory/ledger.toml`, and each plugin's rows are in its own `plugins/vendor/<dir>/ledger.toml` (Pulsar-Native#1606). The command `cargo test -p scene_inventory` checks the ledgers against the linked registries and the source tree, and checks that every row is in its owner's ledger.

## A working rule

Do not introduce another owner of the scene, another snapshot cache, lock wrapper, write queue or asynchronous facade. If an API cannot be built without one, stop and record the specific boundary in the plan.

## Object pivots

An object's *origin* is the point where the gizmo sits and about which the object turns and scales. It is the object's stored `Transform` position plus a *pivot offset* in the object's local space (`pulsar_scene_model::pivots`, the `pivot_offset` prop, zero by default). The stored transform still places the geometry, so moving a pivot never moves what is drawn, and the renderer knows nothing about pivots.

The gizmo (`helio_renderer::interaction`) places its handles on the pivot, holds the pivot fixed during a rotate or scale, and moves a group of objects about their average pivot. The viewport's right-click command **Set Origin** (`scene_edit::origin`, the `SetPivots` command) computes offsets from the bounds of the content (using `ContentGeometryRegistration` triangles if available, otherwise positions). For each object it can use the bounds' centre, bottom or top, the world origin, or reset the pivot. With several objects selected it can instead give them one shared point: the median, the group's bounds, the primary object or the world origin.

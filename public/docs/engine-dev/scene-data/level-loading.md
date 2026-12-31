---
title: "Level loading: what blocks, and the rule"
description: "How a level loads without freezing the editor or the game, and the rule every new load must follow."
order: 5
lastUpdated: "2026-12-31"
---

Opening a level means reading files, parsing them, creating thousands of objects and fetching textures and meshes. If any of that happened on the thread that draws the screen, the program would freeze. This page explains how Pulsar loads levels and assets without stalling, what it costs and what is still unfinished. Read it before you add any new kind of load.

## What happens when you open a level

A level has 5,000 objects that use 300 meshes and 400 textures. Reading all of it takes some seconds. Here is what each thread does meanwhile.

1. You double-click the level. The UI thread starts a job and shows a progress bar. It is free again after a fraction of a millisecond.
2. **A worker thread** reads the file, checks it and turns the text into 5,000 prepared objects. This takes the most time, and nobody waits for it.
3. **The thread that draws** receives the prepared objects and puts them into the world. This is only copying in memory. The objects are there now, most of them without a mesh.
4. **Loader threads** read the meshes and textures. What is close to the camera comes first.
5. In each frame, the drawing thread takes a few finished ones and connects them to their objects. It stops after 2 ms, even if more are waiting. The level fills up in front of you, and the picture never stops.

Whenever you add something that loads, ask for each part of the work: which of these five steps does it belong to? The most common mistake is to do a little of step 2 in step 3, for example to read one small file for each object. With ten objects nobody notices. With 5,000 the editor hangs.

## The rule

A thread that draws or answers input, such as the UI thread, a render loop or a `winit` event loop (`winit` is the windowing library), must never read a file, scan a directory, parse a level or wait for an asset. Slow work runs on a *worker* thread, which then hands over plain data (`PreparedLevelFile`), and the frame thread applies that data in memory.

## The two halves of a load

Loading is split into two halves so that each can run on the right thread.

| Half | What it does | Where it may run |
|---|---|---|
| `RuntimeLevel::prepare` or `prepare_for_project` | Reads the file, parses the JSON, migrates classes and scans the class registry. | Only on a worker. |
| `RuntimeLevel::apply_prepared` or `apply_prepared_under` | Spawns objects, attaches components and expands classes, using only memory. | On a frame thread, under the world's write lock. |

`apply_prepared` never waits for assets. The renderer's per-frame `pump_assets` step binds them as they arrive, and sublevels are requested from workers (`sublevel_display::sync_level_instances_deferred`).

What a sublevel display shows is read only in the editor. A scene command that would change one of those objects, or put something inside one, does nothing, and neither the gizmo nor a nudge moves one. Each is marked `LevelInstanceMember`, and is edited by opening the sublevel's own level.

Blocking versions still exist, named and documented as blocking, for headless runs, tools and tests. These are `RuntimeLevel::load_into` (and `load_into_with_classes`), `load`, the `from_scene_file` family, `sublevel_display::sync_level_instances` and `scene::resolve_level_assets`, which waits up to `LEVEL_ASSET_WAIT` (120 seconds).

## Where loads happen

An audit of every place that loads a level led to the following behaviour.

- **Opening a level or the default level in the editor** (`ui_level_editor` `lifecycle.rs`) was already asynchronous: parsing runs on a worker, objects are written in batches, and the wait for assets is an asynchronous timer with the lock released.
- **Sublevel displays from the render loop** (`helio_bridge::sync`) used to block, reading the file, scanning classes, parsing and building objects under the world write lock on the frame thread. Now a worker (`sublevel-prepare`) prepares the file and the frame applies it when it is ready. `needs_level_instance_sync` returns false while a file is pending. While a game is running, the game's tick applies the file and the frame does not (`set_game_paced`).
- **Sublevel displays after an edit** (`commands/executor.rs`) **and after an undo restore** (`state/scene.rs`) used to do the same work on the UI thread. They now use the deferred sync.
- **Finishing the editor's hydration** (`level_io::finish_prepared_hydration`; *hydration* means turning stored records into live objects) used to read sublevel files under the write lock on the loader worker. It now uses the deferred sync.
- **Level loads and switches in a game**, on every host (`pulsar_game::tick::levels`), used to block the event loop with a class scan, parsing, hydration and up to 120 seconds of waiting for assets, and only worked at startup, with no switching. Now there is one flow inside the tick loop. A `level-prepare` worker reads, parses and validates the level (`PreparedLevelFile::validate` checks the version, the ids, that no two rigid frames have the same [key](/docs/engine-dev/scene-data/frames#the-key-of-a-frame) and that every component's data decodes) and works out roles and the render pipeline while the current level keeps running. At a tick boundary the old level ends, and `LevelHydration::step` then spends 4 ms per tick creating objects, which appear as they are spawned. **No gameplay tick runs** on the partial level. Headless runs load inside the tick, blocking, so that they are deterministic. See "The game instance and level switching" on the [Gameplay](/docs/engine-dev/gameplay/gameplay) page. A level with `level_streaming` turned on creates the objects that stay loaded and the cells around its starting point, and streams the rest (see the [level streaming plan](/docs/engine-dev/scene-data/level-streaming)).
- **Dragging a class into the viewport** (`helio_viewport/assets.rs`) reads the class on an editor task, not on the user interface thread. The preview appears when the class has been read. If you release the mouse before that, the object is placed at the point of release once the read finishes, as one undo step. It is not placed if another level has been opened, if a game is playing or the level is loading, or if the class changed in the meantime. This has not been compiled or run.
- **The render-graph preview** (`render_bps` `preview.rs`) used to block the UI thread for the load and up to 120 seconds of assets. It now calls `prepare` and `apply_prepared` and does not wait for assets.
- **Refreshing the hierarchy** for a sublevel that arrives during a frame is handled by the level editor's 50 ms loop, which polls `sublevel_display::applied_generation` and bumps the scene revision. This did not exist before, when loading was synchronous.

## The loading screen

A game with a picture covers a level that is on its way with a **loading screen**: a dark picture with a progress bar. Without it, the player would see an empty world that fills up piece by piece. The windowed game, a headset and Play-in-Editor show it. The code is in `pulsar_game/src/tick/levels/loading.rs`.

- **When it shows.** If no level is in the world, the screen shows from the request on. If a level is being played, that level stays in view while the worker reads the next one, and the screen shows once the old level has ended.
- **What it waits for.** When the level is whole, gameplay still waits for its meshes and textures, in every quality tier and up to their copy to the GPU. After 30 seconds the level begins without the rest, which appears as it arrives. A level that streams waits only for the cells around its start.
- **What the window shows.** In the windowed game, gameplay also waits until the window shows the level whole. A render pipeline that is still building is waited for without a limit, because nothing of the game can be seen before it is there. After that, three frames in a row must need nothing more: no shader compiles, no texture that still sharpens and no content that is still settling (`SceneRenderer::picture_pending`). This part ends after 5 seconds at the latest, or when the window draws no frames. The window tells the tick of its frames through `GameControl`.
- **Who draws it.** The tick asks for the screen through `Presentation::show_loading` in `pulsar_scene_model::presentation`, and the UI plugin draws it. The other screen widgets are hidden meanwhile, except those of the game instance, which draw over the screen. A game makes a loading screen of its own that way.
- **How far it is.** `TickLoop::level_load_progress` goes from 0 to 1 and never back within one load. Creating the objects is the first half and the assets are the second. Without a loading screen, creating the objects is all of it.

Nobody else binds assets while the wait runs. In the windowed game that is the render loop, and a minimised window draws no frames. When the render loop has bound nothing for half a second, the tick calls `scene::pump_assets` itself (`scene::asset_pumps` counts the calls).

The key `loading_screen` in `Pulsar/project.json` turns the screen off, and with it the waits for the assets and the window. Blocking loads (headless runs, dedicated servers and recorded movies) never show the screen.

These limits are known:

- The screen appears only after the render pipeline is built. Until then the renderer shows its own status screen. In a packaged game it draws the same dark picture with a bar, which counts the build (`SceneRendererOptions::for_players`). Elsewhere it names the pipeline and what is being built. A pipeline that does not build is named in a packaged game too.
- A headset does not tell the tick of its frames, so a level there can begin before the first picture.
- A pipeline without the node `Output: Screen Widgets` does not draw the screen. Gameplay waits all the same.
- The levels that a sublevel display shows are asked for during the wait, but the wait does not include reading their files.

## Asking about assets ahead

Attaching a component asks about the files it names: where a mesh is, which file carries an asset id, which skeleton a skinned mesh is bound to. The thread that attaches is the one that writes the world, so a level's loader thread asks first.

- A plugin registers an `AssetReadAheadRegistration` (`scene::game_hooks`). It is handed each component record, including those of placed classes, and calls the same functions that attaching calls. It runs on workers with no world.
- Those functions keep what they find. An answer that stays true until the asset links change is kept for good (`engine_fs::asset_path_for_id` and `asset_file_for_id`, the lookup of an id in the file index). One about a file that may be written again is kept only for the level being brought in (`engine_fs::read_ahead::remembered`).
- What was not asked ahead, or was not found, is asked at the attach as before, so a missing or late asset is handled where it always was.

`PreparedLevelFile::read_classes` and the editor's `PreparedLevel::read_classes` run it, and the reader of a streamed level's cells does for each cell. Ask ahead for a new kind of component that looks at the disk when it is attached.

## Asset streaming

Assets stream in through `World::pump_assets_within(AssetBudget)` in SceneDB's `assets.rs`. Every frame thread calls it with a budget, never as one unlimited call. A *pump* is one round of applying finished loads.

### Waiting and budgets

Any loop that waits for `asset_work_pending` to clear must pump with `scene::pump_assets`, never with `pump_assets_within` alone. Staged texture uploads count as pending work, and only `advance_texture_uploads` drains them. The editor's load loop once left uploads to the viewport, which stops drawing when idle, so levels waited out the whole `LEVEL_ASSET_WAIT`.

Each call to `scene::pump_assets` applies and binds at most `streaming.asset_bind_max_per_frame` (8) assets and stops after `streaming.asset_bind_budget_ms` (2 ms). Setting either to 0 removes that limit. The remaining work waits in the world, and `AssetPumpReport::pending` counts it (loads waiting, in flight, finished but not yet applied, upgrades and unbound assets). All the things that depend on one asset are bound together, so a texture shared by thousands of entities is one step that cannot be divided. Headless and test callers can still use `pump_assets()`, which is unlimited, and `resolve_assets_blocking`, which waits for every quality tier.

### Priority

`new_scene` installs a priority function, `asset_priority`. An asset is ranked by the distance from `World::asset_focus` to the nearest entity that references it. The focus is the render camera's position, set by `SceneRenderer::upload` through `scene::set_asset_focus` while asset work is pending or once the camera has moved 1 m. The distance uses the entity's `Transform` position (for a parent-relative transform, the local position), divided by its scale and, where the kind knows it, by the asset's radius (`register_asset_extent`; for meshes, once a job has read the level's mesh headers). As a result, what appears large on screen loads first. At most twice as many loads run at once as there are loader threads, nearest first. Scores are recalculated every 30 pumps while requests are waiting, and finished loads are applied nearest first.

### Memory budget for loading

Kinds that register a load cost with `register_load_cost` (meshes and textures do, computing it from the file's header in `meshes_component::load_cost` and `helio_component::texture_assets::load_cost`) are held together to `streaming.load_budget_mb`, a single budget for the whole process. The cost counts from the start of the load until what it produced is bound and a frame has uploaded it, so a level's peak memory is what it keeps plus the budget. A load that would exceed the budget waits without occupying a thread, in the order loads were started. A load larger than the whole budget runs alone, and one under 1 MiB is not counted. Finished loads that nobody binds (for example from a preview that stopped drawing) stop counting after 10 seconds if others are waiting. The log records the peak when a level settles. The budget does not cover geometry read for an instance that turns virtual geometry off, authored level-of-detail files fetched by a view, preparation of impostors and virtual geometry, or other kinds of asset.

### Texture size changes

A texture's size is fixed when it is *cooked* (converted into its GPU form). Sometimes the texture groups that claim a source ask for a different size than the one the bound texture was loaded at: a second component claimed a larger group after it loaded, a claim was released, or the preset or `.pulsar/texture_groups.json` changed. In that case `reconcile_detail` notes the source (`texture_groups::note_stale_source`). Then `scene::pump_assets` reads it through the scene's `StaleCursor` (`scene/texture_resize.rs`) and calls `World::asset_source_changed`. The world loads the texture again within the frame's asset budget (at most `streaming.asset_bind_max_per_frame` assets and 1024 sources per call) and goes straight to the full size rather than through the coarse version. Every world has its own cursor, so both a preview and the editor reload it. Claims belong to owners (`claim_texture_group` and `release_texture_claim`), and the size follows the groups still held. When idle, this costs one atomic load and a cursor table lookup.

### Quality tiers

A kind registered with `register_tiered_loader` loads a coarse version first. Each tier is bound as it arrives (`AssetView::tier` and `complete`, with version bumps), and the next tier is requested only after every asset's first tier has been started, and only while the asset is referenced. For textures, tier 0 is cooked at `streaming.coarse_texture_size` (128, where 0 turns coarse loading off) and tier 1 at `max_texture_size`. An image that already fits within the coarse size is complete at tier 0. The GPU copy is replaced in the same slot when the version changes.

How much of a texture's mip chain (its series of progressively smaller copies) is kept in video memory is a separate matter. The budget sets the finest level any texture may hold, and demand for each texture holds some below that (see "Detail budget and per-texture demand" on the [Memory](/docs/engine-dev/memory/memory) page). The function `texture_assets::reconcile_detail` applies changes to either, a few textures per frame, never waiting for a cook, and `scene::pump_assets` calls it before returning early when there is no work.

## Lessons from profiling a real level

Profiling a level with 560 textures (the Bistro scene, recorded under "Streaming a level in" in the game performance log) led to these changes.

- **Backpressure.** `start_pending_loads` now counts loads that have finished but are not yet bound as still in flight. Before this, the loader threads outran the frame, and the residency cache (which discards the least recently used entries) evicted what they had cooked before the frame could bind it. The bind then read it again from the derived cache on the frame thread.
- **Pinned cooks.** The textures of a graph material are prepared on a loader thread for their real use (colour, data or normal map) and kept in the `LoadedTexture` until upload (`prepare`, `pinned_for` and `unpin`). The texture loader prepares the uses each file has been asked for (`needed_texture` and `collect_texture`), and the material's compose step prepares any it missed.
- **Materials load coarse first.** A material graph's textures are assets it needs (`register_composer`). The material composes once each has its first tier, and again as each one sharpens or reloads. Each texture's GPU copy follows that texture's version, so one sharpening re-uploads only itself.
- **The time budget is honoured inside a pump.** The size of a chunk of binds is chosen from the measured cost per asset (`AssetTable::bind_cost`) rather than a fixed 16, because a single material bind can cost milliseconds.
- **One pumper.** A render loop pumps once per frame (`SceneRenderer::upload`, nearest the camera). A tick leaves pumping alone (`TickLoop::render_loop_pumps_assets`), and the windowed frame no longer pumps before the renderer does.
- **Loader threads are half the cores** (`asset_load_workers`), so that cooking does not take time away from the frame, the renderer's encoder threads and physics.
- **Texture uploads are staged.** The materials plugin's bind uses `resident_slot_staged`, which allocates the slot and creates the GPU texture without copying data. `TextureStore::register_mips_staged` queues the cooked mip levels (a `MipSource`, held until the upload is complete), and `World::advance_texture_uploads` (called by `scene::pump_assets` after the binds) writes whole rows of blocks for the nearest waiting texture first, until `streaming.texture_upload_budget_kb` (4096) or `streaming.texture_upload_budget_ms` (1) is used up. The size of each band is chosen from the time remaining and the rate measured so far, so that one large write does not overrun the time. A new slot is empty (showing the material's fallback) until its texture is complete. A slot already showing the coarse tier keeps it, and the finer texture replaces it in one step when it is complete (`replace`). The entry shared across the device is published only on completion, so another scene never samples half a texture. `resident_slot` (the blocking form) still finishes everything within the call. While more than one frame of `streaming.texture_upload_budget_kb` waits, a new texture arrives at its group's coarse size and grows as the queue empties, because each waiting upload holds its whole texture in video memory. `scene::assets_settling` is true until the last one has grown; `resolve_assets_blocking` does not wait for that.
- **One asset's dependents are bound over several pumps.** An asset shared by thousands of entities used to be one indivisible bind, costing 49 to 160 ms for a mesh. Now `bind_dependents` checks the pump's deadline after each entity and keeps the rest in `partial_binds`, which the next pump resumes first. `AssetPumpReport::pending` counts them, and a new bind of the same asset replaces them.
- **Level hydration is incremental throughout.** `LevelHydration::step` spends its budget one object at a time (validation, spawning and components), 128 objects at a time (frame and content-space props) or 16 class roots at a time. An object whose components take more than 8 ms is named in a warning. The prepare half also opens the project's file index, so components that look up asset ids through it find it ready.

Some work still happens on the frame thread: the renderer's first-use work such as pipeline creation (which the renderer owns), the SceneDB mirror's scatter writes for rows that a step changed (10 to 21 ms at worst), and the per-instance copy of mesh geometry when a static mesh component binds (issue 8 in the game performance log).

When you run the application on a level with many textures, the textures should appear blurry within moments and then sharpen, nearest first, while the frame time stays flat (check the `scene::pump_assets` scope in the Tasks window). The test `plugins/installed/tests/gpu_local/texture_heavy_level_probe.rs` (which reads `PROBE_PROJECT`, `PROBE_LEVEL` and optionally `PROBE_FRAME_BUDGET_MS`) now streams the level and prints the median, 99th percentile and worst frame times and when assets settled. It has **not been run**: no project heavy in textures was available, and the workspace did not build `installed_plugins` while `plugins/vendor/materials` had other changes in progress.

The following are not done:

- Meshes have no coarse tier. Their loaders produce one form, and authored levels of detail are chosen per view by `LODComponent` (see [LOD](/docs/engine-dev/geometry/lod)), not by the loader.
- A texture's GPU copy is replaced when the finer version is complete, not patched one mip level at a time; the coarse version shows until then.
- The material rebind that follows a bind still runs on the frame thread.

## Large levels: nothing done per object may search the level

A load does a few things for every object. If any of them scans the whole world, the total cost grows with the square of the number of objects. These rules prevent that.

- Looking up an object by id (`entity_for` and `attachments::instance_by_id`) goes through an index kept for each world that follows the change journal (`id_index` in `pulsar_scene_model`, stored in SceneDB's `World::extension`).
- Child objects come from an index of the same kind (`child_index`). `children_of` reads one ordered set, `descendants_of` walks a tree depth first, and `despawn_tree` reads the tree once and dismantles it from its leaves. Use these, and never build a parent-to-children map from a query.
- Both follow the journals through `journal_follower::JournalFollower`. Use it for anything else derived from components: it returns the entities written since it last looked, or tells you to scan when a journal has lost entries.
- The component tick also follows the journals (see "What it costs" on the [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) page).
- The editor's loader holds the write lock for 8 ms at a time and sets the level's render pipeline before the objects arrive, and the hierarchy and World Settings panels do not rebuild until the load ends.

In general, per-frame code must follow changes rather than instances. A load changes the world every frame, so logic that says "recompute when the world changed" would walk everything on every frame of the load. Several places were fixed this way (#2231): the wanted contents of virtual geometry (kept up to date by the change journal), the check for animated meshes (materials are checked first) and the camera's ground providers (using their kinds' journals). A stored foliage file is bound by sharing the loader's arrays, and its content id comes from the file's checksum instead of encoding the data again.

Two things are still known to grow with the number of instances during a load: SceneDB's `bind_dependents` and load-priority scoring walk a component column for each bind chunk (so the cost is the number of assets times the number of instances), and the impostor findings are rebuilt from every noted instance on a frame that changed one of them.

The table below shows the time to walk every tree with `children_of` and then call `despawn_tree` on every root (which is what ending a level does), measured on empty objects in a world with no renderer, in a release build on a four-core cloud machine.

| Objects | By scanning | With the index |
|---|---|---|
| 5,000 | 0.6 s | 7 ms |
| 10,000 | 2.4 s | 13 ms |
| 20,000 | 9.7 s | 25 ms |
| 100,000 | not run (about 4 minutes by the trend) | 140 ms |
| 1,000,000 | not run | 1.7 s |

This was not measured on a real level, where components, their GPU rows and `end_play` add further cost.

## Still blocking or not yet done

- `level_pipeline::select_level_pipeline` still reads the startup level, and may build render graphs on the event loop before the first renderer exists, because the renderer takes its pipeline when it is constructed. A level switch does this on the prepare worker.
- Headless level loads block by design, since there is no user interface.
- Not yet audited: capturing the Play in Editor snapshot (`enter_play_mode`), the `class_reload_events` scan in `pie.rs` and the startup tasks in `ui_loading_screen`.

## Tests

The relevant tests are SceneDB's `tests/asset_budget.rs`, `a_large_image_loads_coarse_first...` in `helio_component`, `asset_pump_tests` in `engine_backend`, `sublevel_display::tests::a_deferred_sync_asks_a_worker_and_applies_the_level_when_it_is_ready` and the existing sublevel and `runtime_level` tests. The integration suite in `plugins/installed/tests`, and anything that opens a window, were not run.

## Saving

Saving is the mirror image of loading: a save never runs on a thread that draws or answers input (see `ui_level_editor::ui::save`).

- **Snapshot, then write.** `save_in_background` runs one tracked editor task ("Save level", category `Save`; see [Editor Tasks](/docs/engine-dev/foundations/editor-tasks)). It scans the class registry without a lock, takes `snapshot_level` under a *read* lock on the shared scene and then runs `write_level` with no lock. The UI thread only waits for the task's result. Play in Editor's `play.level` file is written the same way, inside its build task.
- **Atomic.** `write_level` goes through `virtual_fs::write_file_atomically`, which writes a temporary file named `.<name>.<pid>.<n>.tmp` beside the level, calls `sync_all` and then renames it over the old file. A crash or a failed write keeps the old file. A failed write removes its temporary file, and one left by a crash is ignored by every reader.
- **Coalesced.** `write_coalesced` allows one write per path at a time. A save that arrives during a write waits as that path's pending snapshot, a newer one replaces an older waiting one (the latest wins), and every save it covers is told the outcome. A snapshot older than one already on disk is reported as `Superseded`.
- **Own writes.** `is_own_write(path)` returns true while the editor is writing the path, or while the file still has the size and modification time the editor last wrote. Any code that reloads the open level when it changes must check this first. No such code exists today: the editor has no watcher for level files, and `engine_fs::events` only refreshes assets and the file manager.

The tests in `ui::save::tests` check that concurrent saves leave one complete file and no temporary file, that a save made during a write is coalesced with the latest winning, and that a write that fails keeps the old file and releases the path.

Two things are left as they are: `default_level::seed` (`save_to_file_with_editor_camera`) runs once when a project is created and still serialises inline, and the `scene_edit` test helpers use the synchronous `save_to_file` on purpose.

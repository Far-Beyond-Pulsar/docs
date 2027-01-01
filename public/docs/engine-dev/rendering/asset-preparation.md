---
title: "Preparing assets"
description: "How the engine makes impostor atlases, virtual geometry and other derived data from assets before they are needed."
order: 7
lastUpdated: "2026-12-29"
---

Some assets cannot be used at full quality until extra data has been made from them. An impostor atlas (a set of pictures of a mesh, drawn in its place at a distance) and virtual geometry (mesh data split into clusters so that only the detail needed on screen is drawn) are the two examples today. Making this data is called **preparing** the asset. Preparation is expensive, so it has its own system with queues, tasks and cancellation. This page explains how that system works, what it prepares, and what it does not do yet.

Only the editor and packaging prepare assets. A game prepares nothing and does not even link a preparer, which means it can only use the data that shipped with it.

## What happens when you import a tree

Suppose you import a tree with 600,000 triangles.

1. The import writes `tree.mesh`. The tree is in the level at once, drawn with all its triangles.
2. The mesh asks for virtual geometry. The meshes plugin looks beside the file, finds no cluster data and declares a **job**. The Tasks window shows it with its progress.
3. The job waits in a queue behind smaller ones and then runs for some seconds on a thread of its own. You go on working.
4. When it is done, the data is in the file, and the viewport changes to it. The tree looks the same and costs far less.
5. Tomorrow you open the level again. The stored data still fits the mesh and its settings, so no job runs. If you change the leaves' material, the pictures that are used for the tree at a distance no longer fit, and only that job runs again.
6. When you package the game, every asset that is still missing something is prepared first. The player's computer never does this work.

The rest of the page explains each part: who declares jobs, how the queue orders them and when stored data counts as current.

## The pieces

The core of the system is the crate `crates/core/asset_preparation`. It holds the `AssetPreparer` registration, the `Job` type, the preparation threads and their queue. Like the rest of the core, it names no particular object kind. Plugins supply the knowledge of what needs preparing.

A plugin declares what an asset still needs through `AssetPreparer::jobs(task, project, asset)`. If it returns no jobs, nothing is done and no task appears. A plugin also declares, through `AssetPreparer::derived`, the extensions of the files that a preparer writes beside an asset and that nobody is meant to open, such as `.impostor`, `.cladevg` and `.cladereport`. The file drawer lists these files only when "Show hidden files" is on (`asset_preparation::derived_files`). This affects only what is listed: nothing changes on disk, in the index or in packages. A `.clade` file is not a derived file, because it is the asset itself.

Work is started in two main ways. The functions `prepare_asset` and `prepare_all` ask every enabled preparer about an asset and run whatever they declare. The function `request(job)` lets a host ask for one job directly, for example when a level's mesh finds that nothing has been stored for it. Jobs are identified by a key, and requests with the same key share one run and one result, whether that job is queued, running, or about to be declared by a check that has not reached it yet. When a person has asked for something and is waiting, `Ticket::asked()` records that, and the queued work of that request goes first.

Each job runs as its own editor task (through `editor_task_queue::blocking_scope`, in the category `asset.preparation`), with phases, progress and a log. A view that wants to know where a job stands can call `job_state(key)`, which reports whether the job is queued, running (with the progress its task reported) or failed (with the reason). The call is cheap enough to poll.

A failed job is not run again under the same key until `retry_failed` is called (packaging calls it). This stops a host from repeating a failing job every frame. A job's key includes everything its result depends on.

## What is prepared

The meshes plugin registers both preparers under the `prepare` feature of `meshes_plugin` and `meshes_component`; the `editor` feature enables it. Both preparers work on `.mesh` assets whose settings ask for the data.

| | Impostor atlas | Virtual geometry |
|---|---|---|
| Preparer | `impostor_prepare::jobs` | `virtual_geometry_host::jobs` |
| In the editor | `ImpostorHost` loads the stored atlas. If there is no current one, it requests the job and then loads. | `VirtualGeometryHost` works the same way. |
| At packaging | Prepared before the mesh is cooked. | Prepared before the mesh is cooked. |
| In a game | Loads what shipped. Otherwise draws triangles and reports it. | Loads what shipped. Otherwise draws triangles and reports it. |

During packaging, `pulsar_package` prepares each reachable asset before that asset's cook handler runs. If an asset cannot be prepared, packaging fails and gives the reason.

An impostor is baked in a scene of its own that holds only the one mesh, with its materials and streamed textures loaded the same way a level loads them. The bake runs on the engine's device and submits `impostors.bake_batches_per_submission` batches at a time. No renderer's render graph performs baking; there is no `ImpostorBake` node and no frame pacing for bakes. An interrupted bake carries on where it stopped (`impostor_progress`).

## Stored atlases on a device without BC compression

When a project compresses its atlases, a stored atlas is kept block compressed, in the BC7 and BC5 formats. Some devices cannot sample BC formats. When `ImpostorHost` finds that the device lacks `TEXTURE_COMPRESSION_BC`, it decodes the atlas to RGBA8 as it loads it (`impostor_host::decoded_texels`), and logs this once per atlas with the time taken and both sizes. The decoded atlas uses about four times as much video memory as the compressed one, but the stored atlas is still drawn and no new bake is requested.

## Placed components

Impostors and virtual geometry can be turned on for a single placed instance, and an instance can assign materials that override the asset's materials, which then needs its own atlas. A preparer states what such a component needs through `AssetPreparer::placed`, which receives the class name and the saved data with record metadata removed (`asset_preparation::Placed`).

Before packaging gathers the asset files, it asks through `prepare_placed` about every component of every level it ships and of every class prefab (because a class can be spawned at run time). Placed classes are included with their instance overrides. Components that are equal are asked about only once.

Some components place further things that have no component of their own. A foliage volume places the plants of its file, and a plant far away is drawn from an impostor with the materials the volume gives it. The plugin that owns such a class registers a `PlacingClass`, which returns what one component places as the components that would draw each thing alone. Packaging then asks about those as well, so a game ships a current atlas for every plant. A game that has no current atlas for a plant cannot make one, and does not draw that plant at a distance.

Levels that are displayed by a packaged level or class (through `SubLevelDisplayComponent`), at any depth, are cooked and shipped too. Their world settings, such as the render pipeline and input mapping, do not apply and are not followed.

## Preparation and Nebula

The expensive part of each preparation is a job of [Nebula](/docs/engine-dev/foundations/nebula), so the Nebula window shows it. A virtual geometry build is the builder `mesh.virtual_geometry`. It reads only the mesh that it is given, so on a configured cluster it runs on an agent. An impostor bake is a job in the GPU lane of your own machine, where it takes turns with lighting bakes. It is not a builder, because it reads the materials of the project and streams its textures while it runs. Plant data (Clade) is not run through Nebula.

## Cancelling

Calling `Ticket::cancel` gives up one request, and `wait_unless` does this when a build is cancelled. Work that nobody else is waiting for then stops: a queued job never runs, and a running job has its task cancelled. A job that another request shares, including one the editor asked for, continues. A job that was stopped by cancelling is not recorded as failed. Jobs check `TaskContext::is_cancelled` between their steps. The one exception to stopping early is a virtual geometry cluster build on your own machine, which runs to its end once it has started. An impostor bake that waits for the graphics card notices the cancel only when it gets the card.

## Queues, ordering and concurrency

### Two threads and small work

Two threads take preparation work. The Tasks window's Threads view shows them as "Asset preparation" and "Asset preparation 2".

A job counts as **small work** if it says it reads less than `QUICK_INPUT` (8 MiB, given by `Job::input_bytes`). Asking a preparer about a file also counts as small when the preparer does not have to load the file to answer (`AssetPreparer::loads_to_ask`; the meshes preparers do load `.mesh` files to answer). When the job-count setting described below is one, the second thread does only small work, only while the first thread is busy with something that is not small, and only when `SECOND_JOB_FREE_MEMORY` of memory is free. The purpose is that a small cook does not have to wait behind a large atlas bake. Impostor bakes never report how much they read, so they are never treated as small. A job that uses the graphics device must not report itself as small.

### Order

Queued items are taken in this order:

1. Items a person asked for (`Ticket::asked`, used by packaging and by "cook again" in the Clade editor) come first.
2. After that, the item with the smallest `input_bytes` comes first. A job that gives no size counts as the largest.
3. Ties are broken by arrival.

An item that has been overtaken `MAX_PASSES` (8) times is taken next, so nothing waits forever. A check can be given up or put back between two of its steps, and anything it declared that someone else also wants stays queued.

### Running two jobs at once

The editor setting **Advanced > Asset Preparation Jobs** (`editor/advanced/asset_preparation_jobs`) takes the value 1 or 2 and defaults to 1. At 1, the only second job that runs is small work, as described above. At 2, the second thread takes any item while the first is busy, but only while 12 GiB of physical memory are free (`SECOND_JOB_FREE_MEMORY`). Free memory is read with `sysinfo` at the moment of the decision, and if it cannot be read the answer is to run one job.

The limit of 12 GiB exists because the engine has no memory watchdog of its own. It was chosen from the external watchdog used around heavy loads, which steps in below 5 GiB free, plus the amount that one large job can take. A running job is never stopped for using memory. The command `pulsar package` does not read editor settings, so it always runs one job.

Regardless of free memory, the following never run at the same time:

- Two jobs with the same key. A check that declares a job which is already running waits for its result.
- Jobs that share a group (`Job::exclusive`). The `touches(file)` group covers jobs on files with the same name, such as a mesh's impostor and its virtual geometry, which rewrites the `.mesh`. The `input_bytes` rule covers two jobs that each have 64 MiB of input or more. Impostor bakes and checks take turns on the device.

Each job keeps its own task, log and cancellation on whichever thread runs it. Messages from `rayon` worker threads do not appear in the task's log. When two jobs are allowed, packaging requests up front the assets it already knows about, so that they can overlap. Assets that the walk discovers later are requested one at a time.

## Virtual geometry builds

### How long a build takes

Nearly all of a virtual geometry build (97% on a terrain tile) is spent in one stage: measuring each simplified group of triangles against the original surface (`vg/build/src/deviation.rs`). Several techniques avoid unnecessary work there without changing the stored error:

- Nearest triangles are found with a hierarchy of bounding boxes (`nearest.rs`), which discards only what cannot be nearest. Ties follow the rule that cooks have used since cook revision 13.
- A group's error is the largest of its children's error, a floor value, the position bound and the shading term. Once a term is shown to stay below another, it is not computed further.
- A loose bound is tightened by cutting the triangle, all at once, along every triangle of the other surface that it lies over (cook revision 18, `cover`). Where that shows nothing, for example at a hole or a fold, the triangle is halved instead.

### Which imports turn it on

A first import turns on virtual geometry for an asset when the mesh has at least one full simplification group of triangles (4,096) and no blended material slot (`MeshAssetSettings::for_import`). A reimport keeps the asset's own setting.

### Measured build times

The table compares builds before cook revision 18 with the current builds. `plugins/vendor/meshes/examples/VG_STRESS.md` compares revision 18 with revision 17. The output bytes are identical to the earlier ones for every mesh compared (the meshes below, and one tile cooked by the editor), with 1, 7 and 20 threads. Each mesh was measured alone on 20 threads while other builds ran alongside, so the times are approximate.

| Mesh | Triangles | Time, before and now | Processor time, before and now | Peak memory, before and now |
|---|---|---|---|---|
| Terrain tile, rough | 516,128 | 30.8 s, 3.8 s | 268 s, 50 s | 355 MiB, 332 MiB |
| Terrain tile, flat | 516,128 | 24.4 s, 5.9 s | 373 s, 83 s | 309 MiB, 349 MiB |
| Elderberry | 285,672 | 132.7 s, 2.2 s | 298 s, 30 s | 141 MiB, 133 MiB |
| Hornbeam | 681,636 | 317.8 s, 5.4 s | 873 s, not taken | 309 MiB, 288 MiB |
| Sticks and twigs | 106,224 | 10.6 s, 1.0 s | 67 s, 11 s | 92 MiB, 118 MiB |

### Building from the command line

The following command prepares `.mesh` files the way the editor does. Its options are described at the top of the example program.

```
cargo run --release -p helio-vg-build --example cook_meshes -- <files or folders>
```

It builds several meshes at once, starting with the largest that fits, within a memory budget (`helio_vg_build::batch`). The budget is set with `--memory-gib` and otherwise defaults to half of the free memory. Because the budget is charged with an estimate for each mesh (`build_memory`), it is not a hard cap; in one run, seven meshes under an 8 GiB budget peaked at 1.1 GiB. Files whose cluster data is already current are skipped, so a stopped run continues where it left off.

The command currently reads only version 5 of the `.mesh` format (`vg/build/examples/support/mesh_file.rs`), while the engine writes version 6. Until its reader is updated, meshes imported today must be prepared by the editor.

## Material fingerprints

A stored atlas counts as current only while the fingerprint of its materials matches. The fingerprint includes the WGSL shader code generated from each material graph, so the same graph must always produce the same source. To guarantee this, Graphy (the graph compiler) breaks ties between independent nodes by node id, and resolves chained reroutes to their real source.

This ordering rule was introduced to fix atlases that kept turning stale, because the earlier ordering depended on a randomly seeded hash map. In one measurement, between 1 and 8 of 8 recompiles of the forest scene's leaf graphs produced different source. Adopting the new order changed every graph's source once. As a result, every stored atlas made before the change is stale once and is baked again once, in the editor and in packaging. A shipped game checks only the shape of the data and is not affected.

## Speed

Preparation runs on its own, instead of advancing one batch per viewport frame. The following was measured on 2026-12-07 on an RTX 4090 with two grass meshes from a forest project, of 8,090 and 13,140 triangles. With the baker driven back to back, each mesh took about 1.2 s. The same meshes took 18 to 85 s when batches advanced with the viewport's frames.

The end-to-end test (`plugins/vendor/meshes/tests/impostor_prepare.rs`) uses an imported torus with 28.9 million texels and 993 batches. It prepares the torus in 4.6 s, of which 1.3 s is GPU work and read back. Asking a second time takes 0.3 s and creates no task.

Two things have not been measured: the full forest project through this path, and the editor's frame times while a bake runs.

## Limitations and open work

- With the job setting at 1, jobs that are not small run one at a time. This includes virtual geometry builds, which previously ran side by side on the task pool.
- A small cook still waits when less than 12 GiB of memory are free. The values of `QUICK_INPUT` and `MAX_PASSES` have not been measured, and input size is only a stand-in for time.
- Running two jobs at once has no before and after measurement on the six reference species. Video memory is not read, and each thread that bakes compiles its own material programs.
- A bake holds its own copy of the mesh's textures and geometry in video memory while it runs.
- Cancelling does not interrupt the step of asking a preparer what something needs (loading the mesh to look). That step finishes, and nothing further is run.
- Checking that a stored impostor is current loads the mesh and hashes its textures, which takes 0.3 s for the test mesh.
- A game still compiles `helio-vg-build` (for `is_current_cook`) and the baker's code, although nothing in the game calls the baker.
- A plugin built as its own DLL has its own copy of the preparation queue.
- Material programs compile once per session before the first bake, which takes about 20 s in the forest project.

## Related pages

- [Material graphs from imported models](/docs/engine-dev/rendering/material-import)
- [Build lessons](/docs/engine-dev/building/build-lessons)

---
title: "Render pipelines and render graphs"
description: "How a level chooses a render pipeline, how render graph files are built from pass nodes, and how the editor and engine work with them."
order: 1
lastUpdated: "2026-12-31"
---

A **render pipeline** is the whole recipe for turning a scene into a picture. In Pulsar, a pipeline is usually a **render graph**: a graph of **pass nodes**, where each node builds one rendering pass (one step of GPU work), and the pins of a node come from what its pass declares. 

A picture is not made in one go. The renderer first finds out what is visible, then draws the surfaces, then lights them, then adds fog and glass, and finally prepares the result for the screen. Each of these is a pass. A game with a different look may want other passes, or the same ones in another order. If this order were fixed in code, every such game would need its own renderer. In Pulsar the order is a file that you can open, change and save, as you do with a material.

The page starts with one small graph and how to make it. After that come the wiring rules, the pipelines that ship with the engine and the editor. The full catalogue of nodes and the internal layers follow at the end, for when you need to look something up.

## A small graph, node by node

This graph is enough to see lit meshes on the screen. The real `Deferred` pipeline has many more nodes, but they join the same chain.

```mermaid
flowchart LR
  a["On Frame Start"] --> b["Culling: Frustum + Occlusion"] --> c["Geometry: GBuffer"] --> d["Lighting: Deferred"] --> e["Post: Tone Map + Grade"] --> f["Output"]
```

Read it from left to right, and follow what each node leaves behind for the next one.

1. **On Frame Start** begins the chain. It does no work.
2. **Culling** goes through the objects of the scene and leaves a list of those that the camera can see.
3. **Geometry: GBuffer** draws the objects on that list. It does not light them. It writes down, for each pixel, the colour, the direction and the roughness of the surface. These textures together are called the **G-buffer**.
4. **Lighting: Deferred** reads the G-buffer and the lights and computes how bright each pixel is. The result is the **scene colour**, which can be far brighter than a screen can show.
5. **Post: Tone Map + Grade** turns the scene colour into the colours of a screen. It also dithers: each pixel is moved by less than half a step between two colours of the screen before it is rounded, so a slow gradient such as a clear sky shows no bands.
6. **Output** shows the picture.

The arrows only say in which order the nodes run. How does the lighting node find the G-buffer? The graph has a table of the data that its nodes share, and each entry is called a **column**, because the editor shows it as one. The G-buffer node writes the G-buffer columns, and the lighting node reads them. When you add a node, its inputs connect to the columns with matching names by themselves, so most of the time you only decide where in the chain it goes.

Suppose you want ambient occlusion, which darkens corners. You add the node **Ambient Occlusion: GTAO** before the lighting node. It reads the depth column that the G-buffer node wrote, and writes a column that the lighting node already looks for. Without that node, the lighting reads a blank value and draws corners a little too bright. Nothing else in the graph has to change.

To try this, open World Settings, find the pipeline of your level and open it in the render graph editor. Click **Save a copy to the project**, turn off one node's **Enabled** parameter in the copy and watch the preview.

## Choosing a pipeline

A level chooses its render pipeline in World Settings, in the first section, by picking an **asset**. The editor's shared asset picker lists the project's `.rendergraph` files and, beside them, the ones that plugins provide in their folders. The shipped pipelines are files of the `pulsar.default_pipelines` plugin, such as `plugins/Default Pipelines/default/Deferred.rendergraph`, with that plugin named as their origin. In code, a pipeline is anything that implements Helio's `IntoGraph` trait.

**Pipelines are not implicit.** There is no engine default. A new level has no pipeline, and `None` is a valid choice. A plugin either hardcodes the pipeline it needs or leaves the choice to the level. A renderer that has no usable pipeline (none assigned, the id not registered, or the graph does not compile) draws Helio's status screen with the reason. It does not substitute another pipeline. A renderer is often ready before its level has been read. Until the host says what the level asks for (`PipelineState::Awaited`), it runs nothing and reports no error.

## Wiring

### Declared pins

A pass declares typed ports (`Ports::declare`), and its feature declares the node's ports (`NodeDescriptor::with_ports`, or `ports(&params)`), so a graph editor can show pins without a device or a probe. A port names the column it wires to by default, and has a type. The file records what each port is bound to. A port that the file leaves out is wired by default, and an empty string keeps it disconnected. A node's bindings apply to every pass it adds. The design is described in `crates/renderer/helio/docs/architecture/typed-bindings.md`.

### Execution and data wires

A connection in the file is a **flow** wire. Flow wires form the execution chain: **On Frame Start** is the first node, every pass hangs from it in order, and the chain ends at the Output node. The compiler orders the graph by this chain alone and breaks ties by authoring order. A graph needs exactly one On Frame Start and one Output. A node that the chain does not reach still builds, with a warning.

Data is not wired. Each port names the column that it reads or writes, so a pass finds its data through the table of columns and not through a connection.

### Wiring checks

Wiring is checked against the declared ports when a graph is validated and again when it is bound (`helio_core::graph::ports::check`, `RenderGraph::bind_errors`). A type that does not match, an ambiguous or unknown column, or two attachments that disagree stop the build, and the pipeline reports `PipelineStatus::Invalid`. An input that nothing produces is not an error: the pass reads its type's blank value, or is off for that frame.

## The default deferred graph

`deferred_graph_asset(registry)` produces a graph that contains On Frame Start, every pass in execution order and then the Output, chained by flow wires and laid out, with the columns that the passes share and each node's ports bound to them by name and type. No device is needed.

The graph **is** the preset, because both come from `Preset::nodes` (`graph_asset(preset, registry)` takes the instances with their parameters). Nodes that features placed at the frame's slots and phases therefore join the graph in their places even though no preset names them, and `sectionize` puts them in the lane of their category. Neither depends on the renderer configuration. Where the deferred preset follows the project's anti-aliasing setting, it names the **anti-aliasing node** (`helio.pass.antialiasing`, "Anti-Aliasing: Project Setting", in `helio-presets` `features.rs`). When the project's upscaling is on, this node adds the frame's upscaler (`upscale::add`): one from a plugin if it is asked for and runs on the graphics card, and TSR otherwise ([Upscaling](/docs/engine-dev/rendering/upscaling)). When it is off, the node adds its `fallback`, which is the FXAA node or nothing. The frame setup's `reactive_mask` applies only when the frame resolves temporally. So one asset serves as the pipeline for every project setting.

The first node of the chain is **Frame: Lighting Model** (`helio.frame.setup`, `features::FRAME_SETUP`, with parameters `model` and `reactive_mask`). It publishes, as settings for the nodes after it, the lighting model's id, the draw phases (`PhaseList`), the specular layers, the order of lighting inputs and the reactive mask. Because this is a node, a `.rendergraph` states these choices as data. A model that nobody registered resolves to the unlit stand-in with one warning.

The test `graph_parity` (in Helio) builds `deferred_graph_asset` as a fixed asset and compares its pass list and hot-reload swap policy with the preset's, with FXAA, with TSR at two qualities and with SSR.

### New graphs

A new `.rendergraph` created from the file menu contains **only an On Frame Start node flowing into an Output node** (`render_bps::document::new_graph_asset`, which is also the file type's creation template). Nothing else is placed. You add every pass from the palette, which lists every registered node (`model::catalog` is `NodeRegistry::list`), including the ones the default graph uses. A file with no nodes (the old `{"template": "deferred"}` marker) opens as this new graph. The default graph described above is what a provider ships as an asset, not what the editor creates.

## The shipped pipelines

The plugin `plugins/vendor/default_pipelines` (`pulsar.default_pipelines`) owns the pipelines the engine ships. It serves them through an `engine_fs::FileProvider` at `plugins/Default Pipelines/default/` in every project. The folder is named after the plugin's display name, and the id `pulsar.default_pipelines` is the legacy alias.

| File | Preset | Old ids it replaces |
|---|---|---|
| `Deferred.rendergraph` | The deferred model, with the frame's upscaler when the project's upscaling is on and FXAA otherwise (the anti-aliasing node) | `helio.deferred` (the old engine default), `helio.deferred_graph` |
| `DeferredFxaa.rendergraph` | The deferred model with FXAA | `helio.fxaa` |
| `Forward.rendergraph` | The forward model, with no G-buffer | `helio.forward_opaque`, `helio.forward_only` |
| `<label>.rendergraph` | Each pipeline that a registered lighting model brings (none today) | The model pipeline's id |

The pipelines of the light-field model (`helio.hlfs`, `helio.fxaa_hlfs`, and the files `HLFS` and `HLFS_FXAA`) were removed together with that model. Their ids and files migrate to `Deferred` and `DeferredFxaa`.

### How the files are made

- **Made for the enabled plugins.** Each file is the result of `helio_presets::graphs::graph_asset` over the node registry of the plugins that the project enables, so it names every pass those plugins place and no other. A project that disables a kind gets files without its nodes, never a graph that no longer validates (a static file that named every kind's node would fail with `missing node (plugin disabled)`). The folder is made again when `pulsar_plugins::generation()` changes. A changed file is reported through the folder's capability, the engine registers it again and the renderers running it rebuild. The folder is made on its first listing, and a listing that arrives while it is being made waits for all its files (a lock is held through the writes). Without that wait, a project could register no shipped pipeline and report "The level names a pipeline no provider offers". The engine's watcher starts listening before the first registration, so a folder that fills itself afterwards is registered again. No project setting is baked into the files, because the anti-aliasing node builds TSR at the project's quality when the project enables it and its fallback otherwise.
- **Generated, not authored.** Generating the files from the presets is deliberate. A kind's passes join where its feature placed them, so a plugin that this repository has never heard of can join the shipped pipelines by placing its nodes, and the frame's structure has a single owner (the spine's presets). A hand-written file could drop an absent kind's nodes but could never pick up a new kind's, and it would be a second copy of the structure.
- **Wired and readable.** A file records the columns that its passes share and each node's bindings, laid out in lanes and sections. Making one needs no device.
- **Read-only.** Like every plugin folder, these files cannot be written (`engine_fs::virtual_fs::mount_of`, `ReadOnlyMount`). The render graph editor opens them read-only and says which plugin serves them. Its toolbar button **Save a copy to the project** (which is also what Save does there) writes the graph, edits included, to `<project>/render_graphs/<Name>.rendergraph` (`render_bps::document::save_copy_to_project`, numbered if the name is taken) and continues editing the copy, as a Save As does. World Settings then offers the copy beside the shipped files, and a level that picks it runs it.
- **Old ids.** The plugin registers a `PipelineIdMigration`. Loading a level rewrites an old id to the path of its file (`WorldSettingsData::migrate_level` in the editor, `render_pipeline_of_level` in a game). A level saved before pipelines were explicit migrates to `helio.deferred` first and then to `Deferred.rendergraph`. When the plugin is disabled, the old id stays and the viewport says that the pipeline was not found.
- **Packaged games** ship the packager's snapshot of the folder (`InGame::Snapshot`).

The tests are in `plugins/vendor/default_pipelines/tests/` (the files for a registry) and `plugins/installed/tests/default_pipelines.rs` (the files as the editor and a game read them: wired and valid, the preset asset's build key, the render graph editor's loader, a copy saved, edited, selected and built, the editor renderer on Vulkan and Direct3D 12, and old ids). The plugin's repository is [Plugin_DefaultPipelines](https://github.com/Far-Beyond-Pulsar/Plugin_DefaultPipelines), vendored at `plugins/vendor/default_pipelines`.

## The render graph editor

`render_bps` is a built-in editor that is registered at link time, like the Blueprint editor (the `render-graph` feature of `pulsar_engine`, on by default).

It shows the graph as a table. Passes are listed down the side in run order and grouped into collapsible groups (sections). There is one column for each `(name, type)` that passes are wired to, and a mark shows where a pass writes, reads, does both, reads the previous frame, or reads something that nothing writes. A cell for which the pass has no port is hatched and inert, and an empty plain cell connects when clicked. Pins and parameters come from each node's declaration (`NodeDescriptor::ports`), and the wiring shown is what Helio's `from_records`, `bind_defaults`, `check` and `run_set` give. Edits write column bindings and the flow chain (format 2). Wiring that was left to its default is written with the first edit, so that a later edit cannot rewire it. A format 1 file is migrated on open and rewritten when it is writable, with the original kept under `.pulsar/trash/rendergraph-v1/`. Graphs in plugin folders are never written.

The editor is split into these files:

| File | What it contains |
|---|---|
| `model.rs` | The order, groups, resolved table and edits, as pure logic over `GraphAsset` |
| `layout.rs` | Row and column geometry, line spans and marks, computed once per edit |
| `table.rs` | The virtualized table: only the rows and columns in view are built; cells, lines and pegs are one canvas, hit testing is arithmetic and there is one hatch quad |
| `panels.rs`, `dialogs.rs` | Toolbar, right panel and status bar; menus, search, Find a buffer, Add pass, column picker and Reorder (lists are `uniform_list`) |
| `editor.rs`, `editor/sharing.rs` | State, undo (keyed JSON diffs), save, compile and GPU times; the multi-user model |
| `document.rs` | Load, migrate, save and copy |
| `seam.rs` | The Helio API that is still being converted to typed bindings, in one place |
| `preview.rs` | The pipeline preview |

The **preview** in the right panel is a Helio renderer on the editor's shared device that draws a private test scene through the graph. Compile and Save apply the graph; a graph with errors is reported and not applied. The measured GPU times fill the table's GPU column and are matched to a node by pass name (`helio.pass.<name>`). Helio has no mapping from a node to its pass, so a node whose pass has a different name shows no time.

### Finding a buffer in the table

A full pipeline has far more columns than fit on a screen. The table therefore keeps related columns together and hides the ones that you do not need, so that you rarely scroll sideways.

- **Order of the columns.** A column stands where the pass that first writes it runs, and columns that nothing writes come first. Columns of one family stay together. A **family** is two or more columns whose names share their first part, up to `_` or `.`. The editor works families out from the names (`model::arrange`), so no list of them exists in the code. Each family has a coloured band above its headers.
- **Headers.** A header is one line and as wide as its name, between 44 and 200 pixels. Its tooltip gives the full name and the type. The line of a column runs only from its first use to its last use in the rows shown.
- **Find a buffer.** To see who uses a column, choose it in **Find a buffer** in the toolbar, or click its header. The table then shows only the passes that use the column, with their columns. A chip above the table clears the choice.
- **Folded groups.** A folded group hides the columns that only its own passes use, unless a selected pass uses them too (`model::internal_to_folded`). The status bar counts the hidden columns.
- **Toolbar switches.** **Order by first write** changes to an order by name when it is off. **Family bands** and **Hide group-internal** turn the two behaviours above on or off.

The panel on the right shows the preview and, below it, the selected pass. You wire a pass there: each input lists the columns of its type that an earlier pass or the host provides, last frame's value where only a later pass writes the column, and the choice of no connection. Each output says how many passes read it. With no pass selected, the panel gives an overview that includes the values changed from their defaults.

## The layers of the system

Several layers cooperate to turn a `.rendergraph` file into a running renderer.

| Layer | Where | What it does |
|---|---|---|
| `IntoGraph` and `RenderPipelineRegistry` | `helio` (`renderer/pipeline.rs`) | The extension point. A renderer is built with `RendererBuilder::with_graph(impl IntoGraph)` or `with_boxed_graph`. |
| Graph asset and compiler | `helio-graph-asset` | `GraphAsset` (the `.rendergraph` JSON), `NodeRegistry`, `validate`, `compile` and `GraphAssetPipeline` (an `IntoGraph`). It knows no pass. Format version 2 stores the columns that passes share and each node's bindings (`crates/renderer/helio/docs/architecture/typed-bindings.md`). |
| Pass nodes | Each pass crate's feature, `helio-spine`, `helio-presets` (`features.rs`) | One node per pass, registered by the feature that owns the pass (`registrar.node`), with declared pins (`with_ports`). |
| Presets and default graphs | `helio-presets` (`presets.rs`, `graphs.rs`) | `Preset::nodes` gives the structure of a frame as node lists over its slots and phases, the same for every renderer configuration. `graph_asset` and `deferred_graph_asset` give the same list as a laid-out, sectioned `GraphAsset`. Helio registers no pipeline and has no default. |
| Shipped pipelines | `plugins/vendor/default_pipelines` (`pulsar.default_pipelines`) | The pipelines the engine ships, as `.rendergraph` files in the plugin's folder, made from the presets for the enabled plugins. It also migrates Helio's old built-in ids to them. |
| Engine registry | `engine_backend::…::helio_renderer::pipelines` | Process-wide pipeline and node registries (no device needed), conversion of format 1 files on load (the original is kept in `.pulsar/trash/rendergraph-v1/`), registration and watching of the open project's `.rendergraph` files (plugin folders included), the hidden `preview:N` pipelines and `PipelineIdMigration`. |
| Selection | The level's `world_settings.render_pipeline` (and `pipeline_version`) | The asset picked in World Settings: a path to a `.rendergraph` relative to the project (a plugin's folder included), or `None`. |
| Editor | `plugins/vendor/render_bps` | The render graph table editor with a live preview. |
| Trait | `pulsar_traits::builtin` | `pulsar.IntoGraph`, provided into every project at `plugins/pulsar/traits/into_graph.trait.json` (the engine's mount). |

The selection works differently in the editor and in a game. In the editor, a poller pushes the chosen pipeline to every viewport mailbox, which rebuilds the renderer at a frame boundary. It also does so when the asset is saved again (`pipelines::PipelineState::Assigned.revision`). In a game, `load_level` records the choice and `game_renderer` builds from it.

## Pass nodes

A pass node registers a constructor and nothing else (`graph_nodes::pass_node`): an `Enabled` parameter, generated pins, and optional parameters where the pass offers a choice, such as TSR quality or a colour input. Handles that pass between passes come from the graph (`find_pass`) or from typed shared state, and a node reports an error by name when something it needs has not been built (for example, `Occlusion Cull needs the Hi-Z Build node…`).

The following rules apply to nodes:

- **Every node builds.** A graph is ordered by its wires, with ties broken by authoring order. Nothing has to lead to the Output node, which only ends the pipeline. To remove a pass, delete its node or turn **Enabled** off. A node that reads from a disabled node gets a warning.
- **Optional passes are just nodes.** Screen-space reflections (SSR), planar reflections, portals, foliage, water and the choice between an upscaler and FXAA are all nodes. A pass that is in the graph is built, so project graphics settings no longer switch passes on or off for graph pipelines. Resolution is still decided by the renderer: the internal resolution follows the project's upscaling setting. Use the anti-aliasing node, which follows that setting too. The TSR (temporal super resolution) node always adds TSR, even when a plugin's upscaler is chosen.
- **Performance markers are not nodes.** A pass registered with `with_marker_after()` receives the profiler's marker from the compiler, using the registry's marker.
- **Columns carry data.** What the host supplies, a scene (SceneDB) buffer and what a pass publishes are each a column of the graph, identified by name and type.

### Editor-only nodes

A node that draws something only an editor shows is registered with `.editor_only()` (`NodeDescriptor::editor_only`). This applies to the VR editor's overlay (`vr_overlay`), the selection outline, the editor grid (`debug_draw_scene`) and the portal openings checkerboard. Every node in an editor-only draw phase (`Phase::editor_only`, which is the selection mask) is editor-only too, so a plugin's drawer in that phase needs no mark of its own.

The editor's graphs and the shipped files keep these nodes, but **a packaged game's graphs do not**. The packager passes every `.rendergraph` it ships (the plugin snapshot, selected pipelines and cooked assets) through `pipelines::pipeline_for_game` (`helio_graph_asset::without_editor_only`). This removes the editor-only nodes, joins the flow chain across the gap, and rewires anything that read what they wrote to what they read or to the last earlier writer. A graph that is changed this way ships with its sections expanded. As a result, a game does not need to register editor nodes and does not pay for passes it would never see.

### Plugin nodes

A plugin's pass is a node of its feature, not a registry call of its own. The plugin's root submits a `RenderFeatureRegistration` (with `origin: pulsar_plugins::origin!()`, `features` and `configure`), and the feature's `Feature::register` calls `registrar.node(NodeDescriptor)` with the kind `helio.pass.<name>`. The node has the shape of `pass_node`: an `enabled` parameter, `with_ports`, and either `.in_slot(..)` or `.drawer(Phase, order)`.

The registry returned by `engine_backend::..::pipelines::graph_node_registry()` consists of the core nodes, Helio's default features and `plugin_features()` (from `pulsar_plugins::registered`, so only enabled plugins are included). It is rebuilt when `pulsar_plugins::generation()` changes (the project's set of plugins), and so are the files of the default pipelines plugin.

- A node's pins are the ports its feature declares (`NodeDescriptor::ports(&params)`), so they need no device and no settings.
- A disabled plugin's nodes are unregistered and recorded as absent (`NodeRegistry::mark_absent`, `render_features::disabled_feature_nodes`). A graph that names one fails validation with ``missing node `<kind>` (plugin <id> disabled)``, and the renderer shows its status screen with that reason, as it does for any graph that does not compile.
- State shared between a plugin's nodes and others goes through `BuildEnv::shared` and the registry's finishers (this is how the voxel plugin offers its ground to foliage placement), not through `find_pass`.
- Each plugin has a test named `tests/graph_node.rs` (for example `plugins/vendor/voxel/tests/graph_node.rs`). It checks that each node is registered with its feature, its declared ports and `enabled` parameter, the plugin's node kinds in the default pipeline's order (`Preset::nodes`), the compiled graph's passes in order (and none when every node has `enabled` off), the ports its passes declare and the `missing node ... (plugin <id> disabled)` message. The GPU parts are skipped when there is no adapter.

## Settings that affect cost and quality

These settings live in the `rendering` group.

![The Rendering page of Project Settings with upscaling, render mode and reflection settings](/docs/assets/project-settings/03-rendering-page.webp)

*The Rendering page of Project Settings.*

**CPU cost** (the "CPU Frame" page). None of these changes the image.

- `encode_workers` (8) and `finish_segment_budget_us` (100) size the threads that finish encoder segments. There is one set of threads, `helio_core::EncoderFinisher`, shared by the graph's encoders and the host parts'.
- `skip_unchanged_work` keeps resolved project settings and host-part state while nothing has changed.
- `frames_in_flight` is 2 by default; 3 adds a frame of latency.

**Host part publishing** happens in two steps: `RenderHostPart::publish_frame` reads the scene, and `finish_publishing` packs and records what was read. The frame's turn with the scene ends between the two steps, so that a game's tick can run beside the second one. A host part must therefore read everything in the first step. The second step can hand commands to `Renderer::record_with_frame`, which records them on one of the encoder threads while the frame's own commands are recorded, and sends them ahead of the frame's in the same submission. Anything the frame looks up by key, such as a buffer, has to be published before that call.

A host part that needs time to find out where many things are can do so before its first step. When `looks` returns true, the renderer calls `RenderHostPart::look` on a compute thread while it flushes the scene to the GPU, so the two take as long as the longer one. `look` is given the world and the camera, and it must not read anything of the GPU mirror, because that is being written at the time. The meshes' host part looks this way at a crowd: it finds where every character is and which of them the camera and the rays reach, and `publish_frame` then only skins them. With 256 characters or fewer it looks in `publish_frame` itself, as waking another core is not worth it.

**Upscaling** (the "Upscaling" page, explained in [Upscaling](/docs/engine-dev/rendering/upscaling)). `upscale_texture_sharpening` (1) adds that much of `log2(render scale)` to the mip level at which material and impostor textures are read (`UpscaleOptions`, `camera.view_info.x`). A material entry point sets `scene_texture_footprint` from it, and a compute entry point scales its own UV gradients. `upscale_history_frames` (64), `upscale_moving_history_frames` (2) and `upscale_filter_width` (0.4) are TSR's history lengths and reconstruction sigma.

**Async compute** is not used. The wgpu fork creates one direct Direct3D 12 queue, so there is no second queue to overlap work on, and adding one needs queue, fence and resource state support in the fork. The graph submits its compute command buffers ahead of the graphics ones.

## Rebuilds and hot reload

### When a renderer rebuilds

The engine increments a registered graph's revision, which rebuilds the renderers that run it, only when its **build key** changes (`Validation::build_key`: the executing nodes in build order, with their ids and parameters). Moving nodes, comments, sections and wires that keep the order changes nothing that a renderer builds.

### Which passes hot reload can swap

Each feature declares which of its pass types shader hot reload may swap alone (`FeatureRegistrar::swappable`) or together (`swap_group`, `swap_shares`). A `GraphAssetPipeline` reports the registry's policy for every graph, because whether a pass is independent is a property of its node's constructor, not of the graph it is in. Helio's own passes (spine, SSR, planar reflections, FXAA, performance overlay and debug draw) are declared by their features. The new graph is built off the frame and takes over every pipeline that the edit leaves unchanged, so only the edited shaders compile (see `docs/shader-hot-reload.md` in Helio). The test `installed_plugins --test shader_reload` edits every shader file the default pipeline draws with and names any whose edit goes nowhere. A shader built with `device.create_shader_module` instead of `helio_core::shader::module` is one of those.

## Layout

`helio_graph_asset::auto_layout` is a layered layout for execution graphs. Nodes are ordered by a stable topological sort of the flow wires and run from left to right. Runs of one palette category form **lanes** (Scene Prep, Geometry, Lighting, Overlays, Post, Output), each a row that wraps when it becomes wide and is surrounded by a labelled comment box. Sizes are estimated with the editor's own metrics so that nothing overlaps. The layout replaces its own comments (their ids start with `lane:`) and keeps the author's.

Node titles read as `Group: Action`, such as `Shadows: Render Atlas` or `Culling: Depth Pyramid (Hi-Z)`, so that a title says what a node does and sorts with its group in the palette.

## Columns, sections and resources

The data that a graph carries is described by its column table (`GraphAsset::columns`) and by each node's bindings (`NodeInstance::inputs` and `outputs`); flow wires only order the nodes. Format 1 files (with buffer Get and Set nodes, data wires and pin records) are converted on load (`helio_graph_asset::migrate_v1`).

**Sections** are groups of nodes (`GraphAsset::sections`; a `GraphSection` has an id, name, flow ports, nodes and connections). Each is placed by a node of kind `section:<id>` in the flow chain, with the pseudo-nodes `$entry` and `$exit` inside. Sections are for organisation only: `sections::expand` puts the nodes back before validation and compilation. The render graph editor shows each as a named, collapsible group of passes, and flattens nested sections into their outer group when the order is written.

The **resource nodes** are:

- `core.texture` and `core.depth` allocate a texture that the graph recycles, by name.
- `core.persistent_texture` and `core.persistent_buffer` own a GPU object that survives across frames and graph rebuilds at the same size (`inherit_persistent_state`), and publish it by name through their port.

What the host supplies needs no node. It is a column that passes read. A format 1 file that still has a `core.external` node loses the node when it is converted.

## Reading and writing the scene colour

The scene colour is stored in 16-bit floating-point numbers, which are precise near 1 and coarse for very small values. A night scene stored as it is would show bands, and the sun would not fit. The renderer therefore stores light multiplied by the **pre-exposure**, a power of two that follows the exposure of the previous frame. Post-processing divides it out again when it applies the real exposure, so the pre-exposure changes the precision of the picture and not its brightness.

A pass that forgets the factor looks right until the exposure changes, and then it is too bright or too dark. Use the functions of the shader prelude (`//!use helio_prelude`) wherever a shader touches the scene colour, and give them `view_info.z` of the frame's camera:

| To | Call |
|---|---|
| Store light in the scene colour | `helio_scene_color(light, view_info_z)` |
| Get light back out of it | `helio_scene_light(color, view_info_z)` |
| Read the factor itself, for example for a blend that adds light | `helio_pre_exposure(view_info_z)` |

The rule covers `SCENE_COLOR`, the glare texture and every texture between the lighting and post-processing. All other light stays in the units of the scene: emission in the G-buffer, reflections, light probes, fog and anything that a pass keeps for a later frame. A pass that does keep a copy of the scene colour must multiply it by the new pre-exposure and divide it by the old one when the two differ.

## Rules for code that builds graphs

- A graph builder returns a **locked** graph (`graph.lock(w, h)`); `compile` locks it.
- A pipeline installs a `GraphRebuilder` so that a resize and a shader reload rebuild it. `GraphAssetPipeline` does this.
- A graph that fails to compile is reported (the editor shows the diagnostics from Compile). In the engine it is not offered (`refresh_project_pipelines` records why, as `PipelineState::Invalid`), and a renderer asked to run it shows the reason. No other pipeline replaces it.
- A new pass registers a node with `NodeRegistry::register` (`pass_node` shows the shape). `helio-graph-asset` must stay free of pass types.
- A pass whose picture keeps improving after the last change returns how many frames that takes from `RenderPass::settling_frames` (0 by default). A host that draws only on demand, such as the editor's viewport, draws at least that many more frames. `capture_settling_frames` is the same for a screenshot, and is the same number unless the pass says otherwise.
- `Renderer::set_still_capture` says that the frames from here on repeat one moment and only the last is kept. A pass that follows something over time, such as eye adaptation, then takes the final value at once. It is off by default and must stay off for a movie.
- A shader stage on a Mac takes at most 29 buffers (`helio_core::METAL_STAGE_BUFFERS`). Uniform buffers, storage buffers and acceleration structures count together, over all bind groups. To find a pass that goes over it on another system, create the test's device with `helio::with_metal_stage_limits`. Such a device refuses what a Mac would refuse, and also holds a stage to 96 sampled textures, 32 storage textures and 16 samplers.

## When a pass fails

An error that a pass returns from `prepare` or `execute` ends its frame: nothing of that frame is submitted, and the screen keeps the picture before it. A pass that fails in every frame, for example because of a broken file, would therefore freeze the picture for good.

After three such frames in a row, the graph runs without the pass if the others can do without it (`helio_core::graph::ports::can_do_without`). They can when no other pass loses an input or a texture that it draws over, and when the pass is not the one that makes the final picture. The log names the pass and its error once, and `RenderGraph::pass_states` reports `RunState::Failed`. The pass gets another try when the size of the graph changes or the graph is rebuilt. A pass that the others need continues to fail the frame, and the picture returns when the pass recovers.

## Structs shared with shaders

A shader reads a buffer through a WGSL struct, and Rust fills the same buffer through a struct of its own. The two languages place members differently: a WGSL `vec3<f32>` starts at a multiple of 16 bytes, while a Rust `[f32; 3]` starts at a multiple of 4. When the two disagree, the shader reads the wrong numbers and nothing reports an error.

The command `cargo repo-check shaders`, which is part of `just arch` and of continuous integration (CI), compares them. For every struct that a shader binds as a uniform or storage buffer, indirect draw arguments included, it finds the Rust struct, works out both layouts, and fails when the size differs or a member with the same name is at another offset.

To add a buffer, declare a `#[repr(C)]` struct in the same plugin and give it the name of the WGSL struct, with or without `Gpu` in front. If the names must differ, add a line to `architecture/shader-rows.txt` that names both.

The same file lists the structs that have no Rust struct, marked `-`. Most of them are data that only shaders write and read. The others are uniforms that Rust writes as plain numbers, and the check cannot compare those. The check reads `.wgsl` files only, and it does not read tests or the interface library in `crates/ui`.

## Lighting models and the unlit stand-in

A built-in preset chooses a lighting model by id: `Preset::Deferred` is `deferred`, `Preset::Forward` is `forward`, and a model's own pipeline is `Preset::Model(..)`. The lights plugin registers the deferred and forward models. When no installed plugin has registered the chosen id (for example because the lights plugin is disabled), `resolve_model` falls back to the spine's `unlit` model. Its `UnlitPass` draws albedo plus emissive over the background, so Forward and Deferred show surfaces unlit instead of black or broken. Without the lights plugin, Forward is an unlit G-buffer pipeline. The fallback is not silent: `Preset::model` logs one warning for each missing id the first time a graph build uses it. The design is described in the lighting models section of Helio's `docs/architecture/plugin-migration.md`, and `graph_parity` pins the behaviour.

## Migrating levels from implicit pipelines

Levels saved before pipelines were explicit stored `render_pipeline: null` (or had no key) to mean the engine default, which was `helio.deferred`. The field `world_settings.pipeline_version` records what `None` means: absent or 0 is the old meaning, and 1 means no pipeline. Loading a level migrates version 0 on the JSON in the data path (`WorldSettingsData::migrate_level` in the editor, `render_pipeline_of_level` in the game). A level that named no pipeline gets `helio.deferred` (`LEGACY_DEFAULT_PIPELINE`) and the current version, and is saved that way. A level that named a pipeline keeps it. A newly created level has no pipeline until one is picked. Every load then runs the enabled plugins' `PipelineIdMigration`s on the id, so Helio's old built-in ids become the `pulsar.default_pipelines` files.

## Cut-away meshes

A static mesh can have a box of its surface removed from the camera's view, so that you can look into an interior (Pulsar-Native issue #2464). The `StaticMeshComponent` fields are `cut_away`, `cut_away_center` and `cut_away_size`, expressed in the mesh's own space so that the box follows the object. The Blueprint methods are `set_cut_away` and `clear_cut_away`.

- **What is cut.** The classic G-buffer (the camera, its portal occurrences and planar captures) and the forward drawer discard the fragments inside the box.
- **What stays whole.** Shadows, ray-traced effects and GI, reflections that trace rays, physics, editor picking and the selection outline are not cut. The cut has no caps.
- **Not covered.** Blended materials, skeletal meshes, voxels, foliage and Clade are not supported. A mesh with a cut-away draws classically, without virtual geometry or an impostor.
- **Cost.** There is no cost when the feature is unused. The flag `INSTANCE_FLAG_CUT_AWAY` puts such instances in their own draw segments (`RASTER_FLAG_CUT_AWAY`), and only those pipelines compile the test (`MESH_CUT_AWAY`), although they lose early depth testing.
- **Data.** The derived row `static_mesh_draw_cut_away` (`StaticMeshCut`, ledger) is read by the G-buffer's fragment stage and by the forward drawer's vertex stage, because the other stage of each is already at baseline WebGPU's limit of 8 storage buffers.
- **Changing it at run time.** Moving or clearing the box costs one row write. Turning `cut_away` itself on at run time moves the mesh to a new segment, which the draw segment table learns a few frames later, and the mesh can be missing until then. Tick the option in the level instead.

## The 2D canvas

`Slot::Canvas`, which comes before `Display`, is where a 2D world is drawn straight into the frame image. Only the `Canvas2D` preset (`pulsar.default_pipelines`, role `world2d`) runs it, so a 3D frame never clears or draws a canvas. Its content is the sprites plugin's node `helio.pass.sprite2d_world` ("Canvas: 2D World"), which runs cull and batch passes over the `sprite2d_instances` rows and follows the frame's orthographic camera. A `.level2d` file selects this pipeline. The design, open issues and what has not been verified are in [2D](/docs/engine-dev/gameplay/2d). While a 2D sprite is unlit or is on a light layer above 0, `helio.pass.sprite2d_lit_mask` draws the culled sprites again into the `canvas_lit_mask` that the 2D lighting reads (`helio_frame_api::canvas`).

## Catalogue of nodes

The tables below are a map of the frame and not the registry. The render graph editor's palette (`NodeRegistry::list`) is always the complete list. In these tables, a node's kind is written after the `helio.pass.` prefix unless shown in full. "Slots" are the frame's positions, and `Phase` drawers and `before_phase` compute steps are placed as the owning feature specifies.

### Lights, sky, fog, water, foliage and particles

| Plugin | Node kind | Title | Default placement and notes |
|---|---|---|---|
| lights | `shadow_matrix` | Shadows: Light Matrices | Before `ShadowCasters`, -100. Conditional on `shadow_atlas_needed` / `ShadowAtlasDemand`. |
| lights | `shadow_atlas` | Shadows: Atlas | Opens `Phase::ShadowCasters`, 0. Owns the depth and transmittance atlases; conditional. |
| lights | `shadow_atlas_retire` | Shadows: Retire Atlas | `Phase::ShadowCasters` drawer, 100. Publishes serviced matrices and view-depth splits. |
| lights | `low_media` | Shadows: Media In The Scene | `Prepare` 50, once per frame. The maps of what the media in the scene take from the sun, for the media to draw into. |
| lights | `light_cull` | Lighting: Tile Light Binning | `Visibility` 100. 64 logarithmic Z-bins plus per-tile light bitmasks. |
| lights | `lights_direct` | Lights: Direct Light | `LightingInputs` 1, primary view. ReSTIR direct illumination in `Resampled` quality plus `DirectInfinite` visibility. |
| lights | `deferred_light` | Lighting: Deferred | The `lighting.model.deferred` point. Composites denoised direct and infinite visibility, or runs an analytic loop. |
| lights | `billboard` | Overlay: Billboards | `Overlay` drawer 50 |
| sky | `atmosphere` | Sky: Atmosphere Tables | `Prepare` 0 |
| sky | `cloud_trace` | Sky: Cloud Trace | `LightingInputs` 10 |
| sky | `atmosphere_composite` | Sky: Composite | `Lighting` 0 |
| fog | `volumetric_fog` | Fog: Volumetric | `Media` 0 |
| fog | `fog_shadow` | Fog: Shadow Of Smoke | The shadow that simulated smoke throws on the ground, on water and on other media, out to 256 m from the camera |
| fog | `ray_fog` | Fog: Ray Fog | `Media` 20. Built only when enabled; demands `ShadowAtlasDemand`. |
| Helio | `ambient_occlusion` | Ambient Occlusion: GTAO | `LightingInputs` -30 |
| Helio | `history_keep_lit` | History: Keep Lit Colour | `Lighting`, after the scene is lit (only when a pass asked for it) |
| Helio | `media_composite` | Media: Composite | `Media` 100. Every medium over the scene, in depth order (`helio_frame_api::media`). |
| water | `water_transmission` | Water: Caustics | `LightingInputs` 20 (nothing when lighting runs first) |
| water | `water_sim` | Water: Simulate + Draw | `Overlay` drawer 30 |
| water | `wet_shore` | Water: Wet Shore | `GBuffer` drawer 110. Wets the ground that waves run up, after every other drawer. |
| water | `water_reactivity` | Water: TSR Reactivity | `Transparent` drawer 50 (nothing without a reactive mask) |
| water | `water_spray` | Water: Spray | `Transparent` drawer 55. After the media, so that droplets are seen through them. |
| foliage | `foliage_place` | Foliage: Place Blades | Before `GBuffer`, 0 |
| foliage | `foliage_boxes` | Foliage: Expand Boxes | Before `GBuffer`, 5. Takes what placement made. |
| foliage | `foliage_gbuffer` | Foliage: Draw to GBuffer | `GBuffer` drawer 20. Takes what placement made. |
| particles | `corona` | Particles | `Transparent` drawer 60. Also draws the rain and the snow of the weather. |
| particles | `corona_feedback` | Feedback: Particle Textures | `Feedback` 60 |
| voxel | `voxel_chunks` | Voxel: Chunk Terrain | `GBuffer` drawer 40, once per frame: residency, generation, G-buffer, the cut that ray streams walk and the sun pages |
| voxel | `voxel_capture` | Voxel: Terrain in Views | `GBuffer` drawer 41, secondary views only; draws from the chunk node's world |
| voxel | `voxel_portals` | Voxel: Terrain through Portals | `GBuffer` drawer 70, primary view only, a member only while the frame has portal chains; draws from the chunk node's world |
| voxel | `voxel_bodies` | Voxel: Bodies | `GBuffer` drawer 30 |
| voxel | `voxel_feedback` | Feedback: Voxel Textures | `Feedback` 30. Records texture demand of the terrain on screen, one pixel of each 4x4 block |
| post | `camera_capture` | Views: Camera Captures | `Display` 0. See "Camera captures" in [Render runtimes](/docs/engine-dev/rendering/render-runtimes). |

The water plugin requests its planar reflection as a mirrored capture through `ViewContext::render_view` (`reflection_capture.rs`). The capture uses the frame's configured view phases and is submitted before the `WaterSim` execution timestamp.

### Meshes, materials, decals and sprites

Every pass that the default deferred pipeline can hold from these plugins is a node of its feature (`pass_node`, kind `helio.pass.<name>`), each with an `enabled` parameter and declared ports. The tests are in `plugins/vendor/{meshes,decals,sprites,materials}/tests/graph_node.rs`. They check that each node is registered with its feature as owner, its default placement order, that a graph asset builds it, that turning `enabled` off bypasses it, its declared ports, and that it is absent when the plugin is disabled.

| Plugin | Node kind | Title | Placement and notes |
|---|---|---|---|
| meshes | `helio.pass.object_batch` | Scene: Object Batches | Slot Prepare, -100 |
| meshes | `helio.pass.indirect_dispatch` | Culling: Prepare Dispatch | Slot Visibility, -10 |
| meshes | `helio.pass.occlusion_cull` | Culling: Frustum + Occlusion | Slot Visibility, 10. Needs the spine's Hi-Z node. |
| meshes | `helio.pass.shadow_dirty` | Shadows: Find Stale Faces | Before phase ShadowCasters (when lights built the shadow atlas) |
| meshes | `helio.pass.shadow` | Shadows: Draw Mesh Casters | ShadowCasters drawer, 0. Draws into the lights' shadow atlas; builds nothing when there is no atlas. |
| meshes | `helio.pass.gbuffer` | Geometry: GBuffer | Opens phase GBuffer |
| meshes | `helio.pass.forward_lit` | Geometry: Forward Lit | Opens phase Forward (builds only where no G-buffer phase runs) |
| meshes | `helio.pass.virtual_geometry` | Geometry: Virtual Geometry | GBuffer drawer, 30 |
| meshes | `helio.pass.virtual_geometry_portals`, `virtual_geometry_sets` | The same chain for what portals show, and for instance sets | GBuffer drawers |
| meshes | `helio.pass.portal_occurrence_cull`, `gbuffer_portal_occurrences` | Culling and Geometry: Through Portals | Slot Visibility, 20; GBuffer drawer |
| meshes | `helio.pass.gbuffer_classic_sources` | Geometry: GBuffer Offered Instances | GBuffer drawer for instances another plugin offers |
| meshes | `helio.pass.mesh_instance_sets`, `mesh_instance_set_shadow` | Instance sets: cull, and their shadows | See [Mesh instance sets](/docs/engine-dev/geometry/mesh-instance-sets) |
| meshes | `helio.pass.impostor_*` (cull, gbuffer, gbuffer_late, trace_grid, trace, coarse_sun and two debug nodes) | Mesh impostors | See [Mesh impostors: activation, atlases and baking](/docs/engine-dev/geometry/mesh-impostors) |
| meshes | `helio.pass.mesh_ground` | Meshes: Foliage Ground | Before phase GBuffer, 1 |
| meshes | `helio.pass.canopy_sky_occlusion` | Meshes: Canopy Sky Occlusion | Slot LightingInputs, -20 |
| meshes | `helio.pass.gbuffer_feedback`, `transparent_feedback`, `forward_lit_feedback` | Feedback: ... Textures | Slot Feedback ([Texture streaming](/docs/engine-dev/memory/texture-streaming)) |
| meshes | `helio.pass.transparent` | Transparency: Accumulate | Transparent drawer (described below) |
| meshes | `helio.pass.transparent_composite` | Transparency: Composite | Described below |
| meshes | `helio.pass.mesh_selection_select` | Selection: Selected Meshes | Before phase SelectionMask (editor only) |
| meshes | `helio.pass.mesh_selection_mask` | Selection: Mesh Mask | SelectionMask drawer, 0 (editor only) |
| decals | `helio.pass.decal` | Geometry: Decals | GBuffer drawer, 100 |
| sprites | `helio.pass.sprite_overlay` | Output: Sprites | Slot Display, 10 |
| materials | `host.material_textures` | Host::material_textures | A host input that supplies the texture table; it has no pass |

#### Transparency

`helio.pass.transparent` first draws the back faces of the transparent meshes, which store their depth and normal. They say where light leaves a glass body, so they are drawn only while a material in the scene has a glass thickness above 0. The pass then performs weighted blended order-independent transparency (OIT) with coloured transmittance and refraction, writing radiance, transmittance and refraction targets. Materials are shaded with their own template and graph.

Light that crosses a glass body bends, so the pass follows the bent ray through the depth buffer to find what is behind the glass. Thin glass (thickness 0) does not bend light. What is behind it is read at the same pixel, without that search, so a window or a light bulb skips that work.

`helio.pass.transparent_composite` takes the opaque scene behind, refracts it and blurs it behind rough glass (the blur levels are made only while the scene has glass), multiplies it by the transmittance, adds the radiance of the transparent layers and writes the result into the advancing scene colour. Its settings are in the group `transparency` (refraction, blur levels and opaque glass sun shadows).

#### Particles, water and glass

The `Transparent` drawers run in this order: the transparent meshes (their accumulation, then their composite), the water (50) and the particles (60). What a particle hides behind is decided by the depth buffer alone, and this gives two limits:

- **Particles behind glass are drawn over it.** Transparent meshes write no depth, so smoke behind a window shows in front of the pane, without its tint, its refraction or its blur.
- **Particles under water are not seen.** The water surface writes depth, so everything under it fails the particles' depth test, for example bubbles in a pond seen from above.

To avoid them, place effects in front of glass and above water. Drawing the particles earlier would not mend this, because the particles in front of a pane would then be tinted and refracted by it. A correct picture needs the particles to be part of the order-independent transparency of the meshes, which is not built.

#### Multi-pass nodes

The virtual geometry node builds the whole chain (stream begin, BVH, inputs, early and late cull and raster, stream end and shade) as one unit, because these passes hand each other runtime state and buffers. It builds only for a `VgSettings` runtime and where the device supports it, and it declares the ports of the whole chain. The sprite overlay is likewise one node for its cull and batch passes.

`SpriteSimulatePass` and the 2D radiance cascade passes (`helio-pass-sprite-simulate`, `helio-pass-radiance-cascades-2d`) have no node. Examples build them around buffers that the host owns (slot velocities, occupancy and emitter grids), and there is no frame contract from which a node could obtain these. The Hi-Z build (`HiZBuildPass`) is a node of the spine, not of meshes.

### Post, lens, GI, portals, voxel and the kernel

Splines draw through the debug lines and have no pass of their own. The tests are in `plugins/vendor/{post,lens,gi,portals,voxel}/tests/graph_node*.rs` and check the same things as above.

| Owner | Node kind | Title | Placement and notes |
|---|---|---|---|
| post | `helio.pass.post_process_volume_blend` | Post: Blend Volumes | Slot Media, -10 |
| lens | `helio.pass.lens` | Lens: Elements | Slot Resolved, 0 |
| lens | `helio.pass.lens_flare` | Lens: Flares | Slot Resolved, 10 |
| gi | `helio.pass.gi` | GI: Probe Update | Slot Geometry, 20. Every kind's tracer traces its ray streams between its passes. |
| gi | `helio.pass.gi_resolve` | GI: Resolve | Slot LightingInputs, 0 |
| portals | `helio.pass.portal_chains` | Portals: Chains | Slot Prepare, -50. The routes through portals that the camera sees this frame. |
| portals | `helio.pass.portal_mask` | Portals: Aperture Mask | `GBuffer` drawer 60. After it, each kind's own node draws what its objects show through portals (70 and 75). |
| portals | `helio.pass.portal_editor_overlay` | Overlay: Portal Openings (Editor) | `Overlay` drawer 20 |
| kernel (spine) | `gbuffer_clear`, `background`, `hiz`, `unlit`, `tsr`, `post_process` | Scene: Clear G-Buffer, Scene: Clear Background, Culling: Depth Pyramid (Hi-Z), Lighting: Unlit, Anti-Aliasing: TSR, Post: Tone Map + Grade | As the preset places them |
| kernel | `ssr`, `ssr_composite`, `planar_reflection`, `fxaa`, `buffer_view`, `perf_overlay`, `debug_draw_scene`, `debug_draw` | Provided by feature crates and `helio-presets` `RendererNodes` | See their features |
| kernel | `helio.pass.debug_overlay` | Output: Debug Overlay | No shipped pipeline draws it; place it after the display slot's nodes |
| kernel | `helio.pass.selection_mask_clear`, `helio.pass.selection_outline` | Selection: Clear Mask, Output: Selection Outline | Opens phase SelectionMask; slot Display, 5 (editor only) |
| kernel | `helio.pass.editor_markers` | Output: Editor Markers | Slot Display, 6 (editor only) |

The debug overlay node takes the host's `DebugOverlayState` as the `DebugOverlayHost` setting (`RendererConfig::with_feature`). Without one, it owns a hidden state, which is reached through the handle the pass offers (`renderer.offered(DEBUG_OVERLAY)`), and its `visible` parameter shows it.

Some things are deliberately not nodes: the performance analyzers (markers that the compiler adds), `BakeInjectPass` (a persistent pass that the host installs after a bake) and the status screen's overlay (the renderer's own graph when no pipeline builds).

### Shared services without nodes

Some shared services are not nodes. They are added automatically by the first pass in a graph that asks for them, and a graph with no reader schedules none of them.

| Service | What it provides | How it is added |
|---|---|---|
| `HistoryReprojection` and `HistoryPixels` (`helio-pass-history`, spine) | The frame's pixel history (`helio_frame_api::history`) | By the first reader where it asks (`history::request`): TSR asks for the reprojection and the denoiser for where a pixel was |
| `AirLight` (`helio-pass-air-light`, spine) and `GIAir` (gi) | The light that fog and smoke scatter from all sides (`helio_frame_api::air_light`) | By the first medium in a graph (`air_light::request`). They run only while one of the media that asked has a row, and GI's source runs only where GI updates its probes. |
| `Wind` (`helio-pass-wind`, feature `helio.wind`) | The frame's wind with its travelling gusts (`helio_frame_api::wind`) | By the first reader where it asks (`wind::request`). It runs only while the level has a wind; see [Wind and gusts](/docs/engine-dev/rendering/wind). |
| `ShelterRays` and `ShelterMap` (`helio-pass-shelter`, feature `helio.shelter`) | What lies open to the sky within 32 m of the camera (`helio_frame_api::shelter`) | By the first reader where it asks (`shelter::request`). They run only while a reader needs the map, which is while it rains or snows, and only where the scene answers rays; see [Rain and snow that you see](/docs/engine-dev/rendering/weather#rain-and-snow-that-you-see). |
| `FrameSampling` (`helio-spine` `sampling`) | The frame's sampling masks (`helio_frame_api::sampling`: spatiotemporal blue noise, used with `//!use frame_sampling`; the frame's hash is `//!use frame_hash`, a snippet with no pass) | By the first reader where it asks (`sampling::request`). A reader in a graph without the spine fails to build. |
| `Denoise` (`helio-pass-denoise`, feature `helio.denoise`) | The frame's denoiser (`helio_frame_api::denoise`) | After a producer's passes, by `denoise::filter`; without a producer nothing is scheduled |

## Editor overlays drawn by the renderer

### The selection outline

The editor outlines selected objects in yellow, and Helio draws the outline from world state. Selection is recorded as `Selected { order }` on each selected object (`pulsar_scene_model`). Its derived GPU row, `ObjectSelected`, is published as `object_selected` (`helio_frame_api::selection::OBJECT_SELECTED`), one row per object entity, so a click writes only the rows of objects whose selection changed.

- **The phase.** `Phase::SelectionMask` (after post-processing and before the Display slot) has one attachment, `selection_depth` (`helio_frame_api::selection::MASK_DEPTH`, Depth32Float, reversed Z, without jitter). The kernel's `selection_mask_clear` opens it, and every kind that can be selected draws its selected geometry into it, in the same way that a kind draws its shadow casters.
- **Meshes.** The scene join publishes `static_object_owners` (`helio_mesh_api::STATIC_OBJECT_OWNERS`: each object row's owner entity plus one), along with the structure of the rows. `mesh_selection_select` turns this frame's culled draws of selected objects into one indirect draw per instance (one invocation per visible draw). The cull leaves out the instances that [virtual geometry](/docs/engine-dev/geometry/virtual-geometry-runtime) or an [impostor](/docs/engine-dev/geometry/impostor-rendering) draws, so the pass takes those from the batch instead, and an object has its outline whatever draws it. The mask of a mesh drawn as clusters is its fallback copy, which may differ from the clusters by up to 1 % of the mesh's radius and at most 2 cm, so close up the line can sit a few pixels off the surface. `mesh_selection_mask` draws them depth only, placed as the G-buffer places them but without the TSR jitter. A change of selection never reruns the join or sorts the batch again.
- **The outline.** `selection_outline` draws a 2-pixel line around the mask over the final image. It is at full strength where the selected surface is in front of the scene and dimmed where the scene hides it.
- **Editor only.** Every selection pass reads `RenderPass::set_editor_mode` and records nothing outside the editor.
- **Not yet drawn into the mask:** kinds other than meshes and stored foliage plants (light icons, sprites and voxels), and cut-out materials, which outline as their whole quad.

The tests are `a_selected_mesh_is_outlined_in_the_editor_and_the_outline_leaves_with_the_selection` in `plugins/installed/tests/render_acceptance.rs`, `plugins/vendor/meshes/feature/gbuffer/tests/selection_shaders.rs` and the shader test of `helio-pass-selection-outline`.

### The editor markers

Editor markers are things an editor shows inside the scene that are not scene content. Today this means the avatars of other participants in a shared editing session, where each participant's viewport camera is one avatar (position, yaw and pitch, colour and name). The pass `helio-pass-editor-markers` (feature `helio.editor_markers`, node `editor_markers`, slot Display 6, editor only) draws them over the final image. It knows nothing about editors, sessions or participants.

**The contract.** The host publishes an `Arc<EditorMarkers>` as a **view payload** under `EDITOR_MARKERS` (`helio_frame_api::editor_markers`), which is the same mechanism used for the editor labels of portals. It is a `Vec<EditorMarker { id, position: [f64; 3], yaw, pitch, color: 0x00RRGGBB, label }>`. A marker is not an entity or a scene buffer, so it costs the scene nothing and a game never has one. Yaw is about +Y with 0 looking down -Z, and pitch is measured up from the horizon, as in `EditorCameraState`. At most `MAX_MARKERS` = 32 markers are drawn (the nearest win). Labels are limited to `MAX_LABEL_CHARS` = 32 printable ASCII characters, and anything else draws as `?` because the engine font is ASCII.

**The host call.** `GpuRenderer::set_editor_markers(&[EditorMarker])` (also available as `HelioEditorMailbox::set_editor_markers`) replaces the set. An empty slice withdraws it. A set equal to the one already shown publishes nothing, so it may be called on every user interface frame, and a change wakes one frame. `EditorMarker` is re-exported as `engine_backend::subsystems::render::EditorMarker`.

**The avatar** is made of four parts in the participant's colour. One local unit is 0.34 m, and the avatar is enlarged so that its head is never smaller than a 22 pixel radius.

1. **The head** is a translucent hologram head (skull, jaw, nose, eye sockets, ears and neck), described as a signed distance field and sphere-traced inside its bounding quad. This gives an exact silhouette and a true depth for each pixel. It is frost white blended toward the colour, with a fresnel rim and a wire grid of rings and meridians computed from the position in object space. Four taps and a one-pixel fringe cover the edge, because no anti-aliasing runs after it.
2. **The view plane** is a 16:9 rectangle of 3 by 1.69 units (about 1 m wide), 3.4 units (1.2 m) in front of the head. It has a translucent fill, a faint grid and scanlines and a 2 pixel border. It is intersected analytically for each pixel, and its footprint on the plane sets the edge, so no extra taps are needed.
3. **The laser** runs from the plane's centre along the look direction for 20 units (about 7 m), as a thin core with a soft glow that fades out. The vertex stage marches it against the scene's depth (24 samples and a 5 step bisection) and ends it, with a dot and a ring, where the scene stops it. A laser that starts behind geometry is drawn dimmed in full.
4. **The tag** is the name above the head, at a constant pixel size, as glowing text in the colour with a dark halo and no pill-shaped background. It uses the engine's one font (the atlas from `helio_pass_debug_overlay::create_font_texture`, one font texel to two pixels), of which the pass owns an 8 KB copy.

**Occlusion.** The shader reads the scene's depth. A head sample, plane pixel or laser pixel behind the scene is drawn at 0.4 alpha, and a tag whose anchor is behind it at 0.6, so nothing is hidden entirely (as with the selection outline).

**Order.** There is one draw per part per marker, with markers from far to near. Within a marker, the head, plane and laser are ordered by which side the eye is on (from the front: head, plane, laser; from behind, the reverse), followed by the tag.

**Cost.** Each marker is four instanced quads. The head's trace runs only on pixels inside its bounding quad, the plane and laser quads cost a few arithmetic operations per pixel, and the plane's quad covers only its projected rectangle. Nothing is recorded outside the editor (`set_editor_mode`; the node is editor only, so a packaged game's graphs do not have it) or while no marker is published. Only changes are uploaded (at most 32 by 96 bytes), and nothing is written to disk. The test below prints the pass's GPU time for eight avatars.

**Not built:** orthographic views (the minimum size assumes a perspective projection), names outside ASCII and a frustum outline.

The tests are in `plugins/installed/tests/render_acceptance.rs` (`another_participants_avatar_is_drawn_in_the_scene_with_a_view_plane_a_laser_and_a_name_tag_dimmed_behind_geometry_and_gone_when_withdrawn`, which writes `editor_markers_*.png` images at 3x when `RENDER_ACCEPTANCE_DUMP_DIR` is set) and `plugins/installed/tests/plugin_contracts/editor_markers.rs` (the shader program validates, the row matches the program's struct, and the node is editor only).

## Known gaps

- A pass keeps its history across a shader edit when its feature declares it swappable (`FeatureRegistrar::swappable`, `swap_group`). Fog, GI, lights and most mesh passes do. An edit in a pass that does not replaces the whole graph (the unedited pipelines are taken over), so the passes lose their history for a moment.
- Plugin passes join by their slot and phase placement at registration. A plugin node that must sit between two kernel nodes inside one slot is ordered only by its `order` value; there is no hint for placing it before or after a particular pin.
- `render_bps::model::registry()` keeps its first snapshot of the node registry for the life of the process, so the editor's palette does not follow a plugin set that changes after it opens (the engine's `graph_node_registry` does).
- `Forward` draws only static and skeletal meshes, with no shadows on them and no ambient light (see [Forward pipeline and pipeline switching](/docs/engine-dev/rendering/forward-pipeline)).
- The preview has no sky, no gizmos or picking, and simple pacing.
- Project render graphs (including plugin folders) are compiled and registered by the engine the first time a renderer or the picker asks for a pipeline of the open project (`pipelines::ensure_project_pipelines`), and again on each `.rendergraph` change (the "Render pipeline assets" service). A game registers them in `load_level`. A packaged game needs the `.rendergraph` files in its content.
- The level stores the asset's path relative to the project, not a typed `AssetRef` id, so moving or renaming the file outside the editor breaks the reference (the panel says so). A rename or a move in the Files drawer writes the new path into the levels that name it. A typed `AssetKind` for render graphs is the next step.
- Blueprints that declare `IntoGraph` are not yet listed as pipelines.

## Related pages

- [Render runtimes](/docs/engine-dev/rendering/render-runtimes)
- [The render regression suite](/docs/engine-dev/rendering/render-regression)
- [Sky texture layer](/docs/engine-dev/rendering/sky)
- [Camera lens](/docs/engine-dev/rendering/lens)

---
title: "Problems panel and findings"
description: "This page explains what the Problems panel shows and how code in the engine or a plugin can report a finding to it."
order: 9
lastUpdated: "2026-12-31"
---

The Problems panel is the place where the editor tells its user what needs attention. It lists two kinds of items: code diagnostics, such as compiler errors, and **findings**, which are actionable facts about performance, the project and the editor itself. If you write code that can detect a problem its user should know about, publishing a finding is the way to surface it.

The panel is implemented in `crates/editor/ui_problems` and appears both as the bottom drawer and as a pop-out window. The data model and the store for findings are in `crates/core/pulsar_findings`.

A finding is more than a warning in a log. Compare these two:

- In the log: `WARN texture pool exhausted (512/512)`. Few people see it, and those who do cannot act on it.
- In the panel: "Textures are blurred because the texture memory is full. Raise Texture Memory or use smaller textures", with a button that opens the setting.

The second one says what the user notices, why it happens and what they can do. If you cannot fill in the third part, your message probably belongs in the log.

## What the panel shows

The panel has four tabs: Code, Performance, Project and Editor. Each tab shows a count, coloured according to its most severe item. Dismissed findings are not counted.

![The Problems window with its Code, Performance, Project and Editor tabs, showing two plugin warnings on the Project tab](/docs/assets/profiling-and-problems/02-problems-project-tab.webp)

*The Project tab of the Problems window.*

Each item occupies one line, and items are grouped. Code diagnostics are grouped by file, and findings are grouped by their `subject`, with the most severe group first. Groups can be collapsed, and searching opens every group. Only the row that is currently open shows more detail: its explanation, its location, its actions and the Dismiss button. An open code row also shows the part of the file around the problem, together with its quick fixes.

The header is a single line containing the tabs, a severity filter, the active source filter (set from the language server footer), a search box and a **Dismissed** button. The button appears only when something has been dismissed. The error and warning counts in the footer cover every tab.

### Dismissing findings

A project may decide that a finding describes a trade-off it accepts. Such a finding can be dismissed. Dismissals are stored in `<project>/.pulsar/dismissed_findings.txt`, one item ID per line, and the Dismissed view can restore them. Code diagnostics cannot be dismissed, because they are meant to be fixed.

### Keep the panel quiet

A finding should be something a person can act on, so it has to say what to do, in its `detail` and `actions` fields. A condition that appears and disappears from frame to frame must be debounced by whatever produces it, so that it is never listed while it flickers.

## Publishing findings

A source publishes findings with a single call:

![A failed build expanded in the Editor tab of the Problems window, with the compiler errors](/docs/assets/profiling-and-problems/04-problem-details.webp)

*A finding with details: a failed build and its compiler errors.*

```rust
pulsar_findings::publish("My source", vec![
    Finding::new("stable-key", Category::Performance, Severity::Warning, "One-line title")
        .detail("Why it matters and what to change.")
        .subject("Group heading")
        .metric("2.1 ms")
        .action("Open Streaming settings", Action::OpenSettings {
            window: SettingsWindow::Project,
            page: Some("Streaming".into()),
        }),
]);
```

### Rules for sources and keys

A source publishes its **complete** set of findings every time it publishes. Publishing an empty set removes the source, and republishing a set that has not changed costs nothing.

Use one source name per instance, in the form `"Label#instance"`. The panel identifies an item by the combination `label|key`. This has two consequences: identical findings from two instances are listed only once, and a dismissal survives a restart.

The `key` of a finding must be stable. Derive it from what the finding is about and never from a count. The renderer, for example, strips digits from its warning titles when it builds keys.

### Actions

A finding can offer actions that help its reader respond to it. `Action::OpenFile` opens a file through the panel's navigation event. `OpenSettings` and `OpenWindow` (which takes a registered window name) are carried out by `ui_core`, in `run_finding_action` in `construction.rs`.

`Action::Run(Callback)` is for things that only the publisher can do. The panel calls the callback on the UI thread, and the callback should only send a request, over a channel, to whoever published it. The callback's ID must say everything that it does.

## Writing your own check

A render pass that wants to report something needs only to include a line beginning with `WARNING:` in the text returned by `diagnostics()`. Each line of a pass's text is considered separately, so a pass can report statistics and warnings together.

A plugin check that has nothing to do with rendering is implemented as a `pulsar_findings::FindingSource { origin, id, label, collect, changes, recheck }`, registered from the `build` function of the plugin's root crate (see the [plugin system](/docs/engine-dev/foundations/plugin-system)). While the plugin is enabled, the editor runs `collect` on a worker thread each time the plugin announces a change on `changes`, and also after a change to a setting, the open project, its files or the plugin set. Nothing else runs it, so announce every change to what it reads. For something that nothing can announce, such as a state held outside the process, `recheck` returns how long to wait before `collect` runs again; otherwise it returns `None`. The plugin can report whatever it knows.

## Who publishes today

The following sources publish findings at present. They are useful both as a map of what the panel already covers and as examples to copy.

### Rendering and memory

The **renderer** publishes from `engine_backend/src/services/renderer_findings.rs`, fed by `GpuRenderer::publish_details`. It reports every `WARNING:` line that a render pass places in `RenderPass::diagnostics`, debounced, as a Performance finding. It also reports when the GPU frame stays over its frame budget, naming the most expensive pass, and when GPU pass stepping (`gpu_pass_stepping`) has been left on. The stepping finding is listed exactly while stepping is on and has an action that opens the Rendering settings. A pipeline that does not build, and a shader edit that was rejected, are reported under Project.

**Scene pools** are reported by `engine_backend::services::render_runtimes::replaced_pools`. When a scene pool grows and its old buffers are still held five seconds later, a Performance finding names the pool, the number of buffers and the memory they use. The finding disappears when the buffers are released. Replaced buffers are explained on the [VRAM page](/docs/engine-dev/memory/vram).

**Streaming** findings come from `ui_core/src/app/findings/performance.rs`. They cover textures drawn below full detail so that they fit the texture video memory budget, an asset cache that keeps rebuilding what it has evicted, and an asset that needs more memory to load than the entire load budget (`streaming.load_budget_mb`).

### Graphics device

`ui_core/src/app/findings/device.rs` compares Hardware Ray Queries in the editor's device settings with the same setting in the project's. When one is on and the other is off, the editor and a build light interiors differently (see [Settings](/docs/engine-dev/foundations/settings)). The finding is a Project one, says which side to change and opens that settings window.

### Portals

`portals_component::findings` reports, under Project, a Link ID that only one portal has or that more than two portals share, with the names of the objects. Under Performance it reports portals that show themselves again, with an action that opens the recursion depth setting. There is one source per renderer, checked about once a second, and a finding is listed when two checks in a row agree. See [Portals](/docs/engine-dev/scene-data/portals#when-a-portal-shows-nothing-or-repeats).

### Textures

Three sources in `helio_component` concern textures. Each is a `FindingSource`.

- `texture_slots.rs` watches the scene's texture table. It has the engine as its origin and is collected when a table is seen or an image is refused, and every five seconds while a table has a problem, because freed slots are not announced. It raises a Warning when the table is 90 percent full, and an Error for each image that could not get a slot, with the image as the subject and the number of attempts. The count is kept as binds are refused, with no log entry per attempt and a single log line when the table becomes full. The last eight images are named.
- `texture_failures.rs` reports a texture file that could not be read, as a Project error. The finding names the file, the loader's reason and the materials that sample it (recorded through `note_user`). It stays listed until the file loads.
- `texture_groups.rs` reports that the project's texture override file could not be read and is therefore not being used, naming the file and the reason.

### Building, editing and plugins

- **Build and Game** (`ui_build/src/findings.rs`) report, under Project, a build that failed and a game that did not start or that crashed.
- **Level streaming** (`ui_level_editor/src/ui/streaming_findings.rs`) reports, under Performance, why objects of a streaming level stay loaded, with one finding per cause and an action that selects the objects. There is one source per open level, updated when the level is opened or saved. See [level streaming](/docs/engine-dev/scene-data/level-streaming).
- **Missing files** (`ui_level_editor/src/ui/missing_files.rs`) reports, under Project, a mesh, material, texture or other asset that objects of the open level use and that cannot be loaded. The finding names the file, the reason and the objects, and an action selects them. It goes away when the file is back or no object uses it. An object that is not in the world, because its part of a streaming level or its region is out, is not known until it is in. The list does not change while the game plays. See [the asset system](/docs/engine-dev/scene-data/asset-system#assets-that-cannot-be-loaded).
- **Property limits** (`ui_level_editor/src/ui/limit_findings.rs`) report, under Project, numbers in the open level that are outside the limits their component declares. There is one finding for each property, with the objects, their values and an action that selects them. It is updated when the level is opened or saved. See [property limits](/docs/engine-dev/scene-data/reflection#property-limits).
- **Class overrides** (`ui_level_editor/src/ui/class_conflict_findings.rs`) report, under Project, placed objects that hold values their class no longer takes. There is one finding for each class, with the objects and an action that selects them. It is updated when the level is opened or saved. See [values that no longer fit the class](/docs/engine-dev/editor/classes-from-objects#values-that-no-longer-fit-the-class).
- **Live edits** (`ui_live_edit/src/button.rs`) report what `just live` could not patch into the running editor.
- **Plugins** (`ui_core/src/app/findings/project.rs`) report problems resolving the project's plugins and problems in the plugin catalog. A mistake that makes `Pulsar.toml` unreadable is an error here, with its line and an action that opens the file.
- **Project settings** (`ui_core/src/app/findings/project.rs`) report a settings file of the project that cannot be read: `Pulsar/project.json`, or a file under `.pulsar/project/`. The finding names the file and the line, and opens it. See [Settings](/docs/engine-dev/foundations/settings#a-settings-file-that-cannot-be-read).
- **Editor tasks** (`ui_core/src/app/findings/editor.rs`) report stalled tasks, recently failed tasks, UI freezes and slow UI work. See [editor tasks](/docs/engine-dev/foundations/editor-tasks).
- **Blueprint event nodes** (`blueprint_editor_plugin`, in `features/events/retarget.rs`) have one source per open graph canvas. A family node whose action is gone is a Project error, and one whose component is gone is a Project warning. Both offer Show node and Retarget actions, and they are listed only while the class is open.
- **Material import** (`materials_graph_editor`, `unstated_sidedness`) has one source per imported FBX or OBJ file. It flags a material whose name says it is double sided although the file format states nothing about sidedness, so the material is drawn one-sided. It is published by each import and re-import, and it goes away once the material graph says `double_sided`. After a restart it does not reappear until the next import.

### Fluids

`fluids_component::findings` reports, under Project, a number that a fluid cannot go by: a depth of zero, a flow of `NaN`, or a mouth wider than 50 m. A component with such a number does nothing, and the finding names the object, the setting and the range that it allows. A World Settings rule with such a number falls back to a usable value, and its finding says which. The findings go away when the numbers are corrected.

### Particles

`particles_component::limit` reports, under Project, a level that has more enabled emitters than are played at once, which is 1,024. Those past the limit show nothing. The finding gives both numbers and goes away once the level has few enough.

### Water

The water plugin (`water_component`, `findings.rs`) publishes two Project findings from the water volumes of the level it draws, one source per world.

- **Some water is not drawn**: the level shows more water volumes than the renderer draws at once, which is 8, with surface meshes such as rivers included. The finding names the ones that are left out. Hidden and disabled volumes take no place.
- **Caves and basements under the water are full of it**: the Fluids plugin is off and the level has a sea or a lake. Still water fills all the space under its surface, so fog and swimming apply in dry ground too. The finding offers to open the plugin window.

### Meshes and foliage

- **Virtual geometry** (`meshes_component::virtual_geometry_host`) reports, under Performance, a mesh whose virtual geometry could not be built.
- **Mesh and foliage settings** (`meshes_component::settings_findings` and `foliage_component::settings_findings`) report settings that contradict each other, under Project. Examples are Mesh Impostors turned off while a hand-over to them is chosen, Clade or Full Trees Up Close turned off while a foliage layer asks for it, and a thinning or occlusion setting that affects nothing. These are published when the settings change.
- **Mesh LOD** (`meshes_component::lod_findings`) reports an authored level of detail that cannot be drawn over its mesh, because its materials differ from the mesh's and the section counts differ. The check runs when a level mesh becomes resident, or when a LOD or mesh component changes. See the [LOD page](/docs/engine-dev/geometry/lod).
- **Small meshes on virtual geometry** (`meshes_component::small_vg_findings` for mesh objects, and `foliage_component::small_vg_findings` for stored layers with Virtual Geometry on) report, under Performance, many small meshes drawn as virtual geometry, which costs more than drawing impostors. The limits and the reasoning behind them are in `helio_mesh_api::vg_cost`.
- **Old mesh files** (`meshes_component::old_mesh_files`) report, under Performance, 256 MiB or more of loaded `.mesh` files that are in a format that cannot be memory-mapped and whose converted geometry could not be kept in the project's cache either, so they are held in memory. The finding's action rewrites them on the asset preparation thread. Nothing is rewritten unless the action is used.
- **Clade** (`meshes_component::clade_store`, `report_derivation`) reports, as a Project error, a mesh whose derived Clade data was refused. This happens when the plant source derived from the mesh could not be made, or when its cooked result did not match the mesh at the cameras of the fidelity gate. The detail carries the gate's numbers and the stage at which the picture was lost. Nothing is stored in its place. The finding stays listed until the mesh derives successfully, and it is raised again in a later session from the stamp saved beside the derived source.

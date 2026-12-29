---
title: "Graph canvas (Graphy render + interaction)"
description: "The shared node-graph canvas that every graph editor in Pulsar draws and edits through."
order: 7
lastUpdated: "2026-12-29"
---

Several of Pulsar's editors show a graph: boxes called nodes, with connection points called pins, joined by wires. Rather than each editor drawing its own graph, they all use one shared **graph canvas**. This canvas lives in the **Graphy** submodule at `crates/third-party/graphy`. The Blueprint (visual scripting), Animation Graph and material editors are built on it. None of them owns a renderer, layout engine, hit testing, spatial index or input handling of its own.

This page explains how the canvas is divided into crates, the rules that keep it consistent, how an editor adapts it to its own domain, and how each of the three editors uses it. Read it before changing any graph editor.

For example, you drag a wire from the output "Speed" of one node to an input of another. The canvas knows where the pins are, draws the wire, finds the pin under the pointer and lights it up. But may a number be connected to this input? This depends on the kind of graph. In a Blueprint the answer comes from the types of a script, in a material from what a shader can compute. So the canvas asks. The object that answers is called the **profile**, and each editor brings its own. When you let go, the canvas changes the graph and tells the editor "one wire was added". The editor puts this on its undo stack.

This is the division of the work: the canvas knows boxes, pins and wires, and the editor knows what they mean.

## The crates

A crate is *headless* when it can run without a window or a graphics device, which makes it easy to test.

| Crate | Headless | What it owns |
|---|---|---|
| `graphy-render` | Yes | The single layout model (`NodeSpec` to `NodeLayout`, rows with their own heights, header outputs and host rows), `ViewTransform`, the R-tree `SpatialIndex`, `Scene` (derived from `GraphDescription` and updated incrementally through `ChangeSet`), hit testing, `DrawData` (culling, level of detail by zoom tier, state hierarchy), `Presenter` hooks, `Theme` tokens and sample scenes. |
| `graphy-render-wgpu` | No (uses wgpu) | `GraphRenderer`, which draws `DrawData` into the host's render pass on the host's device and queue. It contains the WGSL shaders for the grid, cards, pins, wires and glyph-atlas text, and the `render_scenes` example. |
| `graphy-gpui` | Core yes; canvas behind the `gpui` feature | `Controller` (turns input into `Action`s, with all edits as batches of `GraphCommand`), the `GraphProfile` extension API, clipboard, snapping, and the `GraphCanvas` GPUI entity. |

A *host* is whatever program or panel contains the canvas. GPUI is the user interface framework the editor is built on, and wgpu is the graphics library.

`graphy-gpui` is **not** a member of the Graphy workspace. Its `gpui` feature needs Pulsar's forks of gpui and wgpu, so it has its own `[workspace]` section and lockfile. Run `cargo test` or `cargo check --features gpui` from inside `crates/graphy-gpui`.

## Rules of the canvas

**Nodes are painted in layers.** The layers come from `DrawData::layers`. A node that overlaps an earlier one is placed one layer higher, and a graphics backend draws each layer completely (boxes, tails, pins and text) before the next. Drawing all the text in a single pass over all the cards would show a covered node's title through the card on top of it (#2343).

**`NodeLayout` is the single source of geometry.** Drawing, text, wire endpoints and hit testing all read it. Never compute a pin position anywhere else.

**One document is mutable.** The only document that changes during an editing session is the `GraphDescription`, which is owned by `GraphCanvas`. Edits are `GraphCommand`s applied with `apply_transaction`. The host receives a `CanvasEvent::Edited { changes }` event, which it uses for undo, for marking the file as changed and for validation. A set of changes is undone with `ChangeSet::undo`.

**Profiles are passed explicitly.** A *profile* is the object that tells the canvas about a particular kind of graph (described in the next section). `GraphProfile`, and optionally `GpuiProfile`, are passed as `Arc<dyn ...>` values. There are no registries, no static values shared across DLLs and no identity based on `TypeId`.

**Editor furniture stays in the host.** Panels, the toolbar, the node palette and the inspector belong to the editor, not to the canvas.

**Colours are authored in display space.** GPU render targets may use an `*Srgb` format (GPUI surfaces are `Bgra8UnormSrgb`), and the renderer converts colours to linear space itself. The GPUI canvas turns this conversion off, as explained under *Theme* below.

## Extension hooks

An editor adapts the canvas by supplying hooks.

The headless `Presenter` trait decides how things look: each node's title, accent colour, icon, shape, header output and host rows; each pin's style, label and inline value chip; row heights; wire colour and routing; and how comments and sections are presented.

The `GraphProfile` trait decides how things behave: the connection policy and the `TypeResolver` that checks whether two pins may be joined, the catalogue of available nodes and the factory that creates them, the reroute factory, the refreshing of dynamic pins, navigation into macros and subgraphs, menu items, and overlays (`decorate`). Its `is_deletable` method protects nodes that the graph cannot exist without.

Double-clicking a header reaches the host as `Action::CommentActivated`. The `CanvasEvent::Edited` event carries both the commands and the change set. The function `graphy::diff_commands` turns a request of the form "this graph should become that graph" into a list of commands.

The `GpuiProfile` trait supplies GPUI content for host rows, such as texture previews or custom node bodies.

## Reviewing the visuals

You can render sample graphs to image files without opening a window:

```
cargo run --release -p graphy-render-wgpu --example render_scenes
```

The command writes PNG files to `target/graphy-scenes/`. The visual system and the levels of detail are described in `crates/graphy-render-wgpu/README.md`.

## The Blueprint editor

The plugin `plugins/vendor/blueprint_editor` draws and edits through `GraphCanvas`, and has no renderer, hit testing, spatial index or input code of its own.

![The Blueprint editor with an On BeginPlay node wired to a print_string node](/docs/assets/blueprint-basics/08-wired.png)

*The Blueprint editor. The graph canvas is in the middle, between the class lists and the properties of the selected node.*

Each open tab is a `GraphCanvasPanel` (`editor/graph_canvas_panel.rs`). It holds an `Entity<GraphCanvas>`, which owns the tab's `graph::GraphDescription`. A tab that does not have a canvas yet carries a `TabDoc`, which the canvas takes over when it is mounted.

The module `io::canvas_doc` is the only place that converts between the `.blueprint` file schema (`graphy_blueprint`) and the document being edited. It uses `from_authored` when loading, and `to_authored` when saving, compiling, and taking prefab or AI snapshots. Comment and connection ids, and the fields that exist only in the authored file (`AuthoredSidecar`), survive the round trip.

Edits arrive as batches of `GraphCommand`. The panel receives `CanvasEvent::Edited` with the commands and the `ChangeSet`, pushes a `features::undo::Command` (holding the change set for undo and the commands for redo) onto the history that the host registered for the tab, and marks the editor as having unsaved changes. Changes that the editor makes by itself and that the user should not undo as separate steps, such as synchronising macro interfaces and events, use `apply_system`. When the whole document is replaced, for example by an AI edit, `graphy::diff_commands` produces the commands.

The type `canvas_profile::BlueprintProfile` implements both `GraphProfile` and `Presenter`. It provides the node catalogue and factory, pin styles, type rules, reroute inference, macro navigation, deletion rules and titles (for custom events, subgraphs and engine events). The data it reads from the editor (subgraphs, the library, event names, which nodes are running and the wire style) is carried by `ProfileData`.

The parts that are specific to Blueprints stay in the plugin: context menu entries such as breakpoint and collapse, the quick palette, comment title editing, breakpoint badges, the debug overlay, the macro pin editor, and the inspector (which works on `NodeView` and `CommentView` snapshots of the document).

## The Animation Graph editor

The plugin `plugins/vendor/skm_editor` edits `.animgraph` files on `GraphCanvas`. Like the Blueprint editor, it has no renderer, hit testing or input code of its own.

![The Animation Graph editor with a parameter, a Blend Space Player and an Output Pose node](/docs/assets/animation/12-anim-graph.png)

*The Animation Graph editor, with its live preview in the corner of the canvas.*

The file `editor/src/editors/graph/canvas.rs` contains `AnimProfile`, which implements `GraphProfile` and `Presenter`. It supplies the following:

- The node catalogue (`skeletal_assets::anim_graph::catalogue`) and node factory (`instantiate_node`).
- A look for each animation pin type, such as pose, additive pose and float, and connection rules that require the types to match exactly.
- Navigation into subgraphs (from a state machine to a state to a transition rule, and into reusable layers) as `MacroTarget`s.
- Protection for the terminal nodes, which are Output Pose, Layer Output and State Result.

Some nodes have pins whose number or type depends on a property, such as counts, goal lists and outputs typed by a parameter. These are refreshed by `refresh_node_pins` when a property changes.

**The conversion between the file and the canvas belongs to Graphy.** It is provided by `graphy::authored::{from_authored, to_authored, node_from_authored, connection_id}`. The Blueprint and Animation Graph editors once had identical private copies, and both now call this one. Blueprint keeps only its `AuthoredSidecar` for custom events, and the animation editor re-exports the functions. The conversion preserves node ids and keys, pin ids, connection ids, comment ids and zip ties. The back-links from pins (`connected_to`) are derived and rebuilt in connection order. An edge created during a session gets the predictable id `source.pin->target.pin`, so saving twice renames nothing. The tests for this run with `cargo test --lib authored` in the Graphy repository. As a result, `graphy` depends on the small `graphy-blueprint` schema crate, while `graphy-blueprint` still depends on nothing from Graphy.

Edits pass through the animation model (`AnimGraphModel`), which records them on the host's undo history and checks every node and property edit against the catalogue. After each edit the canvas is refreshed from the model (`push_to_canvas`), and events from the canvas (move, connect, delete and navigate) become commands on the model.

Some controls are part of the inspector and not the canvas: properties grouped by kind, the parameter list, **bone masks** for the Layered Blend per Bone node (`editors/graph/masks.rs`) and the live preview controls. The profile's `render_slot` method must not read the canvas entity, for the reason given under *Shared picker* below.

## The material graph editor

The plugin `plugins/vendor/materials/graph_editor` edits `.material` files as a Graphy `GraphDescription` on the canvas. Note that the render graph editor (`plugins/vendor/render_bps`) does not use the canvas. It shows a table of render passes against the columns they are wired to, as described in the "Editor" section of [the render graph](/docs/engine-dev/rendering/render-graph).

![The material editor with a texture sample multiplied into the base colour of the output node](/docs/assets/materials/06-connected.png)

*The material graph editor. The preview on the left shows the compiled material.*

**There is one document and no conversion.** The asset's `main_graph` *is* a `graphy::GraphDescription`. Loading (`io::save_load::decode`) hands the graph to the `GraphCanvas` as it is, and saving writes the canvas's graph back (`ShaderEditorPanel::to_shader_asset`). The other fields of the file (`editor_state`, `shader_metadata` including fields carried by older files, and unknown top-level fields) are kept in `DocMeta` and written back unchanged, while the saved view and shader model are updated. Property values remain `serde_json::Value`s rather than text, so a vec4 default is a JSON array. Comments keep their id, colour and members.

**Old files are recognised in one place.** Bytes in the old blueprint format are detected by `graphy_blueprint::legacy::is_legacy_format` and open as an empty shader graph.

The type `profile::ShaderProfile` implements `GraphProfile`, `Presenter` and `GpuiProfile`. It provides the node catalogue and factory from `definitions` (metadata from PSGC, the shader graph compiler), shader reroutes through `input` and `output` pins, the look of pins and nodes, and the type rules. WGSL types form their own type system (`types::ShaderTypeResolver`, chained behind Graphy's `StructuralResolver`). The engine's reflection registry is used only by the Details panel, to choose a widget for a pin's default value.

**Texture previews are rows of variable height.** When the toolbar's debug toggle is on, the presenter returns an `ExtraRow` (56 units tall, with a minimum width of 220) placed `AfterRow(i)` for every previewable output `i` of type `vec3<f32>` or `vec4<f32>`, using slot id `i`. Graphy lays the node out around the row and hit tests it (`Hit::Node { part: NodePart::Custom(slot) }`). `GpuiProfile::render_slot` returns a `previews::PinPreview` entity. That entity owns a small GPU surface, compiles the pin's shader on a worker thread (delayed until the graph's signature stops changing) and draws the result every frame. Failures are listed in the Compiler panel.

**Compilation works on a copy.** The preparation step in `features::compilation::lowering` turns text defaults into numbers or booleans, drops blank input defaults and turns `TextureSrc` asset references into `@group(1)` bindings. The material thumbnail uses the same function.

The parts specific to shaders stay in the plugin: the toolbar (Save, Compile, Comment, debug previews, shader model and preview mesh), the Compiler panel, Find (the graph index), the Details and Material Preview panels, the node picker, the context menu and the comment title editor.

Some features were not carried over to the shared canvas: the minimap and graph control overlays (Graphy has neither yet), the comment colour picker, and the `title` arguments and viewport and selection fields of the AI session. Nodes no longer store a title, because the title comes from the node definition.

## Shared picker, context menu and theme (graphy-fixes)

The node picker and the context menu are part of `graphy-gpui` (`picker.rs` and `catalog.rs`, drawn by `GraphCanvas`). They use the application's `ui` toolkit for text input, the virtual list and theme colours, so they look like the rest of the editor, and no editor keeps a private copy. A host supplies `GraphProfile::catalog()`, a list of `CatalogEntry` values (title, category, description, icon, colour and input types), along with `menu_items` and `run_menu_item`. It handles `CanvasEvent::NodePicked` by adding the node, using `connect_new_node_commands` to connect a wire that the user was dragging, and handles `Action::Custom` for menu items specific to its domain. When a wire is being dragged, the picker filters nodes by the wire's type through `GraphProfile::drag_match`, which uses the type resolver by default.

### Popup positions

Popups are anchored at the pointer. The `at` field of `Action::ContextMenu` and `Action::ConnectionDropped` is in pixels relative to the canvas. `ConnectionDropped.graph_at` is the position in graph coordinates where the new node should go. The distinction matters: a host that treats a graph position as a canvas position will open popups in the wrong place when the view is panned or zoomed.

### Do not read the canvas while it renders

`GpuiProfile::render_slot` is given the document as an argument. It runs while the canvas renders inside its own `update`, and reading the `GraphCanvas` entity at that point panics with "cannot read GraphCanvas while it is already being updated".

### Theme

The function `graphy_render::Theme::from_colors(&ThemeColors)` derives the canvas, card body and header, border, grid (minor and major lines), text levels and shadows from the host's background, foreground, muted, border and accent colours. It pushes text contrast to WCAG ratios of 7, 4.5 and 3 on every surface. The fallback theme `Theme::dark()` has a canvas colour of `#0a0a0a`. Hosts pass their theme's `background` colour as `ThemeColors::canvas`; the node body, header and border are that colour mixed toward the foreground, and pin labels use the theme's text colour. Each editor converts its application theme with a small `theme::graph_theme(cx)` function and keeps the canvas up to date with `GraphCanvas::set_theme`.

### Colour space

The GPUI surface is shown without sRGB encoding, so `GraphCanvas` draws with `GraphRenderer::set_linearize_colors(false)`. Theme colours therefore appear exactly as authored. Converting them to linear space would make every colour far darker than the interface around it.

## Pin layout options and tooltips

Two layout options apply to a whole graph. `LayoutMetrics::space_pins` makes every pin row of a node with several rows as tall as the smallest card. `hide_quiet_pins` hides pins that the presenter marks as quiet (`Presenter::pin_quiet`) and that have no wire: they get no row, position or clickable area, and the node header says `+N pins`. Set these with `GraphCanvas::set_space_pins` and `set_hide_quiet_pins`. The method `Presenter::pin_tooltip` supplies the text of the tooltip that the canvas shows when the pointer rests on a pin. `PinShape::Screen` is the shape of the frame buffer pin.

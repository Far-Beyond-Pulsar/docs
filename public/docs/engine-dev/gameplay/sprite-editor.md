---
title: "Sprite editor (pulsar.sprite_editor)"
description: "This page explains how the sprite editor authors and animates sprites, how it draws its canvas and how its panels are laid out."
order: 10
lastUpdated: "2026-12-29"
---

A **sprite** is a flat 2D image, often with several frames of animation. The sprite editor is where you draw sprites and animate them. This page explains its crates, the `.sprite` file, the animator component, how the editor draws its surfaces and how its panels are arranged.

The plugin is `pulsar.sprite_editor`, in `plugins/vendor/sprite_editor`, and is part of the engine repository itself (in-tree). It is separate from `pulsar.sprites`, which is the 2D renderer and provides `SpriteComponent` (see [2D levels](/docs/engine-dev/gameplay/2d)): this plugin authors sprites and animates them.

For example, you draw a coin in four frames and mark them with the **tag** `spin`. When you save, the editor writes `coin.sprite` and beside it one image with all four frames in a grid, the **sheet**. In a level you give an object a `SpriteComponent`, which shows the sheet, and a `SpriteAnimatorComponent`, which tells it from moment to moment which cell of the grid to show. A script calls `play("spin")` when somebody comes near.

## Crates

| Crate | Folder | Contents |
|---|---|---|
| `sprite_format` | `format/` | Has no UI. The `.sprite` model (layers, frames, cels, tags, slices, palette and pivot), compositing with 9 blend modes, raster tools, selection masks, edits, history, palette presets, `playback::frame_at`, input and output (JSON with PNG cels; export to sheet, PNG, atlas JSON and GIF; import of images, sheets and GIFs) and `document::Document`, the editor's state and undo, which can be tested without GPUI |
| `sprite_editor` | `editor/` | `SpriteEditor` (the document and view state, menus, keys and actions), `dock.rs` (the panels), the provider (the `.sprite` file type, editor id `sprite-editor`), the timeline and the panel contents in `side.rs`. The canvas, timeline, palette and preview are GPU surfaces |
| `sprite_component` | `component/` | `SpriteAnimatorComponent` (a `WorldActor`) and its script methods `play(tag)`, `stop` and `is_finished` |
| `sprite_editor_plugin` | Root | The descriptor, icon and registrations. The `editor` feature adds the provider |

A **cel** is the image of one layer in one frame.

## The file and the sheet

A `.sprite` file is JSON (`VERSION = 1`), with each cel stored as a base64-encoded PNG. Saving also writes `<name>.sheet.png`, with the frames arranged in a grid of `ceil(sqrt(n))` columns (`SheetLayout::for_sprite`), so a game needs no information beyond the `.sprite` file. Importing in the editor reads `<name>.import.png` or `.gif` next to the file.

## The animator

To animate a sprite in a level, place a `SpriteAnimatorComponent` next to a `SpriteComponent`. Each tick, the animator advances a clock, maps it to a frame with `playback::frame_at` (the same function the editor preview uses) and writes `texture`, `atlas_columns`, `atlas_rows` (once, and again on change) and `atlas_frame` of the sibling component through `pulsar_world_registry::dispatch::set_component_property`, by class name. The plugin links no other plugin and requires no contract, and an object without a `SpriteComponent` has nothing to animate. Setting `tag` or calling `play` restarts the clock.

## Custom rendering

The canvas, timeline grid, palette and animation preview are not UI elements. Each is a GPU surface drawn by one shader (`editor/src/gpu/`), modelled on the profiler timeline (`ui_flamegraph::view::gpu`): a `WgpuSurfaceHandle`, instanced quads, the UI's glyph rasterization in an atlas and the UI's text correction.

| File | Purpose |
|---|---|
| `gpu/shader.wgsl` | One instance kind per shape: box (rounded, bordered or dashed), glyph, segment, triangle, image (a sprite frame sampled with nearest filtering), checkerboard, grid (repeating lines) and "ants" (the moving outline of a selection, drawn from a mask texture) |
| `gpu/draw.rs` | `DrawList`: shapes in the surface's logical pixels, with clipping and text |
| `gpu/pictures.rs` | The sprite frames and selection mask as textures; `pack` shelf-packs them, and a picture is uploaded only when its key changes |
| `gpu/mod.rs` | `GpuView` (the surface, glyph atlas and textures, with a retry when the glyph atlas fills) and `surface_element` |
| `canvas.rs` | The sprite, onion skins, tile preview, grids, symmetry axes, slices, pivot, selection outline, lasso and brush cursor. Panning and zooming redraw only the surface |
| `timeline.rs` | The cel grid, tags, ruler, gutter (visibility, lock and name), playhead, scroll bars and pointer handling |
| `palette.rs` | The color swatches (256 colors are one draw call) |
| `sprite_format::timeline` and `::swatches` | Geometry and hit testing with no UI, unit tested, so what is drawn is exactly what is clicked |

The guideline is that anything dense (many cells, many items or large images) belongs on a surface, while forms, buttons and short lists remain ordinary UI elements. The `view::render` module in `sprite_format` is a CPU reference renderer that the editor no longer uses. The shader is validated with naga (in `gpu::tests`, and by hand in a scratch crate, since debug test links of this crate fail with linker error LNK1189). The `gpu` module of `ui_flamegraph` and this one share a design but not code, and moving the common part into one crate is future work.

## Panel layout

The editor was designed first as an HTML prototype (`plugins/vendor/sprite_editor/design/sprite_editor.html`, built from `themes/default.json` and the dock's measurements: a 30 px tab strip and 1 px resize lines with a 4 px grab area), then ported. The editor is one `ui::workspace::Workspace` on dock channel 23 (`editor/src/dock.rs`).

| Dock area | Panels (as tabs) | Default size |
|---|---|---|
| Left | Tools (wraps to its width, with color swatches underneath) | 96 px |
| Center | Canvas, with view options (grids, tile and onion) and zoom floating over it | The remaining space |
| Bottom | Timeline (the transport bar, then the cel grid surface) | 230 px |
| Right, top | Tool and Color | 300 px column, 300 px tall |
| Right, middle | Layers, Tags, Slices and Sprite | The remaining space |
| Right, bottom | Preview | 190 px |

Every panel is a `SpritePanel { editor: WeakEntity<SpriteEditor>, kind }`. It observes the editor and draws its part through `SpriteEditor::panel_body`, so the document stays in one place and the dock provides resizing, tabbing, dragging between areas and zoom. The Tool panel shows only the options that the active tool reads, layer rows have eye and lock toggles, and the foreground and background color pickers are in the Color panel.

### Saved layout

A `DockEvent::LayoutChanged` event schedules a write 600 ms after the last change. The dock's own `DockAreaState` (tree, tabs, sizes and open docks) is written to `<appdata>/configs/sprite_editor_layout.json` and rewritten in place (it is declared under `configs` in `engine_fs::disk_budget`, so no new location is added). One layout is shared by all sprite editors of a user.

When the editor opens, `read_layout` accepts the file only if it is smaller than 256 KB and every leaf is one of this editor's panels; otherwise the default arrangement is built. Restoring goes through the dock's global panel registry: `register_panels` registers each panel name once, and a `Restoring` global names the editor that the restore is building for (set around `DockArea::load`, which is synchronous).

### Getting a panel back

The View menu has a `Show <panel>` item for each of the ten panels, which opens it in its home area unless it is already open somewhere, and a `Reset layout` item, which rebuilds the default arrangement and saves it.

## What has and has not been verified

The following passed when this was written: `cargo test -p sprite_format` (73 tests), and `cargo check -p sprite_editor --tests` and `-p sprite_component --tests`.

The following was not run: a visual check of the editor UI, debug test links (because of LNK1189 on `wgpui_dylib`), `just arch`, `installed_set` (the generated block in `plugins/installed` was edited by hand to match) and the root crate (which was blocked at the time by a `helio_component` compile error in the working tree). The animator's frame writes are unit tested only as pure functions (`step`) and not in a running session.

The dock layout is checked by compiling only and has not been run. Things to check by hand are the default sizes; that a layout survives closing and reopening the editor, including a second editor opening next to the first; that `Show` after closing a panel puts it in a sensible place; and that keys still reach the editor when a panel other than the canvas has focus.

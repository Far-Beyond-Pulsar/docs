---
title: "Clade editor"
description: "The editor tab for checking how a plant's Clade looks, what it costs and which part is at fault."
order: 4
source: ".agents/CLADE_EDITOR_PLAN.md"
sourceCommit: "90f65749d"
---

**Clade** is Pulsar's system for drawing detailed plants up close. Instead of one large mesh, a plant is stored as a set of repeated parts, such as leaves and twigs, that are placed many times. Preparing a plant in this form is called **cooking** it, and the Clade editor is where you inspect the result.

A plant, either a `.plantsrc` file or a `.clade` file with or without its source, opens in its own tab. The tab answers three questions: does the Clade look like the original mesh, what does it cost to draw from a distance, and which part is to blame when something is wrong? The editor changes nothing about the plant except by building it. Its code is in `plugins/vendor/meshes/plant/editor` (the crate `clade_editor`), registered by the root of the meshes plugin behind its `editor` feature.

## The window

```text
+ beech_B | Side by side  Wipe  Difference  Original  Clade | Highlight part | Only this part      Up to date   Rebuild +
| Parts            | Viewport | Atlas                                                    | Whole tree                 |
|  search, sort    |                                                                     |  Does it match?            |
|  a card a block  |   the original mesh        the Clade at 25 m                        |  Needs attention           |
|   its leaves     |   (one camera)                                                      |  Build details (folded)    |
|   its twigs      |                                                                     |  or the selected block,    |
|                  | At 25 m this Clade draws 2.1 times as many triangles as the original |  or the selected piece     |
|                  | [10 m] [25 m] [60 m] [150 m]                                        |                            |
```

The tab has a list of parts on the left, the viewport or the atlas in the middle, and an inspector on the right.

### One selection

The editor keeps a single selection (`look::Look`), which is either the whole plant, a building block at a detail level, or a piece. Every list, the viewport and the inspector draw from it, so selecting something in one place selects it everywhere, and the lists scroll to it.

### The viewport

The viewport shows two real renders, the original mesh and the Clade, seen by one camera. Dragging turns the tree, the arrow keys turn it an eighth of a circle, the mouse wheel moves closer, the right and middle mouse buttons fly and pan as in the level editor, and F frames the plant. The Difference mode shows a picture (`Picture::Difference`) of the nearest of eight sides.

Smooth camera movements go through `HelioEditorMailbox::move_camera`, which keeps the renderer's temporal history by reprojecting it. A cut to a different view, such as an arrow key or F, uses `queue_camera` and starts the history again.

### Wipe

In Wipe mode the original is drawn to the left of a draggable divider and the Clade to its right, with one camera. The divider can move between 3% and 97% of the width. Each half renders only the strip in which it is visible. Its surface covers its side of the view, rounded up to an eighth and flush with its own edge, and the renderer draws that window of the whole picture (`HelioEditorMailbox::set_view_window` and `ViewWindow`, which apply `Camera::with_pixel_crop` to the live view).

With the divider where it starts, the two halves together cost as much as one view. Moving the divider within a strip changes nothing in either renderer. Moving it a step past the strip resizes that half, whose temporal history then starts again. While the divider is held, strips only grow, and they shrink when you let go. Because screen-space effects and the sun's shadow cascades are fitted to each strip rather than to the whole view, they can differ slightly near the divider.

### The distance strip and the atlas

The distance strip shows what the Clade draws from 10, 25, 60 and 150 metres compared with the original. Picking a distance makes the Clade draw as it would from there while the camera stays close.

The Atlas tab shows the whole tree at every distance, every building block at every detail level and every piece, all in one virtual list.

### Words and settings

Every sentence and number shown on screen comes from `words.rs`. No hash, exponent, dash or internal name reaches the screen. A number that is not known is left out, and one that is still being measured is shown as a placeholder.

Settings belong to the project, under Project Settings, Clade. The Build details section links there, and the editor does not repeat any of them.

The editor remembers the column widths, the selected tab, the comparison mode, the sort order and the tile size in `<appdata>/configs/clade_editor_view.json`. This is one file of under 200 bytes, shared by every Clade tab and rewritten in place.

## Where the code is

| File | What it does |
|---|---|
| `document.rs`, `distance.rs` | Read the plant's files, and work out what it draws from a distance. These also serve the MCP tools `clade_report` and `clade_why`. |
| `model.rs`, `drawn.rs`, `original.rs`, `pictures.rs` | Hold what the editor shows as plain data, compare the plant with its original, and make the pictures. |
| `composed.rs` | Determines what the renderer draws from the `.cladevg` file: its clusters, selected by the CPU copies of the renderer's own culling and thinning (`helio_pass_vg_cull::reference` and `helio_vg_format::composed`). |
| `look.rs`, `words.rs`, `saved.rs` | The selection and list rows, the sentences, and what is remembered. These have no user interface and are tested without a window. |
| `editor.rs`, `parts.rs`, `centre.rs`, `atlas.rs`, `inspector.rs`, `picture.rs` | The tab and its columns. |
| `preview.rs`, `viewport_input.rs` | The two renders and the camera. |

Every count, level and picture of a Clade comes from the renderer's own selection at full resolution (1440 pixels high with a 60 degree field of view), including merged branches and the whole-tree mesh. When there is no current `.cladevg` file, the levels of the individual pieces are used instead, which overstates the cost of a distant tree.

Reading, measuring, making pictures, creating a renderer, rebuilding and saving all run as background editor tasks. The lists lay out their rows again only when the data behind them changes, and they build only the rows on screen.

## How the Clade is shown differently here

To show special views without affecting anything else, the editor adds a component called `meshes_component::clade_view::CladeView` to the preview's private scene. The meshes plugin reads it every frame. No other scene and no setting is touched, and writing to it wakes that scene's renderer like any other write.

| Field | What it does |
|---|---|
| `only` | Lays out the placements of one prototype (one kind of part) and no stand-in (`owned_composed_host::lay_out`). |
| `highlight` | Names a prototype in the header of the part table (`ComposedHeader::highlight`). The debug mode `PLANT_HIGHLIGHT_MODE` then darkens the albedo (surface colour) of every other virtual-geometry pixel, while lighting stays on. |
| `coarser` | Multiplies the pixel sizes that decide levels of detail and thinning. A plant `c` metres away, drawn with `d / c`, is decided as it would be from `d` metres (using the pixels per metre of the view the numbers are for). |

The highlight needed a line of shader code (WGSL), because nothing on the CPU can darken a single part: a composed placement's rows carry a material slot and no tint, and the selection mask is drawn only from ordinary instances. The highlight uses the debug pass that already runs after shading, so it costs nothing while it is off.

## Building a plant

The build state shown in the toolbar is reported by the preparation system itself (`clade_job`), which is asked once a second while the tab is in front. **Rebuild** calls `clade_prepare::rebuild`, which cooks the plant again even if it is current. The stored files remain until the new ones replace them. When a build ends, the plant is read again and its Clade is reloaded.

The cook stores in the `.cladevg` file the number of triangles the plant draws at the distance where it hands over to its far forms, so a scan does not need to count them again. For a stored plant without this count, the triangles are counted once (which needs its `.clade` file) and written back. A plant over the triangle budget produces a `clade-budget` warning in the Problems panel, and is still drawn as cooked. This budget feature has not yet been verified by running it.

## The edit layer (`.plantedit`)

A `.plantedit` file is an optional layer of changes stored beside a plant's source. The editor no longer writes it, but the cook still reads it (`helio_clade_build::layer`). It is JSON of at most 16 MiB and holds:

- Edits to placements, identified by a key made of the prototype's content hash and its transform on a grid of 0.1 mm and 1e-4.
- Overrides for the whole plant.
- Overrides for materials. A material override is a `role` (cooked as bark or as foliage) or a `section` (the mesh section whose material draws it).

An edit whose placement no longer exists is logged and never dropped silently.

The layer is part of the cook's key. The composed plant stores that key and the `section` overrides, so a changed layer composes the plant again, and a packaged game draws the sections without needing the layer. The `alpha_cutoff` and `two_sided` overrides no longer exist, because a composed plant draws with the section's material and they never changed the picture. A file that still contains them loads, but they are not written again.

Two limitations apply. `level_bias` is read and kept, but nothing that draws uses it. A level viewport that already shows a plant keeps the version it loaded even after a rebuild, until the object that holds it is created again. The Clade editor's own view loads the new version.

## Features that are no longer in the editor

This editor replaced an earlier one made of fifteen dock panels of levels, hashes, exponents and settings. Some things that the old editor did can still be done elsewhere.

| Removed feature | Whether it is still possible |
|---|---|
| Moving, turning, scaling, adding, deleting and re-seeding placements, with undo and shared editing. | No. Existing layers still cook. |
| Per-plant level bias, twig cap, thinning size, twig width and exponents, and material overrides. | Only in the `.plantedit` file. |
| Trying Clade settings for a session and writing them to the project. | Use Project Settings, Clade. |
| Forcing a level or turning thinning off. | The project setting `clade.force_level`. |
| Debug views of pieces, levels, ranks and enlargement. | The level viewport's debug views. |
| "Why this level", what-if tuning and the live frame report. | The MCP tools `clade_why` and `clade_report`. The frame report is read by the MCP tool `clade_frame_report`, which covers the near tier only and has not yet been verified by running it. |
| The plant tree, properties, materials, statistics, cook log and species list. | The Tasks and Problems windows for the cook, and the Content drawer for plants. |

## Known limits

- The Clade's far forms (the simplified stand-in mesh and the impostor, a picture of the plant) are not shown at a distance. The camera is close, so the plant is always drawn as its placements. The numbers still count the far forms.
- `coarser` uses the height of the pane in pixels. With upscaling on, the renderer draws fewer pixels, so a level can switch slightly later than the numbers suggest.
- A half that has been opened in Wipe mode keeps its renderer while hidden (drawing nothing). Closing the tab frees it.

---
title: "Panel Canvas: movable, resizable overlay cards"
description: "The component set for cards that float over a view and can be moved and resized."
order: 4
lastUpdated: "2026-12-29"
---

The level editor draws small panels on top of the 3D viewport: toolbars, performance readouts and warnings. You can drag these **cards** around and resize them. All of this comes from one component set, `ui::panel_canvas`, which is the single way to build cards that float over something and can be moved and resized. It is part of the WGPUI component library, in `crates/ui/wgpui-component/crates/ui/src/panel_canvas/`.

This page explains its parts and behaviour. To see every part in action, run the gallery example (`crates/ui/wgpui-component/examples/panel_canvas_gallery.rs`):

`cargo run -p ui --features flamegraph --example panel_canvas_gallery`

For example, a card with the frame rate sits in the top right corner. You drag it to the left edge. While you drag, the places that would take it are outlined, and when you let go near one, the card snaps into it and the other cards make room. When you make the viewport smaller, the card stays at its edge, because the canvas remembers the slot that the card is in, and not a position in pixels.

## Concepts

A **canvas** is an area that holds cards. A **card** can sit anywhere on a free canvas, or it can be docked in a **slot**, which is a named place attached to an edge or corner. Slots can be lined up into **groups** that run along an edge. A canvas with no slots is a free area in which cards go anywhere inside its bounds.

![The viewport with the Renderer diagnostics, Performance and Nerds cards floating over it](/docs/assets/panel-canvas/01-viewport-cards.webp)

*Cards over the level viewport: the toolbars, renderer diagnostics, performance and statistics.*

## The parts

| Type | What it is |
|---|---|
| `PanelCanvasState` | An entity that the owner creates with `cx.new` and keeps. It holds the slots (which can be added and removed at run time), each card's placement and size, and any drag or resize in progress. |
| `PanelCanvas` | The area element, styled like a `div`. Its background is transparent unless you call `.background(..)`, and it clips overflow unless you call `.clip(false)`. `.child` adds fixed content that does not move, under the cards, and `.panel(RndPanel)` adds a card. |
| `RndPanel` | A card that can be resized and dragged. It is a positioned, styled `div`. Its options include `.default_slot(id)` or `.default_position(p)`, `.default_size`, `.min_size` and `.max_size`, and `.resizable(edges)`, which adds resize handles. Cards can nest: a card's content can hold another `PanelCanvas`. |
| `DragHandle` | The shared handle for moving a card, placed anywhere inside it. It is a styled `div` with a three-dot grip (`.grip(axis)` or `.no_grip()`). |
| `ResizeHandle` | A handle positioned on one `HandleEdge` (an edge or a corner) of its card. `.grip(true)` draws a mark in the corner. |
| `PanelRef` | Names one card on one canvas, as in `PanelRef::new(&state, "id")`. The card and its handles all take it. |
| `Slot` | An `id`, a `SlotAnchor` (one of 8 edges and corners), an `inset` from that anchor, a `size`, a `SlotFlow` (a row or column, for several cards), a `gap`, a `SlotFit` and an optional `group`. |
| `SlotGroup` | A strip of slots along one edge, with an `anchor`, `inset`, `flow` and `gap`. |

### How a slot sizes itself

A slot's `SlotFit` is `Expand` or `Shrink`. With `Expand`, the default, the slot grows to contain its cards, away from its anchor, and in a group it pushes the slots after it further along. With `Shrink`, the slot keeps its size, and its cards are held to it: their maximum size is limited, they are clipped, and they share the space.

### Slot groups

A group spans the canvas along its direction of flow and packs its slots towards its anchor. Slots are ordered from the anchor, so the first slot is in the anchored corner. A strip anchored on the right therefore fills from right to left, and one anchored at the bottom fills from bottom to top. A slot that grows pushes its neighbours along instead of covering them. A slot joins a group with `Slot::group(id)`, and its own anchor and inset are then unused.

### Full slots

An `Expand` slot that has already grown past its `size` along its flow is **full**. Dragging a card over it lights it in the danger colour and shows a "not allowed" cursor, and dropping the card there sends it back where it came from. The dragged card is drawn elsewhere during the drag, so it never counts towards its own slot. Size a slot for what it should hold: the viewport's toolbar slots are smaller than a toolbar, so each holds exactly one. A `Shrink` slot is never full.

### Empty slots

An empty slot is not drawn except during a drag, so an empty slot in a group takes no room. While a card is being dragged, every empty slot opens as a drop target at the room the card would take there: in each direction, the card's size, or the slot's own `size` if the card is smaller (`preview_size`). The previews show where the card will sit, and a strip makes that room just as it would after the drop. A `Shrink` slot is previewed at its own size. An empty slot is never full, however large its preview.

## Behaviour

### Dragging

Pressing a `DragHandle` starts a move. The card follows the pointer, keeping the offset at which you grabbed it, and stays inside the canvas. Every slot that could accept the card (that is, not full) is outlined faintly with a dashed line. The one under the pointer lights up fully, and a full slot under the pointer lights red. A slot that stands alone outlines its whole drop zone during a drag, with its `size` as the minimum. A slot in a group hugs its cards, so that its neighbours do not move.

Dropping a card in a slot inserts it among that slot's cards at the position of the pointer, along the slot's flow. Dropping it elsewhere leaves it where you dropped it, or sends it back if the state was built with `.allow_free(false)`. A click without movement changes nothing.

### Resizing

On a free card, the edges you drag follow the pointer, within the minimum and maximum sizes and the canvas. A card in a slot stays in its slot and only its size changes. On the slot's free sides the edge follows the pointer exactly, but on the anchored side the card grows outward in the other direction. For this reason, put resize handles on a slot's free sides.

### Tracking the pointer

The canvas paints a `canvas()` element of zero size that registers window-wide `MouseMoveEvent` and `MouseUpEvent` listeners in the capture phase. A drag or resize therefore continues when the pointer leaves the card or the canvas. A move with no button held ends it, which covers a release outside the window. While an interaction is in progress, move events stop propagating, so nothing under the pointer reacts.

### Placement

A slot, or a group's strip, hangs from its anchor through absolute insets inside a positioner that has no hitbox, and its box is laid out with flex. No card size is needed to place it. Each slot box records where it was drawn (`Geometry::slots`, per generation). A drop is tested against that box, and for a slot outside a group it is joined with the slot's nominal rectangle. Free cards are clamped into the canvas again every frame as the canvas resizes. Popups drawn later, such as menus and tooltips, are not clipped.

## State and redraws

`PanelCanvasState` is read during rendering, so GPUI draws the view containing the canvas again whenever the state sends a notification, which happens on every pointer move during an interaction. Geometry that changes each frame (the canvas bounds, card bounds, and each card's resolved placement and limits) is kept in an `Rc<RefCell<Geometry>>`. It is written from `on_frame` and during render without sending notifications, and interactions start from it. Owners set and query placements with `set_placement` and `placement`, `set_size` and `size`, and `reset`.

## Where it is used

The level editor viewport uses the canvas in `crates/editor/ui_level_editor/src/ui/viewport/overlays.rs`. Each `ViewportPanel` has one `PanelCanvasState` (`overlay_canvas`), with slots from `overlay_slots()` and groups from `overlay_groups()`:

- `toolbar-left` and `toolbar-right` hold one toolbar each.
- `left` and `right` are columns.
- There are two strips along the bottom, built from slots of one size. `bottom-left` fills rightwards and holds `bottom-performance`, `bottom-pipeline`, `bottom-render-stats` and a spare. `bottom-right` fills leftwards and holds `bottom-nerds` and two spares. Each overlay that is shown pushes the later ones in its strip along.

Toolbars use `floating_toolbar::create_drag_handle`, and overlays whose content is a cached view of its own use `floating_toolbar::corner_grip`. The warnings card can be resized from its right and bottom edges, and its header is the drag handle. The loading card, the debug view legend and the split view camera sync button stay fixed (`PanelCanvas::child`). Card placements last for the session and are not saved to disk.

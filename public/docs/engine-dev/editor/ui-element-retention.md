---
title: "Writing elements that survive retention"
description: "The hidden state and side effects in GPUI elements and canvases that make skipping them show stale content, and how to avoid them."
order: 53
lastUpdated: "2026-12-29"
---

The [retained node tree plan](/docs/engine-dev/editor/ui-retained-rendering) requires custom elements to say what they depend on, so that the framework can skip the ones whose inputs did not change. Even today, layers and cached views skip work, so the same hazards apply to any custom `Element` or `canvas` you write. A code survey found 71 `Element` implementations and 149 `canvas` calls (84 production calls outside `wgpui`). The list reflects the code when it was surveyed; some files have changed since.

To see what a hazard is, take a small colour preview. When it is drawn, it remembers where it is on the screen, so that a click can find it later. This works as long as it is drawn in every frame. Now the framework learns to skip things that did not change. The panel is scrolled by 50 pixels. The preview itself did not change, so it is not drawn again, and only its old picture is moved. It looks right, but it still remembers the old place, so a click on it misses by 50 pixels.

Nothing in the code of the preview is wrong by itself. It relied on being called in every frame. Each of the hazards below is another way of relying on this.

## The hazards

1. **Window-space bounds captured in prepaint or paint** (bounds cells, entity fields, listener captures). A move or scroll that skips the element leaves the pixels right but clicks, drags, popup anchors and IME offset. Read bounds at event time where possible.
2. **Time-driven work inside layout, prepaint or paint** (animations, GIF frames, smooth scroll, scrollbar fade, caret blink, shimmer). "Inputs unchanged" freezes it, so request a frame explicitly and mark the node dirty.
3. **State that is not an entity** (`Rc`, `Cell`, `RefCell`, another object's scroll or layout, a PTY session, a shared scene, `window.refresh()` side channels). Nothing marks the element dirty; give it a revision number or invalidate explicitly, and `notify` when a timer changes state.
4. **Work that must happen every frame or be lost:** listener registration during paint, text selection's `finish_frame` dropping participants that did not re-register, `WgpuSurface` deferred resize, deferred popups, scroll-to-item requests and moving a native OS window.
5. **Paint-time input and inherited context** (mouse position, viewport size, text style, content mask, rem, scale, group hover) must be part of the declared dependencies.
6. **Opaque closures** (`canvas`, `render_item`, `Component`) have no comparable inputs. Without a declared key they must rerun whenever their view is dirty.
7. **Measure-then-notify loops** must rerun when the consumer drops the measurement or when only the scroll position changes, and wrong invalidation can loop.

## Framework elements (`crates/ui/wgpui/src/elements`)

| Element | Hidden dependencies and side effects |
|---|---|
| `Div` | Hover, focus, active and drag state; scroll handle bounds and offset; listeners re-registered each paint; `on_children_prepainted` runs only when walked. |
| Text (`str`, `SharedString`, `StyledText`, `InteractiveText`) | Text style and wrap width; prepaint writes `TextLayout` bounds that selection reads later; `InteractiveText` swaps listeners through `window.refresh()`. |
| `Img`, `Svg`, `ImageCacheElement` | Asset load state and time (GIF frames, loading delay); the element that asked for an asset is what must be invalidated. |
| `WgpuSurface` | Prepaint defers or issues resizes while the mouse button is held; if skipped after release, the resize never happens. |
| `List`, `UniformList`, `HList`, `VirtualList` | Scroll state, deferred scroll requests, smooth scrolling, row closures that read arbitrary state. |
| `Canvas` | Two opaque one-shot closures that often register hitboxes and stash bounds. |
| `Anchored`, `Deferred`, `AnimationElement` | Viewport size; a retained parent must keep the deferred entry or popups vanish; animation time. |
| Motion (`Motion<E>`) | All work in layout: time, global gesture state keyed only by element id, and ticker registration with no `Drop`. |

## `wgpui-base` and `wgpui-component`

The component library (`crates/ui/wgpui-component`) has its own copies of several `wgpui-base` types (text input, scrollbar, scrollable mask, resize handle, inline text, text view, virtual list), and editor code uses the library copies. A change to one usually needs the same change to the other.

The hardest cases are these:

- **Text selection** (`text_selection.rs`): the selection layer removes every participant that did not re-register in the current frame, so skipping one participant's paint clears its selection. `Inline` elements also read a `TextViewState` stack pushed by an ancestor's paint, so a child cannot be rerun without its parent.
- **Text input** (`input/element.rs`): paint writes the last layout, bounds, cursor and scroll offset that handlers and the IME read, and the caret blinks on a timer.
- **Scrollbars and masks:** they read the scroll handle and captured mouse position; a mask that captured the pointer position at paint time gives wrong wheel behaviour later.
- **Virtual lists:** their `render_items` closure cannot declare its inputs, so rows must be rebuilt whenever the owning view renders.
- **Bounds-capture canvases:** many widgets (dropdowns, pickers, table columns, docks, tiles, profiler lanes, sliders) write their window-space bounds into an entity from a canvas. Either rerun prepaint on any move or scroll, or query the node's bounds at event time and delete the canvas. The test to write is to move or scroll the widget without changing its entity and then click or drag.
- **Tooltips, popovers, context menus and the clipboard button** keep open state in `Rc` cells. The clipboard "copied" state is cleared by a timer without a `notify`, so it must add one.
- **Webview:** prepaint moves a native child window, so it must run after any ancestor move or clip change.

## Editor and plugin elements

The same rules apply. The highest-risk places found were:

- The level editor viewport's pointer tracking canvas and `on_frame` hook, which register window listeners and publish the viewport bounds used for picking and by the renderer (`ui_level_editor/src/ui/viewport/build_mouse.rs`). The bounds must update when an ancestor moves.
- GPU surfaces drawn from a paint closure (flame graph timeline, sprite editor, matter editor, animation editors), whose inputs live in entities the framework cannot see.
- The terminal plugin's `TerminalElement`, which resizes and drains the PTY session during layout and consumes the prepaint cursor during paint.
- Code editor remote carets, which read another view's scroll and layout at paint time.
- The agent chat panel's height-measurement canvases, which must rerun when their map entry is removed even if their bounds did not change.
- Panels that write their own width from a canvas (agent chat, plugin manager, resizable panels): a skipped prepaint leaves the layout at the old size.

A canvas closure is new on every `render` and captures values the framework cannot compare. The safe default is to repaint it whenever its owning view renders again; give it an explicit key only when you can list every input.

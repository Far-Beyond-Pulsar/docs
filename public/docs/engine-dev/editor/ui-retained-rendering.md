---
title: "UI rendering cost and the retained node tree plan"
description: "Why a UI frame costs what it does, what is retained today and the planned design for a frame that costs only what changed."
order: 52
lastUpdated: "2026-12-29"
---

The goal for the UI framework (`crates/ui/wgpui`) is that a normal frame does essentially no CPU work, even while things update. A change in the 3D viewport alone should cost the UI thread nothing, a changed value should cost work proportional to that value, and a busy UI thread should never delay the viewport. The last of these is addressed by the [compositor thread](/docs/engine-dev/editor/ui-compositor). The rest is **planned, not built**.

For example, the frame rate in the corner changes from 143 to 144. One digit is different. A framework that keeps nothing builds all panels again, measures all texts, computes all positions and draws everything, to arrive at the same picture with one other digit. **Retained** means that the framework keeps what it made, such as the positions and the drawn shapes, and does again only what depends on the digit.

## Where the time goes

A recording taken before the latest fixes showed an average of 4.4 ms to re-present an unchanged UI and 16.1 ms for a full UI draw, of which about 94 percent was the framework rather than editor code. The largest parts were recording layers (mostly element paint), layout, draw bookkeeping, prepaint and GPU work; the editor's own `render` functions were about 1 ms.

## What is retained today, and what defeats it

Layers, element instances inside layers, GPU slabs and isolated views are retained. Taffy layout nodes were kept too, but nothing reused them, so they are made each frame again. These things still defeat retention:

1. **The frame is the unit of ownership.** Hitboxes, listeners, dispatch nodes and text travel as ranges in per-frame arrays, so every reuse must copy or relocate them.
2. **A change climbs the tree.** `cx.notify()` dirties every ancestor view unless a view opted into isolation, which is display-only.
3. **Descriptions are always rebuilt.** A dirty view reruns `render` and layout for its whole subtree.
4. **Retention is opt-in.** A `div` without a layer gets little of it.
5. **Two GPU paths** exist side by side: retained slabs and flat per-frame arrays.

See `crates/ui/wgpui/docs/retained-layers.md` for the design whose earlier phases have shipped.

## The planned design

- **A retained node tree.** Each element has a node that lives as long as the element and owns its style, layout node, primitives in its own coordinates, hitboxes, listeners and focus handles. A frame edits the tree instead of rebuilding it, so the replay-range machinery (`window/replay_records.rs`, `Scene::replay`) can be deleted. `Render` and `div()` stay as they are.
- **Changes stay local.** A notify dirties one view. Layout is re-solved only up to the nearest boundary whose size cannot depend on its children. A child whose entity and inputs are unchanged is not re-rendered. Invalidation is typed (transform, paint, text, layout, structure).
- **Bindings** for values that change often (overlay numbers, progress bars, profiler counters) update their node directly without any `render`. This adds a second way to show a value, so editor code must opt in.
- **One GPU path.** Each node's primitives live in slabs; a change writes its own range and a move writes one transform.
- **Scrolling and simple motion on the compositor.**

Custom elements must declare what they depend on in order to be reused. That work is described in [Writing elements that survive retention](/docs/engine-dev/editor/ui-element-retention).

Estimated (not measured) targets on a release build: a viewport-only frame costs the UI thread nothing, a hover or number change 0.05 to 0.3 ms instead of 14 ms, and dragging a dock splitter 2 to 4 ms instead of 16 ms or more. A change of structure or size must still be laid out.

## Progress and decisions

| Stage | State |
|---|---|
| Safety net: frame-equivalence oracle (`window/oracle.rs`), random stress, baseline | Done |
| Compositor thread | Built, on by default on Windows |
| Retained node tree, local change, one GPU path, bindings and compositor motion, deleting the old path | Not built |

The compositor thread and conversion of every custom element were approved. The other decisions (window-sized retained textures around the viewport at about 15 MB each at 1440p with a fallback for backdrop blur, bindings, and mailbox presentation instead of blocking on vsync) are to be confirmed one at a time. Each stage ships behind an environment switch, keeps the old path until the end and passes its gate first: the oracle must be clean, an unchanged view must visit no descendant, updating one card must lay out nothing outside its boundary, and a hover must upload under 1 KB.

## How breakage is caught

No plan can guarantee that nothing breaks; these make a break show up in a test.

- **Equivalence oracle:** after each step, the edited tree must match one built from scratch in primitives, clips, order, hitboxes, listeners, focus order and accessibility tree.
- **Random stress:** seeded sequences of notify, resize, scroll, hover, open and close, replayable from the seed (`WGPUI_STRESS_SEED`, `WGPUI_STRESS_STEPS`).
- **Budgets as tests:** counts (views rendered, nodes visited, bytes uploaded), not timings.
- **Screenshot comparisons** of the editor's main screens through the headless renderer.

IME, drag and drop between windows, platform differences, GPU drivers and device loss still need hands-on checks.

## Known open items

These were recorded as open and have not been rechecked against the current code:

- Ordinary (non-isolated) views still cannot update without their parent's `render`.
- The Agents section reads the OS keyring inside `NavSidebar` rendering, and `PluginManagerWindow::new_embedded` loads its catalogue inside `render`.
- The `wgpui-base` resize handle's active highlight appears never to persist, and an element removed mid-animation in the motion framework seems to stay registered with its ticker.
- Some framework examples (`gif_viewer`, `svg`, `image_loading`) look for assets in an old folder.

Several stale-content bugs found by the oracle and stress shell have been fixed, including lost clicks on composited layers, stale hover after content moved under a still pointer and dropped layer texture bakes. Framework DLL tests abort under `-C prefer-dynamic` because `std.dll` allocates without the tests' global allocator, so they are compiled out in that configuration.

See also [UI framework testing](/docs/engine-dev/editor/ui-framework-testing).

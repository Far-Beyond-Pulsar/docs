---
title: "Testing the UI framework"
description: "How to run the framework, component library and motion tests, and what they do not cover."
order: 54
lastUpdated: "2026-12-29"
---

A baseline of the UI framework's tests was taken before the retained rendering work so that later runs could be compared with it. The results below are from 2026-12-19 and record pass or fail and whether windows open; no frame timings were recorded. Some build problems have since been fixed (the stale `helio-default-passes` development dependency is gone, and the DLL tests are compiled out when `std` is linked dynamically), so treat failure lists as historical.

You need this page when you change the framework and a test fails. The first question is then whether you broke it or whether it failed before. If a test is in the lists below, look at its history before you search in your change. If it is not, the failure is probably yours.

## Framework tests

```sh
cargo test --no-fail-fast --features inspector,flamegraph,test-support --lib --tests
```

At the baseline the library tests had 414 passes and 2 failures: `virtual_list_keeps_a_wheel_burst_then_releases_at_its_edge` and `a_trackpad_flick_coasts_until_it_stops_or_is_pressed`. Without the `flamegraph` feature the library did not compile, and `dll_boundary` and `dll_ui_stress` aborted under `-C prefer-dynamic` (they pass with static `std`).

## Component library

Run the tests of `ui`, `wgpui-base`, `ui-macros`, `collab` and `collab-derive` with the engine's feature set (`inspector`, `flamegraph`, `tree-sitter-languages`, `chat-components`, `collab`). At the baseline 1,323 passed. The examples are `panel_canvas_gallery`, `collab_demo` (which also has `--selftest`) and `button_custom_hover_active`. There is no widget gallery. The sibling checkout `WGPUI-Component` is far behind the engine's submodule and should not be used as a reference.

## Motion framework

`WGPUI-Motion` pins its own wgpui revision. Test it against a local framework with a `--config` patch instead of editing its manifest:

```sh
cargo test --no-fail-fast --config 'patch."https://github.com/Far-Beyond-Pulsar/WGPUI".gpui-ce.path="<path to wgpui>"' \
  --features wgpui/flamegraph,wgpui/inspector
```

At the baseline 105 tests and 8 documentation tests passed, and all 16 examples opened; `story` is the best single smoke test.

## Framework examples

`cargo build --examples --features inspector,flamegraph` built 40 of 41 declared examples; `wgpu_surface` did not, because a Helio shader failed to compile with FXC. "Opens" is not "works": nothing was clicked. The surface examples `wgpu_surface_basic`, `wgpu_surface_quad` and `wgpu_surface_stress` are the best for external surfaces.

## Coverage gaps

No example uses `.cached(...)` views, `deferred` or `anchored`, which matter most for retention work. There is no test application for: nested cached and isolated views with render counters, the variable-height `list()`, nested scrolling with hover, a `DockArea` with drag and pop-out, stacked popovers, menus and dialogs, animation inside cached views, IME and drag and drop, a live surface under docks and popups while the UI thread is stalled, or repeatable scripted timing and screenshot comparison. One seeded "stress shell" application covering docks, lists, popups, inputs and a live surface would close most of these.

The editor itself is the real workload. Other projects that depend on the framework at their own revisions (Mockaco, Pulsar-Installer and others) are not built by these tests.

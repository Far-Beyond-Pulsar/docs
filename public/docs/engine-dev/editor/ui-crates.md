---
title: "UI Crate conventions"
description: "How the editor's user interface crates are organised and the rules every panel follows."
order: 1
source: ".agents/UI_CRATES.md"
sourceCommit: "90f65749d"
---

The editor's user interface is split into many **crates** (Rust packages), most of which provide one **panel**, such as the file manager. They live in `crates/editor/`. Following the same layout and rules in all of them means that once you understand one panel, you can find your way around any other. This page describes that layout and those rules. The step-by-step procedure for adding a panel is the `/add-editor-panel` skill in the engine repository.

The interface is built with GPUI, a Rust user interface framework. In GPUI, an **entity** is a piece of state owned by the framework, and an **action** is a named command that can be bound to a key or menu item.

## Folder layout

Every UI crate is a single `Cargo.toml` with its source in `src/`, with no nested sub-crates. `ui_file_manager` is the model for a panel:

```
src/
  lib.rs              — crate root, re-exports
  window.rs           — optional window wrapper
  [other flat .rs]    — simple crates can stay flat

  components/         — Render logic (what you see)
    mod.rs            — struct definition, constructor, Render impl
    …                 — one file per visual section

  handlers/           — Event handlers (what happens)
    mod.rs            — free functions wired to GPUI actions
    …                 — larger handlers split into files

  utils/              — State, helpers, glue
    mod.rs            — re-exports
    actions.rs        — GPUI #[derive(Action)] structs
    types.rs          — shared types, enums, event structs
    …                 — one concern per file
```

Not every crate needs all three folders. A simple panel may have only `lib.rs` and a few flat modules. Large crates (`ui_level_editor`, `ui_build` and `ui_flamegraph`) are split by feature first and nest more deeply.

The three folders each have a role:

| Folder | What it contains | Examples |
|---|---|---|
| `components/` | The entity struct and its `Render`, `EventEmitter` and `Focusable` implementations. | `FileManagerDrawer`, the grid and list views |
| `handlers/` | Free functions called by `.on_action()` or `.on_event()`. | `handle_item_click`, `handle_delete_item` |
| `utils/` | Types, actions, helpers, file input and output, and state that does not touch GPUI rendering. | `FileItem`, `CreateAsset`, `FsMetadataManager` |

## Struct layout

Make all fields of a panel's struct `pub(crate)`, so that the handler and utility modules of the same crate can use them directly without getter and setter boilerplate. Make a field fully `pub` only when other crates need it, as with `project_path`. The constructor takes `window` and `cx` parameters, so that it can create child entities and subscribe to events as it goes.

## Actions

GPUI action structs live in `utils/actions.rs`, or in a single `actions.rs` file in simpler crates. Use one `#[derive(Action)]` per struct, all in the same `#[action(namespace = …)]`.

```rust
#[derive(Action, Clone, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[action(namespace = file_manager)]
pub struct CreateAsset {
    pub file_type_id: String,
    pub display_name: String,
    pub extension: String,
    pub default_content: Value,
}
```

## Event handlers

A handler function takes the entity as its first parameter, as in `d: &mut Drawer, …`, and is called as `crate::handlers::handle_foo`. Handlers are **not** methods on the struct. Keeping them as free functions in `handlers/` leaves the `Render` implementation in `components/` as a thin layer of wiring. The one exception is `set_project_path`, which is a method because crates that use this one call it through `Entity::update`, where method syntax reads more cleanly.

## Exports

`lib.rs` re-exports the public interface of the crate explicitly:

```rust
pub mod components;
pub use components::FileManagerDrawer;
pub use utils::{FileSelected, FolderNode};
```

Internal modules, such as `handlers` or utilities used only inside the crate, are declared without `pub`, as in `mod handlers;`.

## Common patterns

### Asset pickers

For a field that shows a selected asset, use `ui_common::AssetPicker::control`. It shares the thumbnail cache of the searchable list, and it sends `RevealAsset` to the editor, which selects the asset in the Content tree or opens its folder in the file drawer. A picker that only performs an action, such as Add Level, can use a regular popover instead.

### Closing a panel

`Panel::on_removed` is called when a panel's tab is closed, not when it is moved. The panel's entity may live on after the call, because the dock's cached items can still hold it. Stop anything that must not outlive the tab, such as playback, in `on_removed` instead of relying on `Drop`.

### Confirmation prompts

Ask for confirmation with `ui::confirm` (from WGPUI-Component). Do not use a window modal, an inline "are you sure" row or a button that must be clicked again.

1. The panel keeps a `ConfirmHost` and wraps its content with `wrap`.
2. While a prompt is open, it returns `focus_handle(cx)` from its `Focusable` implementation.
3. It calls `ask(Confirmation::new(..).danger(), window, cx, |this, window, cx| ..)`.

Enter confirms, Escape cancels and focus then returns. Each panel shows one prompt at a time, and the prompt disappears with the panel. The texts come from the crate's locale files. Keep title bars outside the wrapped part, so that a window can still be moved and closed. A question about the whole window, such as whether to close or quit, remains a window modal.

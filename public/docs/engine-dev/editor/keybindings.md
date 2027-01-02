---
title: "Keybindings"
description: "How keyboard shortcuts are changed, stored per project and applied over the defaults."
order: 6
---

A keybinding connects a combination of keys to an action in the editor. Every action has a default binding (or none), and each project can override the defaults. This page describes the Keyboard Shortcuts window, the file it writes and how the overrides are applied. You open the window from `Help > Shortcuts` or with `Ctrl+K Ctrl+S`. Its code is in `crates/editor/ui_keybindings`.

## The overrides file

Overrides are stored in `<project>/.pulsar/keybindings.json`. The file is written atomically: the editor writes a neighbouring file and then renames it into place.

```json
{
  "version": 1,
  "bindings": [
    { "keystrokes": "ctrl-j", "action": "app::ToggleFileManager" },
    { "keystrokes": "ctrl-space", "action": null },
    { "keystrokes": "ctrl-e", "action": "app::Run", "context": "Editor" }
  ]
}
```

The entries are applied in order on top of the defaults, and later entries win. An entry with `action: null` unbinds the keystrokes in its **context**, which is the part of the interface where a binding is active. An entry without a `context` refers to the bindings that have none, and bindings in other contexts are untouched. Some actions take parameters, which are given in the `params` field.

The editor reads this file forgivingly. A missing file is treated as empty. Invalid JSON or a bad entry is skipped with a warning, and the original file is kept as `keybindings.json.bak`. A file with a newer `version` than the editor knows is treated as read-only and is never overwritten. Keystrokes and contexts are normalised when loaded, so `ctrl-k` and `Ctrl-k` mean the same thing.

## When the file is applied

The method `PulsarApp::restore_layout` reads the file with `read_project_keybindings` in its own task, and binds it with `ProjectKeybindings::bind` once the plugins have loaded. By then every default binding, from both the editor and the plugins, already exists. Applying the overrides always rebuilds the bindings and never appends to them, so doing it twice has the same effect as doing it once. New windows and project switches can therefore apply them again safely.

## How overrides reach the keymap

The keymap is GPUI's table of active bindings. The function `apply` in `utils/registry.rs` rebuilds it from its *base* bindings plus the overrides, in order. Bindings made by the user are tagged with `KeyBindingMetaIndex(0)` (the constant `USER_META`), which is how a rebuild tells them apart from all the others. As a result, no copy of the defaults needs to be stored, and bindings that a plugin adds later survive a rebuild. The value `0` is also what the keymap itself reads as "a user binding".

**Unbinding removes the binding instead of adding a `NoAction`.** When a key is pressed, a binding with no context outranks bindings with a context. A `NoAction` added for a global shortcut would therefore silence contextual bindings that share its keys, such as a text field's own Ctrl+A. Removed default bindings are moved to a global called `RemovedDefaults`, so that a later rebuild (after a reset or another edit) can restore them.

## How the code is organised

| File | What it contains |
|---|---|
| `utils/overrides.rs` | Pure logic: `Override`, `Entry`, `effective`, `add_binding`, `remove_binding`, `reset_action`, detection of clashing and shadowed bindings, and `compact`, which drops overrides that change nothing so that removing a binding and adding it back leaves the file as it was. |
| `utils/file.rs` | Loading and saving the file. |
| `utils/registry.rs` | The bridge to GPUI: reading the keymap and action registry, `apply`, and turning names into readable text. |
| `utils/store.rs` | The `KeybindingStore` global (current project, overrides and warnings), `read_project_keybindings` and `apply_project_keybindings`. |
| `utils/view_model.rs` | One entry per action with its current bindings, plus search and filters. |
| `screen.rs`, `components/`, `handlers/` | The window itself: toolbar, virtualized list, key recorder dialog and status bar. |

## Using the window

The window lists every registered action, grouped by namespace and shown with its documentation comment. Actions are found through the action registry, so a new action appears without any extra registration.

Click a shortcut to change it, use `+` to add another one, use the cross to remove one, and use the undo arrow to restore an action's defaults. The key recorder captures the keys you actually press: `Esc` cancels, `Enter` saves and `Backspace` removes the last key. Pressing several keys in a row creates a **chord**, a shortcut made of a sequence. You can also enter an optional context. The recorder lists what your keys clash with, and saving takes those keys away from the other action.

Search matches action titles, namespaces, descriptions and keys. A word with a modifier, such as `ctrl+k`, is a keystroke: it finds only actions with a binding that has it, and several find that sequence in that order. The filters are All, Changed, Unbound and Conflicts. Every change is saved and takes effect immediately.

Actions that need parameters, such as `CreateAsset`, are listed but cannot be bound from the window. Add them to the file by hand, using `params`.

## Limitations

The file is not watched for changes. Edits made to it outside the window take effect at the next start of the editor, or when a window changes something.

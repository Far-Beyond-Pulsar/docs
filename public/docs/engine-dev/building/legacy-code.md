---
title: "Legacy and compatibility code"
description: "Code marked legacy or deprecated, which of it can be removed, and which still reads data that exists on disk."
order: 53
---

The source code uses words such as "legacy", "deprecated" and "for compatibility" for two different things: code that is dead and can be removed, and code that reads data written by an older version of the engine. This page separates them so that nobody deletes a reader that old projects still need. Search by name, since line numbers change.

A marker found by the word "compatible" in its ordinary sense (for example OpenAI-compatible endpoints, plugin version compatibility, or the LSP `deprecated` tag) is not legacy code.

## Dead or stale code that can be removed

| Where | What | Action |
|---|---|---|
| `crates/editor/ui_common/src/generic_window.rs` | `drawer_window!`, an alias of `pulsar_drawer_window!` with no callers | Remove |
| `engine_backend/src/subsystems/render/mod.rs` | The stub `WgpuRenderer` and `Framebuffer` (re-exported as `RenderFramebuffer`), used only by the re-export | Remove both and the re-export |
| `helio_renderer/renderer.rs`, `services/gpu_renderer.rs` | `RendererCommand` and `send_renderer_command`: the renderer drains and ignores the queue, and nothing sends | Remove the enum, channel and method |
| `ui_level_editor/src/workspace/panels/properties.rs` | `editing_property` and `property_input`, passed on as unused parameters | Remove the fields and parameters |
| `crates/core/engine/src/init/graph.rs` | Commented-out `window_tx` and `window_rx` | Remove the comments |
| `crates/core/pulsar_game/src/lib.rs` | The comment "Legacy tick loop" above `pub mod tick`; that loop is the live one | Fix the comment |
| `crates/core/pulsar_content/src/pak/writer.rs` | `LEGACY_PAK_FILE` (`game.pak`), removed from the output directory when a pack is written | Keep for one more release, then remove |

## Readers of old data that must be kept

These can each go only when the old data can no longer occur. None has a removal date.

| Where | What it reads |
|---|---|
| `asset_import` (`db.rs`, `service.rs`) | Folds `.pulsar/import_options.json` into the import database. It cannot go while convert-in-place imports exist. |
| `engine/src/steps/settings.rs` | Migrates the old `allow_unsafe_process` preference from the config file |
| `pulsar_scene_model/src/hierarchy_transform.rs` | Converts world-space transforms to parent-relative ones for scene files older than version 2.2 |
| `engine_backend/src/scene/runtime_level.rs`, `pulsar_scene` (`format.rs`, `loader.rs`) | Legacy `blueprint_bindings`, legacy tagged kinds and `props["__component_instances"]` |
| `ui_level_editor` scene editing (`adopt_legacy_script_path`, legacy Blueprint bindings) | Objects that still pass a script path; migrate the callers, then remove |
| `pulsar_class` (`migrate.rs`, `records.rs`, `registry.rs`) | Legacy component records and `script_asset` path resolution |
| `pulsar_class/src/modules.rs` (`migrate_legacy_modules`) | Moves modules from `events/.build` into the module store, until no project has `events/.build` |
| `ui_core/src/app/layout/format.rs` | Layout file version 1 |
| `ui_core/src/custom_providers.rs` | Moves the old custom-provider file into the provider store |
| `helio_renderer/pipelines.rs`, `world_settings_data.rs` | `LEGACY_DEFAULT_PIPELINE` (`helio.deferred`) for levels saved without a pipeline id |
| `engine_fs` virtual filesystem mounts | `plugins/<plugin id>/` accepted as an alias of `plugins/Pulsar/` |
| `engine_fs/src/file_index/schema.rs` | A one-off SQL upgrade that renames the old `asset_ids` table |
| `pulsar_game/src/camera_selection.rs` | A `Camera` object with no `CameraComponent` still selects the camera, at lower priority |
| `pulsar_std` `emit_event` | A retired no-op Blueprint node, listed in `RETIRED_NODES` of the Blueprint compiler, with the other nodes that are gone, so that an old graph opens and says what to use instead |
| `friends_engine/src/types.rs` | Legacy string entries in the friends file |
| `pulsar_studio_client` | Falls back to the legacy lobby endpoint when there is no environment id |

## Items that need a decision

- **`legacy_material_override`.** The demo level builder (`scene_edit/default_level`) still writes this key into new mesh data, and loading folds it into the mesh component. Write the real material field instead, then retire the key.
- **`execute_plugin_tool`** in `agent_chat_tools` is a backward-compatibility wrapper around `call_plugin_tool` that is still exposed to the AI. Check that no prompt names it, then remove it.
- **"Legacy file-based messages"** in the relay sync protocol and `pulsar_studio_client`: `RequestFile` and `FileChunk` are still used by the P2P filesystem provider, so either the label is wrong or a protocol move is unfinished.

Tests and fixtures that name legacy shapes test the migrations above and should be kept.

## Not traced

These read as legacy markers but their callers have not been checked: the single-string `#[category("X")]` fallback in `engine_class_derive`, notes in `engine_class_derive/src/world_component.rs` and `pulsar_world_registry`, the `physics_plugin::legacy` module used by tests, and the legacy handling in `pulsar_package/src/cook.rs`.

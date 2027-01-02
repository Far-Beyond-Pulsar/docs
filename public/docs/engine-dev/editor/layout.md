---
title: "Layout persistence"
description: "How the editor remembers your panels, tabs and windows from one session to the next."
order: 2
lastUpdated: "2026-12-31"
---

When you arrange the editor, you expect it to look the same the next time you open the project. The layout system remembers the dock tree (the arrangement of panels docked to the sides and centre), the tabs, the zoom state, the drawers, the window's size and position, pop-out windows, and every window of the project.

![The editor with the chat docked on the left, the viewport in the middle and the hierarchy and properties on the right](/docs/assets/agent-chat-commands/01-composer.webp)

*One arrangement of docked panels and tabs, which the layout file records.*

This page explains the file the layout is saved in, when it is written, how it is restored safely, how to make a new panel restorable and what is deliberately not remembered. The code is in `crates/editor/ui_core/src/app/layout/` and `app/chrome.rs`. The parts that belong to the dock itself (the restore key and ephemeral flag on `PanelState`, `DockAreaState.zoomed`, and the pop-out registry and events) live in the `ui` crate, the submodule `crates/ui/wgpui-component`.

Restoring a layout has some traps. You close the editor with the tab `Hero.class` open. Then you delete the class in the file manager of the system, and a plugin that owned another tab is turned off. When you start the editor again, a layout that is restored literally would show an error in one place and an empty hole in the other. So the engine reads the file as a wish and not as an order: it restores what still makes sense and leaves out the rest without losing the other panels.

## The layout file

The layout is stored per user in `<project>/.pulsar/layout.json`. It is written atomically: the editor writes a neighbouring file and renames it into place. Format version 2 is a map of window **slots**, where a slot is the record for one editor window.

```json
{
  "version": 2,
  "windows": {
    "0": {
      "dock": {
        "center": { "panel_name": "StackPanel", "children": [ "...tab groups..." ], "info": { "...": "..." } },
        "left_dock": { "panel": "...", "placement": "left", "size": 280.0, "open": true },
        "zoomed": { "panel": { "panel_name": "Editor", "info": { "panel": { "file": "Content/Hero.class" } } },
                    "placement": "center", "path": [0, 1] }
      },
      "window": { "state": "Maximized", "bounds": { "origin": {"x": 120.0, "y": 80.0}, "size": {"width": 1500.0, "height": 900.0} } },
      "sidebar": { "pinned": [], "groups": [], "collapsed_groups": [], "expanded_folders": [] },
      "chrome": { "file_manager_docked": true, "file_manager_height": 512.0 },
      "popouts": [
        { "id": 0, "bounds": { "state": "Windowed", "bounds": { "...": "..." } },
          "dock": { "panel_name": "TabPanel", "children": [ "..." ], "info": { "...": "..." } },
          "zoomed": null }
      ],
      "dormant": [
        { "root": "center", "anchor": { "file": "Content/Hero.class" },
          "state": { "panel_name": "Editor", "info": { "panel": { "restore": { "kind": "acme.preview", "data": {} } } } } },
        { "root": { "popout": 0 }, "state": { "...": "..." } }
      ]
    },
    "1": { "...": "a second project window" }
  }
}
```

A second window belongs to the same project. An editor process holds one project for its whole life: choosing another project in the project switcher starts another editor on it and leaves this one open.

In this example, `...` stands for structures serialised by the dock crate. Open a real file to see the exact output. Parts that are empty or have their default value are left out: `chrome`, `sidebar`, `zoomed`, `popouts`, `dormant` and `window`.

### How the file is read and written

**Paths are relative.** File paths inside the project are stored relative to the project, with forward slashes, and are made absolute when loaded. This applies to the dock tree, `zoomed`, pop-out trees and their `zoomed` fields, and dormant tabs and their anchors (`SavedWindowLayout::relativize` and `absolutize`). The `data` that a restorer saves is opaque to the layout system and is never rewritten.

**Version 1 files are upgraded.** A file of the form `{ version: 1, dock, window, sidebar }` is read as slot `"0"`, and the next save writes version 2.

**Unknown data survives.** While one slot is being written, the others are kept as raw JSON, so a slot owned by another window or by a later version of the editor is carried over unchanged. A file whose version this build does not know is **never overwritten**; the save fails with a warning. A file that is not valid JSON, or has no usable `windows` map, is replaced after a copy is kept at `layout.json.bak`. A slot that cannot be parsed is also copied there before the next save replaces it.

**Lists are lenient.** An entry in `popouts` or `dormant` that cannot be parsed is skipped on its own, without making the whole slot unreadable.

**Loading is bounded.** Restoring opens at most 16 pop-outs and offers at most 64 dormant tabs again. At startup, at most 8 slots for other windows are reopened.

## Slots and windows

Each editor window of a project owns one slot. The slots are managed by `LayoutStore` in `store.rs`, of which there is one for the whole process. When a window is built it claims the lowest number that no live window of the project holds, so the primary window is slot `0`. Each window reads and writes only its own slot. Each write reads, changes and rewrites the file under a single in-process lock, followed by the atomic rename. If two engine **processes** open the same project, there is no lock between them, and the last write to a slot wins.

The same is true of the project settings and of levels that are saved as one file, so the editor warns about a second process. An editor process holds an operating system lock on `.pulsar/editor.lock` while it has the project open (`engine_fs::editor_lock`). When another process holds the lock, the editor shows the warning **This project is open in another editor** and blocks nothing. The system releases the lock when a process ends, so a crash leaves no false warning. A folder that cannot hold the lock gives no warning.

Closing a secondary window while others remain drops its slot. Closing the primary window, closing the last window, or closing anything while the application is quitting keeps all slots (`on_app_quit` records that the application is quitting before the windows are torn down). A slot is released when the window's entity is released, so a close that is refused loses nothing.

At startup, the primary window reopens the other recorded slots, once per process, through `PulsarRoot::open_additional`. Each reopened window restores its own slot and geometry.

No feature yet creates a second editor window for the same project, so only slot `0` occurs today. The support for more windows is written and unit tested but has never run with two windows.

A window with no level editor tab (an empty anchor group) accepts any centre. The first level panel loads the level that the saved layout shows (`layout/saved_level.rs`). Failing that it loads the project's own `startup_level`, then the editor's `default_map`, then a default level that the project already has (including `scene/default` with the extension of a registered level kind, such as a 2D level). Only when there is none of these does it make `scene/default.level` from the starter content (`ui_level_editor`, `ui/panel/startup_level.rs`). This ensures that the restore gives that panel to the matching tab. The first level panel chooses its level after the first window frame, so an earlier restore tells it which level to expect. If a saved tree lists the same file twice, the active tab is kept, or the first when neither is active.

## Saving

A change to the layout does not save immediately. `schedule_layout_save` starts a 4 second timer, and every further change restarts it. The triggers are `DockEvent::LayoutChanged` (tabs, splits, resizing, opening docks and zooming), moving or resizing the window, pop-out events and `PulsarApp::chrome_changed`.

Three flags decide whether a save may happen. They are checked in `schedule_layout_save` and `save_layout_now`.

- `layout_persist` is set when the window has a project.
- `layout_ready` is set only after the restore has finished, or when there was nothing to restore. Nothing is written before then, so the default layout can never overwrite a saved one, even if the window is closed before its restore runs.
- `layout_closing` is set after the final save in `on_window_should_close`, and again when the entity is released. This stops pop-outs that close together with the window from saving a layout that no longer includes them.

The final save runs in `on_window_should_close`, while the pop-outs are still alive.

The user interface thread does not read the file at startup. Instead, the loading screen has `LayoutStore::prime` read it (registered as a `ProjectOpenedRegistration`). The window geometry and the list of slots to reopen are answered from that copy, which the store's own writes keep up to date.

## Restoring

The restore runs once, and is delayed until the window and the plugin manager are ready (`restore_layout`). It has three stages, so that a problem in the saved file never damages the live interface.

1. **Resolve** (`resolve.rs`, with no effect on the live interface). Each root (the centre, the left, right and bottom docks, and every pop-out) is turned into a pure `Plan` made of `Split`, `Tabs` and `Tiles` parts. The tree logic in `resolve_tree` works with any `LeafResolver`, and is unit tested with fake ones. Tabs that cannot be resolved are removed, emptied groups are dropped, and a split left with one child collapses (its saved sizes are discarded when one side has disappeared).
2. **Validate** (`resolve_layout`). When the window has a panel of the anchor group (the level editor), the centre must hold it. No live panel may appear in two plans. A root that fails these checks is discarded as a whole and the panels it claimed are released, and the live interface has not been touched. Live side-dock panels that no plan mentions are put back where they were.
3. **Commit** (`commit.rs`). A single pass attaches everything. The anchor centre `TabPanel` is kept and filled in place, because several panels and handlers hold that entity. Then the side docks are set, zoom is applied and pop-out windows are opened. The drawers and sidebar ("chrome") are applied before resolution, because they are plain data and cannot fail.

A saved tab is resolved by trying these in order (`resolve_in_order`):

1. A tab marked `ephemeral` is skipped.
2. A live singleton panel with the same `panel_name` (such as the agent chat or the level editor) is claimed by its entity id. Only roots of the main window can claim singletons; pop-outs never do. A singleton showing a file reserved for another saved tab cannot be claimed.
3. A restorer registered for the tab's restore `kind` is used.
4. Otherwise a file editor is created through the plugin manager (`create_editor_for_file`).

## Named layouts of the level editor

The level editor has a dock of its own inside its tab, and `layout.json` does not record it. A person can save its right dock under a name from **View ▸ Panel Layouts** (`ui_level_editor::ui::panel::layout_presets`). A layout is the dock's own `DockState`. Applying one rebuilds the dock from the panels that are alive, so they keep their scroll and search; a panel the layout does not name joins its last group, and a popped-out panel is left in its window. The layouts are kept in `configs/level_layouts.json` in the per-user app data folder, at most 32, so every project offers them. The file is read and written in editor tasks, and a file that cannot be parsed is never written over.

## Restorable, ephemeral and dormant tabs

A tab is identified by the `PanelInfo::Panel(json)` value in its `PanelState`, which takes one of these forms:

```json
{ "file": "Content/Hero.class" }                              // file editor
{ "restore": { "kind": "acme.preview", "data": { "x": 1 } } } // restorer
```

A tab can carry both. In that case the restorer wins, and if it declines, that decision is final.

### Making a new panel restorable

A **restorer** is a function that rebuilds a panel from saved data.

1. Return `PanelState::new(self).with_restore("<crate>.<panel>", data)` from the panel's `dump()` method. The `data` is whatever the restorer needs; keep it small and stable. View state specific to the editor can travel here.
2. Register a function of the form `kind -> fn(&Value, &mut Window, &mut App) -> Option<Arc<dyn PanelView>>`. A plugin calls `registry.register_restorer(kind, ...)` inside `register_editors` (see `plugin_editor_api::panel_restore` and the "Panel restorers" section of [the plugin system](/docs/engine-dev/foundations/plugin-system); no new ABI symbol is needed). Built-in code calls `plugin_manager::panel_restorers().register(kind, ...)`.
3. Return `None` when the data no longer makes sense. The restorer has then declined, and the tab is dropped.

A panel that simply opens a file needs no restorer. It only needs `panel_file_path()`, which the file type decorator already forwards. A live singleton that the application creates itself needs nothing either, because it is claimed by `panel_name`. Keep that name stable.

No built-in panel has a restore key yet. The registry is in place and tested, and the first users are expected to be plugins, followed by built-in panels such as the diff view.

### Ephemeral panels

Some panels should never come back, such as a temporary preview or a progress view. Return `PanelState::new(self).ephemeral()` from `dump()` for these. Skipping such a tab is then a deliberate decision, recorded in the debug log, rather than a silent loss.

### Dormant tabs

Sometimes a tab is identified but cannot be built because nothing is registered for it: its restore kind is unknown, or there is no editor for its file type, typically because a plugin is disabled or missing. Such a tab is not dropped. It is kept as a **dormant** record, `DormantLeaf { root, anchor, state }`, written back under `dormant` on every save, and offered to the resolver again on the next load. If the plugin has returned, the tab then resolves normally. The list is pruned: it is limited to 64 entries, duplicates are removed, and file tabs whose file no longer exists are dropped.

In a dormant record, `root` says which tree it belongs to (`center`, `left`, `right`, `bottom` or `{ "popout": id }`), and `anchor` identifies a neighbouring tab so that the tab returns to the same group. A tab whose file is missing, whose restorer declined, whose editor failed, or that has no identity is discarded and does not become dormant.

A pop-out is a root of its own, named by its stable `id`, because positions shift when one closes. A pop-out whose tabs are *all* dormant opens no window but stays in the file as an empty pop-out, so that its tabs have somewhere to return to. It disappears once no dormant tab refers to it. Closing a pop-out discards its dormant tabs.

## Zoom

A tab group can be zoomed to fill its dock area. `DockAreaState.zoomed` identifies the zoomed group by the identity of its active panel (file, restore key or name), with its dock placement and tree path as a fallback. It never uses a run-time `NodeId`. `DockArea::dump` fills the field, and `DockArea::apply_zoomed` finds the group again and zooms it. The commit stage applies it after the trees exist, and a zoom that matches nothing is dropped. Pop-outs have their own dock and their own `zoomed` field, which is applied once their window is open. The methods `set_zoomed_in` and `set_zoomed_out` emit `LayoutChanged`, so zooming triggers a save.

## Drawers and sidebar (chrome)

`ChromeState` in `app/chrome.rs` holds the state of the drawers. The saved `chrome` record holds whether the file manager is docked, the folder it shows (relative to the project, and restored only if it still exists) and its height (clamped when loaded; values that are not finite fall back to the default). Every change to saved chrome must call `PulsarApp::chrome_changed(cx)`, because these changes emit no `DockEvent`.

## Pop-outs

`ui::dock::live_popouts` lists the open pop-out windows, each with its own `DockArea` and parent window. `ui::dock::popout_events` emits `Opened`, `Changed` and `Closed`. These events fire inside window callbacks, so `Opened` and `Changed` are handled on a later turn (`on_popout_event`). Events from pop-outs owned by another window are ignored.

A save stores each live pop-out as `{ id, bounds, dock, zoomed }`: its geometry and its whole tree. A maximised window stores the windowed size it should return to. On restore, the pop-out windows are opened last through `open_popout_with`, with their bounds checked against the connected displays (`window_geometry::fit_to_displays`). A pop-out that was on a display that is no longer connected opens windowed, at the default size, near a corner of the primary display, even if it had been maximised. Closing a restored pop-out returns its tabs to the anchor group in the centre of the main window.

## What is deliberately not saved

- **State inside an editor**, such as cursor, scroll position and selection, belongs to the editor and not the layout. A panel that wants to keep it can put it in its restore `data`.
- **The overlay drawer** (`drawer_open`) is a momentary peek, and restoring it would greet you with an open overlay. The flags for dragging to resize and for suppressing drags are not saved either.
- **Mission Control, the Git Manager, Problems and the Type Debugger** are separate operating system windows opened through the window registry, not part of the dock. Their status bar flags only mirror those windows. Restoring a flag without its window would light a button with nothing behind it (and `git_manager_open` is never cleared when its window closes). Reopening such windows at startup would be a change in behaviour that this system does not make.
- **Singletons in pop-outs** are never claimed. Singleton panels sit in the main window's dock and are placed by that root, so a pop-out rebuilds its tabs only from restore keys and files.
- **Ephemeral panels** are left out by their own declaration.

## Keeping the file out of git

`layout.json` contains personal things such as window geometry and open tabs, so it should not be committed. The ignore list that a project receives (`crates/core/pulsar_project/src/paths.rs`) therefore names `.pulsar/layout.json` and `.pulsar/layout.json.bak`.

## What has not been exercised at run time

The parts that are pure logic (the file format, migration, slots, the tree resolution, dormant tabs, window geometry and chrome) are unit tested. The parts that touch GPUI (panels built by restorers in a live window, the commit stage, applying zoom, opening pop-outs and capturing their events, multiple window slots and reopening at startup) have only been checked by compiling.

## Sleeping and awake tabs

Restoring a project with many tabs would be slow if every editor were built at once. The `LazyPanel` type in `ui::dock::lazy_panel` (in the `ui` submodule) solves this. It wraps every restorable file or restore-key tab, so the behaviour is generic and no editor needs to know about it. A tab is in one of three states:

- **Sleeping.** Only the saved `PanelState` is held and no editor exists. The tab is drawn in italics and greyer, with the `sleeping-leaf` icon (the Lucide `leaf` icon, ISC licence).
- **Waking.** The tab is being displayed. A placeholder skeleton is painted, and the real panel is built on the *next frame* through the same `build_deferred` path that restore uses, never inside the click or the render. GPUI entities may only be used on the main thread, so the work is delayed and staged rather than moved to another thread. A slow editor constructor therefore still costs one frame after the skeleton appears.
- **Awake.** The real panel is drawn in place.

The restore (`Resolver::sleeping`) restores every eligible tab asleep, so all tabs exist from the start, and only the displayed tab of the centre group wakes. Files opened from the interface appear as waking tabs.

A tab goes back to sleep after 10 minutes without being displayed (`SLEEP_AFTER`), checked once a minute (`start_tab_sleep_sweeper`). It stays awake if it is one of the last 3 used (`KEEP_AWAKE_RECENT`), has unsaved changes, cannot be rebuilt from its saved state, or owns panels that sit in another tab group.

Tabs opened with a separate editor project root (used for browsing the engine source as a developer) and pop-out tabs are still built immediately.

## When a panel cannot be built

A panic while a panel is being built costs that panel and not the editor. The level editor (with its viewport), agent chat and manual tool panels are built through `build_or_placeholder` in `ui_core::app`, which puts a message in the panel's place under the same panel name, so a saved layout restores the real panel on the next start. A lazy tab whose builder panics stays asleep and says it could not be opened. Both report the panic as a survived one.

This uses `App::catch_panic` in WGPUI, which puts back any entity, global or window that was being updated when the panic unwound. Their state may be half changed.

A panic while a panel is drawn costs that panel too. The dock draws each tab's content inside `gpui::panic_boundary`. When the panel panics in its render, layout, prepaint or paint, or in a popover it opened, the window throws the whole frame away and draws it again with every view rebuilt, so nothing half built is presented or replayed. The panel is then replaced by a message and a **Try Again** button. The boundary covers drawing only: a panic in an event listener, a task, a tooltip or a tab's title goes where it went before. A panel must leave shared state usable when it panics, because a lock that it poisons stays poisoned.

To crash a panel on purpose, start the editor with the environment variable `PULSAR_CRASH_PANEL=<panel>:<phase>:<times>`, where `<panel>` is the panel's name (such as `properties` or `hierarchy`), `<phase>` is `layout`, `prepaint` or `paint`, and `<times>` is how many draws of it panic (1 if left out). After those draws the panel works again.

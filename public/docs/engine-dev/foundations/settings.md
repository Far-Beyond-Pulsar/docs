---
title: "Settings"
description: "This page explains how settings are declared, stored, shown in the settings windows and read by code, and lists the engine's texture and plant settings."
order: 8
lastUpdated: "2026-12-31"
---

A setting is a value that a person can change to alter how the editor or a game behaves. Pulsar keeps all settings in one database and builds its settings windows from their declarations, so that adding a setting does not require writing any interface code. This page explains who may declare settings and where they are saved, how to declare and read them, how the two settings windows work, and what the larger groups of settings do.

The code is spread across a few crates:

| Part | Location |
|---|---|
| The settings database | `crates/third-party/pulsar-config` |
| Setting registrations | `crates/core/pulsar_settings` |
| Settings files (`settings`, `plugin_settings`) | `crates/core/engine_state` |
| The settings windows | `crates/editor/ui_settings` |
| Applying appearance settings to the theme | `crates/editor/ui_common/src/appearance.rs` |

## One setting, from code to window

You write a rain plugin and want the user to choose how many drops there are. You declare this once:

```rust
integer("max_drops", "Most Drops", "Rain", (1_000, 200_000), 20_000, "How many drops are drawn at once")
```

From this one line, the engine makes everything else:

- a row with a number field on the page Rain of Project Settings, with the label, the description and the limits;
- the search that finds it when somebody types "drops";
- a dot beside it when the value was changed, and a button that puts the default back;
- the line `max_drops = 50000` in the project's settings file, only if the user changed it;
- the value in the finished game.

Your code asks for the value and gets 20,000 or whatever the user chose. You never write a window, a file format or a check that the number is in range.

The rest of the page answers what comes up next: who may declare a setting and for whom (the user, the project or a plugin), when a change takes effect, and how one choice such as "Quality: High" can set many others.

## What makes a setting

A setting is registered only when it has all four of these things: a control with a default value, code that reads it and changes what the setting names, a place where it is saved, and a defined behaviour for a missing or invalid value. Placeholders for later are not allowed. Before you add a setting, add the code that reads it; when that reader goes away, the setting goes with it.

## Namespaces and who may register

Every setting lives in one `pulsar_config::ConfigManager`, reached through `engine_state::settings::global_config()`. A setting is identified by a **namespace**, an **owner** path within that namespace, and a **key**. There are three namespaces.

| Namespace | What it holds | Saved in | Edited in |
|---|---|---|---|
| `editor` | The editor's own settings, shared by every project | The editor's configuration folder (`GlobalSettings`) | Editor Settings |
| `project` | The settings of the open project | `<project>/.pulsar` (`ProjectSettings`) | Project Settings |
| `plugin` | A plugin's own groups of settings | `<project>/.pulsar/plugin/<owner>.toml`, holding only the keys the project overrides (`engine_state::plugin_settings`) | Project Settings |

The `editor` namespace is registered by the core (`pulsar_settings::editor`) and by plugins (`pulsar_settings::plugin::PluginEditorSettings`). The `project` namespace is registered by the core (`pulsar_settings::project`, which covers `graphics`, `renderer_device`, `streaming` and Helio's `rendering`) and by plugins (`ProjectSettingsRegistration` and `SettingsGroupRegistration`). The `plugin` namespace is registered by plugins (`pulsar_settings::plugin::PluginSettings`) and by groups that the host derives (`SettingsGroups`, which includes every language server's settings).

### A plugin's editor settings

A plugin's editor settings are one person's preferences for its tools, such as the terminal's font or a snapping distance, and they are the same in every project. Anything that a project decides belongs in a `project` or `plugin` setting instead, and a game never sees editor settings.

Register editor settings with `PluginEditorSettings` from the plugin's root `build` function, and read them with `pulsar_settings::plugin::editor_handle(origin, id)`. Only a plugin's root package resolves to the plugin, so a sub-crate that reads these settings must use the root's origin (see `skeletal_animation_editor::settings::registration`). They are registered behind the plugin gate under the owner `<plugin id>`, and they load their saved values as they register (`GlobalSettings::sync_plugin_settings`). This happens at startup, when a project is activated and when Editor Settings opens, because a plugin can arrive or be enabled again after the startup load.

### A plugin's project settings

A renderer setting that a plugin adds is a `helio_settings::Group`, registered with `SettingsGroupRegistration`. Helio, the renderer, owns the description of every host setting; see the `helio-architecture` skill. A plugin's other project settings use `ProjectSettingsRegistration` (as the materials' `texture_sampling` does) or `PluginSettings`.

A setting that a plugin's runtime reads, for example in physics, audio, input, screen UI or motion capture, is a `project` setting. It uses `ProjectSettingsRegistration`, with the plugin's own module holding the schema, the typed configuration structure and its `from_config` function. Each such module tests that the schema's defaults match the structure's defaults and that every key changes it. A reader that applies changes while running holds a `pulsar_settings::project::Watch` on its owner. The watch reports a change once (and also the first time it is asked), so that nothing has to read the database on every frame.

A renderer configuration built from a plain `project` owner rather than a settings group, such as the materials' `texture_sampling`, declares that owner with `rendering::RendererOwnerRegistration`. A change to it then rebuilds the render graph, just as a change to a group does.

A setting that sizes something on the graphics card can ask for more than a card holds. The feature then takes the largest size that the device's limits allow, up to the one that was set, and says so in the log. The test `plugin_settings_rebuild.rs` in `plugins/installed` gives every plugin setting that rebuilds the graph its lowest and its highest value while frames go on and the window changes size. The rebuilt graph must be the same as that of a newly opened renderer.

## Describing a setting

Besides its label, range and default, a `helio_settings::Setting` can say several other things. These are expressed as functions wrapped around the setting, for example `advanced(display_pixels(number(...)))`. All of them are generic, and none refers to a particular kind of object.

| Function | Meaning | Effect in the window |
|---|---|---|
| `live`, `live_then_rebuild`, `after_restart` (with none of these, the renderer is rebuilt) | When a change takes effect (`Applies`) | A setting that rebuilds the renderer, directly or through settings that follow it, ends its description with "Takes some seconds to apply". While the renderer rebuilds, a line under the title bar says so (`rendering::rebuilding`). |
| `advanced` | Few people need this setting | Its section is placed last on the page, listed in the tree under **Advanced**, and hidden behind a "Show Advanced Settings" button. A search still shows it. |
| `display_pixels`, `metres` | The unit | For example, "In display pixels." |
| `only_when(key, "a\|b", ..)` | The setting does something only while a sibling setting has one of the listed values | Otherwise it is shown as text (`enabled_when`), with a line naming the sibling it waits for. `level_editor_set_session_setting` answers `in_effect: false` with the same `note` (`pulsar_settings::project::no_effect_note`). |
| `following(Follows { group, key, values }, ..)` | A choice in any group (the driver) gives this setting a value for each option | Shows the value in effect and "Set by <choice>: <option>". Changing the setting turns the choice to Custom. |
| `replaces(key, unit, ..)` | An older project stores this setting under `key`, in `unit` | None |

### Choices that lead other settings

Some settings act as presets. A *driver* is a choice whose options each give values to other settings, called its *followers*. While the driver has an option that a follower lists, the follower takes that option's value and its own stored value waits. Under the option `custom`, or when the driver's plugin is disabled, the follower uses its own value. Drivers can be chained.

This has consequences for code that reads or writes settings:

- Read a group with `project_settings::resolved`, or a single value with `pulsar_settings::project::rendering::in_effect`. Never use `global_config().get` for these.
- Write with `rendering::set` (in `engine_state::settings::renderer_settings`). It turns the drivers above the setting to Custom and keeps every other follower at the value it had.
- To make a temporary change, such as a preview, use `rendering::Held`, which puts the value back.

A follower's default must equal what its driver's default gives, except under a driver whose default is `custom`, such as the quality preset. This is checked by `HostValues::faults`, tested over every plugin in `plugins/installed/tests/projects/foliage_settings.rs`.

### The quality preset

`rendering.quality_preset` (`helio_settings::QUALITY_PRESET`) is the driver over every group, with the options `low`, `medium`, `high`, `ultra` and `custom`, its default. A plugin puts a setting under it with `following(quality_preset!(Text: "low", "medium", "high", "ultra"), ..)`, so the plugin that knows what a setting costs says what each preset gives it. A new setting that trades cost for quality belongs under the preset. A limit that depends on the project's content, such as the most decals or sprites drawn at once, does not, because a low preset would drop content. A setting can follow only one driver, so a setting that already follows one (the foliage details under `foliage.overall`) reaches the preset through that driver.

The `project.platform_quality` settings (`pulsar_settings::project::platform_quality`) name the preset that a game starts with on each platform. A standalone host applies it in `load_player_graphics`, before the player's saved choices. The editor and Play-in-Editor show the project's own settings.

### Upgrading older project files

`ProjectSettings::load_all` reads the groups' files together and passes them through `helio_settings::upgrade` once per load, logging each change. A replaced key is converted; for example, render pixels become display pixels using the scale that the project's `rendering` file gives, with Automatic counting as `render_scale`. A value out of range is clamped. A stored value that would be covered by a choice that is not in the file turns that choice to Custom, so that the value keeps its effect. The next save writes the new keys and removes the replaced ones. A choice that is at its default is written out when settings under it hold values of their own, because that is how the file records which of them counts.

## Loading and saving

`pulsar_settings::project::owner_origin(owner)` names the plugin whose registration added a project owner, or returns `None` for the engine's own owners. The Project Settings window files each owner under its plugin.

The editor loads the open project's `project` files in `publish_project_path` (`ui_core::app::construction`), before the level editor and its renderer exist. Any host that opens a project must load them, because a host that does not will run on the schema defaults.

When Project Settings saves, only values that differ from their registered defaults are written to disk. Unchanged defaults are left out so that the project can pick up future changes to engine defaults.

For a local project, the file index watcher reloads each registered `plugin` group's TOML file after it is saved by another program, including when it is replaced by a rename. The project's override wins over the default, and removing a key or deleting the file restores the defaults for the removed values. An unsaved edit in the editor takes precedence for that group. If the TOML is malformed, or fails validation (such as a `trace` level that does not exist), the previous values are kept. The group's listeners are notified only when an effective value changes.

### Secret settings

A **secret setting** is an editor setting that must not be readable on disk, such as a key. `pulsar_settings::editor::is_secret` lists them. The only one today is the submit key of the [build cluster](/docs/engine-dev/foundations/nebula).

The Editor Settings window masks a secret. `GlobalSettings` never writes a secret to a settings file. It keeps the value in the `SecretStore` that the program installs with `engine_state::set_secret_store`. The editor installs the credential store of the operating system (`pulsar_secrets`) before it loads the settings. A program that installs no store neither writes nor removes a secret.

When `GlobalSettings` finds a secret in a settings file, it moves the value to the store and removes it from the file. The value stays in the file if the store cannot take it. Read a secret as you read any other setting, and never log its value.

## Reading a setting

How you read a setting depends on what kind it is:

- For a core setting, call `global_config().get(ns, owner, key)`, or use the constants in the owner's module.
- For a renderer group, call `project_settings::resolved(&GROUP)` and the feature's `from_settings`.
- For a `plugin` group, call `pulsar_settings::plugin::handle(origin, id)`, which offers the `get_*` methods and `on_change`.
- An editor that a plugin provides receives the `editor.code_editor` values in the `EditorSettingsSnapshot` of its `EditorContext`.

## Translating static text

Schemas and `helio_settings` groups hold plain English strings. A plugin with a `locales` folder can key translations by the English text and register them from its root `build` with `pulsar_plugins::translations!(p)`. The settings windows then show its labels, descriptions, pages, dropdown options and placeholders in the current language (`ui_settings::utils::model::localize`), and the Properties panel does the same for property category headings.

The category headings of the Blueprint Add menu (`blueprint_editor`'s `canvas_profile::show_categories`) and the titles of the NPC behavior cards (`behavior::shown` in `npcs/editor`) are looked up in the same way, by their English text. Node names are function names and stay as written. Keys and stored values stay in English. A schema built with the `t!()` macro needs none of this, but it keeps the language it was built in.

## The settings windows

The `ui_settings` crate has two windows, both built on one `SettingsScreen`.

![Project Settings filtered by the search word reflection](/docs/assets/project-settings/06-search.webp)

*Searching the settings.*

![The Game page of the Project Settings window with the page list on the left](/docs/assets/project-settings/02-game-page.webp)

*The Project Settings window on the Game page.*

- **Project Settings** (`ProjectSettingsWindow`) is opened from the Project menu, from the app menu's Project Settings entry, or from the "Settings..." item in the language server footer, which opens a plugin's page. The engine's project pages are at the top level (Graphics, Renderer Device, Rendering and Streaming). Below them a **Plugins** folder has one page for each enabled plugin that has settings, combining its project owners and its `plugin` groups.
- **Editor Settings** (`EditorSettingsWindow`) is opened from the app menu's Editor Settings entry, from the command palette, or with `Ctrl+,`. It has one page for each of the engine's `editor` owners, and then a **Plugins** folder with one page for each plugin that has editor settings.

### The navigation tree and pages

The tree on the left is at most four levels deep: the Plugins folder, a plugin's page, a setting group (owner) on that page, and the group's sections. A section is a schema `page` (the text after the last ` / `), and the advanced settings of a page form a section of their own. A page with only one section lists nothing under it. A group level appears on a page with several owners, for an owner with two or more sections; an owner with one section is a single row labelled `<group>: <section>`. Clicking a group opens it at its first section.

The tree is drawn with a `uniform_list` over the flattened visible rows (`utils::model::tree_rows`). The page itself is a `gpui::list` with `measure_all`, so every row (page header, section heading or setting) is measured. A long description therefore makes its row taller instead of overlapping the next one, and jumping to a section scrolls to the measured heading (on another page, this happens after that page's first layout). As you scroll, the section in view is highlighted.

A page can have tabs. A setting tagged `tab:<name>` (`pulsar_settings::project::TAB_PREFIX`) stands on the tab with that name, and settings without the tag share the first tab, **General**. Tabs appear only when a page has more than one. Choosing a section in the tree opens its tab. A search shows what it finds on every tab, without the tab bar. Language server pages use this: the server's own settings come first, and the settings that Pulsar gives every server, such as the executable path, are on **Language server**.

When something in the open scene takes the place of a setting, the row says so underneath. Whoever applies the override publishes it to `pulsar_settings::overrides` (the setting, the object's name and the value in effect), and the Project Settings window reads it.

### Searching, filtering and resetting

A search filters both the tree and the page. A page or section whose title matches keeps all of its contents; otherwise only the matching settings (by label, key or description) remain, and every folder opens.

The **Changed from default** checkbox under the search box keeps only the settings that differ from their default, across every page and including the advanced ones. This shows what an old project still stores. The list is made when the box is checked or the search changes, so a setting reset from the list stays visible until then. While a listed setting still differs, a **Reset all** button beside the checkbox puts every listed setting back to its default (with a search active, only those the search left). It asks first and names the settings (`handlers::reset_all`). Like any other change, it is written by Save and undone by closing without saving.

### Controls

The control shown depends on the setting's `FieldType`:

| Control | Behaviour |
|---|---|
| Switch | On or off |
| Dropdown | Over string or integer values |
| Slider | At most 200 steps, written when the mouse button is released. A longer range uses a number input instead. |
| Number input | Clamped and stepped; integers stay integers |
| Text input | A list is comma separated |
| Color picker | For colors |

The editor state of a text, number or color control is kept per setting (namespace, owner and key), never per row position. A changed setting shows a dot and a reset button. Settings tagged `TAG_REQUIRES_RESTART` say that a restart is needed. Save writes the window's files: the editor's files, or the project's files and its plugin overrides.

### Appearance and code editor pages

**Appearance** (`editor.appearance`) applies immediately through `ui_common::appearance`. Light mode and dark mode each keep their own theme choice from the shared theme library, and the pop-out light and dark shortcuts use the same preferences. Typography lists the font families available to GPUI on the current platform. Appearance also controls window materials, reduced motion, hover tooltips, dock tabs and the main window's chrome.

**Code Editor → Typography** uses the same font catalogue and applies its own font family, size and extra line spacing to open source and diff panes, through the shared `CodeFont` application global. The source renderer uses fixed-width columns, so monospaced fonts give the most consistent alignment of the caret and selection.

**Code Editor → Display** sets the tab width, what Tab indents with, whether long lines wrap, whether brackets and quotes are closed as you type, and whether the minimap is shown. It also sets **Ruler Column**, the column after which a thin line is drawn (0 draws none). The ruler only marks the width: it does not wrap text and is not sent to the formatter, which keeps its own setting.

**Code Editor → Saving** has **Format on Save**, **Trim Trailing Spaces** and **Insert Final New Line**, all off until you turn them on. Format on Save asks the language server to format the file when you press Save, and saves it unformatted if the server does not answer within two seconds. Saving every file at once, or saving from the question asked as a tab closes, does not format. Trimming leaves Markdown files alone, because trailing spaces break lines there.

A project's `.editorconfig` files win over these settings. The editor reads `indent_style`, `indent_size`, `tab_width`, `end_of_line`, `trim_trailing_whitespace`, `insert_final_newline` and `max_line_length`, which sets the ruler. `end_of_line = cr` is ignored. What a save changes is one step of undo.

An editor reads these settings when it is created, so an editor that is already open keeps the values it had. The ruler is the exception and moves as soon as the setting changes. In an open editor, Alt+Z turns word wrap on or off without changing the setting.

**Code Editor → Background** uses the engine's file picker to choose an image on the local machine. Blur and transparency apply to open source and diff panes when the slider is released, and resetting Background Image removes the image. Save keeps these settings for future sessions. The image is streamed with a limit on decoded memory, and its blur and transparency are prepared on a worker thread when the settings change. The editor then paints the result as an image behind the document, and decoding errors are shown beside the image button.

## Settings in a built game

The packager ships `<project>/.pulsar/project/*.toml` (`pulsar_content::ENGINE_SETTINGS_DIR`), and a game loads these files in `pulsar_game::standalone::prepare_engine`. Project Settings therefore apply to the game exactly as they do in the editor. Values in the `editor` and `plugin` namespaces are not shipped, so a setting that a game reads must be a `project` setting.

A `project` setting that only concerns the developer, such as a folder on their machine or the account they upload builds with, carries the tag `pulsar_settings::project::TAG_NOT_SHIPPED`. The packager leaves its value out of the files it ships.

When a `project` setting is of type `FieldType::PathSelector { directory: false }`, the file it names ships too (physics' `collision_layers` is an example). It is cooked in the same way as a level's assets, with a warning if there is no such file (`pulsar_package`, `saved_settings`).

Before it cooks, the packaging step saves the project (`ProjectSettings::save_changed`, in `ui_build::runner::pack`). Settings that were edited but not yet saved therefore still reach the game, and a build in which nothing changed writes nothing.

### The two renderer device settings

One schema, `pulsar_settings::renderer_device`, is deliberately registered under two owners, because it represents two separate decisions rather than one value.

| Owner | Which device it configures | Read by |
|---|---|---|
| `editor.renderer` | The editor's device on this machine, created at startup before any project is open | `engine::startup`, through `DevicePolicy::editor` |
| `project.renderer_device` | The device that a build runs on | A game, after `prepare_engine` has loaded the project, through `DevicePolicy::project` |

Both offer the graphics backend, GPU preference, hardware ray queries, static BLAS build, Video Memory Blocks (`memory_blocks`, which is how much memory the device takes from the driver at a time, small by default) and maximum frame latency. `engine_state::settings::DevicePolicy` reads one of the two and the host passes it to `render_runtimes::request_engine_device`. Nothing inside the device factory reads a namespace, so a game can never be created with the editor settings of the developer's machine, or fall back to defaults because of them.

When Hardware Ray Queries differs between the two, the editor and a build do not look alike. Without it, no ray meets a mesh, so sky light passes through walls and interiors come out brighter. The Problems panel lists the difference (`ui_core/src/app/findings/device.rs`).

A computer may not offer the graphics backend that is set, for example Direct3D 12 on Linux or a project's choice on a player's computer. `DevicePolicy::choose_backends` then answers what Automatic would give, and names the missing backend. A game writes this to its log. The editor also lists it in the Problems panel, because the setting no longer describes what is drawn.

### When no graphics card can be used

A card can also lack a feature that the renderer needs, or there may be no card at all. Then no window can open, so the editor and a game show a message of the system's own instead, and end. The message says what to do, such as installing the newest driver (`render_runtimes::no_gpu_advice`), and names the reason, such as the card, its driver and the features it lacks.

| Program | Where the reason comes from | Who shows the message |
|---|---|---|
| The editor | `gpui::Application::gpu_error`, which `engine::startup` asks before it runs the application | The dialogue helper, or the system's message box |
| A packaged game | `GpuError` in `pulsar_game::windowed_app::gpu` | A second copy of the game, through `pulsar_crash::tell` ([crash reports](/docs/engine-dev/building/crash-reports)) |

## A settings file that cannot be read

A typing error, or a merge that left its marks in a file, must not change a project without anyone noticing. A project file that cannot be read therefore has three effects:

- The editor uses the default of each setting in that file, and the Problems panel has an error with the file and the line.
- Saving Project Settings leaves the file as it is and saves the others. The save reports the file that was left out. If the file is corrected while the project is open, a later save keeps what it sets and adds only what was changed in the editor. Open the project again to use the corrected values.
- Packaging stops with the same message, because the game would otherwise ship with the defaults.

`engine_state::unreadable_settings` finds and reads these files, and `ProjectSettings` in `engine_state/src/settings.rs` keeps the list of those that were not loaded.

## Project trust

The editor asks before it loads anything from a project that it has not been told to trust on this computer. The question comes before the engine version check and the loading screen, and "Don't open" leaves the project untouched. The answer is kept in `trusted_projects.json` in the user's app data, outside every project, so a project cannot trust itself (`pulsar_project_trust::ProjectTrust`, `ui_loading_screen`). A project whose own plugins and native libraries the user already allowed is not asked about again. Trusting a project to open it does not allow its own native code, which is a separate permission.

A run that skips the startup notices cannot be asked and does not open a project that is not trusted. A script that names the project itself passes `--trust-project` (see [quiet launch](/docs/engine-dev/building/quiet-launch)).

## Known issues of graphics cards and drivers

The file `engine_state/data/known_issues.json` lists known problems of graphics cards and their drivers. Each entry says which computers it fits: the manufacturer, the driver, the name of the card, the operating system, the graphics backend and the engine version. `*` fits everything. An entry can also list `devices`, which is a family of devices: it fits a computer that matches any one of them, by the name of the card or by the processor (`arch`).

An entry does one of two things, depending on whether it has the key `use_backend`.

### An entry that shows a notice

The editor may show a notice about known issues when it starts. The setting `editor.compatibility.dismissed_issues` (a comma-separated list of issue IDs, on the Startup page) is what the notice's "Don't show this again" option writes. An issue that is listed there no longer opens the notice, while any other still does. A scripted run can skip the notice without saved settings by using `--skip-compatibility-notice` or `PULSAR_SKIP_COMPATIBILITY_NOTICE=1`; the matched issues are then logged.

### An entry that changes the graphics backend

Some problems are too dangerous for a notice, because the notice itself would already be drawn with the dangerous graphics backend. Such an entry names the backend to use instead in `use_backend`. `known_issues::advice` finds it before any backend starts, from the names of the graphics cards. It does not know the driver at that point, so such an entry must hold for every driver version and engine version.

On a computer that the entry fits, the following applies:

- **Automatic** gives the backend in `use_backend`. The engine does not look for graphics cards through the dangerous backend at all.
- If the settings ask for the dangerous backend by name, `DevicePolicy::choose_backends` asks the person first. The editor shows a dialogue that describes the danger, and a packaged game shows a message box of the system. Enter, Escape and closing the editor's dialogue all choose the safe backend.
- Where nobody can answer, the safe backend is used and the log says so. This applies to a scripted editor and to a game that was not packaged.
- The question returns at every start and cannot be dismissed for good. While the editor runs on the dangerous backend, the Problems panel shows an error.

The entry `vulkan-crashes-nvidia-spark` is of this kind. It gives Direct3D 12 to every NVIDIA Spark device on Windows (RTX Spark, N1X and any other NVIDIA graphics on Windows on ARM), with every driver version. On such a device, one scene drawn with Vulkan ended in a blue screen within about 1 to 3 minutes, with the drivers 621.47 and 621.40. There were four blue screens in one day, and other programs crashed too, so unsaved work and files are at risk. The same scene ran for 18 minutes on Direct3D 12 without a problem. The crashes were seen on one device, and it is not confirmed whether the driver, the firmware or that device's hardware causes them.

The rule covers the editor, games and the engine's headless device. It does not cover a test or an example that makes its own `wgpu::Instance`. On a Spark device, set `WGPU_BACKEND=dx12` for those that read it, and do not run the others.

## The Game page

The first page of the Project Settings window, **Game**, is different from the others. It edits five keys of the project file `Pulsar/project.json`, which the game reads, rather than the settings database.

- **Default Level** (`startup_level`). When the key is absent, the page shows the level that would load, marked "(default)". Choosing None writes `""`, meaning no level, and reset removes the key.
- **Game Instance** (`game_instance`, a class folder). Choosing None, or reset, removes the key.
- **Loading Screen** (`loading_screen`). Whether levels load behind a [loading screen](/docs/engine-dev/scene-data/level-loading#the-loading-screen). It is on when the key is absent, and turning it off writes `false`.
- **Included Levels** (`levels`, a list of paths). The levels that the game ships besides the default level. The packager cooks only these.
- **Ship Only Used Package Files** (`only_used_package_files`). Whether a packaged game leaves out the files of [packages](/docs/engine-dev/foundations/packages) that it does not use.
- **Always Include** (`always_include`, a list of paths and patterns). Files that the game ships although nothing the packager can read names them. [What a build includes](/docs/engine-dev/building/cook-reference-graph) has the rules.

Default Level, Game Instance and Included Levels use asset pickers (`ui_common::AssetPicker` in a popover, with a None button). The game instance picker offers only class folders that implement the Game Instance trait (`utils::game::game_instance_classes`, taken from the project's trait index). Edits are staged like other settings, with a changed dot, reset and the Save bar. Save reads the file again and writes only the edited keys, keeping every other key (`utils::game::GameSettings` and `pulsar_content::edit_project_file`). The meaning of these keys is explained under "The game instance and level switching" on the [gameplay page](/docs/engine-dev/gameplay/gameplay).

## Discord status

While the editor runs, it can set the status on your Discord profile. The setting `editor.discord.status` (**Discord Status**, on the Discord page of Editor Settings) says how much the status tells. The default shows no names, because anyone who can see your profile can read the status. A change applies at once.

| Choice | Value | What Discord shows |
|---|---|---|
| **Off** | `off` | Nothing. The editor closes its connection to Discord. |
| **Only "Pulsar"** | `pulsar` (default) | The word "Pulsar" and the logo. |
| **Project and Tab Names** | `names` | The project name, the open tab and its icon, and the time since the editor started. |

## Viewport settings

### Frame policy

Settings on the Viewport page (`editor.viewport`) decide how often a visible viewport draws. The policy itself is `engine_backend::services::render_runtimes::PacingPolicy`, described under "Frame policy" on the [render runtimes page](/docs/engine-dev/rendering/render-runtimes). Changes apply within a quarter of a second, with no restart.

| Key | Default | What it does |
|---|---|---|
| `max_fps` | 0 | The most frames per second that a viewport draws. 0 sets no limit: the viewport draws as fast as the GPU can, and the window shows the newest frame without waiting for the display. Set it to the display's refresh rate or less to save power. |
| `reduce_unfocused` | true | A visible viewport in a window that does not have focus draws at `unfocused_fps`. When off, it is paced like a focused window, which is useful for watching a second editor in a shared session. |
| `unfocused_fps` | 8 | Frames per second drawn by a visible viewport whose window is not focused. 0 pauses it until the window is focused again. A minimized window and a hidden tab always draw nothing. |
| `ambient_fps` | 15 | Frames per second drawn by a focused viewport when only content that moves on its own is changing (wind, water, particles). 0 means full rate. A camera move, an edit or streaming content is always drawn at full rate, which is `max_fps`. |
| `hidden_release_seconds` | 0 | How long a level tab may stay hidden before its renderer's video memory is freed. The scene stays, and showing the tab builds the renderer again, which takes seconds. While above 0, tabs that start hidden are built only when shown. 0 keeps every tab's renderer built. |
| `free_hidden_while_playing` | true | While a game plays in the editor, free the video memory of viewports the Game tab covers, before the game loads. They are built again when shown or when the game stops, which takes seconds. |

Play-in-Editor shortens this delay. While a game plays in the editor, a hidden viewport frees its renderer's video memory after one second, even when `hidden_release_seconds` is 0, and a shorter delay that you have set still applies. The game draws with a renderer of its own, so a viewport covered by the Game tab would otherwise hold a second copy of the scene on the graphics card. A viewport that stays visible beside the game keeps drawing. A released viewport is built again when it is shown, or after the game stops. When Play runs a game in a window of its own, the editor also frees the viewports of its windows that are not focused, and builds them again when you focus them. Turning `free_hidden_while_playing` off keeps all these viewports built.

A further setting, `snap_typed_values` (off by default; labelled "Snap typed positions" in the Location snap popover), rounds a position that is typed into the properties panel (on Enter or on leaving the field), or stepped by its buttons, to `location_snap`. This is the step that dragging a gizmo already snaps to.

### Field of view

`rendering.camera_fov_y_degrees` is a live project setting, from 20 to 120 with a default of 45. It is the vertical field of view of the editor's level viewport and of a game's free camera, which shows a level that has no camera of its own, so Play shows what the viewport showed. It belongs to the `RENDERER` group in `helio-settings` and is read every frame through `SceneRenderer::plain_lens`, together with the near and far planes that both use. Game cameras keep their own field of view. The forest reference A/B comparison sets it to 60.

A camera lens that drives the field of view overrides this setting (see the [lens page](/docs/engine-dev/rendering/lens)). The viewport's performance overlay shows the field of view being drawn and what set it, for example `FOV 45.0° (project)` or `FOV 27.0° (lens)`, taken from `RendererDetails::field_of_view`.

### Compositor thread

`editor.ui.compositor_thread` (on by default, needs a restart, Windows only) runs the user interface framework's compositor thread, which acquires, draws and presents every window so that the user interface thread does not wait for the display. `engine/src/compositor.rs` reads it before the GPUI application is built and lists the thread in the Tasks window. Setting `WGPUI_COMPOSITOR_THREAD=0` turns it off for a single run.

## Texture streaming settings

*Texture streaming* means keeping only as much of each texture in video memory as is needed, and loading more when required (see the [texture streaming page](/docs/engine-dev/memory/texture-streaming)). Every tuning number on this path is a setting. The code imposes no limit beyond the range that a key is validated to (and that the reader clamps to, since a value written into a project file by hand skips validation). A project that sets none of these keys behaves exactly as it did before they existed: each default is the constant the code previously used, and tests assert the numbers.

### One typed policy, one cached reader

The values of the `project.streaming` owner are gathered into one typed structure, `pulsar_settings::project::StreamingPolicy` (in `project/streaming.rs`, with `keys`, `defaults`, `ranges` and `StreamingPolicy::from_config`). `helio_textures::texture_policy::current()` holds an `Arc` of it and reads the database again only after the owner has changed; a `pulsar_settings::project::Watch` listener sets one atomic flag.

The idle check that `texture_assets::reconcile_detail` makes every frame calls `texture_policy::changed()`, which is one atomic load. When a read finds different values, it advances the detail generation, so that every store looks at its bound textures again. A setting therefore applies within a frame to textures that are already bound. `texture_policy::database_reads()` counts the reads, and a test asserts that 20,000 idle frames make none.

A switch greys out the settings that depend on it with `enabled_when:<key>=true`; the window then shows their values as text, and search still finds them. A setting that depends on a dropdown lists the values that enable it, joined by `|`, for example `enabled_when:texture_demand_prediction=mip_trend|camera_view` (`pulsar_settings::project::enabled_by_siblings`).

### `project.streaming`

These settings belong to the engine. They appear on the pages Textures, Asset Loading, Caches, Texture Demand, Texture Eviction, Texture Slots and Texture Advanced.

*Demand* is the measurement of which level of detail of each texture is actually needed on screen. *Eviction* is the removal of textures that are no longer needed.

#### Budgets

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_vram_budget_mb` | 3072 | 0 to 65536 (0 = none) | `texture_detail::rebalance` (bias), `texture_report`, eviction pressure | Live, within a frame (`apply_budget_change`; no publish needed) |
| `asset_bind_budget_ms`, `asset_bind_max_per_frame` | 2, 8 | 0 to 50, 0 to 1024 (0 = none) | `texture_assets::frame_budget` (reconcile), `engine_backend::scene::frame_asset_budget` | Live |
| `texture_upload_budget_kb`, `texture_upload_budget_ms` | 4096, 1 | 0 to 262144, 0 to 50 | Reconcile's upload backlog limit, `engine_backend::scene::frame_upload_budget` | Live |
| `load_budget_mb` | 0 (a sixteenth of the machine's memory, from 256 MB to 4 GB) | | `engine_backend::scene::load_budget`, SceneDB's `set_load_budget` | Live |
| `cpu_cache_mb`, `derived_cache_mb` | 1024, 32768 | | SceneDB's residency cache, `engine_backend::scene::helio_bridge::install_derived_cache` | On load |
| `max_texture_size`, `coarse_texture_size` | 2048, 128 | | `texture_groups::Quality::read` (caps every preset's `max_size`, and supplies the `-1` "from Streaming" values of Custom) | Live for the floor and bias; a size applies when a texture next loads |

#### Demand

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_demand_enabled` | true | switch | `submit_demand`, `feedback_delivered`, `reconcile_detail_within`, `scan_demand` | Live |
| `texture_demand_margin_levels` | 1 | 0 to 8 | `texture_assets::demand_want` | Next measurement |
| `texture_demand_prediction` | `off` | `off`, `mip_trend`, `mip_trend_and_view`, `camera_view` | `texture_assets::trend_params` (`submit_entries`, `scan_demand`), `texture_demand::submit_predicted` | Live |
| `texture_demand_predict_lead_ms` | 500 | 100 to 4000 | `Predict` to `Trend::extra` | Live |
| `texture_demand_predict_max_levels` | 2 | 0 to 4 (0 = no prediction) | `Trend::extra` clamp | Live |
| `texture_demand_predict_hysteresis_pct` | 50 | 0 to 400 (hundredths of a level) | `Trend::extra` | Live |
| `texture_demand_shrink_delay_ms` | 4000 | 0 to 3,600,000 | `demand_timing` to `Demand::expire` | Live |
| `texture_demand_scan_interval_ms` | 500 | 10 to 60,000 | `demand_timing` to `scan_demand` | Live |
| `texture_feedback_max_step_ms` | 500 | 1 to 60,000 | `FeedbackClock::tick` | Live |

When `texture_demand_enabled` is turned off, demands are cleared, textures that had been vacated are revived, and the budget's bias alone decides the level of detail.

The prediction modes try to anticipate what will be needed. With `off`, exactly the measured level is used, as in a project saved without the key. `mip_trend` extrapolates each texture's measured level. The two view modes also take the entries of an extrapolated feedback view, and until the renderer feeds that view they behave as `mip_trend` and log one line. The three `predict` settings are greyed out while the mode is `off`. The lead time is also the lifetime of a prediction, which is at most the shrink delay. The hysteresis value is the extrapolated drop that must be reached.

#### Budget adjustment, eviction and slots

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_budget_restore_percent` | 85 | 1 to 100 | `texture_detail::BudgetRule` to `next_bias` | Live |
| `texture_budget_max_bias` | 6 | 0 to 15 | `texture_detail::BudgetRule` to `bias_for_budget`; `set_detail_bias` clamps at 15 | Live |
| `texture_evict_unseen` | true | switch | `evict_unseen`, `scan_demand` | Live |
| `texture_evict_budget_percent` | 75 | 0 to 1000 | `texture_assets::under_pressure` | Live |
| `texture_evict_unseen_seconds` | 60 | 1 to 86,400 | `demand_timing` to `scan_demand` | Live |
| `texture_slots_warn_percent` | 90 | 1 to 100 | `texture_slots::level_of`, `findings_for` (Problems panel and log) | Live (the findings worker, about once a second) |
| `texture_slots_listed` | 8 | 1 to 10,000 | `texture_slots::note_exhausted` | Live for new refusals |

`texture_evict_unseen_seconds` was once derived as 15 shrink delays. It is now an independent number, so a longer shrink delay no longer lengthens it.

#### Advanced

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_overrides_max_kb` | 1024 | 1 to 1,048,576 | `texture_groups::overrides`, `read_overrides` (a read limit; nothing writes the file) | Live (a new limit reads the file again) |
| `texture_overrides_check_ms` | 1000 | 100 to 3,600,000 | `texture_groups::overrides` | Live |
| `texture_load_retries` | 3 | 1 to 100 | `reconcile_detail_within` (`fail`) | Live |
| `texture_read_ahead` | 8 | 1 to 1024 | `reconcile_detail_within` (cooked reads in flight when `asset_bind_max_per_frame` is 0) | Live |

A few values are constants rather than settings: `PRUNE_EVERY` (1024 binds between sweeps of the registry, which only spreads out cost and has no visible effect), the time the Memory Explorer waits before giving up on a refresh task (a safety measure), its row height (a layout value), and `BIAS_CEILING` of 15 (the length of a 16K mip chain, so that no setting can ask for more levels than a texture has). The settings of the GPU feedback pass belong to the materials plugin and are described below; the host's `DEMAND_RING` constant is the default of one of them.

### `project.texture_feedback`

*Texture feedback* is a GPU pass that measures which texture levels are visible. Its settings belong to the materials plugin (`plugins/vendor/materials`; see "Measuring demand" on the [texture streaming page](/docs/engine-dev/memory/texture-streaming)). They form a `helio_settings::Group`, `helio_pass_materials::TEXTURE_FEEDBACK_SETTINGS`, registered by the plugin root with `SettingsGroupRegistration`. The Project Settings window therefore lists it under the plugin, and a change to a key marked rebuild rebuilds the render graph while a change to a live key does not.

The group is read as three typed values:

- `FeedbackLayout` (`helio_mats::FeedbackLayout`) is what the graph is built with. The plugin root's `configure_renderer` puts it in the renderer configuration, and every kind's feedback node reads it with `BuildEnv::setting`.
- `FeedbackConfig` (`helio_mats::FeedbackConfig`) holds the live values. The host part passes it to the table through `TextureDemandPort::set_config`, using a `pulsar_settings::project::Watch` on the owner, so each frame costs one atomic load and the database is read only after a change.
- The host's ring depth.

Each default is the constant the pass was built with (`helio_mats::feedback::{DECIMATE, PERIOD, SHARE, DEPTH_EPSILON, DEPTH_SLOPE_SCALE}` and `engine_backend::scene::texture_demand_feedback::DEMAND_RING`). Tests assert the numbers, that every key changes exactly the reader it names, and which keys rebuild.

| Key | Default | Range | Read by | Applies |
|---|---|---|---|---|
| `enabled` | true | switch | `texture_feedback_layout` | Rebuilds the graph |
| `resolution_divisor` | 4 | 1, 2, 4, 8, 16 | `texture_feedback_layout` (the pass's viewport, `TextureFeedbackParams::decimate`, and the pipelines' `TEXTURE_DEMAND_FOOTPRINT = 1/divisor`) | Rebuilds the graph |
| `period_frames` | 1 | 1 to 64 | `FeedbackClock::advance` | Live |
| `share` | 4 | 1 to 16 | `FeedbackClock::slice` | Live |
| `sample_pattern` | `bayer` | `bayer`, `raster` | `feedback::origin` (which texel of each block a run samples) | Live |
| `depth_epsilon` | 1e-5 | 1e-7 to 1e-3 | `TextureFeedbackParams`, read by `texture_feedback_visible` | Live (a uniform) |
| `depth_slope_scale` | 0.5 | 0 to 4 | The same | Live (a uniform) |
| `readback_ring_depth` | 3 | 1 to 16 | The host part, `TextureDemandFeedback::with_ring_depth` | Live |

With `enabled` off, the kinds' nodes register no feedback pass and the table never runs one. Nothing is measured or submitted, and every texture stays at the level the budget gives it. The feedback table counts its own renders for `period_frames` (see "the clock" in `feedback.rs`). The `share` setting splits the work: several runs together draw every visible mesh instance, each drawing a different part (`FeedbackSlice`; the meshes' `GBufferFeedbackDraws` thins the culled indirect draws). `depth_epsilon` is the relative tolerance for treating two depths as the same surface, and `depth_slope_scale` is how much of the visible surface's own depth change across a pixel the check allows. Changing the ring depth creates a new ring and drops the copies still in flight in the old one.

A kind of object that has not adopted `FeedbackLayout` draws at the default divisor and logs an error once when the settings ask for another (`feedback::note_drawn`). See the open items on the [texture streaming page](/docs/engine-dev/memory/texture-streaming).

### `project.texture_quality`

This is the project settings page for texture groups and quality presets. It is registered by `helio_textures::texture_groups` with the engine's origin, so it is a top-level page rather than a plugin's page. A *texture group* is a category of textures that share quality settings.

The key `preset` can be `auto` (chosen by the device's tier), `low`, `medium`, `high`, `ultra` or `custom`. A related key, `auto_tier` (`detect` by default, or `low`, `mid`, `high`), sets the tier that Auto uses in place of the detected one (`texture_groups::Quality::read`). It is shown as text unless the preset is Auto. A tier detected after the settings were read, which happens on the first device on which a scene binds a texture, also refreshes the cached `Quality`, so that `auto` follows the device rather than a mid tier assumed at startup.

The registered groups are `color`, `normal`, `data` and any that a plugin adds with `TextureGroupRegistration`. Each group has these keys:

- Four size keys: `<group>_max_size`, `<group>_min_resident_mip_size`, `<group>_mip_bias` and `<group>_coarse_size`.
- `<group>_normal_format`, either `bc7` (default) or `bc5`: the compressed format that the group's normal maps are cooked in (`helio_textures::cooked_texture::NormalFormat`).
- `<group>_residency` (see [Tiled residency](#tiled-residency)).
- `<group>_anisotropy` (see [Texture anisotropy](#texture-anisotropy)).

The four size keys can be edited only while the preset is Custom. A setting tagged `enabled_when:preset=custom` (`pulsar_settings::project::ENABLED_WHEN_PREFIX`) is otherwise shown as text. That text is the value the project wrote for Custom, not the active preset's value, because the window cannot show a derived value; the preset's description lists each preset's numbers.

A value of `-1` in a key means "from Streaming" for the built-in groups (`streaming.max_texture_size` and `coarse_texture_size`), or "from the Medium preset" for a plugin's group. A project with no `texture_quality` file behaves as before, and nothing is written over it.

`streaming.max_texture_size` also caps `max_size` under every preset, including `auto`. The effective size is the smaller of the preset's size and the cap. A preset with no limit (`ultra`) gets the cap, and a cap of `0` disables it. This means that High's 4096 and Ultra's unlimited size become the cap, 2048 by default, unless the project raises it or sets it to 0. Under Custom, the cap is the `-1` fallback for the built-in groups, and an explicit group key wins over it.

Overrides for individual textures (rules matched by glob pattern and entries matched by path) are stored in `<project>/.pulsar/texture_groups.json` and read by `texture_groups::overrides`. The full format and the order of resolution are documented in that module.

#### Normal map format

`<group>_normal_format` applies under every preset, since it is a choice of format rather than a quality level, and it is not limited to Custom. With `bc5`, the group's normal maps are uploaded as two-channel BC5, on a device with `TEXTURE_COMPRESSION_BC` and for sizes made of whole 4 x 4 blocks; anything else stays as before. The shared texture read rebuilds the third channel. Because BC5 has no alpha channel, the mean-normal length that drives specular anti-aliasing becomes the constant 1, so bumpy normal maps seen at a distance keep a little of the shimmer that BC7's alpha channel removed. BC5 saves no memory compared with BC7, since both use 16 bytes per block.

A texture keeps the format it was loaded in. Changing the key marks its source stale and it is loaded again. A source claimed by two groups stays BC7 unless both choose `bc5`.

### Texture anisotropy

*Anisotropic filtering* sharpens textures seen at a shallow angle. One shared sampler reads every texture in the table, with the limit set by `texture_sampling.anisotropy` (default 8). A group may ask for its own limit, and a second setting says how the shared read honours it.

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_sampling.anisotropy_method` | `global` | `global`, `gradient` | `helio_mats::sampling::SceneSampling::current` (the shared read's code and the table's sampler, `SamplerSettings::descriptor`) | Rebuilds the graph |
| `texture_quality.<group>_anisotropy` | -1 (inherit) | -1, or 1 to 16 (rounded down to 1, 2, 4, 8 or 16) | `Quality::sampler_class` to `texture_groups::resolve_full` to `texture_assets::note_entry_sampler` | Live, within a frame; no texture loads again |

With `global`, the project's value applies to every texture and the shared read contains no extra code. With `gradient`, there is one 16x sampler and each texture's limit is applied in the read, at the cost of a few arithmetic operations and one texture query per sample (measured at 63 to 83 % more on a pass that does nothing but read textures; see the [texture streaming page](/docs/engine-dev/memory/texture-streaming)). A third method, `classes`, is built and tested in `helio_mats` but is not offered, because it was slower than the default on every device tried. Any filter other than trilinear behaves as `global`.

The group value is stored on the texture's SceneDB entry (`set_sampler`). It is written under every preset, but the sampler reads it only when the method is not `global`. The settings window cannot grey it out based on another owner's key, so its description says this. A texture claimed by two groups takes the larger limit unless either inherits, in which case inherit wins, because the group registry does not know the project's value. A project with neither key reads, writes and renders exactly as before.

### Parallax occlusion

*Parallax occlusion* is a technique that makes a flat surface appear to have depth by stepping through a height map.

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_sampling.parallax_steps` | `64` | `0` (off), `16`, `32`, `64`, `128` | `helio_mats::Parallax::current` | Rebuilds the graph |

The value is the cap on the number of steps one pixel may march. `RadiantTemplate::compose` writes it into the helper of a material graph that calls a parallax node. The march takes half a step per pixel of shift, so the cap matters only close up at grazing angles. A value of `0` reads every texture at its plain texture coordinates. Materials without a parallax node are unaffected (see "Parallax occlusion" in the materials plugin's README).

### Tiled residency

A group normally holds its textures **whole**, with one GPU texture each, trimmed and grown according to demand. It can instead hold them **tiled**, as tiles of 128 by 128 texels in one shared page pool (see "Tiles" on the [texture streaming page](/docs/engine-dev/memory/texture-streaming)). On a device that cannot bind an array of textures, every texture that can be tiled is tiled, whatever the key says.

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `texture_quality.<group>_residency` | `whole` | `whole`, `tiled` | `Quality::residency` to `texture_groups::resolve_full` to `texture_assets::resident_slot_at` | See below |
| `streaming.shared_memory_budget_percent` | 15 | 0 to 75 | `helio_component::device_memory` (Android only) | Textures live; the asset cache when the scene is made |
| `streaming.texture_tiled_pool_mb` | 64 | 1 to 4096 | `TileDevice::new` to `TilePool::planned_pages` | When the device's pool is made (at the first tiled texture) |
| `streaming.texture_tiled_hold_ms` | 4000 | 0 to 600,000 | `TilePool::set_hold_ms`, `TileDevice::advance` | Live |
| `streaming.texture_tiled_min_size` | 256 | 8 to 16,384 | `texture_tiles::takes_tiled_path` (compares the larger side) | When a texture is next bound |

The residency key applies under every preset, because it is a choice of method rather than a quality level. `Resolved::tiled` requires every group claiming a texture to say `tiled`, and `pulsar_settings::project::residency::any_group_tiled` decides whether the shared read is built with the tiled path. The shared read is built when the renderer is built, so **a key changed while the editor runs takes effect from the next renderer build**. A tiled texture used by a program built without that path reads as white, never as garbage, and the texture itself is held tiled when it is next bound.

The shared memory budget applies to Android only: of this percentage of `MemTotal`, textures receive three quarters and `cpu_cache_mb` one quarter, neither exceeding its own setting, and a low-memory callback halves both. The pool size is clamped to what one atlas holds: 3,600 pages (66 MB of BC7) on a device with 8,192-texel textures, and 14,400 pages (266 MB) with 16,384-texel textures. A page in the pool can be replaced only after nobody has asked for it for the hold time. The minimum size is ignored on a device without binding arrays.

A project with none of these keys has no tiled textures, no tiled code in the shared read, no pool and no page table, so it renders, loads and costs what it did before.

### `editor.memory_explorer`

These Editor Settings, on the Textures View page, control the Memory Explorer.

| Key | Default | Range | Reader | Applies |
|---|---|---|---|---|
| `textures_refresh_ms` | 1000 | 100 to 600,000 | The `ui_log_viewer` refresh loop (`texture_view::refresh_period`, read once per tick) | Live |
| `textures_report_rows` | 500 | 0 to 10,000,000 (0 = every texture) | `texture_view::report_rows` in `memory_report::render` | At each export |
| `textures_sort` | `resident` | resident, name, size, format, level, native, demanded, age | `texture_view::start_state` | When a Memory Explorer opens |
| `textures_filter_over_resident`, `textures_filter_uploading`, `textures_filter_vacated` | false | switches | `texture_view::start_state` | When a Memory Explorer opens |

## Plant and tree settings

Four groups of settings control plants and trees: `foliage`, `impostors`, `clade` and `virtual_geometry`. An *impostor* is a flat stand-in picture of a distant object, and Clade is the engine's system for drawing detailed plants.

### The six main choices

The **Foliage** page belongs to the plugin. It starts with six choices, and everything else in the four groups is marked advanced. The defaults are shown in bold.

| Setting (`foliage.`) | Choices | What it sets |
|---|---|---|
| `overall` (Overall Quality) | low, **medium**, high, ultra, custom | The five settings below |
| `near_detail` (Near Tree Detail) | low, **medium**, high, ultra, custom | `clade.level_error` 1.35 / 0.67 / 0.5 / 0.33, `clade.thin_leaves_under` 4 / 2.7 / 2 / 1.3, `clade.thin_twigs_under` 2 / 1.3 / 1 / 0.7 |
| `simplify_distance` (Where Trees Simplify) | near, **medium**, far, farthest, custom | `impostors.switch_size` 900 / 680 / 500 / 340 |
| `far_detail` (Far Tree Detail) | low, **medium**, high, ultra, custom | `foliage.far_point_size` 4 / 2.7 / 2 / 1.3, `foliage.thin_size` 8 / 0 / 0 / 0, `impostors.views_per_ray` 2 / 3 / 3 / 3 |
| `handover` (Hand-Over) | **instant**, short, smooth, long, custom | `impostors.dissolve_band` 0 / 0.1 / 0.25 / 0.5 |
| `quality` (Grass and Flowers) | low, **medium**, high, ultra | Grass range, density and detail distances |

Overall low, medium, high and ultra choose that level for Near Tree Detail, Far Tree Detail and Grass; near, medium, far and farthest for Where Trees Simplify; and instant, instant, short and smooth for Hand-Over. The names that the meshes' settings follow are defined in `helio_mesh_api::quality`, which is the contract the consumer relies on. Without the foliage plugin, the meshes' settings have their own values.

### Sizes are in display pixels

All sizes on screen are given in display pixels, so that changing the upscaler's quality moves no hand-over point. Each such setting is a `helio_core::DisplayPixels`, and that is what the graph's settings and the passes hold (`ImpostorSwitch::size`, `StoredLiveValues`, `VgCullDynamic::tau`). A pass converts the value using its frame's scale at the point of use (`size.at(ctx.render_scale())`), so a new render scale takes effect in the next frame, in the same graph. The Clade table is the exception, since it is not owned by a pass: the meshes' host part writes it for the scale at which the renderer last drew (`CladeSettings::at_scale`).

Older projects stored these sizes in render pixels under different names:

| Old key (render pixels) | New key (display pixels) | Old default | New default | Render pixels at 100 % / 75 % (default) / 67 % / 50 % |
|---|---|---|---|---|
| `impostors.switch_pixels` | `switch_size` (64 to 4096) | 512 | 680 | 680 / 510 / 456 / 340 |
| `foliage.far_point_pixels` | `far_point_size` (0 to 16) | 2 | 2.7 | 2.7 / 2.0 / 1.8 / 1.35 |
| `foliage.stored_thin_pixels` | `thin_size` (0 to 16) | 0 | 0 | off |
| `impostors.flat_below_pixels`, `small_plant_pixels` | `flat_below_size`, `small_plant_size` | 0 | 0 | off |
| `clade.pixel_error` | `level_error` | 0.5 | 0.67 | 0.67 / 0.50 / 0.45 / 0.34 |
| `clade.min_part_px` | `thin_leaves_under` | 2 | 2.7 | 2.7 / 2.0 / 1.8 / 1.35 |
| `clade.min_twig_px` | `thin_twigs_under` | 1 | 1.3 | 1.3 / 0.98 / 0.87 / 0.65 |
| `clade.max_twig_len_px` | `thin_twigs_shorter` | 32 | 43 | 43 / 32 / 29 / 21.5 |
| `virtual_geometry.tau_pixels` | `shape_error` | 1 | 1.33 | 1.33 / 1.0 / 0.89 / 0.67 |

The defaults were chosen at the default render scale of 0.75, where a project without these keys costs what it did before. At 100 % it is cheaper, because the hand-over is a quarter nearer. At 50 % it is more expensive: trees stay full 1.5 times as far, so about 2.25 times as many of them are full. These figures are computed from the sizes, not measured.

### Ranges and removed keys

`dissolve_band` now ends at 0.5 rather than 2, because every mesh within the band is drawn twice.

The keys `impostors.max_march_steps`, `refine_steps` and `small_plant_refine_steps` were removed along with the ray march that they tuned. A stored value is ignored, and its line stays in the project's file.

### When changes apply

These apply at once:

- all of `clade`;
- all of `virtual_geometry` except `keep_thin_shapes`, which needs a restart;
- `far_point_size`, `thin_size`, `clade_max_clusters` and `clade_placement_depth_cull` (the `StoredLive` values);
- the impostors' baking, memory and debug settings, and `drawn_leaf_normals`, `cast_shadows` and `traced_shadow_block`;
- Near Tree Detail.

Everything else rebuilds, including `switch_size`, `dissolve_band` and `views_per_ray` (and so Far Tree Detail), because these are constants of the G-buffer programs.

### Switches

`impostors.enabled` controls the stand-ins. `clade.enabled` controls drawing near trees leaf by leaf, for foliage layers with Virtual Geometry on. `virtual_geometry.mode` applies to other meshes and does not turn Clade off. The [Problems panel](/docs/engine-dev/foundations/problems) reports when one of these is off while something depends on it (`meshes_component::settings_findings` and `foliage_component::settings_findings`).

The meaning and cost of each setting are given in its description in the source, and are not repeated here:

| Group | File |
|---|---|
| `impostors` | `feature/impostor/src/settings.rs` |
| `foliage` | `feature/place/src/settings.rs` |
| `clade` | `component/src/clade_settings.rs` |
| `virtual_geometry` | `component/src/vg_settings.rs` |

The bake options form part of an impostor atlas's identity, so changing one bakes every atlas again. `near_pixel_error` and `plane_cards_double_sided` are not registered, because nothing implements them.

## Limits and tests

### The old settings file

`EngineSettings` (`crates/core/engine/src/settings/engine_settings.rs`), the TOML file that predates this system, still holds `editor` and `project` fields.

### Tests

The tests in `pulsar_settings` (`project::streaming` and `editor::memory_explorer`) check that a project with no keys resolves to the old constants (the numbers are asserted), that schema defaults equal the typed defaults, that every key changes its own field and no other, that every key of the owner has a test case or a named reader elsewhere, that validators and clamps share one range, that dependent settings are greyed out by their switch, and that labels, pages and descriptions exist.

The tests in `helio_component` (`texture_policy`, `texture_detail`, `texture_assets`, `texture_slots` and `texture_groups`) check that the database is read once and then once per change, never per call. They also cover the budget rule's dead band and ceiling; the demand margin, timers, frame budget and eviction pressure following their settings; the slot warning and list limits; the overrides limit and check; and `auto_tier`. On a GPU they further check a live change of the margin, the master switch (textures held coarse come back with nothing measured), 20,000 idle frames with no database read, and that a change of budget or ceiling moves the detail with nothing published.

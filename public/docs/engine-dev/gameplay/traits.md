---
title: "Traits"
description: "This page explains traits, the named contracts that define what a class can be, and the gameplay roles built on them."
order: 2
lastUpdated: "2026-12-31"
---

Gameplay code often needs to talk to objects without knowing what they are. A rule might say "tell the game mode the game has started", or "ask this thing to take damage", without caring whether it is a Blueprint or a native component. **Traits** make this possible, and they are also how the engine gives gameplay **roles** (such as game mode or player controller) to classes. This page explains what a trait is, how the engine finds who implements it, how roles work and what happens when a level plays. It is useful for anyone writing gameplay classes, plugins that add traits or the engine code behind them.

A **trait** is a named contract: a set of methods that an implementer promises to provide. Traits are data that is independent of any programming language, stored in `*.trait.json` files. A project has its own traits, and the engine and enabled plugins serve their traits read-only into every project. Implementers come from registered **sources**: Blueprints (registered by the Blueprint plugin), native components (found through reflection) and any other kind that a plugin adds. The project's **trait index** answers the question "who implements this?". The crate `pulsar_traits` is the single owner of all of this.

## Damage without knowing the target

A fire hurts whatever stands in it: the player, a wooden crate, a mechanical door. Without traits the fire's script needs to know all three, and a fourth kind of object means changing the fire.

With a trait it works the other way round. You make a trait `Burnable` with one method, `on_burn(amount)`. The player's Blueprint declares the trait and gets the event node `On Player.on_burn`, where it lowers its health. The crate declares it too and turns black. The door does not. The fire calls "Call on_burn" on everything that it touches. Those that have the trait answer, and the door is left alone. The fire never learns what it burnt.

**Roles** use the same idea for a level. The engine wants to say "the game has started" to the class that holds the rules, and it cannot know which class that is in your project. So it defines the trait `GameMode` with the method `on_game_start`, and World Settings lets you pick any class that has the trait. When the level starts, the engine makes an object of this class and calls the method.

The rest of the page answers three questions about this: who has a trait (the index), does the class really have the methods (conformance), and in what order things are called when a level plays.

A text editor completes and checks a trait file that you write by hand if the file names its schema: `"$schema": "https://github.com/Far-Beyond-Pulsar/Pulsar-Native/raw/refs/heads/main/tools/schemas/trait.schema.json"`. The trait editor writes this line itself.

## Identity comes from ids, not paths

A trait's identity is its **id**; its path is only where it currently lives.

- The id is embedded in the asset as `"id"`. The trait editor keeps it and creates one for a new trait. The index gives an id to any project trait that lacks one when it is rebuilt, rewriting the file once. If the file cannot be written, the id comes from the repository's durable asset id manifest (`.pulsar/asset_ids.json`, kind `trait`, through `ProjectFileIndex::ensure_typed_asset_id`, which also follows file moves). As a last resort it is `path:<path>`, which does not survive renaming and is logged. Ids are also mirrored into the file index (`record_typed_asset_id("trait", ...)`) so that pickers can look up traits by kind.
- A copied trait file carries the same id, and the copy that sorts second gets a fresh one. A copy of a mounted trait becomes an ordinary project trait.
- **Namespaces** separate owners. A mounted trait's id is `pulsar.<Trait>` in the engine's mount and `<plugin id>.<Trait>` in a plugin's (such as `pulsar.lights.Glows`), with one segment after the owner, and it has a `meta.contractVersion` of at least 1. A mounted trait outside its namespace or without a version is refused and reported (`TraitIndex::problems`). A **project** trait whose id is in a reserved namespace (the engine's or an installed plugin's) is refused too. An old project's copy of a built-in trait (such as `types/traits/game_mode.trait.json`) is reported and left as it is, while the mounted original serves instead.
- Implementers store ids (a Blueprint stores them in `blueprint_metadata.implemented_trait_ids`) and may also keep paths (the older format, used as a fallback and a hint). Ids are resolved first and then paths. A path next to ids that all resolve is only a stale hint left by a rename and is ignored. An implementer with paths but no ids is **path only** (`ImplementerEntry::path_only`): it still works, and its editor adds ids the next time it saves. Nothing rewrites an implementer behind your back.
- Renaming or moving a trait therefore keeps its implementers. References that name nothing are kept as `unresolved`, shown as "Missing trait" and never silently dropped. Disabling a plugin removes its mount, so implementers of its traits show "Missing trait" in the same way.
- Supertrait references (`supertraits`, by id or path) resolve the same way.

## Implementer sources

A `pulsar_traits::TraitImplementerSource` is a contribution gated by its plugin, in the category `traits.implementer_sources`, that tells the index how to find one kind of implementer. It provides:

- a `kind`, its id prefixed by its owner (such as `pulsar.blueprints.blueprint`), which `TraitImplementer::kind` reports;
- `claims` and `scan`, which say which project files it reads and return one file's implementer (`Scanned { id, declared, binding }`);
- `list`, implementers that are not files and are listed whenever the index loads.

Each implementer carries a **binding** that says how the runtime reaches it. `Binding::ScriptClass { dir }` is a compiled class, where a trait method is its handler for the event `<Class>.<method>`. `Binding::Component { class }` is a native component, where a trait method is the component method it is bound to.

**Blueprints.** The Blueprint plugin's root registers its source (`features/traits/source.rs`). A class's `graph_save.json` binds to its class folder, so the runtime meets Blueprints only through the index and compiled classes, never through a Blueprint file. A loose `*.blueprint.json` is indexed with no binding. The Blueprint plugin is an editor tool, so a game links none of this.

**Native components.** `pulsar_traits` registers a source over every enabled `NativeTraitImpl`, which a plugin's root submits:

```rust
pulsar_traits::implements!(HealthComponent: "pulsar.health.Respawnable");
pulsar_traits::implements!(HealthComponent: "pulsar.health.Damageable" {
    take_damage => apply_damage,
});
```

Each trait method binds to one of the component's registered methods (`pulsar_reflection::ComponentMethodRegistration`, the methods that scripts and the editor call by name), using the same name unless mapped otherwise. This way `health.respawn()` and the dispatcher calling `Respawnable.respawn` run the same function. The binding is checked by the conformance rules, using `ProvidedMethod`s built from `MethodMetadata` (`sources::native_conformance`), and a mismatch is an index problem. SceneDB knows nothing about traits.

A plugin's own asset kind (such as a behavior tree or state machine) can register a source and gets indexing, conformance and dispatch with no other change.

## The trait index

`TraitIndex` is derived data. `rebuild` scans the project, which opening a project does, since providers give no reliable guarantee of freshness. `update_path(root, path)` re-reads **one** implementer or trait file and is used by save hooks. `load` reads the stored index. `live(root)` is what the engine and plugins bring by themselves, for a game whose content ships no index.

Only what the project's own files say is **stored** in `.pulsar/trait_index.json` (schema 3): its traits, its file implementers and the problems with them. Everything that the engine and plugins bring (mounted traits and implementers, and listed native implementers) is read again whenever the index loads, so it always matches the enabled set. The persisted output is sorted and deterministic.

A **packaged game** gets an index that also lists the implementers among the plugins' files (`TraitIndex::to_ship`, written by `pulsar_package`). The editor finds those by reading the files, but what reads them, such as the Blueprint plugin, is an editor tool that a game does not contain. Without them, a player character that comes from a plugin would not count as one in the packaged game. Native components are left out, because a game links them and lists them itself.

Lookups use maps (`TraitDb`): `implementers_of(id | path | name)`, `traits_for(implementer)`, `resolve_trait` and `entry_for_binding`. **Supertraits are modelled**, so an implementer that declares `MyMode: GameMode` is also an implementer of `GameMode` (`Implementation::via` names the declared trait). Cycles are detected and do not cause a hang. The type system's `type-index/index.json` is cross-referenced (`TraitRecord::type_index_id`).

## Engine traits and roles

### Engine traits

Engine-owned traits are defined as files in `crates/core/pulsar_traits/content/traits/`, embedded in the engine and provided at `plugins/Pulsar/traits/` in every project (by the engine's `FileProvider`, the same mechanism a plugin uses), with fixed ids such as `pulsar.GameMode`. A project cannot change them: a write fails with `engine_fs::ReadOnlyMount`, and the trait editor opens them read-only. To change a contract, edit the file and bump its `meta.contractVersion`.

| Role | Trait | Methods |
|---|---|---|
| Game Mode | `GameMode` | `on_game_start()`, `on_player_joined(player_id: u32)`, `on_game_end()` |
| Game State | `GameState` | `on_init()`, `on_player_added(player_id: u32)`, `on_player_removed(player_id: u32)` |
| Player Controller | `PlayerController` | `on_possess(pawn_id: u64)`, `on_unpossess()`, `on_input(delta_seconds: f32)` |
| Player Character | `PlayerCharacter` | `on_spawned()`, `on_possessed(controller_id: u64)`, `on_unpossessed()` |

The ids are plain integers until the spawn path can hand Blueprints typed actor references; changing a parameter type then would be a contract version bump.

The engine also serves a **Game Instance** trait (`pulsar.GameInstance`, with `on_init()`, `on_loading_progress(level: String, progress: f32)`, `on_level_loaded(level: String)` and `on_shutdown()`, all with default bodies). It is **not a role**: the project picks it in Project Settings (`Pulsar/project.json`, `game_instance`), World Settings does not list it, and switching levels does not end it. See [the game instance and level switching](/docs/engine-dev/gameplay/gameplay).

### What a role is

A **role** is a `pulsar_traits::RoleRegistration`, a plugin-gated contribution in the category `gameplay.roles`. It has an `id` (such as `pulsar.game_mode`), a `label`, a `trait_id`, a `setting_key` (the key in the level's `world_settings`), an `order` and a `start` mode. `Now` means spawned and started in the session's first script phase, and `EndOfFrame` means queued like a script's spawn.

The engine's four roles are registered by the gameplay plugin (`plugins/vendor/gameplay`), while their ids and traits remain in `pulsar_traits::builtin`. Their setting keys are `game_mode_blueprint`, `game_state_blueprint`, `player_controller_blueprint` and `player_character_blueprint`, the keys levels have always used. A plugin registers its own roles from its root, and the roles of a disabled plugin are absent. Adding a role takes one registration and a trait.

This design differs from engines where a game mode class lists the classes it uses and a plugin must subclass it to add a slot. Here the slots are data: a plugin adds a role by registering it, and the slot names a trait instead of a base class, so any kind of implementer can fill it.

### Choosing roles in a level

World Settings builds one picker for each registered role, listing the implementers of its trait that run as a script class (effective implementers, so sub-traits count). The selections are stored in `WorldSettingsData::values` under each role's key, together with every plugin's fields (`plugin_editor_api::world_settings::WorldSettingField`, such as the input plugin's player input mapping and the physics plugin's toggle and gravity), which are rendered by kind. Keys that nobody registers are preserved untouched.

`WorldRoles::for_level(level_json, project_root)` resolves a level's selections against the stored index. It reads only, and returns `Unchecked` when there is no index, as in shipped content. The outcomes are `Valid`, `NotInIndex`, `MissingTrait` and `Unchecked`. It also carries the level's `world_settings` (`WorldRoles::setting(key)`), from which a plugin reads its own values (such as the input plugin's `PLAYER_INPUT_MAPPING_KEY`, through `game_hooks::PossessionContext::roles`). `TickLoop::load_world_roles` is called when a level loads, both in a standalone game (`standalone::load_level`) and in Play-in-Editor (`embed.rs`, from `target/pie/play.level`).

## Trait methods are event nodes

A component's own lifecycle (`construct`, `begin_play`, `tick` and `end_play`) is not a trait and not an event node. It is a capability table in `pulsar_component_lifecycle`, deliberately outside the reflection registry and the trait database so that scripts cannot call it (see [component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) and [adding a component](/docs/engine-dev/how-to/add-component), the `/add-component` skill). The role lifecycle on the event hub, described below, is something different.

When a Blueprint declares a trait, each required method, including those from supertraits, appears in the node Add menu under `Events/Trait/<Trait>` as an `On <Class>.<method>` entry point. This is an ordinary engine event node, `event::on::<Class>.<method>`, whose outputs are the method's parameters. The entries are derived from the trait ids and the project's traits (`features/traits/events.rs`) and are never stored, so removing the trait removes them, and a renamed trait still resolves. At compile time (and in preflight), the events are declared on the class so that the engine can call them. Placing the node is what *provides* the method for conformance purposes.

A trait method's **return type** has no counterpart in the event system. It is shown in the node description, a handler cannot return a value, and conformance does not judge return types of event-node implementations. **Removing a trait does not delete placed nodes.** They become *orphaned*: the editor reports how many, and the Blueprint does not compile until they are deleted or the trait is added back, which revives them because the node type is unchanged.

## Conformance

`pulsar_traits::conformance::check(db, declared_ids, provided, severity)` is the single rule, and each source builds the `ProvidedMethod`s from its own format. For Blueprints, `check_blueprint(db, blueprint_json)` (in the Blueprint plugin's `features/traits/source.rs`) checks every declared trait. A method is provided by a custom event (`local_events`), a macro (`subgraphs`) or a placed trait event node, matched by snake-cased name. Missing methods without a default body, wrong parameter counts and incompatible types are errors.

The check is deliberately conservative: parameter names are not compared, all numeric types form one class, and anything that cannot be compared (generics, tuples or unrecorded macro pin types) counts as a match. A **legacy** path-only Blueprint gets the same findings as *warnings* until it is saved with ids, so an old project does not stop building. The Blueprint compiler (`features/compilation/compiler.rs` in the Blueprint plugin) and preflight (`validate_project_classes`) enforce the rule.

## Plugins

Plugins receive trait data through the reflection registry. There is no new plugin vtable and no new `EditorServices` field, so `PLUGIN_ABI_REVISION` is unchanged. A plugin's copy of `pulsar_reflection` attaches to the editor's runtime (see the [plugin system page](/docs/engine-dev/foundations/plugin-system)) and reads what the host published. The reflection `Runtime` table gained a `traits` entry, so its `ABI_VERSION` is 3, and a plugin built against older reflection is refused when it attaches, as with any change to the runtime.

```rust
let traits = plugin_editor_api::ProjectTraits::for_project(&project_root);
traits.traits();                       // Vec<TraitDescriptor>
traits.implementers("pulsar.GameMode"); // id, path or unique name
traits.traits_of("classes/Hero/graph_save.json");
traits.to_json();                      // for a non-Rust plugin
```

The host publishes after every index rebuild, update or load (`TraitIndex::publish`). Snapshots are per project (`pulsar_traits::scope_key`), and `TraitImplementer::kind` is the implementer's source kind (such as `pulsar.blueprints.blueprint`, `pulsar.native.component` or a plugin's own).

### What a plugin brings

A plugin brings traits by providing them: `.trait.json` files in its plugin folder (through its `engine_fs::FileProvider`, from any source, embedded or generated) appear at `plugins/<plugin id>/` in every project that enables it, namespaced `<plugin id>.<Trait>` and versioned with `meta.contractVersion`. It implements traits with a `TraitImplementerSource` (for its own asset kind) or with `implements!(p, Class: "id")` (for its components, from its root's build). It declares the traits it serves as `trait` contracts in its descriptor (`provides = [{ id = "<plugin id>.<Trait>", kind = "trait" }]`). Depending on another plugin's trait, whether through a role over it or a native implementer of it, is a `requires` entry for that plugin's trait contract.

In the plugin catalog (see the [plugin system page](/docs/engine-dev/foundations/plugin-system)), a plugin's trait definitions are entries (`traits.definition`, read from its folder's files by `pulsar_traits::catalog`), alongside its roles (`gameplay.roles`), its implementer sources (`traits.implementer_sources`) and its native implementers (`traits.native_implementers`). A role and a native implementer list the trait they use (`traits.uses`). The catalog reports a use of another plugin's trait that the plugin does not require, and a served trait that no contract declares.

The test `plugins/installed/tests/projects/traits.rs` proves this with the fixture plugin `pulsar.test_traits`: a trait, a role and a native implementer, plus a Blueprint implementing the same trait, both dispatched in a game through `ScriptDriver::call_trait`. With the plugin disabled, the Blueprint's reference is `unresolved`, the "Missing trait" diagnostic.

## Calling a trait from a script

A Blueprint calls a trait on any object with the "Call <method>" node (`trait::call::<trait id>::<method>`, under `Traits/<Trait>`), and asks whether an object implements one with "Implements Trait" (`trait::implements`). These native functions are in `pulsar_game/src/scripting/traits.rs`. A call is deferred to the end of the script phase and goes through the dispatcher described below, and a non-implementer is left alone. `trait::implements` reads the calling frame's view (the index and what each class declares), so it runs in the write stage. See [trait calls and HUD values](/docs/engine-dev/gameplay/gameplay-framework).

### Replies

An implementer can answer from inside the method's event with `trait::reply_number`, `reply_flag`, `reply_text` or `reply_object`, and a component method's return value counts too. The first reply counts. The caller's object hears `TraitReplied` (`from`, `method` and whichever one value was set: `number`, `flag`, `text` or `object`) at the end of the script phase. It is an event and not a value pin on the call node, and a script with no object of its own hears nothing. Replies had not been verified by a run when this was written.

## Editing a Blueprint's traits

Adding or removing a trait is a small metadata edit and should not stall the editor. The Add-menu entries are added to the profile catalog from the trait catalog already in memory (`refresh_trait_catalog`, not the full `refresh_catalog`, which reads other classes' modules from disk). Saving goes through the background `plugin_save`. Previously, each click ran `save_to_path` on the UI thread (snapshot, serialize and write the whole Blueprint) followed by a trait index rebuild (scanning the manifest and reading every trait and Blueprint file). Now the catalog loads from the persisted index, and trait file events and Refresh update the index on a background thread. Compilation (code generation and `syn`) never runs because of a trait change; it runs on Compile and Play.

## What runs when a level plays

### Role entities

`ScriptDriver::start_roles` (`pulsar_game/src/scripting/driver/roles.rs`) runs in the first script phase and spawns every usable role in the registry, in order, as an **entity of its class**, using the same world command path that scripts use for `world::spawn` (`apply_spawn`). A role therefore has what any bound object has: an entity, a `ClassInstance` and `Self`-scoped subscriptions on its own entity channel. A `Now` role (Game Mode, Game State and Player Controller) is spawned and its script started within the phase, so they `begin_play` in that order, before the level's own objects. An `EndOfFrame` role (the Player Character) is queued like a script's spawn and applied at the end of the frame.

Role entities are **session objects and never level data**: there is no level format field, and no filtering in the editor outliner or save path. Under Play-in-Editor they are visible in the shared world while the game runs, like any object spawned with `world::spawn`.

- **Ownership is tracked, not guessed.** The driver keeps the list of entities it spawned (`ScriptDriver::role_entities()` and `role_entity(role)`), and `end_play_all` (`TickLoop::end_scripts`, run by `PieSession::shutdown`, the standalone exit and `run_blocking`) removes exactly those after their scripts have ended. `embed.rs` adopts the editor's shared world store, so this is what keeps them from leaking back into the editor.
- **Hot reload rebinds them.** Each role entity is also stamped with `pulsar_game::roles::RoleEntity { role }`. A session that finds stamped entities in the world it adopts (because the previous session was dropped without a clean shutdown) rebinds the one whose class still matches the level's assignment and removes the rest, instead of spawning a second set. This happens whenever roles start, not only for `begin_script_reload` sessions, since only a previous session could have put a role entity in a world.

### The role lifecycle on the event hub

The driver publishes the role lifecycle as built-in Gamma events on the global channel (`pulsar_events::builtin`), so a plugin's role, or any plugin, can react to play wherever the engine's roles do. (Gamma is the engine's event system.)

| Event | When it happens |
|---|---|
| `RoleSpawned { role, entity }` | For each role entity the session spawns (any registered role) |
| `GameBegan { level }` | After the roles have spawned and the engine's start hooks have run |
| `PossessionChanged { controller, pawn, possessed }` | When the local player's controller takes (`true`) or releases (`false`) its pawn |
| `GameEnded { level }` | At shutdown, after possession ended and `GameMode.on_game_end` ran, before the role entities are removed |

Events say what happened, while trait methods are called directly, because they return values and some run at a set point in the frame (`on_input` every frame while possessed), which the hub's deferred delivery cannot provide.

### Hook order

The hooks run in this order: `GameMode.on_game_start`, `GameState.on_init`, `GameMode.on_player_joined(0)`, `GameState.on_player_added(0)`. In the next frame, once the character is running: `PlayerCharacter.on_spawned`, `PlayerController.on_possess(pawn)`, `PlayerCharacter.on_possessed(controller)`, and then input is routed. From the frame after, while the pawn is possessed, `PlayerController.on_input(delta_seconds)` runs every frame. When possession ends: `PlayerController.on_unpossess()`, then `PlayerCharacter.on_unpossessed()` (unless the pawn is gone), and then input leaves the pawn. At shutdown (`end_play_all`, before the scripts end), possession ends and then `GameMode.on_game_end()` runs. Unset roles log `<Role> is not set for this level; skipped`, having no roles is logged once, and unusable ones (`NotInIndex`, `MissingTrait` or no compiled script) produce a warning and fail softly.

### The one dispatcher

Hooks go **through the trait** to one dispatcher, `RuntimeTraits::dispatch` (in `scripting/traits.rs`; `ScriptDriver::call_trait(entity, trait, method, args)` builds the target). It does the following:

1. It resolves the trait to its id (`TraitDb::resolve`) and finds the method among the trait's `required_methods(id)`, including supertraits, so an inherited method or a renamed trait resolves.
2. It calls every implementation on the entity: the **script class**'s handler for the event `<Class>.<trait method name>`, and each attached **native component** that implements the trait, through the method bound to it (`pulsar_traits::sources::bound_method` and the world registry's `invoke_component_method`, with arguments converted by the script VM's type bindings). Native and script implementations are therefore reached the same way.
3. It checks the class's **contract** with the conformance code (`pulsar_traits::conformance::check`) against what the compiled module actually handles. A required method (with no default body) that has no handler is a **violation**: the driver reports it once per session, naming the class, trait and signature, in `DriverReport::failures` and a warning, and the hook returns `HookOutcome::Violation`. A method with a default body and no placed node is `HookOutcome::NotHandled`, meaning no reaction and only a debug log. A class that does not implement the trait at all is also a violation. All built-in role methods are required, so for the role traits an unplaced node is a violation; the editor's compile step normally refuses such a Blueprint, so it means a module is stale.

To ask about an entity, use `ScriptDriver::entity_implements(world, entity, trait)` (also `class_implements(class, trait)`; `entity_trait_check` keeps "cannot tell" separate). The entity's class is its `ClassInstance` resolved through the class registry. The class's declared trait ids come from its implementer entry in the index (`Binding::ScriptClass` with the class's folder relative to the project), widened by `TraitDb::with_ancestors`. The index is the stored one when the project has it, and otherwise `TraitIndex::live` (the traits and native implementers of the engine and enabled plugins). No file path or name string from the caller is involved, and the runtime reads no Blueprint. A class that the index does not list (content shipped without it) is `TraitCheck::Unknown`, which hooks and possession treat as "trust the level's role binding" rather than as a failure. Possession validates the pawn with this query and skips, with a report, when the answer is a definite no.

`on_possessed` receives the controller's entity bits (the trait's `controller_id`; before the controller had an entity, it was the player id), and `on_possess` receives the pawn's. This is covered by `scripting::tests::roles`.

## Input and possession

**Possession** is what routes the local player's keys, mouse and gamepad to their character. The game runtime names no plugin: it runs every enabled `engine_backend::scene::game_hooks::GameSessionRegistration`, and the input plugin's root submits one (`input_plugin::runtime::session`; the input runtime and its `PlayerInputComponent` belong to `plugins/vendor/input_plugin`).

1. At the end of `advance_possession`, `possession_hooks` calls each hook's `possess` with the pawn and a `PossessionContext` (the project root and the level's `WorldRoles`). The input plugin looks for a `PlayerInputComponent` that the pawn already carries from its class or a prefab. It reuses the first enabled one (or the first one if all are disabled) and fills its mapping only when that mapping is empty, keeping an authored mapping. The pawn's own component is not returned, so `end_possession` does not detach it. Only when the pawn has none does the hook attach one carrying the level's mapping (from its World Settings field `runtime::session::PLAYER_INPUT_MAPPING_KEY`, read through `WorldRoles::setting`) to the **pawn** entity (`attach_component`, by class name) and return the instance. The driver stamps it so that a later session over the same world can replace a leftover instead of adding a second. A pawn with two such components would evaluate its mapping twice and publish every action twice, which is why possession reuses instead of adding. A level with no mapping possesses without input, with a warning rather than a failure. A mapping that the runtime cannot attach is a failure, reported once. A game whose project disables the input plugin has no hook and no input.
2. The input plugin's per-frame `tick` is a native component tick like any other (`tick_live_components`, phase 1b of `TickLoop::run_tick`, before the script phase). It reads the world's `PlayerInputComponent`s, keeps its mappings in step, reads the raw keys, mouse and wheel that the hosts publish on the hub (`windowed_app.rs` and `embed.rs`) and the gamepad, and publishes `input::<Action>.started`, `ongoing`, `triggered`, `completed` and `canceled` on the **pawn's** entity channel. A `Self`-scoped handler on the pawn hears only its own player. The events are delivered at the flush after the systems, so the handler runs in the same frame's script phase.
3. The project's action events (such as `input::Jump.triggered`) are declared on the hub when the driver attaches to it (each hook's `begin`; the input plugin's `session::begin`), before any class links, because a mapping only registers its own actions once it is active, which is after the pawn's script has subscribed.
4. `end_possession` (the pawn is destroyed, the session ends, or later "possess another pawn") calls `on_unpossess` and `on_unpossessed`, detaches what the hooks attached and clears the possession gate. At the end of the session, each hook's `end` runs and the input plugin releases its devices and listeners.

A game links `input_plugin` (when its project enables it) **without its `editor` feature**, using only its `keys`, `model`, `library`, `runtime` and `preview` modules. The runtime finds the project's mappings from the `TickLoop`'s project root, set per world (`input_plugin::runtime::set_world_project_root`), so Play-in-Editor and standalone games agree, and two sessions in one process do not share a root.

### Free camera arbitration

`possession::PossessionGate` is a single shared flag owned by the `TickLoop` (`possession_gate()`) and set by the driver while a pawn is possessed. The hosts' built-in `FreeCam` (in a windowed standalone game, `windowed_app.rs`, and in Play-in-Editor, `embed.rs`) is suspended from it each frame: `FreeCam::set_suspended` makes it ignore keys and mouse motion and stop moving. With no possessed pawn, it behaves as before. The logic in `windowed_app.rs` for click-to-capture and Escape-to-release of the cursor is unchanged on purpose, because raw mouse motion is only published to the hub while the cursor is captured, so a possessed game needs that click to get mouse look.

### The Blueprint side

The Blueprint editor offers the project's input actions as event entry points under `Events/Input/<Action>/On input::<Action>.<phase>` (`features/events/engine_events.rs`, `input_events`, read from the project's `.inputaction` files). The node's scope defaults to `Self` (the event's first field is `entity`), which is what a character wants. The class compiles against the same event name and id that the runtime registers.

## What the roles do today

- **View target and camera.** The possessed pawn becomes the local player's view target, and stops being it when the possession ends (see "The view target" on the [gameplay page](/docs/engine-dev/gameplay/gameplay)). `advance_possession` calls `follow_pawn_view`, which sets the player's view target to the pawn and warns once when the pawn has no enabled `CameraComponent` on it or beneath it. The frame's camera is built from the pawn's camera rig (`camera_selection::render_camera`), and the host's free camera stands down through the possession gate (`FreeCam::set_suspended`). `ScriptDriver::possessed_pawn()` tells hosts which pawn it is.
- **Player start and movement.** The character's `WorldCommand::Spawn` in `spawn_role` carries `position: player_start(roles, role)`, which reads the level's `world_settings.player_start` (`[x, y, z]` in meters). Every other role spawns at the origin, and a level with no `player_start` puts the character at the origin. World Settings edits it as "Player Start" (this had not been verified by a run when it was written). Movement is done by the pawn's own handlers for the `input::` events, or by the controller's `on_input`.
- **Input mapping lookup.** The input library scans and reads the project through `engine_fs::virtual_fs` (mounting the project first), so a packaged game finds the mapping and its actions in the content pak as well as in loose project files.
- **No file reads in the tick.** A game reads a mapping that lies outside the project, such as a player's saved key bindings, on another thread. The mapping is attached once the read has arrived, also when a script asked for it only once, and it stays switched off if a script switched it off in the meantime. The driver notices later edits in its background check of the attached files. This has not been compiled or run.
- **Possessing another pawn or leaving.** `end_possession` is the exit, and a new `possess(pawn)` would share the second half of `advance_possession` (the hooks and the gate).

Players over the network are seated in the same way as the local one (`scripting/driver/possession/seats.rs`): each join calls `on_player_joined(id)` and each leave calls `on_player_removed(id)` (see [the multiplayer game page](/docs/engine-dev/multiplayer/multiplayer-game)).

### Still missing

There is no control link between the controller and character beyond the events above (the controller cannot yet issue movement), there is only one player per machine, actor references are plain integers, and the view target has no per-output ownership, blending or script nodes.

## The pieces

| Piece | Where it is | What it is |
|---|---|---|
| Trait asset | `ui_types_common::TraitAsset` (`types.rs`), edited by the `pulsar.trait_editor` plugin in `plugins/vendor/trait_editor` | A `.trait.json` file with `id`, `name`, `methods`, `supertraits` and `meta` (`contractVersion`) |
| Records | `pulsar_traits::records` (`TraitRecord`) | A tolerant parse of a trait asset that needs no `ui_types_common`, so it is safe at run time |
| Engine traits | `pulsar_traits::builtin`, with files in `crates/core/pulsar_traits/content/traits/` | `IntoGraph`, the four role traits and the game instance trait |
| `TraitDb` | `pulsar_traits::db` | The resolved in-memory model: maps, supertrait closure, effective implementers and each implementer's source kind |
| Sources | `pulsar_traits::sources` | `TraitImplementerSource`, `Binding` (how the runtime reaches an implementer), and `NativeTraitImpl` with `implements!` for native components |
| Index | `pulsar_traits::TraitIndex` (`index.rs`) | The project's one index over every source and mounted trait, stored in `.pulsar/trait_index.json` (schema 3), with incremental `update_path` |
| Conformance | `pulsar_traits::conformance` | Checks that an implementer provides the methods of the traits it declares |
| Roles | `pulsar_traits::roles` | `RoleRegistration`, `RoleSelection` (from level to paths) and `WorldRoles` (resolved and checked, plus the level's settings) |
| Blueprint source | `plugins/vendor/blueprint_editor/src/features/traits/source.rs` | Which files are Blueprints, what they declare and provide, and `check_blueprint`; registered by the plugin's root |
| Reflection | `pulsar_reflection::trait_registry` (`TRAIT_REGISTRY`) | A published, language-independent snapshot for each project |
| Plugin API | `plugin_editor_api::ProjectTraits` | `traits()`, `implementers(trait)`, `traits_of(asset)`, `implements` and `to_json` |
| Blueprint editor | `plugins/vendor/blueprint_editor/src/features/traits/` | The trait panel, trait events in the Add menu and conformance checks at compile and preflight |
| Runtime | `pulsar_game` (`roles.rs`, `scripting/driver/roles.rs`, `scripting/traits.rs`) | Spawns the selected role classes as session entities, answers "does this entity implement trait X", dispatches trait methods to script handlers and native component methods (`RuntimeTraits`, the one dispatcher) and publishes the role lifecycle on the event hub |

Undo and Redo in the trait editor cover every edit of the form: its texts, and each method or parameter added or removed. A removed method comes back in its old place with its parameters and texts. While a text field has the focus, Ctrl+Z and Ctrl+Y act on the text in that field only. The trait's id is not part of an undo step, so undoing never changes what other files refer to.

The engine traits are provided into every project at `plugins/Pulsar/traits/`, the engine's plugin folder. A stored reference of the form `plugins/pulsar/traits/...` still resolves.

## Known limits

- `ui_types_common::codegen::generate_trait` ignores `supertraits`, because resolving them needs names.
- The Trait Editor edits supertraits as text, one id or path per line, with no picker.
- The runtime reads the stored index (`.pulsar/trait_index.json`) once per driver, so a trait edited while the game runs is seen after the next class reload (which clears the cache) or in the next session. A packaged game ships the project's index (`pulsar_package`'s `content.rs`); without one, its classes are `Unknown` and the role binding is trusted.
- Stale unresolved references are only re-resolved incrementally when a trait changes, while a full rebuild re-reads every implementer's declared references.
- A role spawns a script class, so only implementers bound to one (`Binding::ScriptClass`) are offered for a role. A native component implements traits on the entities it is attached to.
- The Blueprint editor reads the project's `.inputaction` files for its event nodes (its pin of the engine is by revision, so it does not link `input_plugin`) and copies `to_identifier` to compute an action's event name, so a change to the renaming rule must be made in both places. Actions created while Play-in-Editor runs have no declared events until the next session.

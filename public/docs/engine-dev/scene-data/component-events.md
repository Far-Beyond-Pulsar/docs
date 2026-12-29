---
title: "Component events"
description: "How components raise events that scripts and Rust can hear, and how the Blueprint editor finds them."
order: 8
lastUpdated: "2026-12-29"
---

A component often needs to announce that something has happened: a block was broken, an animation reached a particular frame, or a button was pressed. It does this by raising an *event*, which scripts and Rust code can listen for. This page explains the three places events come from and how the Blueprint editor learns which events a given component has.

| The events come from | Declared with | Example |
|---|---|---|
| The component's code | `#[component_events]` | The terrain's `block_broken`. |
| An asset that one of its properties names | `AssetEventSource`, once per asset kind | An animation's notifies, or an input mapping's actions. |
| The component's own values | `#[bp_event_source]` | A mode that changes the data the event carries. |

The editor and the compiler both ask a single function, `component_events` (in `engine_backend/src/scene/asset_event_sources.rs`). Neither of them names any particular plugin, class or property.

## Three doors that announce themselves

You want a sound when something happens, and you are looking for the event node to connect it to. Where the editor finds that node depends on who knows about the event.

- **The programmer knows it.** Every terrain can lose a block, so the author of the terrain component wrote down `block_broken` in the code. All terrains have this event.
- **The asset knows it.** An animator put a marker named `footstep` into a walk animation. The programmer of the animation component could not know this name. The event exists only for objects that use this animation, and the editor has to look into the file to find it.
- **The settings know it.** An interactive object has a mode, "press" or "hold". Only in the mode "hold" does an event make sense that says how long the key was held.

In all three cases you see a normal event node in the Blueprint editor. The rest of the page shows how a component author offers each kind.

## Events declared in code

A component declares events in a trait marked with `#[component_events]`.

```rust
#[component_events(class = "VoxelTerrainComponent")]
pub trait TerrainEvents {
    #[bp_event]
    fn block_broken() -> BlockData {}
}
```

The macro creates the event `VoxelTerrainComponent.block_broken`, its Blueprint pins (the connection points on a node) and a method that raises it, `context.events.block_broken(data)`. The arguments of the trait method become pins with the same names, and the returned type becomes the `payload` pin. Arguments and payloads must be named, concrete types, and a payload type has to be a registered value type, marked with `#[engine_class]`.

Rust code hears an event with a handler such as `#[bp_handler("block_broken")] fn on_block_broken(&mut self, ctx, data: BlockData)`, placed in the component's `#[register_component_runtime]` block.

An event is raised on the component instance's own entity. It is placed in a queue and delivered between the phases of a frame; the "One frame of the game" section of [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle) explains when. Data that crosses the boundary between a plugin's dynamic library and the engine travels as bytes in a versioned envelope called `PSEV`. There is no tool that migrates a saved payload whose fields have changed.

## Events that come from an asset

A property of type `AssetRef<K>` already states what kind of asset it points at, so the plugin that owns that asset kind can declare which events such assets raise.

```rust
AssetEventSource::for_kind::<AnimationGraphAssetKind>(pulsar_plugins::origin!(), declare)
// fn declare(cx: &mut SourceCx<'_>, asset: &str) -> ComponentEventCatalog
```

The `SourceCx` argument reads files and records what the answer depended on. The answer is cached and thrown away when one of those files changes, so asking again reads nothing. The source also names the assets behind the events through `depend_on_asset`. They then become dependencies of any Blueprint that uses those events, so renaming an action makes the compiled class out of date.

A source that needs an index of the whole project, such as the input actions that a mapping refers to by id, reads it with `SourceCx::shared`. The cache then reads it once for all the assets it is asked about, not once for each, and reads it again after a file of the project changes.

A property that names its asset by a plain path, not by `AssetRef<K>`, is registered as an `AssetPathSlot`; new components should use `AssetRef<K>`. You can leave an asset property out of the events with `#[property(events = false)]`. Finally, an event name that contains `::` belongs to an asset, and the compiler knows nothing more about it than that.

### Families of events

An asset with many similar events offers one node with parameters instead of a long list of separate nodes. For example, `On Input Action` is a single node on which you choose an action and the phases you want to hear. Each phase becomes its own execution output, and the value pin takes the type of the action. A family (`EventFamily`) stores the choices by asset id, so a renamed action still works, and a compile resolves only the nodes that the graph actually uses. The older input events, with one entry per phase, are still offered as well, because a class without a player input component has no mapping to choose from.

### Calls offered by an asset

The same source can also offer *calls*. `SourceCx::offer_call(CatalogCall { .. })` binds a method of the component to one thing inside the asset. For instance, the widget source offers a set call and a get call for each parameter of a widget. If a saved call refers to something that the asset no longer offers, compilation fails with an error that names the asset.

## Events that depend on a component's values

A component can also compute its events from its own data, with one method `#[bp_event_source] fn events(&self) -> Vec<DynamicEvent>` in its `#[world_component]` block. This method must depend only on `self`, because the editor calls it on saved data. The component raises these events itself, by name.

## Budgets

The cost of finding events is limited by a recorded budget. The file `plugins/installed/tests/plugin_contracts/event_budgets.txt` holds the allowed cost, `event_budgets.rs` checks it, and the number may only go down. On an unoptimised build on four cloud cores, the measured times were about 4 µs for one component when cached, 195 µs for 50 components and about 30 ms for a first read.

## What is not done

- The first read of an input mapping scans every input file in the project, so 50 components with different mappings pay for that scan 50 times.
- When an action is deleted, its node keeps its pins and wires and its parameter panel explains why, but neither the Problems list nor the compile error names the action.
- Saving an action does not recompile the classes that use it. That happens at the next compile or Play.
- TypeScript does not check an event's name or payload when it compiles, and no type declarations list a widget's buttons.
- A script cannot drive a widget on another object.

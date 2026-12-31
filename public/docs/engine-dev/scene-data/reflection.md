---
title: "Reflection system"
description: "How types describe themselves at run time, so the editor, scripts and files can use them."
order: 3
lastUpdated: "2026-12-29"
---

*Reflection* means that a program can ask a value about its own type while it is running: what it is called, which fields it has and which methods it offers. Pulsar relies on this so that the properties panel, scripts and level files can work with a component they were never specifically written for. This page describes the reflection system.

Pulsar has two kinds of types. **Compile-time types** are known when the program is linked, and are collected with the `inventory` crate (which gathers registrations from every linked crate). **Dynamic types** are assembled while the program runs.

## The properties panel does not know your component

You write a component `Windmill` with a field `speed: f32`. You start the editor, select a windmill, and the properties panel shows a field "speed" with a number in it. Nobody told the panel about windmills.

This works because `#[derive(...)]` writes a description of the type into the program: it is called `Windmill`, it has one field, the field is called `speed`, it is an `f32`, and this is how to read and write it. The panel goes through that list and draws a number field for each `f32`. Saving a level goes through the same list and writes `"speed": 3.0`. A Blueprint that sets the speed uses it as well. You wrote the field once.

## Compile-time types

A type takes part in reflection by implementing the `Reflectable` trait, usually with `#[derive(Reflectable)]`, or by hand.

```rust
pub trait Reflectable: Any + Send + Sync {
    fn type_info() -> &'static RuntimeTypeInfo where Self: Sized;
    fn serialize(&self, serializer: &mut dyn TypeSerializer) -> ReflectResult<()>;
    fn deserialize(deserializer: &mut dyn TypeDeserializer) -> ReflectResult<Self>
        where Self: Sized;
    fn clone_any(&self) -> Box<dyn Any>;
}
```

The derive macro generates a call to `inventory::submit!(RuntimeTypeRegistration { ... })`. At link time this adds the type to the global `RUNTIME_TYPE_REGISTRY` automatically.

### RuntimeTypeInfo

Every reflected type has a fixed description of the following form.

```rust
pub struct RuntimeTypeInfo {
    pub type_id: TypeId,
    pub type_name: &'static str,       // e.g. "f64", "MyStruct"
    pub size: usize,
    pub align: usize,
    pub structure: TypeStructure,       // Primitive | String | Wrapper | Struct | Enum | Wildcard
    pub color: Option<&'static str>,   // Optional display color
}
```

The `structure` field is a `TypeStructure`, which has these variants:

- `Primitive` is plain data such as `f64`, `i32` or `bool`.
- `String` is used for string types.
- `Wrapper { wrapper_kind: WrapperType, inner: &'static RuntimeTypeInfo }` is a type that wraps another. The `WrapperType` is one of `Vec`, `Box`, `Arc`, `Rc`, `Option`, `Result`, `HashMap`, `HashSet` or `Custom(&'static str)`. `Vec<T>`, `Option<T>`, `HashMap<String, T>` and `BTreeMap<String, T>` are reflected for every reflected `T`, including another container, and need no registration of their own. Both maps are `HashMap` here and are saved as an object whose keys are sorted.
- `Struct { fields: &'static [FieldInfo] }` is a struct. Each `FieldInfo` is `{ name: &'static str, type_info: &'static RuntimeTypeInfo, offset: usize }`.
- `Enum { variants: &'static [&'static str] }` is an enum.
- `Wildcard` is a type-erased placeholder.

For enums, `#[derive(Reflectable)]` also registers each variant's `///` documentation comment as `EnumVariantDocs`, which you can look up with `enum_variant_docs(type_id)`. The enum drop-down shows the selected variant's comment as its tooltip. The derive registers no editor widget. Instead, the editor's `ui_common::PROPERTY_EDITOR_REGISTRY` gives every enum with listed variants a drop-down (and every `ui_types_common::TextEditedType` a line editor) when no `#[pulsar_type(editor = ...)]` hint names one. This way the crate that defines a data type does not need to link the GPUI user interface library.

### Using the registry

You can look up a type by its Rust type, by name (the lookup is thread-safe) or by `TypeId`, and you can convert reflected values to and from JSON.

```rust
// By Rust type:
let info = RuntimeTypeInfo::of::<MyType>();

// By name (thread-safe lookup):
let info = RUNTIME_TYPE_REGISTRY.get_by_name("MyType");

// By TypeId:
let info = RUNTIME_TYPE_REGISTRY.get_by_id(&TypeId::of::<MyType>());

// Serialize any reflectable type to JSON:
let json = RUNTIME_TYPE_REGISTRY.serialize_json_for_any(&value)?;

// Deserialize:
let value = RUNTIME_TYPE_REGISTRY.deserialize_json_for_type::<MyType>(json)?;
```

The JSON conversions are only for the edges of the program: saving, loading, tools and the network. Live values are copied and written as typed values, never converted to JSON and back.

## EngineClass

Engine components implement the `EngineClass` trait, usually with `#[derive(EngineClass)]`.

![The Properties panel listing the fields of an AudioSourceComponent under a Sound heading](/docs/assets/audio/10-audio-source-properties.png)

*The Properties panel builds its rows from the reflected fields of a component.*

```rust
pub trait EngineClass: Any + Send + Sync {
    fn class_name() -> &'static str where Self: Sized;
    fn get_properties(&self) -> Vec<PropertyMetadata>;      // Reflected properties
    fn get_methods() -> Vec<MethodMetadata> where Self: Sized; // Blueprint-callable methods
    fn create_default() -> Box<dyn EngineClass> where Self: Sized;
    fn clone_boxed(&self) -> Box<dyn EngineClass>;
}
```

Each `PropertyMetadata` carries:

- the property's name and its `RuntimeTypeInfo`;
- getter and setter closures that read and write the field on any `Box<dyn EngineClass>`;
- a default value and a category for the editor's interface; and
- the `replicated` flag, set by `#[property(replicated)]`, which in a multiplayer game means the server's value reaches the players who have the object (see "Replicated variables and properties" on the [Multiplayer Game](/docs/engine-dev/multiplayer/multiplayer-game) page).

Each `MethodMetadata` carries the method's name, parameter types and return type, a closure that calls the method on any `Box<dyn EngineClass>`, and descriptions of its inputs and outputs for the Blueprint editor. The global `EngineClassRegistry`, filled by `inventory`, looks classes up by name and maps class names to factory functions.

### Property defaults

When someone clicks "reset" on a property, the editor needs to know what value to restore. A struct's `Default` implementation cannot answer this, because it describes the whole value and a single field cannot say that it has no default. For this purpose there is a supertrait of `EngineClass` called `PropertyDefaults` (in `pulsar_reflection`), which answers the question for each property. The derive macro implements it from the field attributes.

| Field | Its default |
|---|---|
| `#[property]` | Its value in the component's `Default`. |
| `#[property(default = expr)]` | `expr`. |
| `#[property(no_default)]` | None. Used for an id or a seed made for each instance; there is no revert button. |
| A property of a `#[sub_props]` group | What the group names, or else its value in the containing component's `Default`. |

To ask for a default, use a default instance: `REGISTRY.create_instance(class)?.property_default(name)`. With the `default` flag of `#[engine_class]`, the `Default` implementation is built from the named defaults. A component that writes its own `impl Default` must give the same value in both places; the test `property_defaults_tests` in `ui_level_editor` checks this for every installed component. What the panels do with defaults is described under "Changed values" in the [Inspector](/docs/engine-dev/editor/inspector) page.

## Dynamic types

A type can also be composed while the program runs, with `DynamicTypeBuilder`.

```rust
let mut builder = DynamicTypeBuilder::new("MyDynamicType");
builder.add_field("position", RuntimeTypeInfo::of::<Vec3>());
builder.add_field("health", RuntimeTypeInfo::of::<f32>());
let type_info = builder.build();

// Create instances:
let mut value = DynamicValue::new(&type_info);
value.set_field("position", Vec3::new(1.0, 2.0, 3.0));
let pos: Vec3 = value.get_field_typed("position").unwrap();
```

Dynamic types are registered in the global `DYNAMIC_TYPE_REGISTRY` (a `LazyLock`), which assigns them UUIDs automatically. An older `engine_fs::UserTypeRegistry` that scanned `.alias.json` files into this registry had no live caller and was deleted; the type debugger lists whatever it is given.

## Components in the World

Components are typed values stored in SceneDB's `World` and registered with `pulsar_world_registry`, using the type name as the class name (see "Components and registration" on the [Scene data](/docs/engine-dev/scene-data/scene-data) page). Reflection supplies their properties and methods: the properties panel, scripts and history read and write the live value through `get_dyn` and `get_dyn_mut` and the reflected getters and setters.

Component lifecycles (`begin_play`, `tick`, events and `end_play`) are tables (`ActorTable`) generated by `#[register_component_runtime]`, which run on the live value. See [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle).

The `pulsar_reflection` crate still defines `ComponentRuntimeBehavior`, `RuntimeBehaviorRegistration` and `apply_runtime_behavior_for_class`, which were part of an older JSON `sync_component` dispatch. Pulsar registers no behaviour and calls no dispatch (Pulsar-Native#1035, Phase 4), and the `scene_inventory` architecture check fails if a call returns. These items remain only because `pulsar_reflection` lives in a separate repository.

## Custom property editors

The properties panel picks the widget for a field from the field's type. A type names its own with the `editor` argument of `#[pulsar_type(...)]`:

```rust
#[pulsar_type(
    serialize_json_with = serialize_mesh_asset_path_json,
    deserialize_json_with = deserialize_mesh_asset_path_json,
    editor = mesh_asset_editor
)]
type RegisteredMeshAssetPath = MeshAssetPath;
```

`mesh_asset_editor` is a function that receives `PropertyEditorArgs` and returns a `BoundPropertyEditor`. The attribute registers it as a `UiPropertyEditorHint`, and `property_editor_registry` in `ui_common` looks it up by the type of the field. A type without an editor of its own gets one from its type information, for example a drop-down list for an enum. `ui_common::asset_path_editor` is a finished editor for a path to an asset, and `register_reflected_list_editor!` registers one for a list of your own items.

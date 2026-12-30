---
title: "Component versions: changing what a component saves"
description: "How to rename, remove or change a component's fields without breaking levels and prefabs that were saved before."
order: 56
---

A level or prefab stores each component's fields by name. When you change the fields, files that were saved before still hold the old ones. A renamed field then loads with its default value and the saved value is lost. To prevent this, a component has a version, and each change to its saved fields is marked in the code.

## Marking a change

Raise `version` on `#[engine_class]` by one, and mark what changed:

```rust
#[engine_class(version = 3, serialize, deserialize, clone, debug)]
#[removed("sun", in = 3)]
#[upgrade(from = 2, with = to_kilowatts)]
#[serde(default)]
pub struct Lamp {
    #[property]
    #[was("power", until = 1)]
    pub brightness: f32,
    #[property]
    #[added(in = 3)]
    pub glow: f32,
}
```

A class without `version` is version 1.

| Change | Mark |
|---|---|
| A new field | `#[added(in = N)]` on the field. The field needs a serde default. |
| A field is gone | `#[removed("name", in = N)]` on the struct. |
| A field has a new name | `#[was("old name", until = N)]` on the field. `N` is the last version with the old name. |
| A value means something else, or its type changed | `#[upgrade(from = N, with = function)]` on the struct. The function changes the data's JSON object. |

Write an upgrade function so that running it on current data does no harm where you can. A file that was written by hand, without a version, is read as version 1.

The marks stay in the code. A level from the first version goes through every step in order.

## What happens to a file

A saved component of a class past version 1 carries its version in the `__version` key of its data. Data without the key is version 1.

- When a level or prefab loads, older data goes through the marked changes and is then current. Saving writes it in the new shape.
- Data with a higher version than the engine knows is not loaded. The editor keeps it as it is and shows the component as unresolved. The game refuses the level. Saving does not change the data.
- A placed Blueprint class stores only the properties it changes, without a version. Renames and removals apply to those names. Upgrade functions do not.

## The test that keeps this honest

`plugins/installed/tests/component_schemas.json` records each component's version and saved fields. A test compares it with the code. It fails when the fields of a component changed and its version did not.

After a marked change, rewrite the file and commit it:

```sh
PULSAR_SCHEMA_WRITE=1 cargo test -p installed_plugins --test plugin_contracts component_schemas::
```

The same command adds a new component to the file.

## Limits

- Only component data has these versions. Saved games, sequences and scripts that name a property are not rewritten.
- The test sees a field's name and the written name of its type. It does not see a change inside that type, such as a renamed enum variant. Mark such a change with a new version and `#[upgrade]`.
- A `#[sub_props]` group has no version of its own, and its marks cannot rename or remove a field inside it. Use `#[upgrade]` on the component.

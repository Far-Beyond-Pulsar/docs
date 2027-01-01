---
title: "Structs and enums"
description: "Define your own data types and use them in Blueprint classes."
category: "game-dev"
---

A class often needs values that belong together, such as the name, damage and rarity of a weapon. It also needs values with a fixed set of choices, such as `Common` and `Rare`. This page shows how to define both as your own types and use them in a Blueprint class.

A **struct** is a type made of named **fields**, each with a type of its own. An **enum** is a type whose value is exactly one of a list of **variants**.

## Make an enum

1. In the Files drawer, right-click and choose **New > Types > Enum**. The file ends in `.enum.json`.
2. Open it. The name at the top is what scripts call the type. A new file takes its file name.
3. Press **Add variant** for each choice and give it a name.
4. Press **Save**.

## Make a struct

1. In the Files drawer, make a new **Struct**. The file ends in `.struct.json`.
2. Press **Add field** for each field.
3. Give each field a name, a type and, if you want one, a default value. The types are `bool`, `i64` (a whole number), `f64` (a number with decimals), `String`, `Entity`, `Vec3` and your other structs and enums.
4. Press **Save**.

A default must fit the field's type:

| Type | Default |
|---|---|
| `bool` | `true` or `false` |
| `i64` | A whole number, such as `12` or `-3` |
| `f64` | A number, such as `2.5` |
| `String` | Any text |
| `Vec3` | Three numbers, such as `0, 1, 0` |
| An enum | The name of a variant |
| A struct | Its fields as a JSON object, such as `{"damage": 3}` |
| `Entity` | None. Leave it empty. |

The editor shows why a default does not fit under its field, and **Save** is not possible until you correct it. If a file already holds such a value, for example after you edit it by hand or remove a variant, the editor shows the reason when you open it. Until you correct it, classes cannot use that struct, and compiling them names the struct and the field.

A field without a default starts at zero, `false` or empty text. An enum field starts at the first variant. To give a struct a default for one field, also give a default to every `Vec3` field in it.

## Use them in a class

A variable can have a struct or an enum as its type. The Add menu lists your types under **Types**:

| Node | What it does |
|---|---|
| **Make** *struct* | Builds a value from its fields. An unwired field takes its default. |
| **Break** *struct* | Gives each field of a value on its own pin. |
| *enum*: *variant* | Gives that variant. |
| **Switch on** *enum* | Runs the wire of the variant the value is. **Default** runs when no variant matches. |

To change one field of a variable, break the value, make a new one with the changed field and set the variable.

A wire of one struct or enum type cannot be connected to a pin of another.

## Change a type later

Compile the classes that use a type after you change it. Play does this for you.

- Renaming or reordering fields and variants keeps saved values. Wires and pins still use the old name, so the compiler tells you which nodes to replace.
- Adding or removing a field changes the type. A variable of the struct starts again at its default, including in saved games.
- A removed variant matches no wire of a switch, so **Default** runs.

## Limits

- A variant cannot carry data of its own.
- Events, component properties and native functions cannot take your types.
- Lists and maps of your types cannot be variables.
- The type editor has no undo. A field or variant that you remove is gone when you save.
- Only Blueprints use these types. TypeScript does not yet.

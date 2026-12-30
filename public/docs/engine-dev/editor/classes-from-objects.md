---
title: "Classes from objects in a level"
description: "How Create Class from Selection turns objects into a class, what the class keeps and what it leaves out."
order: 12
lastUpdated: "2026-12-30"
---

A **class** is a kind of object that you can place in a level many times. **Create Class from Selection** makes one from objects that are already in the level, so that you do not build it a second time. This page explains what the command makes and how the engine stores it.

To use the command, select one or more objects, right-click one of them in the Hierarchy and choose **Create Class from Selection**. The editor makes a folder `src/classes/<Name>.class` and puts one instance of the new class where the objects were. The instance is selected afterwards. The command takes the name from the object when you select one object, and calls the class `NewClass` when you select several. A number is added when the project already has a class of that name.

**Undo** brings the objects back. The class stays in the project, because other levels may already use it.

## What the class holds

A placed class is a **root** object with **child objects**. Which object becomes the root depends on the selection.

| Selection | Root | Child objects |
|---|---|---|
| One object with components | That object | Everything under it |
| Several objects, or one object without components | A new empty object in their middle | The selected objects and everything under them |

Each component keeps its values and whether it is enabled. Components that share an object stay on one object in every instance. Child objects keep their names and their places.

A single selected object also hands its name, visibility, lock and object settings to the instance. Child objects do not keep their own object settings, and a hidden child object is visible in the class.

## What the class leaves out

A class stores objects through their components. An object without components, such as a folder or an empty object, is therefore not kept. The objects under it keep their places and move up to the nearest object that is kept. A message says how many objects were left out.

The command refuses two selections and changes nothing:

- A selection that holds a placed class, because a class cannot contain another class.
- A selection that holds the contents of a level instance, because those objects belong to another level.

## How it is stored

The class folder holds the same files as a class from the content browser, plus its components in `prefab.json`. Two keys in a component's data describe child objects:

- `__name` is the name of the child object.
- `__same_object` is the slot id of an earlier component. The component goes on the same child object as that one.

`pulsar_class::capture_prefab` reads the objects and `pulsar_class::plan_instance` reads the keys back. The command in the level editor is `SceneCommand::ReplaceWithClass`.

The command has tests, but nobody has tried it by hand in the editor yet.

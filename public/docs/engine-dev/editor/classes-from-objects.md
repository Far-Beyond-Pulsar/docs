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

## Applying changes back to the class

A placed object can differ from its class in a value, a script variable or a component it removed. Such a difference is an **override**. To give every object of the class the same value, apply the override to the class instead of editing the class by hand.

Select the object and find the class card in the Properties panel. The button with the up arrow beside a row applies that one override. **Apply all** applies every override of the object. A question then says how many other objects in the level change, which other levels use the class and whether a component leaves the class. An object that has its own value for the same property keeps it.

The editor writes the class files at once, even when you do not save the level. **Undo** takes back the class files and the level in one step. A value that somebody changed in the class since then stays as it is, and the editor says so. A class editor that is open on the class takes over the change and keeps its unsaved edits.

Some changes cannot be applied. A class written in code keeps its defaults in the code. A script variable needs a language that can write its default, which Blueprints can and text languages cannot. A shared session refuses the command. Components that you added to one object are not overrides and stay on that object.

`pulsar_class::apply` plans and writes the change. The level editor's part is `scene_edit::apply_class`, and a language writes variable defaults through `ScriptLanguage::apply_class_defaults`. Other levels are found by reading the level files for the class id.

Nobody has tried the command by hand in the editor yet.

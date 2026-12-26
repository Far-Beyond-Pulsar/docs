---
title: "Blueprint Basics"
description: "Make a class, add events, nodes and variables, compile it and put it in a level"
category: "game-dev"
position: 20
icon: "Workflow"
lastUpdated: "2026-12-25"
---

# Blueprint basics

A **Blueprint class** is a game object type that you script with a node graph. It has components, variables and event graphs. You place instances of it in a level.

In this guide you make a class with an event wired to a print node, compile it, and place it in a level. Start from any open project.

## 1. Create the class

Click **Files** at the bottom left. Right-click an empty area and choose **New > Blueprints > Blueprint Class**.

![The New menu with Blueprint Class](/docs/assets/blueprint-basics/01-new-class.png)

A file named `NewBlueprintClass.class` appears. Double-click it to open it.

![The new class in Files](/docs/assets/blueprint-basics/02-class-file.png)

## 2. Look around the editor

- **Components** (top left): what the object is made of.
- **Variables, Macros, Events, Traits** (bottom left).
- **EventGraph** (centre): your nodes.
- **Properties, Compiler, Save Data** (right).
- **Compile** (toolbar).

![The empty Blueprint editor](/docs/assets/blueprint-basics/03-blueprint-editor.png)

## 3. Add an event

Right-click the graph to open the **Palette**.

![The node palette](/docs/assets/blueprint-basics/04-palette.png)

Type `beginplay` and click **On BeginPlay**. It runs when the object starts playing. Type it as one word: `begin play` with a space finds nothing.

![Searching for On BeginPlay](/docs/assets/blueprint-basics/05-find-beginplay.png)

## 4. Add a print node

Right-click the graph again, search for `print` and click **print_string**.

![Searching for print_string](/docs/assets/blueprint-basics/06-find-print.png)

![Both nodes on the graph](/docs/assets/blueprint-basics/07-two-nodes.png)

## 5. Wire them

Drag from **Body** on On BeginPlay to **exec** on print_string. White triangle pins carry the order of execution; round pins carry values. A connection is refused when the two types differ: for example a `String` output does not connect to the `&str` input of print_string.

![The two nodes connected](/docs/assets/blueprint-basics/08-wired.png)

## 6. Add a variable

In the **Variables** tab click **+**.

![The New Variable form](/docs/assets/blueprint-basics/09-new-variable.png)

Enter a name, keep the type, and click **Create**.

![Naming the variable](/docs/assets/blueprint-basics/10-variable-name.png)

![The variable in the list](/docs/assets/blueprint-basics/11-variable-listed.png)

## 7. Set the compile mode and compile

Click the gear button next to **Compile**. If it says **Compile Mode: Rust**, click it so that it says **Compile Mode: VM**.

![The gear menu with Compile Mode VM](/docs/assets/blueprint-basics/12-compile-mode-vm.png)

Then click **Compile**. The **Compiler** tab ends with **COMPLETE**.

![A successful compile](/docs/assets/blueprint-basics/13-compile-complete.png)

Save with the disk button next to Compile (Ctrl+S).

## 8. Put it in a level

Place an instance of the class in the level. It appears in the Hierarchy with the tag **class**.

![The class instance in the Hierarchy](/docs/assets/blueprint-basics/14-class-in-level.png)

The usual way is to drag the class file from Files into the viewport. That drag was not verified for this page: the instance in the picture was placed through the editor's MCP server.

## 9. Play

Click **Play in Editor**. A **Game** tab opens. Click the view to control the game, press Esc to release it, and use the stop button to end.

![Playing in the editor](/docs/assets/blueprint-basics/15-playing.png)

The test project has no visible scene, so the view is black. The printed output of this run was not checked.

## Known limits

- The compile mode starts as **Rust** again after the editor restarts. In Rust mode, a class with an event such as On BeginPlay fails with "cannot export as Rust ... Use the VM compile target for this class".
- Messages in the Compiler tab can overlap each other and become hard to read.
- A new `&str` variable shows no editor for its default value.
- Typing a value into the boxes on a node, and dragging a variable onto the graph, were not verified for this page.

Next: [Gameplay with Blueprints](./blueprint-gameplay).

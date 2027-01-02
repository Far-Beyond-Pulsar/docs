---
title: "Blueprint Basics"
description: "Make a class, add events, nodes and variables, compile it and put it in a level"
category: "game-dev"
position: 20
icon: "Workflow"
lastUpdated: "2026-12-31"
---

# Blueprint basics

A **Blueprint class** is a type of game object that you script by connecting boxes in a diagram, without writing text code. In this guide you make a class that prints a message when it starts, compile it and place it in a level. Start from any open project.

It helps to know these words before you start. A class has **components**, the parts it is made of, and **variables**, the values it remembers. It also has **event graphs**, diagrams that say what it does. Each box in a graph is a **node**, and each node does one thing. The class is the design, and each copy of it in a level is an **instance**.

## 1. Create the class

Click **Files** at the bottom left. Right-click an empty area and choose **New > Blueprints > Blueprint Class**.

![The New menu with Blueprint Class](/docs/assets/blueprint-basics/01-new-class.webp)

A file named `NewBlueprintClass.class` appears. Double-click it to open it.

![The new class in Files](/docs/assets/blueprint-basics/02-class-file.webp)

## 2. Look around the editor

The class editor has these areas:

- **Components** (top left): what the object is made of.
- **Variables, Macros, Events, Traits** (bottom left).
- **EventGraph** (centre): your nodes.
- **Viewport** (a tab in the centre): the components of the class in 3D.
- **Properties, Compiler, Save Data** (right).
- **Compile** (toolbar).

![The empty Blueprint editor](/docs/assets/blueprint-basics/03-blueprint-editor.webp)

## 3. Add an event

A graph does nothing until something starts it. You read it like a sentence: *when this happens, do that*. The event is the first half. An **event** is a node that starts the nodes wired after it when something happens in the game.

Right-click the graph to open the **Palette**, the searchable list of nodes.

![The node palette](/docs/assets/blueprint-basics/04-palette.webp)

Type `beginplay` and click **On BeginPlay**. This event runs when the object starts playing. Type it as one word, because `begin play` with a space finds nothing.

![Searching for On BeginPlay](/docs/assets/blueprint-basics/05-find-beginplay.webp)

## 4. Add a print node

The second node does the work. Right-click the graph again, search for `print` and click **print_string**.

![Searching for print_string](/docs/assets/blueprint-basics/06-find-print.webp)

The graph now holds both nodes.

![Both nodes on the graph](/docs/assets/blueprint-basics/07-two-nodes.webp)

## 5. Wire them

The two nodes are not connected, so the event does not yet lead to the print. Drag from **Body** on On BeginPlay to **exec** on print_string.

A **pin** is a connection point on a node. White triangle pins carry the order of execution, which is what runs after what. Round pins carry values. The editor refuses a connection when the two types differ. For example, a `String` output does not connect to the `&str` input of print_string, although both hold text.

![The two nodes connected](/docs/assets/blueprint-basics/08-wired.webp)

## 6. Add a variable

A variable lets the class keep a value, such as a score or a name. In the **Variables** tab click **+**.

![The New Variable form](/docs/assets/blueprint-basics/09-new-variable.webp)

Enter a name, keep the type and click **Create**.

![Naming the variable](/docs/assets/blueprint-basics/10-variable-name.webp)

The variable appears in the list.

![The variable in the list](/docs/assets/blueprint-basics/11-variable-listed.webp)

A variable is a box with a name. A treasure chest could have a variable `opened` that starts as false. When the player opens the chest, the graph sets it to true, and the next time it looks at the variable first. Each instance has its own box, so opening one chest does not open the others.

## 7. Set the compile mode and compile

To **compile** a class is to turn its graph into a form that the engine can run. The **compile mode** decides which form. This class needs **VM**, because a class with an event such as On BeginPlay fails to compile in **Rust** mode.

Click the gear button next to **Compile**. If it says **Compile Mode: Rust**, click it so that it says **Compile Mode: VM**.

![The gear menu with Compile Mode VM](/docs/assets/blueprint-basics/12-compile-mode-vm.webp)

Then click **Compile**. The **Compiler** tab ends with **COMPLETE**.

![A successful compile](/docs/assets/blueprint-basics/13-compile-complete.webp)

Save with the disk button next to Compile, or press **Ctrl+S**.

## 8. See it in the Viewport

The **Viewport** tab shows what an instance of the class looks like in a level, before you place one. It follows every change that you make to the components.

Click a component in the view to select it, and drag its handles to place it. The buttons switch between **Move (W)**, **Rotate (E)** and **Scale (R)**. **Snap** moves in steps of 0.25 m and turns in steps of 15 degrees. **Frame (F)** points the camera at the selection. **Ctrl+Z** takes a move back.

**Ctrl+Z** also takes back other changes to the components: a value in Properties, adding or removing a component, turning one off, and nesting. Changes to variables, events and macros go back too: adding, renaming, editing and removing them. When you bring back a removed event, its nodes and their wires in the open graphs come back with it. Undo covers all of these and the graph you have open together, and takes back the latest change first. **Ctrl+Y** makes the change again. While you type in a field, both act on the text in that field.

Press **Ctrl+F** to open **Find** and search the class.

### Shape the object with On Construct

**On Construct** is an event that runs each time an object of the class is built. That happens when you place it, when its level loads and when the game spawns it. It also runs in the Viewport after you compile. Use it to set up components from variables, such as a fence whose length is a variable.

The nodes after On Construct change the components of that instance. When you change a variable of a placed instance, the editor builds the instance again, so you see the result at once. A value that you set by hand on the instance wins over the value that On Construct gives it. Only the values that you set by hand are saved with the level.

## 9. Put it in a level

A class does nothing on its own. It runs through its instances, so place an instance of the class in the level. The instance appears in the Hierarchy with the tag **class**.

![The class instance in the Hierarchy](/docs/assets/blueprint-basics/14-class-in-level.webp)

The usual way is to drag the class file from Files into the viewport. That drag was not verified for this page. The instance in the picture was placed through the editor's Model Context Protocol (MCP) server, which lets outside tools control the editor.

### Catch up with on_return

An object can leave the world for a while and come back with its variables as they were. Its graph does not run while it is away, so something such as a growing plant would fall behind. The event **on_return** lets it catch up. It runs when the object is back, in place of **On BeginPlay**, which does not run again. Its **away_seconds** pin says how many seconds of game time the object was away.

The event is optional, so add it only to a class that has something to catch up with. Events that are sent while an object is away do not reach it. **On EndPlay** does not run when the object leaves.

This happens only in a level that streams, and only to objects of a class that has a **Level Streaming** component on its root with **leaves_when_far** turned on. All other scripted objects stay in the world.

## 10. Play

Click **Play in Editor**. A **Game** tab opens. Click the view to control the game, press **Esc** to release it and use the stop button to end.

![Playing in the editor](/docs/assets/blueprint-basics/15-playing.webp)

The test project has no visible scene, so the view is black. The printed output of this run was not checked.

## 11. Stop at a node

A **breakpoint** is a mark on a node that pauses the game before the node runs. It shows you whether the node runs at all, and with which values. Right-click a node and choose the breakpoint entry. A red badge appears on the node.

Click **Play in Editor**, or use **Build and Run**. When the node is about to run, the game pauses and the graph shows where it stopped. A panel at the bottom lists the values wired into the node and the variables of the object. It has four buttons:

- **Continue** runs on until the next breakpoint.
- **Step Over** runs to the next node.
- **Step Into** also stops inside a function that the node calls.
- **Step Out** runs until the current function returns.

A class can have many objects in a level. The toolbar button with the bug icon chooses which object stops. **All objects** stops in any of them.

While the game plays with a Blueprint open, the nodes that run are highlighted on its graph. A node that runs once stays highlighted for half a second.

The editor must have the Blueprint of the class open, because the breakpoints belong to the open editor. A game that was built to Rust code instead of VM bytecode cannot stop. This feature was not tried in a running editor when the page was written.

## Known limits

- The compile mode starts as **Rust** again after the editor restarts. In Rust mode, a class with an event such as On BeginPlay fails with "cannot export as Rust ... Use the VM compile target for this class".
- Messages in the Compiler tab can overlap each other and become hard to read.
- A `&str` variable that you have just made shows no editor for its default value.
- Typing a value into the boxes on a node, and dragging a variable onto the graph, were not verified for this page.

Next: [Gameplay with Blueprints](./blueprint-gameplay).

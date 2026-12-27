---
title: "Save Games"
description: "Save and load a game from Blueprints"
category: "game-dev"
position: 24
icon: "Save"
lastUpdated: "2026-12-26"
---

# Save games

Saving lets a player close the game and continue later. The engine saves a game into named **slots**, and each slot is one separate save. Blueprints save with the **Save Game** nodes. This guide builds a graph that saves when the player interacts with an object.

## 1. Find the nodes

In a class, right-click the graph and search for `save game`. The **Save Game** group holds the nodes, which include Save Game, Load Game, Delete Save, Does Save Exist, Get Save Slots, Forget Level and Forget All Levels.

![The Save Game nodes](/docs/assets/save-games/01-save-game-nodes.png)

An **event** is a node that starts a graph when something happens. To find the events around saving, such as **On GameSaved**, search for `gamesaved`.

![GameSaved events](/docs/assets/save-games/02-game-saved-events.png)

To find the nodes of **SaveGameComponent**, search for `savegame`. That component has a **Saved** setting.

![SaveGameComponent nodes](/docs/assets/save-games/03-savegame-component.png)

## 2. Add the nodes

Add **On Interacted** and **Save Game**. Save Game has one input value, **slot**, which is the name of the save.

![On Interacted and Save Game](/docs/assets/save-games/04-save-node.png)

## 3. Wire and compile

Drag from **Body** to **exec**, so that the save runs when the event happens. Type a slot name into the **slot** box, or connect a text value to it.

![Connected](/docs/assets/save-games/05-wired.png)

Set **Compile Mode: VM** in the gear menu and click **Compile**. To compile is to turn the graph into a form that the engine can run.

![Compiled](/docs/assets/save-games/06-compiled.png)

The pictured graph was compiled with the slot box empty, because the tool that captured these pages could not type into it. Fill in the box before you use the graph.

**On Interacted** fires for an object that has an **InteractableComponent**, when a player with an **InteractorComponent** uses it. If nothing is saved, check that both components are there.

## Loading

To load, use **Load Game** with the same slot name. **Does Save Exist** tells you first whether there is something to load, for example to decide whether to enable a Continue button.

## What the engine's design notes say

These points come from the engine's notes and were not tested for this page:

- A slot name is 1 to 64 letters, digits, spaces, `-` or `_`.
- Saves made while playing in the editor are stored in the `.pulsar/saves/` folder of the project.
- The engine remembers the levels that the player has left. For a fresh game, call **Forget All Levels** before **Load Level**, so that nothing is remembered from before.
- Script waits and timers are not saved.
- A client in a multiplayer game cannot save.

No save file was written or loaded while writing this page.

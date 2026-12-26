---
title: "Save Games"
description: "Save and load a game from Blueprints"
category: "game-dev"
position: 24
icon: "Save"
lastUpdated: "2026-12-25"
---

# Save games

The engine saves a game into named **slots**. Blueprints do it with the **Save Game** nodes. This guide saves when the player interacts with an object.

## 1. Find the nodes

In a class, right-click the graph and search `save game`. The **Save Game** group holds the nodes: Save Game, Load Game, Delete Save, Does Save Exist, Get Save Slots, Forget Level, Forget All Levels and more.

![The Save Game nodes](/docs/assets/save-games/01-save-game-nodes.png)

Search `gamesaved` for the events around saving, such as **On GameSaved**.

![GameSaved events](/docs/assets/save-games/02-game-saved-events.png)

Search `savegame` for the nodes of **SaveGameComponent**, which has a **Saved** setting.

![SaveGameComponent nodes](/docs/assets/save-games/03-savegame-component.png)

## 2. Add the nodes

Add **On Interacted** and **Save Game**. Save Game has one input value, **slot**: the name of the save.

![On Interacted and Save Game](/docs/assets/save-games/04-save-node.png)

## 3. Wire and compile

Drag from **Body** to **exec**. Type a slot name into the **slot** box, or connect a text value to it.

![Connected](/docs/assets/save-games/05-wired.png)

Set **Compile Mode: VM** (gear menu) and click **Compile**.

![Compiled](/docs/assets/save-games/06-compiled.png)

The pictured graph was compiled with the slot box empty, because typing into it could not be done by the tool that captured these pages. Fill it in before you use the graph.

**On Interacted** fires for an object that has an **InteractableComponent**, when a player with an **InteractorComponent** uses it.

## Loading

Use **Load Game** with the same slot name. **Does Save Exist** tells you first whether there is something to load, for example to enable a Continue button.

## What the engine's design notes say

These points come from the engine's notes and were not tested for this page:

- A slot name is 1 to 64 letters, digits, spaces, `-` or `_`.
- Saves made while playing in the editor are stored in the project's `.pulsar/saves/` folder.
- Levels the player has left are remembered. For a new game, call **Forget All Levels** before **Load Level**.
- Script waits and timers are not saved.
- A client in a multiplayer game cannot save.

No save file was written or loaded while writing this page.

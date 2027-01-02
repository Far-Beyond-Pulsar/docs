---
title: "Save Games"
description: "Make a save point, load the game again and offer a Continue button"
category: "game-dev"
position: 24
icon: "Save"
lastUpdated: "2026-12-31"
---

# Save games

Saving lets a player close the game and continue later. In this guide you make a **save point**, an object such as a campfire that saves the game when the player uses it. Then you load the save again.

You do not have to list what to save. The engine compares the level with how it was when it loaded, and saves everything that changed: objects that moved, objects that are gone, the values of their components and the variables of your Blueprints. A door that the player opened is still open after loading.

Each save goes into a **slot**, which is a save with a name. A game with one save uses one slot, for example `campfire`. A game with three save files uses three. Saving to a slot replaces what was in it, so [ask the player first](#a-menu-with-several-slots).

Read [Blueprint basics](./blueprint-basics) first if you have not made a class yet.

## Before you start

A save point has two sides: the object that can be used, and the player who uses it. Each side needs a component.

| Object | Component | What it does |
|---|---|---|
| The save point | **InteractableComponent** | Marks the object as something that can be used |
| The player's character | **InteractorComponent** | Finds the nearest usable object in front of the player and uses it |

The player also needs a key for it. The default character of the engine already has the component, uses things with the E key and shows a prompt when something is in reach. For a character class of your own, add the component and make an [input action](./input-actions), for example on the E key. In the character's graph, connect its event to the **interact** node of the InteractorComponent.

## 1. Find the nodes

Create a Blueprint class named `SavePoint` and add an **InteractableComponent** to it. Then right-click the graph and search for `save game`. The **Save Game** group holds the nodes.

![The Save Game nodes](/docs/assets/save-games/01-save-game-nodes.webp)

The table lists the ones you need most.

| Node | What it does |
|---|---|
| Save Game | Saves to a slot |
| Set Autosave | Saves to a slot by itself, every so many seconds |
| Load Game | Ends the level and goes back to the saved one |
| Does Save Exist | Says whether a slot holds a save |
| Get Save Slots | Lists the slots in use, newest first |
| Delete Save | Deletes a slot |
| Forget All Levels | Makes every level start over, for a new game |

## 2. Add the nodes

An **event** is a node that starts a graph when something happens. **On Interacted** runs when a player uses this object. Add **On Interacted** and **Save Game**. Save Game has one input value, **slot**, which is the name of the save.

![On Interacted and Save Game](/docs/assets/save-games/04-save-node.webp)

## 3. Wire and compile

Drag from **Body** to **exec**, so that the save runs when the event happens. Type `campfire` into the **slot** box, or connect a text value to it. A slot name has 1 to 64 letters, digits, spaces, `-` or `_`.

![Connected](/docs/assets/save-games/05-wired.webp)

Set **Compile Mode: VM** in the gear menu and click **Compile**. To compile is to turn the graph into a form that the engine can run.

![Compiled](/docs/assets/save-games/06-compiled.webp)

The slot box in these pictures is empty. Fill in yours before you use the graph.

## 4. Tell the player that it worked

Saving takes a moment, so the Save Game node does not know yet whether it worked. An event tells you afterwards. Search for `gamesaved` and add **On GameSaved**.

![GameSaved events](/docs/assets/save-games/02-game-saved-events.webp)

The event gives you the **slot** and an **error**. When the error text is empty, the save worked, and you can show a message such as "Game saved" with a [widget](./game-ui). **On GameLoaded** tells you the same about loading.

## Loading

Loading is one node. In the class of your menu or your game, connect a button or a key to **Load Game**, and give it the same slot name, `campfire`. The current level ends and the saved one takes its place.

A **Continue** button should only work when there is something to continue. Ask **Does Save Exist** with the slot name first, and use the answer to turn the button on or off.

For a **New Game** button, call **Forget All Levels** before **Load Level**. The engine remembers the levels that the player has left, so that a cleared room stays cleared when the player comes back. Without this node, the first level of the new game would be as the last game left it.

## Saving without a save point

**Set Autosave** saves the game by itself while the player plays. Call it once when the game starts, with a slot of its own such as `autosave` and the number of seconds between two saves, for example `300` for five minutes. It goes on in every level. Call it with `0` to stop it, for example during a fight that the player should not be able to save in.

Give the autosave its own slot, so that it does not replace a save the player made. When the game saves in another way, the time starts over. **On GameSaved** runs after each autosave too, so you can show a small sign when the slot is `autosave`.

## A menu with several slots

A menu that offers three slots should say what each one holds, so that the player picks the right one. These nodes read that from a slot without loading it:

| Node | What it gives you |
|---|---|
| Get Save Time | When the save was made, as a number of seconds |
| Get Save Play Time | How many seconds the game had been played |
| Get Save Level | The level that the player was in |

Connect **Get Save Time** to **Format Human**, from the **DateTime** category, to get a text such as `2026-12-31 14:05` in the player's own time zone.

Save Game replaces what a slot holds, and does not ask. Before you save, check the slot with **Does Save Exist**. When it holds a save, show a question first, such as "Replace slot 1?". Give the focus to the button that keeps the old save, so that pressing a key twice does not lose it.

The sample [Coin Run](./sample-projects) has such a menu. Its script is `src/classes/Menu/class.ts`.

## Test it

1. Place a `SavePoint` in a level with something that can change, such as a box that the player can push.
2. Press **Play in Editor**, push the box, use the save point and stop.
3. Look in the folder `.pulsar/saves/` of your project. Saves that you make while playing in the editor are stored there, one file for each slot.
4. Play again and load. The box is where you pushed it.

To see what is in a save, connect **Describe Save** to **Print String**. Its text says how large the save is, how much each kind of object takes, and what could not be saved.

If no file appears, check these causes first:

- One of the two components is missing, on the save point or on the player.
- The player is not close enough, or does not face the save point.
- The slot name is empty.

## Choosing what is saved

Everything is saved unless you say otherwise. This includes waits and timers, so a door that was due to close in 5 seconds still closes after loading.

A variable of a Blueprint can be left out. Select the variable and set **Saved with the game** to **No**. After loading, the variable has the value that the class gives it at the start. In TypeScript, put `@dontSave` before the field, for example `@dontSave shake: number = 0;`.

**SaveGameComponent** on an object has a **Saved** setting that decides it for that object. To find its nodes, search for `savegame`.

![SaveGameComponent nodes](/docs/assets/save-games/03-savegame-component.webp)

The page [Saved games](/docs/engine-dev/gameplay/save-games) explains the rules in full, including what a server keeps in a multiplayer game.

A game on Steam can keep its saves in Steam Cloud, for the player's other computers. The [Steam guide](./steam) shows how.

## Files of your own

A saved game holds the state of the world. For anything else, such as a list of high scores or a level that the player built, a Blueprint can read and write files. Search for `file` to find the nodes in the **File I/O** category, such as **File Write**, **File Read** and **Dir List**.

Each game has one folder for these files, and every path starts there. The path `scores/easy.txt` is a file in the folder `scores` in it. **File Write** makes folders that are missing.

- While you play in the editor, the folder is `.pulsar/files/` in your project. Version control ignores it.
- In a packaged game, the folder is `files/` in the player's data folder, next to `saves/`.

A node refuses a path that leaves the folder, and its error says so. This protects the player's other files. It also means that these nodes cannot read the assets of your project. Use `/` between folders, and avoid names that Windows does not allow, such as `aux.txt` or a name with a colon: the nodes refuse them on every system, so that a game that works on yours also works on others.

The engine does not limit how much a game writes there and never deletes these files. Delete what your game no longer needs with **File Delete** and **Dir Remove**.

## Known limits

- A timer that a global script sets with **timer::set** is not saved.
- Saving waits and timers was not tried in the editor while writing this page.
- In a multiplayer game only the server saves. A client cannot.
- The graph of this guide was compiled, but the steps under "Test it" were not played while writing this page.

---
title: "Objects and tracks"
description: "Add objects, roles and spawned objects to a sequence, and control them with tracks"
category: "cinematics"
position: 2
icon: "Layers"
lastUpdated: "2026-12-29"
---

A sequence controls only what you add to it. This page shows the three ways to add an object, the tracks you can give it and the ways to keep a long timeline tidy.

## Add an object

Click **+ Object** to open the object menu. You can search by name.

![The object menu](/docs/assets/cinematics/object-menu.webp)

The menu offers these choices.

- **A level object** is the object itself. An object that is already in the sequence says **added**.
- **Pick from selection** adds what you have selected in the level editor.
- **New role (filled when it is played)** makes a **role**, which is a place for an object that the game chooses later.
- **Spawn** makes an object of one of your project classes when the sequence starts and removes it when the sequence ends.

### Roles

Use a role when the object differs from one play to the next, such as the character the player chose. Select the role to see its details.

![The details of a role](/docs/assets/cinematics/role-details.webp)

A role can have a **default** object, which the sequence uses when the game names no other. Click **Default from level selection** to set it from your selection. A role with no default is skipped unless the game fills it. **Fix to object** turns the role into an ordinary object.

### Spawned objects

A spawned object exists only while the sequence plays. Use it for something the level does not need otherwise. A spawned object with a camera appears in the Cameras panel.

![The details of a spawned object](/docs/assets/cinematics/spawned-details.webp)

## Add a track

Click **+** on the row of an object. The list holds the position, rotation and scale of the object, and the properties of its components that a key can hold. After the properties of a component come its events.

![The tracks that a camera offers](/docs/assets/cinematics/add-track-menu.webp)

A new property track starts with a key at the playhead that holds the value the object has at that moment.

Each track row has these controls.

| Control | What it does |
| --- | --- |
| The numbers | Show the value at the playhead. Drag a number to set a key there. |
| Diamond | Keys the value the level has now, at the playhead. |
| Curve button | Draws the track as curves in the timeline. |
| **M** | Mutes the track, so it has no effect. |
| **S** | Plays only the tracks you solo. The editor does not save this choice. Click **Solo ×** to clear it. |
| **L** | Locks the track against changes. |
| **×** | Removes the track. |

![Track rows with their values](/docs/assets/cinematics/track-rows.webp)

To give another object a copy of a track, hold `Alt` and drag the track onto the other object.

## Call a method with an event track

An **event track** runs something a component can do, such as playing the object's sound or setting its score back to zero. The **+** menu of the object lists one entry for each method of its components that a script can call, takes no input and gives nothing back, such as **Event · ScoreComponent::reset_score**. A method that needs a value, such as the damage of the health component, is not listed.

Choosing an entry adds a track with one call at the playhead. The method is called when playback in the game passes that point. Scrubbing and playing in the sequence editor do not call it, so your level does not change while you edit.

Select a call and turn on **Required** to call it even when the player skips the sequence or another sequence interrupts it. Use it for a call the game depends on, such as opening a door the player has to walk through.

## Fade the screen or change the speed of time

Some tracks belong to the whole sequence and not to an object. Click **+ World** above the track list.

![The World menu](/docs/assets/cinematics/world-menu.webp)

- **Fade** covers the picture with a colour. Its four numbers are red, green, blue and the strength from 0 to 1. A strength of 1 covers the picture completely.
- **Time dilation** changes how fast the game runs. 1 is normal speed, 0.5 is half speed and 2 is twice as fast.

Both tracks start with a key that changes nothing.

## Organise the timeline

A **folder** groups objects or tracks. To make one, click the folder button above the track list or press `Ctrl+G`. Drag rows into the folder. You can give a folder a colour.

![A folder of cameras](/docs/assets/cinematics/folders.webp)

Right-click a row for more actions, such as **Move out of folder** or **Delete object**. Deleting a folder keeps what is inside it.

![The menu of a row](/docs/assets/cinematics/row-menu.webp)

To find a row in a long list, type in **Search tracks**. Press `F2` to rename what you selected.

## Known limits

- The details of a spawned object have no buttons to rename or delete it. Use `F2` or the menu of the row.

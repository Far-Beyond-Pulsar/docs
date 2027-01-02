---
title: "Editor Tour and Navigation"
description: "Find your way around the level editor: panels, menus, tools and camera controls"
category: "game-dev"
position: 1
icon: "Map"
lastUpdated: "2026-12-31"
---

# Editor tour and navigation

The level editor is where you build the levels of a game. A **level** is one scene of your game with the objects in it. This page shows where each panel, menu and control is. To build something, continue with [Your first level](./first-level).

## The main window

The picture shows the level editor with a cube selected.

![The level editor with a cube selected](/docs/assets/editor-tour/01-overview.webp)

The window is made of these parts:

- **Menu bar** (top): File, View, Go, Search, Project, Assets, Tools, Window, Help.
- **Run toolbar**: the controls for running your game, which are Play in Editor, the target device, pause, step and stop, game speed, Standalone and Publish.
- **Editor tabs**: each open level or asset has its own tab. An **asset** is one piece of game content, such as a model or a material.
- **Level toolbar**: the tool mode, then the Edit, Create, Tools, View, Go and Project menus, and the **Save** button on the right.
- **Viewport** (centre): the 3D view. It has its own toolbar for the transform tools (move, rotate and scale), snap values, **Overlays**, the view mode (**Lit**) and camera speed.
- **Hierarchy** (top right): every object in the level. Each row has buttons to show or hide, duplicate and delete the object. If you select several objects and duplicate them together, the copies belong together: a copied door hangs on the copied frame, not on the original one. When you rename an object, fields of other objects that named it by its old name follow it.
- **Properties** (right): the name, transform and components of the selected object. The **transform** is its position, rotation and scale, and a **component** is a part that gives an object a feature. The **World** tab next to it holds settings for the whole level.
- **Files** (bottom left): the files of your project.

To see how these parts work together, try this in any level:

1. Click an object in the viewport. Its row lights up in the Hierarchy, and its settings appear in Properties.
2. Press **W** and drag one of the arrows on the object. The **Position** in Properties changes as you drag.
3. Type another number into **Position**. The object jumps there in the viewport.

All three panels show the same object. You can work in whichever is most practical: the viewport to place things by eye, the Hierarchy to find something, Properties for exact values.

## Finding an object by name

A large level has too many objects to scroll through. To find one, type a part of its name in the search field at the top of the Hierarchy. Upper and lower case do not matter.

The Hierarchy then shows only the objects whose names contain the text, under the folders and objects they are in. Click a row to select the object, and press **F** to move the camera to it. When you clear the field, the whole tree returns and the selected object stays in view.

While you search, the arrows of the rows do not open or close anything.

## Tool modes

The mouse has a different job in the viewport depending on what you are editing. The first menu of the level toolbar switches between these **tool modes**:

| Mode | What the mouse does |
|---|---|
| **Level Edit** | Selects, moves, turns and scales objects. You use this most of the time |
| **Spline** | Edits the points of a curve, such as a road or a cable |
| **Geometry** | Shapes simple geometry in the level |
| **Terrain** | Creates a [voxel world](./voxel-worlds) and manages it |
| **Voxel Sculpt** | Digs into voxel ground and builds on it |
| **Foliage** | Paints plants ([Foliage](./foliage)) |
| **Navigation** | Shows and tests where [NPCs](./npcs) can walk |
| **Fluid** | Outlines and sizes [fluids](./fluids), and shows where a liquid will rest |

Some things need no mode. In **Level Edit**, a selected object shows handles for its colliders, its water volume or its decal box, and the level toolbar has the buttons for a river on a spline and for painting a [tilemap](./tilemaps).

The plugins of your project add most of the modes, so a mode is missing when its plugin is disabled. If the mouse does not do what you expect, look at this menu first.

![The tool mode menu](/docs/assets/editor-tour/02-tool-modes.webp)

## Creating objects

The **Create** menu adds an object to the level. You can add empty objects and folders, cameras, characters, lights, basic shapes, a sky, wind and 2D objects.

![The Create menu](/docs/assets/editor-tour/03-create-menu.webp)

## Tools and View

The **Tools** menu in the menu bar opens windows for looking into your project and working on it. They include the profiler, memory and scene inspectors, the Git Manager, a terminal and the audio mixer.

![The Tools menu](/docs/assets/editor-tour/04-tools-menu.webp)

The **View** menu opens panels such as File Explorer and Problems, and the Command Palette. It also controls full screen and zoom.

![The View menu](/docs/assets/editor-tour/05-view-menu.webp)

The **Command Palette** lets you find an action by its name, so you do not have to remember which menu holds it.

![The command palette](/docs/assets/editor-tour/07-command-palette.webp)

## Project files

To show or hide the files of your project, click **Files** at the bottom left or press **Ctrl+Space**. Double-click a folder to open it, or double-click a file to open its editor.

![The Files drawer](/docs/assets/editor-tour/06-files.webp)

To find a file, type part of its name in **Filter files**. To see one type of file only, click the filter button beside it and choose the type. Folders stay visible, so that you can still open them. Choose **All types** to see everything again.

You can rename and move files here while they are open in the code editor, and its tabs follow. A file that is open in another editor keeps its name. If you try to rename or move it, or a folder that contains it, a message names the file to close first.

Levels, classes, assets, settings and scripts can name a file by its path. When you rename or move the file, or a folder it is in, the editor writes the new path into all of them. A message then says how many files it updated. Two cases need something from you:

- **A document that uses the file is open.** A level with unsaved changes has to be saved first. In any other editor, close the tab first. Otherwise the next save would bring the old path back. A message names the document.
- **A file could not be updated.** A message lists such files, and you change the path in them yourself.

Only paths written in full are found. A path that a script puts together while the game runs keeps its old name.

### Find where a file is used

Before you change or delete a file, you can check what depends on it. Right-click the file or folder and choose **Show References**. **Used by** lists the files of your project that name it, and **Uses** lists the files it names. Click a file in either list to see it in the drawer.

If you delete something that other files still use, the editor lists those files first. Choose **Delete Anyway** to continue, or cancel. A deleted file goes to the project's trash, and **Ctrl+Z** brings it back.

The editor reads the files of your project to build these lists. A file name that a script puts together while the game runs is not found. Changes that you have not saved yet are not seen either.

## The code editor

The code editor opens scripts and other text files. The list on its left shows the files of the project. Files and folders whose names start with a dot, such as `.gitignore`, are hidden until you click **Show hidden files** above the list. The `.git` folder is never shown.

These keys work on whole lines, and they are also in the **Edit** menu:

| Keys | What they do |
|---|---|
| Ctrl+/ | Comment or uncomment the lines |
| Alt+Up, Alt+Down | Move the lines up or down |
| Shift+Alt+Up, Shift+Alt+Down | Copy the lines above or below |
| Ctrl+Shift+K | Delete the lines |

Alt+Z, or **View > Word Wrap**, wraps long lines at the width of the editor. When you type an opening bracket or quote, the editor adds the closing one, and it marks the partner of the bracket at the caret. To turn either setting on or off for good, see **Code Editor > Display** in the editor settings. The same page sets a ruler, a line at the width you want to keep to, and **Code Editor > Saving** can format and tidy files as you save them. A project's `.editorconfig` wins over these settings.

If another program changed a file after you opened it, saving it asks whether to overwrite the file, load it again from disk, or cancel.

## Keeping changes made during Play

Clicking Stop puts the level back as it was when you clicked Play. To keep what changed on some objects, select them while the game runs and choose `Edit > Keep Play Changes`. Pulsar remembers those objects as they are at that moment and applies them after Stop, as one step that you can undo.

- Only the selected objects are kept, not the objects under them in the hierarchy.
- An object that the game created cannot be kept.
- An object that the game moved under another parent keeps its old position, rotation and scale.
- To keep a later state of an object, choose the command again.
- The command does not work in a shared session yet.

Edits that you make while the game runs have their own undo history, which ends when you click Stop.

## Getting unsaved work back

If the editor or a game that runs inside it crashes, open the project again and then the level you were working on. When the level had changes that were not saved, Pulsar asks **Restore unsaved changes?** and says how old its copy is.

- **Restore** opens the level with the changes. They are still not saved, so look at the level and then save it.
- **Cancel** opens the level as it was last saved.

Pulsar asks once for each copy. If you cancelled by mistake, the copy is still in `.pulsar/recovery/`, in a folder named after the level and ending in `.kept`. It stays there until Pulsar offers a newer copy of that level.

While a level has unsaved changes, Pulsar writes a copy of it every two minutes, and once more when you click Play. The level file itself changes only when you save. To choose another interval, or to turn the copies off, open **Editor Settings** and go to **Autosave**. Each level's copy is in its own folder in `.pulsar/recovery/`, and a level that you have never saved is in `untitled`. Saving the level, or discarding its changes, removes the copy.

Keep these limits in mind:

- **Only levels are copied.** Unsaved changes in the code editor and other editors are not.
- **The undo history is not kept.**
- **Unsaved changes to a navigation mesh are not copied.** Save after you edit one.
- **Changes made while the game runs are not copied.** They go away when you click Stop, except for those you keep.
- **A copy older than the level file is not offered**, for example after you restored the file from version control.

## Opening a project for the first time

The first time you open a project on a computer, Pulsar asks **Do you trust this project?** before it loads anything from it. A project can bring code and tools that run on your computer, so choose **Trust and open** only when you know where the project came from. **Don't open** leaves it as it is. Pulsar remembers your answer and does not ask again for that project.

## Opening a project with another version of Pulsar

Pulsar notes in the project which version last opened it, in `.pulsar/engine.toml`. Commit that file with the project.

When you open the project with a different version, Pulsar asks before it does anything. **Back up and open** copies the project to `.pulsar/backups/` and then opens it. **Don't open** leaves the project as it is. A project that has no note yet is copied without asking.

To go back to a backup, close Pulsar and copy the files from the backup folder over your project. Files that the newer version added stay until you delete them. A project with a linked folder cannot be backed up: Pulsar says so and lets you open it without a backup. Up to three backups are kept, as long as they take no more than 20 GB together. The newest one always stays. A large project needs that much free disk space for each one.

## The View menu of the level toolbar

The level toolbar has a **View** menu of its own. It turns the grid, bloom and the performance overlay on and off. **Toggle Wireframe** shows only the edges of objects, and **Toggle Lighting** shows their colours without light. Choose the same item again to go back.

**Toggle Bounds** draws a box around each selected object and the objects under it. The box turns and stretches with the object.

**Isolate Selection** shows the selected objects, and the objects under them, without the rest of the level. Lights, the sky and other objects that draw no shape of their own stay, so that what you look at is still lit. The level itself does not change: nothing is marked as unsaved, and a game you play shows everything. Choose the item again, or press **Isolated view: show everything** at the top of the viewport, to come back.

**Viewport controls** and **Camera controls** show or hide the small toolbars in the viewport.

## Panel layouts

**View ▸ Panel Layouts** keeps arrangements of the panel column on the right: how wide it is, whether it is open, how it is split and which panels share a group.

- **Save Current Layout…** asks for a name. A name already used is replaced.
- Pick a name to arrange the column that way. **Default** puts it back as the editor starts.
- **Delete Layout** removes one.

Saved layouts are yours, so every project offers them. A layout does not hold the viewports, a tool mode's panel on the left or a panel you popped out into its own window. The editor starts with the default arrangement, so pick your layout again after a restart.

## Viewport overlays

An **overlay** is information or a control drawn on top of the 3D view. The **Overlays** menu turns on readouts such as performance, render statistics and warnings, and the camera controls bar.

The same menu sets how sharply that viewport draws. **Resolution: 100%**, **75%**, **67%**, **50%** and **33%** draw the picture at that share of the viewport's width and height and scale it up. A split viewport has its own choice, so a large view can stay sharp while small ones draw fast. With none checked, the viewport follows the project's graphics settings.

![The Overlays menu](/docs/assets/editor-tour/08-overlays-menu.webp)

## Moving the camera

The table lists how to move the viewport camera with the mouse and keyboard.

> These controls are taken from the editor's source. They were not exercised while writing this page.

| Input | Action |
|---|---|
| Hold the right mouse button and move | Look around |
| W A S D while holding the right button | Fly forward, left, back, right |
| E or Space / Q or Ctrl while holding the right button | Fly up / down |
| Shift while flying | Fly faster |
| Mouse wheel while holding the right button | Change the fly speed |
| Drag with the middle button | Pan |
| Mouse wheel in an orthographic view | Zoom |

An **orthographic view** is a view without perspective, so distant objects look as large as near ones. A right click without dragging or flying opens the context menu of the viewport.

The **Viewport** page of **Editor Settings** has **Look Sensitivity**, **Camera Smoothing** (how much the fly camera eases into and out of moves and turns: 1 is the usual amount, 0 turns it off), **Near Clip** for the nearest distance the camera draws, and **Far Clip** for how far fog and other distance effects reach. Geometry beyond Far Clip is still drawn, because the perspective camera has no far plane. A change shows at once. Over a planet's terrain the clip planes follow the ground instead.

To look closely at one object, select it and press **F**. The camera keeps its direction and stops at a distance that fits the object and everything under it, so a small object is not a speck and you do not end up inside a large one. An object that is too large to draw whole is shown from 5 kilometres outside the box around it. An object that draws nothing, such as an empty, is shown from 8 metres. Some objects, such as a voxel world, choose their own view.

## Keyboard shortcuts

The table lists the main shortcuts for selecting and transforming objects.

> Taken from the editor's source. Only E and Esc were checked in the running editor.

| Key | Action |
|---|---|
| Q, W, E, R | Select, move, rotate, scale |
| Space | Cycle move, rotate, scale |
| F | Focus the camera on the selection |
| Esc | Deselect |
| Ctrl+A | Select everything |

Shortcuts apply to the viewport. Before you type in a search box, click in the box. Otherwise the letters may switch tools instead.

You can change any of these in the Keyboard Shortcuts window (`Help > Shortcuts`), where the level editor's keys are listed. Delete removes the selection, Ctrl+D duplicates it and Ctrl+S saves the level. On macOS, use Cmd instead of Ctrl.

## Placing objects precisely

A move, turn or stretch steps by the snap values in the viewport toolbar. Only the direction you drag snaps, so an object that sits off the grid stays there on its other axes. Choose **Off** in a snap's list to drag freely.

The button that reads **Local**, **World** or **Parent** (or the X key) chooses which way the move and rotate handles point: along the object, along the world, or along the object's parent. Scale handles always follow the object.

With several objects selected, the pivot button chooses where the handles stand: at the **Average** of the objects, at the middle of their **Bounds**, on the **Active** object (the one you picked last), or **Individual**, which turns and scales each object about itself.

Three more tools put an object exactly where it belongs without typing numbers.

- **Snap to surfaces** is a checkbox under the location snap value in the viewport toolbar. While it is on, moving an object along the ground rests its lowest point on whatever is under it. Dragging the vertical handle still moves it freely. An asset you drag into the level while the box is checked also tilts to stand on the surface where you release it.
- **Vertex snapping** works while you hold V during a move. Grab the object near one of its corners and move the pointer to a corner of another object, and the two corners meet. It works with static meshes.
- **Drop to floor** (the End key, or `Edit > Drop to floor`) lowers each selected object until it stands on what is below it. One undo puts them back.

## Camera bookmarks

A bookmark remembers a view of the level. Press Ctrl and a number from 1 to 9 to store the current view, then press the number alone to fly back to it. Each level has its own nine bookmarks, kept for you alone, and the level must have been saved once. When a shape is selected, the keys 1 to 3 still enter its edit mode.

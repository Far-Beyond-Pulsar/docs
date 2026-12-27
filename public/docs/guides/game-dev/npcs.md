---
title: "NPCs and Navigation"
description: "Place a guard, build a navmesh and follow what its behavior is doing"
category: "game-dev"
position: 21
icon: "Bot"
---

# NPCs and navigation

An NPC is driven by a **behavior**: a tree that picks what to do. It walks on a **navmesh**, a map of the ground it can stand on, built from your level's colliders.

## Before you start

You need a level with a flat floor that has a collider and does not move. If you build the floor from a cube, check the collider's size: **half_extents** does not follow the object's scale. For a cube scaled to `0.1, 0.0025, 0.1` and placed at Y `-0.25`, set **ColliderComponent > half_extents** to `10, 0.25, 10`.

## 1. Add a guard

Open **Create** and choose **NPC guard**.

![The Create menu](/docs/assets/npcs/01-create-menu.png)

One click adds the guard, with a body, and a **Navmesh** object. The guard has a patrol route, shown as circles.

![The guard and navmesh](/docs/assets/npcs/02-guard-placed.png)

The guard uses the behavior `plugins/NPCs/behaviors/Guard.behavior`.

## 2. Check the ground

Open the mode menu (it says **Level Edit**) and choose **Navigation**.

![The mode menu](/docs/assets/npcs/03-tool-mode-menu.png)

The navmesh is drawn in blue. Choose **Test path** and drag from one place to another. The panel shows the way and its length.

![Testing a path](/docs/assets/npcs/04-test-path.png)

If it says the start is not on walkable ground, check the floor's collider.

## 3. Play

Press Play. The guard walks its patrol route.

![The guard patrolling](/docs/assets/npcs/05-playing-patrol.png)

Click the game view, then press **F9** to draw what the guard is doing and the way it is going.

![Debug drawing](/docs/assets/npcs/06-debug-draw.png)

**Esc** releases the mouse.

## 4. Look inside the behavior

Open `Guard.behavior`. The tree reads as a list of choices. The **Memory** tab holds what the NPC knows, here `Target`, `Noise` and `Route`.

![The behavior editor](/docs/assets/npcs/07-behavior-editor.png)

While the game runs, click **Watch** and pick **Guard**. The active card lights up, and the others say why they are not running, for example "Fight needs Target is set". Select a card to see its conditions and limits.

![Watching a running guard](/docs/assets/npcs/08-watching.png)

**Add node** lists what you can add: the ways to order cards (Selector, Sequence, Together, Pick One) and the tasks, such as Move To, Follow Route and Wander.

![The node list](/docs/assets/npcs/09-add-node.png)

## Reference

- Ready-made behaviors in `plugins/NPCs/behaviors/`: Wander, Patrol, Guard, Chase, Flee.
- Components: AiController, NavAgent, Senses, Noticeable, PatrolRoute, NpcGroup, Navmesh, NavArea, NavLink.
- **Project Settings > Plugins > NPCs > Time for NPCs (ms per frame)** sets the time budget.

## Known limits

- Only ground that stands still is walkable. Triggers and anything carried by a moving body or a character are not.
- A collider that names a mesh file is not ground.
- **Test path** shows length, not travel time.
- Crossing a nav link plays no animation.
- Senses and routes are drawn for a selected NPC but cannot be dragged.
- An idle NPC that is pushed aside does not walk back.
- **Watch** works for a game on this machine only.

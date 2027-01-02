---
title: "NPCs and Navigation"
description: "Place a guard, build a navmesh and follow what its behavior is doing"
category: "game-dev"
position: 21
icon: "Bot"
---

# NPCs and navigation

A non-player character (NPC) is a character that the game controls. This guide places a guard that patrols a floor, checks where the guard can walk and shows how to see what it is deciding.

Two things work together. A **behaviour** is a tree of choices that picks what the NPC does. A **navmesh** is a map of the ground that the NPC can stand on. The navmesh is built from the colliders in your level. A **collider** is the solid shape that physics gives an object.

## Before you start

You need a level with a flat floor that has a collider and does not move. Without such a floor there is no ground for the navmesh to cover.

If you build the floor from a cube, check the size of the collider, because **half_extents** does not follow the scale of the object unless **Scale With Object** is on. The half extents of a box are half of its width, height and depth. For a cube scaled to `0.1, 0.0025, 0.1` and placed at Y `-0.25`, set **ColliderComponent > half_extents** to `10, 0.25, 10`.

## 1. Add a guard

Open **Create** and choose **NPC guard**.

![The Create menu](/docs/assets/npcs/01-create-menu.webp)

One click adds the guard, with a body, and a **Navmesh** object. The guard has a patrol route, shown as circles.

![The guard and navmesh](/docs/assets/npcs/02-guard-placed.webp)

The guard uses the behaviour `plugins/NPCs/behaviors/Guard.behavior`.

## 2. Check the ground

Check the ground before you play, so that you know the guard has somewhere to walk. Open the mode menu (it says **Level Edit**) and choose **Navigation**.

![The mode menu](/docs/assets/npcs/03-tool-mode-menu.webp)

The editor draws the navmesh in blue. Choose **Test path** and drag from one place to another. The panel shows the way between them and its length.

![Testing a path](/docs/assets/npcs/04-test-path.webp)

If the panel says that the start is not on walkable ground, check the collider of the floor.

To change the route or the senses of a guard, choose **Adjust** in the same panel and select the guard. Then drag a point of its route, or the edge of how far it sees or hears.

## 3. Play

Press **Play**. The guard walks its patrol route.

![The guard patrolling](/docs/assets/npcs/05-playing-patrol.webp)

To see what the guard is doing and the way it is going, click the game view and press **F9**.

![Debug drawing](/docs/assets/npcs/06-debug-draw.webp)

Press **Esc** to release the mouse.

## 4. Look inside the behavior

Open `Guard.behavior`. The tree reads as a list of choices, and each choice is shown as a card. The **Memory** tab holds what the NPC knows, here `Target`, `Noise` and `Route`.

![The behavior editor](/docs/assets/npcs/07-behavior-editor.webp)

To find out why the guard does something, watch it while the game runs. Click **Watch** and pick **Guard**. The active card lights up. The other cards say why they are not running, for example "Fight needs Target is set". Select a card to see its conditions and limits.

![Watching a running guard](/docs/assets/npcs/08-watching.webp)

**Add node** lists what you can add to the tree. Some nodes order the cards below them: Selector, Sequence, Together and Pick One. Others are **tasks**, the things the NPC does, such as Move To, Follow Route and Wander.

![The node list](/docs/assets/npcs/09-add-node.webp)

## 5. Make an NPC that flies or swims

A bird, a drone or a fish uses the same behaviours as a guard on foot. Only its way of moving is different, and it needs no navmesh.

1. Select the NPC and remove its **Character** component. A character always walks, so an NPC that has one cannot fly.
2. On its **Nav Agent**, set **Movement** to **Flying** or **Swimming**.
3. Set **Walk Speed** and **Run Speed** to how fast it should fly or swim, in metres per second.
4. Put the points of its patrol route in the air or under water, and press **Play**.

The NPC goes over and round what is in its way and keeps clear of others. It also sees doors and lifts that a script moves, so it looks for another way when a door is closed and goes through when the door is open. A swimmer stays completely under the surface of the water, and the current of a simulated fluid carries it: it is faster down a river than up it. **Leans** says how many degrees its nose goes up and down with its way; 0 keeps it level, which suits a drone.

## 6. Let an NPC cross water

An NPC on foot walks into a lake, swims where it cannot stand, and walks out on the other side. You do not have to set anything up.

1. Put a water volume in the level, and check that at least one shore is no steeper than the NPC can walk.
2. In Navigation mode, look at the navmesh. Deep water has a colour of its own.
3. Use **Test path** from one shore to the other. The way goes through the water when walking round it is more than three times as far.
4. On the **Nav Agent**, set **Swim Speed** in metres per second.

Where a simulated fluid flows, the current carries the NPC while it swims. If the current is faster than its **Swim Speed**, the NPC drifts away and gives up its trip.

To change how much NPCs avoid water, open **Bodies and ground** in the Navigation panel and change the cost of **Deep water**. For each body you can also choose what it does **In deep water**: it swims, stays out, or walks along the bed. Choose **Stays out** for vehicles.

The events **Started Swimming** and **Stopped Swimming** of the Nav Agent tell a Blueprint when to change the animation. An NPC cannot climb out over a high quay, so put a Nav Link there.

## 7. Let an NPC drive

An NPC can drive a vehicle with the same behaviours that it uses on foot. See [Vehicles](./vehicles) for how to build the car and add a driver to it.

## Reference

The list shows what comes with NPCs and where to set the time budget and the navmesh range.

- Ready-made behaviours in `plugins/NPCs/behaviors/`: Wander, Patrol, Guard, Chase, Flee and ArmedGuard. An armed guard without a weapon fetches one first.
- Components for one NPC: AiController, NavAgent, Senses, Noticeable, PatrolRoute and Schedule (what it does at what hour).
- Components for many NPCs: NpcGroup (copies one NPC), Spawner (keeps a number of them alive), Squad (shares memory) and Attitudes (which teams are friends or enemies).
- Components for the level: Navmesh, NavArea, NavLink, ActivitySpot (a place that an NPC takes, such as a bench), SpotSearch (finds a good place) and DayClock (the time of day). A **Time of Day** component shows the same hour and moves the sun with it, as [Lighting and sky](./lighting-and-sky) describes.
- **Project Settings > Plugins > NPCs > Time for NPCs (ms per frame)** sets how many milliseconds of each frame NPCs may use.
- **Project Settings > Plugins > NPCs > Navmesh range (m)** sets how far around the camera and every player a running game loads the saved navmesh. It is 256 m by default. The game also loads it around every NPC.

## Known limits

- Only ground that stands still is walkable. Triggers, and anything carried by a moving body or a character, are not ground.
- A collider whose mesh file cannot be read is not ground.
- **Test path** shows the length of the way and not the travel time.
- Crossing a nav link plays an animation only if you set **Montage Asset** on the link.
- An idle NPC that is pushed aside does not go back, unless **Returns To Place** is on.
- An NPC on foot swims only at the surface. To make it dive or fly, let a script change **Movement** while the game runs.
- **Watch** works only for a game on this machine.

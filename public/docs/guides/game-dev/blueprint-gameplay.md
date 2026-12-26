---
title: "Gameplay with Blueprints"
description: "Health, score, death and respawn, and overlap events"
category: "game-dev"
position: 21
icon: "Gamepad2"
lastUpdated: "2026-12-25"
---

# Gameplay with Blueprints

Common game rules come as components and nodes: health, score, players and respawn. This guide gives a class health and a score, and respawns the player when it dies. Read [Blueprint basics](./blueprint-basics) first.

## 1. Add HealthComponent

Open your class and click **Add Component** in the Components panel. A searchable list opens.

![The component list](/docs/assets/blueprint-gameplay/01-add-component.png)

Type `health` and click **HealthComponent**.

![HealthComponent added](/docs/assets/blueprint-gameplay/02-health-component.png)

Select it to see **Max Health**, **Health**, **Can Be Damaged** and **Spawn Protection** in Properties.

## 2. Add ScoreComponent and the On Died event

Add **ScoreComponent** the same way. Its one setting is **Score**. Then right-click the graph, search `on died` and click **On Died**.

![ScoreComponent and the On Died node](/docs/assets/blueprint-gameplay/03-score-and-on-died.png)

## 3. Add Respawn Player

Right-click the graph and search `respawn player`.

![Finding Respawn Player](/docs/assets/blueprint-gameplay/04-find-respawn.png)

![The Respawn Player node](/docs/assets/blueprint-gameplay/05-respawn-node.png)

## 4. Wire and compile

Drag from **Body** on On Died to **exec** on Respawn Player.

![Connected](/docs/assets/blueprint-gameplay/06-wired.png)

Set **Compile Mode: VM** (gear menu) and click **Compile**.

![Compiled](/docs/assets/blueprint-gameplay/07-compiled.png)

This page checks the graph up to a successful compile. Dying and respawning in a running game was not tested.

## Triggers

Search `overlap` to find the overlap events (group **Events/Physics**, for example **On BeginOverlap** and **On EndOverlap**), and the **Overlap Box** and **Overlap Sphere** queries. Overlap events come from physics: the objects need a physics collider, and the PhysicsComponent has a **Generate Overlap Events** setting. A working trigger volume was not built for this page.

![Overlap nodes](/docs/assets/blueprint-gameplay/08-overlap-nodes.png)

## Score

**Add Points** (ScoreComponent) raises the score.

![Add Points](/docs/assets/blueprint-gameplay/09-add-points.png)

To show the score on screen, see [Game UI](./game-ui).

## Spawning

**Respawn Player** and **Set Spawn Point** control where players come back. No node that creates a new object of a class during the game was found in this build.

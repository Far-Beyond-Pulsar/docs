---
title: "Gameplay with Blueprints"
description: "Health, score, death and respawn, and overlap events"
category: "game-dev"
position: 21
icon: "Gamepad2"
lastUpdated: "2026-12-29"
---

# Gameplay with Blueprints

Many games need the same rules, such as health, score, players and respawning. Pulsar provides these as ready-made components and nodes, so you do not have to build them yourself. This guide gives a class health and a score, and respawns the player when it dies. Read [Blueprint basics](./blueprint-basics) first.

Picture a player who walks onto spikes. This is what should happen:

1. The spikes notice that the player touches them.
2. They take away some of the player's health.
3. When the health reaches 0, the player dies.
4. The player appears again at the start.

Each line is one piece of the engine: an overlap event, damage, the **On Died** event and the **Respawn Player** node. The numbered steps below build the last two, and "Triggers" explains the first.

A **class** is a Blueprint that describes a kind of object. A **component** is a part you add to it that gives it data and abilities. A **node** is a step in the class's graph.

## 1. Add HealthComponent

A **HealthComponent** holds hit points and reports when they run out. Open your class and click **Add Component** in the Components panel. A searchable list opens.

![The component list](/docs/assets/blueprint-gameplay/01-add-component.webp)

Type `health` and click **HealthComponent**.

![HealthComponent added](/docs/assets/blueprint-gameplay/02-health-component.webp)

Select the component to see its settings in Properties:

| Setting | Meaning |
|---|---|
| Max Health | The most health the object can have |
| Health | What is left. At 0 the object is dead and takes no damage or healing until it is revived |
| Can Be Damaged | When off, damage does nothing. Healing still works |
| Spawn Protection | Seconds after play begins, or after a revive, in which damage does nothing. 0 turns it off |

## 2. Add ScoreComponent and the On Died event

A **ScoreComponent** holds points. Add it the same way. Its one setting is **Score**.

An **event** is a node that starts part of the graph when something happens. **On Died** fires when health reaches 0. Right-click the graph, search `on died` and click **On Died**.

![ScoreComponent and the On Died node](/docs/assets/blueprint-gameplay/03-score-and-on-died.webp)

## 3. Add Respawn Player

To bring the player back, right-click the graph and search `respawn player`.

![Finding Respawn Player](/docs/assets/blueprint-gameplay/04-find-respawn.webp)

Click the result to add the node.

![The Respawn Player node](/docs/assets/blueprint-gameplay/05-respawn-node.webp)

## 4. Wire and compile

The pins named **Body** and **exec** carry the order in which nodes run. Drag from **Body** on On Died to **exec** on Respawn Player. Respawn Player then runs when On Died fires.

![Connected](/docs/assets/blueprint-gameplay/06-wired.webp)

Set **Compile Mode: VM** (gear menu) and click **Compile**. VM stands for virtual machine. The other mode, Rust, fails for a class with an event.

![Compiled](/docs/assets/blueprint-gameplay/07-compiled.webp)

This page checks the graph up to a successful compile. Dying and respawning in a running game was not tested.

## Triggers

The spikes need to know that the player is there. A **trigger** is an area or object that reacts when something enters or leaves it. To find the overlap events, search `overlap`. They are in the group **Events/Physics**, for example **On BeginOverlap** and **On EndOverlap**. The same search finds the **Overlap Box** and **Overlap Sphere** queries.

For the spikes, connect **On BeginOverlap** to the node **apply_damage**. Its **target** is the object that entered, which the event gives you as **other**, and its **amount** is how much health the spikes take. The HealthComponent of the player hears the damage and does the rest.

Overlap events come from physics. The objects therefore need a physics collider, which is the shape that physics uses for an object. The PhysicsComponent has a **Generate Overlap Events** setting. A working trigger volume was not built for this page.

![Overlap nodes](/docs/assets/blueprint-gameplay/08-overlap-nodes.webp)

## Score

The **Add Points** node of ScoreComponent raises the score. A negative number lowers it. A coin, for example, is a trigger whose **On BeginOverlap** leads to Add Points with the value 1.

![Add Points](/docs/assets/blueprint-gameplay/09-add-points.webp)

To show the score on screen, see [Game UI](./game-ui).

## Spawning

**Respawn Player** and **Set Spawn Point** control where players come back. No node that creates a new object of a class during the game was found in this build.

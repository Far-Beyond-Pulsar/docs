---
title: "Sample Games"
description: "Play three small finished games, read how they work and start your own from one"
category: "game-dev"
position: 3
icon: "Gamepad2"
lastUpdated: "2027-01-01"
---

# Sample games

A finished game shows how the parts of the engine fit together. Pulsar has three small ones, which come with the editor and are in the `assets/examples` folder of its repository. This page shows how to run them, how two of them work and how to start your own game from one.

| Sample | Folder | What you do in it |
|---|---|---|
| Coin Run | `coin_run` | Collect five coins in an arena and keep off the lava |
| First Person | `first_person` | Throw three switches to open a door, then walk out |
| 2D Platformer | `platformer_2d` | Run and jump in a side view, collect four gems and reach the flag |

The scripts of all three are written in TypeScript. You do not need to write or build Rust code to play them.

## Run a sample

A downloaded editor holds the three samples in an `examples` folder beside the program. In the macOS app, the folder is in `Pulsar.app/Contents/Resources`. Releases up to 0.3.3 do not have it.

The editor writes into a project that it opens, so copy the sample to a folder of your own first. Then pass the folder of the copy to the editor and press **Play**. On Windows the program is `pulsar_engine.exe`.

```bash
./pulsar_engine --project-path <your copy of examples/first_person>
```

From a source checkout, the samples are in `assets/examples`. In the folder of the repository, run this command and press **Play**. It builds the editor with every plugin linked into it, so it needs [`just`](https://github.com/casey/just). A plain `cargo run` does not build the plugins.

```bash
just run-linked --project-path assets/examples/first_person
```

To start your own game, copy the folder of a sample somewhere else and open the copy. Coin Run describes itself in the `README.md` file in its folder.

## First Person

You walk with **W**, **A**, **S** and **D** and look with the mouse. **E**, or the left face button of a gamepad, uses the switch in front of you.

Two components make a switch work. The engine's default character has an **InteractorComponent**, which finds the nearest usable object in front of it, shows its prompt and uses it when you press the key. Each switch has an **InteractableComponent**, which marks it as usable and holds the text of the prompt. The sample therefore has no character class or input files of its own.

| File | What it does |
|---|---|
| `scene/default.level` | The room, the switches, the door and the way out |
| `src/classes/Rules/class.ts` | Counts the switches and writes the HUD |
| `src/classes/Switch/class.ts` | Drops the switch and stops it from being used again |
| `src/classes/Door/class.ts` | Counts the thrown switches and slides the door up |
| `src/classes/Exit/class.ts` | Wins the match when the player reaches it |

The door moves, so its rigid body is **Kinematic**. A kinematic body follows the position that a script writes, and its collider goes with it. A **Static** body does not move.

To try a change, add a fourth switch. Duplicate one in the level and set `needed` to 4 in both `Rules` and `Door`.

## First Person in Blueprint

This sample is the First Person game with its four classes made as visual scripts instead of TypeScript. It does not come with the editor yet. It is in the `assets/examples/first_person_blueprint` folder of the [engine's repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native). Open a class in its `classes` folder to see the graph.

The folder also holds the same four classes written in Rust, in `rust_reference/classes.rs`, and its `README.md` file lists the Rust call for each node.

## 2D Platformer

You walk with **A** and **D** or the left stick, and jump with **Space**. Falling into the gap starts the level again.

The level is a `.level2d` file, which the editor shows from the side. Every picture in it is a **sprite** (a flat image) with a tint and no image file. Nothing here uses tilemaps: each piece of ground is one sprite with a box collider.

The hero is one object with several components. **Character2DComponent** walks and jumps, and keeps the camera on the hero inside the limits of the level. **PlayerInputComponent** names the input mapping of the default character, so the hero needs no input files of its own.

| File | What it does |
|---|---|
| `scene/default.level2d` | The ground, the ledges, the gems, the flag and the hero |
| `src/classes/Hero/class.ts` | Passes the move and jump actions to the character |
| `src/classes/Gem/class.ts` | Gives a point to what touches it and goes away |
| `src/classes/Mover/class.ts` | Moves the platform over the gap |
| `src/classes/Pit/class.ts` | Starts the level again when the hero falls in |
| `src/classes/Flag/class.ts` | Wins the match when the hero has four gems |
| `src/classes/Rules/class.ts` | Writes the HUD and restarts after a win |

To try a change, make the hero jump higher. Select it in the level and raise **Jump Speed** on its **Character2DComponent**.

## Outpost

Outpost puts many parts of the engine in one small level: voxel ground, a guard that walks about on it, a crate that falls onto it, sounds and scripts. Walk to the three beacons to light them. Walk with **W**, **A**, **S** and **D** and look with the mouse. **F1** looks around as a spectator, and **F1** again goes back. This sample does not come with the editor. It is in the `assets/examples/outpost` folder of the [engine's repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native).

## Portal Walk

A **portal** is a rectangular opening that shows what is on the other side of its partner. This sample does not come with the editor. It is in the `assets/examples` folder of the [engine's repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native). In its `portal_walk` folder, you walk into the portal in the first room, arrive in a second room a hundred metres away and reach the green pad. Walk with **W**, **A**, **S** and **D** and look with the mouse.

Each opening is an object with a **PortalComponent**. The two are a pair because they have the same **Link ID**. A portal is looked at from its local -Z side, so the sample turns the first one to face you.

## Long Road

Long Road joins three levels without a loading screen: a valley, a canyon and an ice field. It does not come with the editor. It is in the `assets/examples/long_road` folder of the [engine's repository](https://github.com/Far-Beyond-Pulsar/Pulsar-Native). Follow the road through the tunnels to the green pad. Walk with **W**, **A**, **S** and **D** and look with the mouse.

Each level uses [level streaming](/docs/engine-dev/scene-data/level-streaming), so only what is near you is in the world: a tree or a rock from about 96 m, and the larger pieces of ground from further away. Three things hide the change from one level to the next:

- `Pulsar/project.json` sets `loading_screen` to `false`. A level then plays on while the next one is read.
- The tunnel at the end of a level looks the same as the tunnel at the start of the next one. Walls that stand across it hide what is outside.
- A trigger in the middle of the first tunnel calls **Load Level**, and the player starts in the middle of the second one.

You can still notice the change. The game stands still for a moment while the objects of the new level are made, and you are put back a few steps if you walked on past the trigger. To add a level of your own, copy `scene/canyon.level`, set `next` on its gate, and add its name to `levels` in `Pulsar/project.json`.

## Two Zones

This sample is one multiplayer world that two servers share. It does not come with the editor. It is in the `two_zones` folder of `assets/examples` in the engine's repository, and it needs a source checkout, because you build a dedicated server for it.

The file `zones.json` cuts the level at the yellow line, and each side has its own server. The red drone floats across the line on its own and moves to the other server as it goes, and so does your character when you walk after it. The `README.md` file in the folder gives the commands. How servers share a world is described in [Multiplayer](/docs/engine-dev/multiplayer/multiplayer-game).

## Interior Room

This sample is not a game. It is one furnished room for judging materials, lighting, shadows and temporal quality, and it does not come with the editor either. It is in the `interior_room` folder of `assets/examples`. Balls of metal and paint stand on a shelf at four roughnesses, two walls in strong colours face a white one, and the sun comes through a slatted window beside a floor lamp and a ceiling panel. The `README.md` file in the folder says what to look at.

## Dense Rocks

This sample checks virtual geometry, which draws very detailed meshes with only as many triangles as their size on screen needs. It is in the `dense_rocks` folder of `assets/examples` and does not come with the editor. A field of 480 rocks holds about 39 million source triangles. The rock meshes were generated for the sample, so you may ship them. The `README.md` file in the folder says what to check.

## Planet Tour

This sample is a fixed walk over a voxel planet, for comparing the picture and the frame time from one version to the next. It is in the `planet_tour` folder of `assets/examples` and does not come with the editor. The level saves its seed, its camera and 39 brush edits: a crater, a trench, a tower and a gate. The `flights/tour.json` file moves the camera along the same 160 m path on every run. The `README.md` file in the folder gives the commands.

## What was not tried

The two new samples were written without running them in the editor. An automated test packages each one and plays part of it without a window. It does not check how the samples look, and it does not reach the flag or the gap of the 2D Platformer.

The Portal Walk sample was also written without running it in the editor. Its test walks through the portal and reaches the pad without a window, so nobody has checked how the portal looks.

The Long Road sample was written without running it in the editor too. Its test visits all three levels and reaches the pad without a window. At the gates it loads the levels as a game in a window does, and the game stood still for about 0.2 seconds in a build without optimisation. Nobody has checked how the tunnels look.

The Two Zones sample is tested with two servers, a gateway and a player in one program. Nobody has played it on a screen.

The Interior Room sample was made with pictures from a software renderer on Linux. Nobody has looked at it on a graphics card, and its temporal quality needs a moving camera to judge.

The Dense Rocks sample was also made with a software renderer. Its frame rate and the way detail arrives while you move have not been checked on a graphics card.

The Planet Tour sample was made with a software renderer. Its camera path has not been flown on a graphics card.

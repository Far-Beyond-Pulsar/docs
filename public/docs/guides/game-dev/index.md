---
title: "Game Development"
description: "Step-by-step guides to making a game with Pulsar"
category: "game-dev"
position: 1
icon: "BookOpen"
lastUpdated: "2026-12-30"
---

These guides take you step by step through making a game with Pulsar. Each one makes something small that you can see working, and explains the ideas on the way. Screenshots are taken at 1920×1080.

If you are new, read the first two guides under "Building levels", then [Physics and collisions](./physics-and-collisions) and [Blueprint basics](./blueprint-basics). The rest can be read in any order.

## Building levels

1. [Editor tour and navigation](./editor-tour): what each part of the window is for
2. [Your first level](./first-level): a floor, a sun and a box
3. [Importing models](./importing-models): bring in a model made in a 3D tool
4. [Materials](./materials): change how a surface looks
5. [Lighting and sky](./lighting-and-sky): a sun, a sky and changing weather
6. [Bake lighting](./baked-lighting): light that bounces, computed in advance
7. [Colour tables](./colour-tables): give the picture a finished look
8. [Foliage](./foliage): grow grass over a level
9. [Voxel worlds](./voxel-worlds): ground and planets that players can dig into
10. [Fluids](./fluids): ponds, pumps, buckets and fire
11. [Paths and splines](./splines): lifts, patrol routes and other movement along a path
12. [Tilemaps](./tilemaps): paint a 2D level from small pictures

## Scripting and game systems

- [Sample games](./sample-projects): three small finished games to read and start from
- [Blueprint basics](./blueprint-basics): make a class without writing code
- [Gameplay with Blueprints](./blueprint-gameplay): health, score and respawning
- [Structs and enums](./structs-and-enums): your own data types for scripts
- [Scripts in TypeScript](./typescript-scripts): make a class in TypeScript, with arrays, maps and shared code
- [Writing game code in Rust](../rust-game-code): the same as code
- [Hot reload](./hot-reload): change that code while the game runs
- [Input actions and mappings](./input-actions): connect keys and buttons to your game
- [Game UI and HUD widgets](./game-ui): show a score or a health bar
- [Translate your game](./translate-your-game): show it in several languages
- [Switching cameras](./switching-cameras): move the view smoothly from one camera to another
- [World component actions](./world-actions): drive water, decals, portals and wind
- [Audio](./audio): play sounds that vary
- [Save games](./save-games): save points and a Continue button

## Characters and shipping

- [Animation](./animation): bring a rigged character to life
- [NPCs](./npcs): a guard that patrols
- [Profiling and the Problems panel](./profiling-and-problems): find out what is wrong or slow
- [Project settings](./project-settings): choose what the game starts with
- [Upscaling and frame rate](./upscaling): make it run faster
- [Graphics options menu](./graphics-options): let players choose window and quality
- [Build and package your game](./build-and-package): make something that others can run
- [Steam](./steam): achievements, the overlay and cloud saves
- [Before you run a public server](./public-server): what a server trusts and what to keep private
- [Upgrading your project](./upgrading): move to another version of Pulsar safely

## Driving and physics

- [Physics and collisions](./physics-and-collisions): make objects fall and bounce
- [Vehicles](./vehicles): build a car
- [Force feedback from Blueprints](./force-feedback): shake a gamepad or push a steering wheel
- [Racing game tutorial](./racing-tutorial): put all of these together

## Sample projects

The engine repository has sample projects in `assets/examples`, such as `coin_run`, a small complete game. No sample project is a multiplayer game, so none shows two players or a move between servers. No sample combines characters that the computer controls, voxel ground and sound either.

---
title: "Game Code and Gameplay"
description: "An introduction to how games are written and run in the engine, from scripting languages and traits to saving, animation and 2D."
order: 5
icon: "Gamepad2"
collapsed: true
---

This section explains how a game is written and how it runs. The pages build on one another, so reading them roughly in the order below works well.

A game's behavior is written in scripts. The [script languages](/docs/engine-dev/gameplay/script-languages) page explains how a language, such as Blueprints or TypeScript, becomes a scripting language of the engine, and how its language server works. Scripts and native components talk to each other through named contracts, which the [traits](/docs/engine-dev/gameplay/traits) page describes together with the gameplay roles that say what a class can be in a level.

To see a game run, read [Gameplay: Build & Run, role spawning, the player character](/docs/engine-dev/gameplay/gameplay), which follows the path from the Build button to a character moving in a level and covers input latency. The [gameplay framework](/docs/engine-dev/gameplay/gameplay-framework) page then shows how a whole game loop (health, score, winning, losing and interaction) can be made from Blueprints alone. Progress is kept by [saved games](/docs/engine-dev/gameplay/save-games), which also covers what a dedicated server keeps.

Several pages cover particular kinds of game content. [NPCs](/docs/engine-dev/gameplay/npcs) explains behavior trees, navigation meshes and senses for characters the computer plays. [Animation](/docs/engine-dev/gameplay/animation) covers animation assets, graphs, montages, retargeting and the runtime, and [motion capture](/docs/engine-dev/gameplay/mocap) explains how to record performances that become animations. For flat games, [2D levels, sprites and lighting](/docs/engine-dev/gameplay/2d) describes the 2D pipeline (tilemaps are not built), and the [sprite editor](/docs/engine-dev/gameplay/sprite-editor) page explains the tool for drawing and animating sprites.

## Plans and records

These are not kept as descriptions of the engine today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [docs/rust-game-code](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/docs/rust-game-code.md) | Ref | For game developers: writing a game in Rust |
| [GAME_PERFORMANCE_LOG](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/GAME_PERFORMANCE_LOG.md) | Record | The built game measured: what was slow, what fixed it, what stayed open |

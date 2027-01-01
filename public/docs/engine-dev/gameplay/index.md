---
title: "Game Code and Gameplay"
description: "An introduction to how games are written and run in the engine, from scripting languages and traits to saving, animation and 2D."
order: 5
icon: "Gamepad2"
collapsed: true
---

This section explains how a game is written and how it runs. The pages build on one another, so reading them roughly in the order below works well.

![A game running inside the level editor, with a guard walking its patrol](/docs/assets/npcs/05-playing-patrol.png)

*A game running in the editor with Play in Editor.*

A game's behavior is written in scripts. The [script languages](/docs/engine-dev/gameplay/script-languages) page explains how a language, such as Blueprints or TypeScript, becomes a scripting language of the engine, and how its language server works. Scripts and native components talk to each other through named contracts, which the [traits](/docs/engine-dev/gameplay/traits) page describes together with the gameplay roles that say what a class can be in a level.

A cutscene or tutorial takes over parts of the game for a while, and [staging a cutscene](/docs/engine-dev/gameplay/cutscenes) explains how.

To see a game run, read [Gameplay: Build & Run, role spawning, the player character](/docs/engine-dev/gameplay/gameplay), which follows the path from the Build button to a character moving in a level and covers input latency. The [gameplay framework](/docs/engine-dev/gameplay/gameplay-framework) page then shows how a whole game loop (health, score, winning, losing and interaction) can be made from Blueprints alone. Progress is kept by [saved games](/docs/engine-dev/gameplay/save-games), which also covers what a dedicated server keeps. A game can show its texts in several languages, which [translated games](/docs/engine-dev/gameplay/localization) explains.

Several pages cover particular kinds of game content. [NPCs](/docs/engine-dev/gameplay/npcs) explains behavior trees, navigation meshes and senses for characters the computer plays. [Animation](/docs/engine-dev/gameplay/animation) covers animation assets, graphs, montages, retargeting and the runtime, and [motion capture](/docs/engine-dev/gameplay/mocap) explains how to record performances that become animations. For flat games, [2D levels, sprites and lighting](/docs/engine-dev/gameplay/2d) describes the 2D pipeline and tilemaps, and the [sprite editor](/docs/engine-dev/gameplay/sprite-editor) page explains the tool for drawing and animating sprites. [Fluids](/docs/engine-dev/gameplay/fluids) explains how water, lava, smoke and fire are simulated with exact amounts and handed on to be drawn. [Loose ground](/docs/engine-dev/gameplay/loose-ground) explains snow, mud and sand that keep footprints and tracks and slow down whoever wades through them.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Generated models and rigs](/docs/engine-dev/gameplay/generated-models-and-rigging): A feasibility study of making rigged characters with generative models. Nothing in it is built.
- [Performance of a built game](/docs/engine-dev/gameplay/performance): Where a packaged game spends its frame, how to measure it, what was fixed and why, and what is still open.

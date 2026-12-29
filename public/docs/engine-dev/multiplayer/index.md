---
title: "Multiplayer and Collaboration"
description: "How networked games work in Pulsar, and where to read about working together in the editor."
order: 6
icon: "Users"
collapsed: true
lastUpdated: "2026-12-29"
---

Multiplayer in Pulsar means two different things: players sharing a running game, and several developers working together in one project in the editor. This section is mainly about the first.

Read [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game) to learn how a networked game decides who is in charge, what it sends over the network and how it predicts movement. The same page covers dedicated servers, worlds spread across several servers, players in a web browser and voice chat.

## Which page answers your question

Suppose two friends, Ana and Ben, make a racing game.

- They both work on the track **in the editor**. Ana moves a barrier and Ben sees it move. This is a project editing session. [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions) explains how Ben's copy of the project is kept the same as Ana's, and [Live shared editing](/docs/engine-dev/multiplayer/shared-editing) how two people can change one document at once.
- They **race each other** in the finished game. One computer decides who won, and both see the same cars. [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game) explains this.
- The game is a success and 1,000 people want to race. [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing) shows how to find out what a server can take before they arrive.

The two kinds share some ideas, for example that one side has the last word, but almost no code.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions): How several people work in one project in the editor: joining, file sync, trust, settings and what each editor shares.
- [Live shared editing](/docs/engine-dev/multiplayer/shared-editing): How several people change one document at once: the collab crate, scene replication, the net thread, undo and the transport.
- [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing): How to put many headless players on a server with net_bots, what the results mean and the figures measured so far.

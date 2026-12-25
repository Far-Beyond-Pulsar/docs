---
title: "Multiplayer and Collaboration"
description: "How networked games work in Pulsar, and where to read about working together in the editor."
order: 6
icon: "Users"
collapsed: true
---

Multiplayer in Pulsar means two different things: players sharing a running game, and several developers working together in one project in the editor. This section is mainly about the first.

Read [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game) to learn how a networked game decides who is in charge, what it sends over the network and how it predicts movement. The same page covers dedicated servers, worlds spread across several servers, players in a web browser and voice chat.

Shared editing in the editor is described in the plans listed below.

## Design and internals

These pages go deeper into individual systems, including their limits and the choices behind them.

- [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions): How several people work in one project in the editor: joining, file sync, trust, settings and what each editor shares.
- [Live shared editing](/docs/engine-dev/multiplayer/shared-editing): How several people change one document at once: the collab crate, scene replication, the net thread, undo and the transport.
- [Load-testing a multiplayer server](/docs/engine-dev/multiplayer/load-testing): How to put many headless players on a server with net_bots, what the results mean and the figures measured so far.

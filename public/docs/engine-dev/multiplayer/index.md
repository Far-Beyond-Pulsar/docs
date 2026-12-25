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

## Plans and records

These documents are not kept as descriptions of the engine today, so they stay in the engine repository.

| Document | Kind | About |
|---|---|---|
| [MULTIPLAYER_LOAD_TEST](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/MULTIPLAYER_LOAD_TEST.md) | Record | Many players on one server, measured |
| [PROJECT_SESSION_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/PROJECT_SESSION_PLAN.md) | Built | Several people in one project in the editor. Section 7.3 is the session today |
| [MULTIUSER_EDITING_PLAN](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/.agents/MULTIUSER_EDITING_PLAN.md) | Built | The mechanism under it: shared documents, text, undo, state sync (sections 14 to 18) |

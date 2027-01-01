---
title: Feature status
description: Which parts of the Pulsar beta are shipped, experimental, planned or not supported, and where each is described.
order: 6
icon: ListChecks
lastUpdated: "2027-01-01"
---

Code that exists is not the same as a feature you can rely on. This page says how far each part of the Pulsar beta has got, so that you can decide what to build a game on. Each row links to the page that describes the part and its limits.

The page uses four words for the status of a part.

| Status | Meaning |
|---|---|
| **Shipped** | It is built into the beta, and a guide or a developer page describes how to use it. It can still have the limits that its page lists. |
| **Experimental** | The code exists, but it has not been checked from end to end on the hardware it is for, or cannot yet build a game. Do not plan a release on it. |
| **Planned** | A page describes a design, and the code is not built. |
| **Not supported** | The engine does not do this. |

The list is not complete. A part that is missing from it has no status yet, so check its page. Problems in shipped parts are on [Known issues](/docs/getting-started/known-issues).

## Platforms

A platform is a kind of device that a game runs on. [Platform support status](/docs/engine-dev/building/platform-support) records the evidence for each.

| Platform | Status |
|---|---|
| Windows on x86_64 | Shipped. It is the platform of the beta. |
| Linux on x86_64, macOS on Apple Silicon, Android on ARM64 | Experimental. The editor calls this level **Preview**: the code is written but not verified from end to end. |
| iOS, Meta Quest, Web and every other target | Experimental. None has run, or none can build a game yet. |

## Making a game

The rows below are shipped unless the status says otherwise.

Automated tests on Linux run games without a window, with graphics drawn in software. They exercise scripts, Blueprints, physics, vehicles, voxel worlds, animation, save games and multiplayer. They do not show how a game looks or how fast it runs on a graphics card, and they do not try the level editor by hand or a game on Windows.

| Part | Status | Page |
|---|---|---|
| Level editor and Play in the editor | Shipped | [Editor tour](/docs/guides/game-dev/editor-tour) |
| TypeScript scripts | Shipped | [TypeScript scripts](/docs/guides/game-dev/typescript-scripts) |
| Blueprints | Shipped | [Blueprint basics](/docs/guides/game-dev/blueprint-basics) |
| Rust game code | Shipped | [Rust game code](/docs/guides/rust-game-code) |
| Physics and collisions | Shipped | [Physics and collisions](/docs/guides/game-dev/physics-and-collisions) |
| Vehicles | Shipped | [Vehicles](/docs/guides/game-dev/vehicles) |
| Voxel worlds | Shipped. Their drawing on macOS, which is experimental, was checked on an Apple M4. | [Voxel worlds](/docs/guides/game-dev/voxel-worlds) |
| Animation | Shipped | [Animation](/docs/guides/game-dev/animation) |
| Save games | Shipped | [Save games](/docs/guides/game-dev/save-games) |
| Building and packaging a game | Shipped for Windows. A package made by the current version has not been tried on a second computer. | [Build and package](/docs/guides/game-dev/build-and-package) |
| Multiplayer with a server, and worlds split into zones | Shipped, with the gaps that its page lists. It has not been tried over home routers or mobile networks. | [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game) |
| Moving the host of a multiplayer game to another player | Not supported | [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game) |
| Touch controls for walking | Experimental. The default character draws a move stick and buttons on Android and iOS, which have not been tried on a device. | [Game UI](/docs/guides/game-dev/game-ui) |

## Rendering and world building

These rows describe parts that are partly built.

| Part | Status | Page |
|---|---|---|
| Distance streaming of mesh instance sets | Experimental. Far meshes are released and loaded again, which was tested without a graphics card. The records of the copies stay loaded. | [Mesh instance streaming](/docs/engine-dev/geometry/mesh-instance-streaming) |
| Neural texture compression | Not supported. The page says why it is not built. | [Data compression](/docs/engine-dev/rendering/data-compression) |
| Screen menus in a VR headset in a packaged game | Not supported | [Platform support status](/docs/engine-dev/building/platform-support) |

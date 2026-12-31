---
title: "Upgrading your project"
description: "What Pulsar promises about opening your project with another version, and how to go back"
category: "game-dev"
position: 20
icon: "ArrowUpCircle"
lastUpdated: "2026-12-31"
---

# Upgrading your project

A new version of Pulsar can change how it stores your levels and assets. This page says what you can rely on when you move a project to another version, and how to go back.

> This page is a draft of the promise for the beta. It applies from the first beta release. Before that release, any version can change any file in any way.

## The promise

From the first beta release on, Pulsar keeps these promises for the project files it saves.

- **A newer version opens your project.** A level or asset saved by a beta version opens in every later beta version. Pulsar converts older files as it reads them, and writes the newer form when you save.
- **An older version does not damage it.** When a file is too new for the version you use, Pulsar says so or leaves the file unused. It does not save over it.
- **You have a copy.** Before another version opens your project, Pulsar asks, and makes a backup.

## Before you upgrade

1. Commit your project to version control, if you use it.
2. Open the project with the new version.
3. Click **Back up and open**. Pulsar copies the project to `.pulsar/backups/`.
4. Open your levels and play the game before you save much.

## Going back

An older version cannot always read what a newer one saved. To go back, restore the files from before the upgrade: from version control, or from the backup folder. [Editor tour and navigation](./editor-tour) says how to restore a backup.

A backup is made only when the version changes. After a crash, Pulsar offers the changes you had not saved: see [Getting unsaved work back](./editor-tour#getting-unsaved-work-back).

## What the promise does not cover

- **Rust code of your game.** A new version can change the engine's code interfaces, and your code may need changes before it builds.
- **Third-party plugins.** Their authors decide what their files and code keep.
- **Packaged games.** Package your game again with the new version.
- **Files that Pulsar makes again**, such as caches and build output.

## Known limits

- Instance files (`.meshinstances`) of an older version do not open. Import their source again.
- A project with a linked folder cannot be backed up.
- Cloud projects are not backed up before a version change.

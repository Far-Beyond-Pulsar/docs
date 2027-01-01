---
title: macOS
description: Install Pulsar Hub on a Mac and the tools that building a game needs.
order: 3
icon: Apple
lastUpdated: "2027-01-01"
---

Pulsar Hub is the launcher for Pulsar. It installs engine versions, keeps your projects and opens the editor. This page shows how to install it on a Mac, where support is a **preview**: it has not been verified from end to end. Engine releases are built for Apple Silicon processors only.

## Install the Hub

1. Open the [Pulsar Hub releases page](https://github.com/Far-Beyond-Pulsar/Pulsar-Hub/releases/latest).
2. Download the `.dmg` file for Apple Silicon. Its name says `arm64` or `aarch64`.
3. Open the file and drag **Pulsar Hub** to your Applications folder.

The Hub installs each engine as an app named `Pulsar <version>` in the Applications folder that holds the Hub. If the Hub is somewhere else, engines go to the Applications folder in your home folder.

## Install the tools for building a game

You need these only to package a game or to build code. The list is the one for building the engine from source, plus Rust from the Hub.

1. Install the Xcode command line tools:

   ```bash
   xcode-select --install
   ```

2. Install [Homebrew](https://brew.sh/), a package manager for macOS. Then install two more tools with it:

   ```bash
   brew install cmake pkg-config
   ```

3. Install Rust from **Dependencies** in the Hub's sidebar.

## Next

Continue at [Install an engine](../from-install-to-game#2-install-an-engine).

## Known limits

- These steps have not been tried on a Mac.
- The files on the Hub releases page were not checked. Their kinds come from the Hub's release script.
- macOS may refuse to open a downloaded program that Apple has not checked. This was not tested with the Hub.

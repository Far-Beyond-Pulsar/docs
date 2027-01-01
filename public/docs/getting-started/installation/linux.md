---
title: Linux
description: Install Pulsar Hub on Linux and the packages that building a game needs.
order: 2
icon: Laptop
lastUpdated: "2027-01-01"
---

Pulsar Hub is the launcher for Pulsar. It installs engine versions, keeps your projects and opens the editor. This page shows how to install it on Linux, where support is a **preview**: it has not been verified from end to end.

## What your system needs

Engine releases newer than 0.3.3 need glibc 2.28 or newer, libstdc++, X11, fontconfig, ALSA, udev, zlib, xkbcommon and a Vulkan driver. **Vulkan** is the interface that the engine uses to reach your graphics card.

## Install the Hub

1. Open the [Pulsar Hub releases page](https://github.com/Far-Beyond-Pulsar/Pulsar-Hub/releases/latest).
2. Download the `.deb` package or the AppImage for your processor. A file name says `x86_64` or `amd64` for Intel and AMD processors, and `arm64` or `aarch64` for ARM processors.
3. Install the `.deb` package with your package manager, or make the AppImage executable and start it.

The Hub installs each engine version in `~/.local/share/pulsar/<version>`.

## Install the packages for building a game

You need these only to package a game or to build code. On Ubuntu 24.04, this command installs them:

```bash
sudo apt install -y build-essential clang cmake lld pkg-config libasound2-dev libclang-dev libfontconfig-dev libssl-dev libudev-dev libwayland-dev libx11-dev libxkbcommon-x11-dev
```

Then install Rust from **Dependencies** in the Hub's sidebar.

## Next

Continue at [Install an engine](../from-install-to-game#2-install-an-engine).

## Known limits

- These steps have not been tried on a Linux computer. The package list is based on the one that the engine's automated builds install.
- The files on the Hub releases page were not checked. Their kinds come from the Hub's release script.
- Other distributions use other package names.

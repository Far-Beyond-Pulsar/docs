---
title: Windows
description: Download and install Pulsar Hub on Windows.
order: 1
icon: MonitorSmartphone
lastUpdated: "2027-01-01"
---

Pulsar Hub is the launcher for Pulsar. It keeps your projects in one place, installs engine versions and starts the editor for you. The engine program does not open on its own without a project, so the Hub is the normal way into the editor. This page shows how to download and install the Hub on Windows.

## Download

Get the Windows installer from the [Pulsar Hub releases page](https://github.com/Far-Beyond-Pulsar/Pulsar-Hub/releases/latest).

## Install

Run the installer. It installs the Hub under your user account in `%LOCALAPPDATA%\Pulsar Hub` and adds a **Pulsar Hub** entry to the Start menu.

The Hub keeps engine versions apart from itself. It installs each one in `%LOCALAPPDATA%\Programs\Pulsar\<version>`, so several engines can sit side by side.

## First launch

The first run takes you through onboarding, a short setup that includes a theme choice and an optional GitHub sign-in. You need to sign in only for cloud sync and multiplayer features. Local projects work without an account.

The Hub updates itself when a new version ships. It keeps the previous program next to it as `Pulsar.bak`. If an update goes wrong, you can recover by renaming that file over `Pulsar.exe`.

## Install the build tools

You can edit a project without other tools, but packaging a game compiles Rust code on your computer. Open **Dependencies** in the Hub's sidebar to see whether Rust and the C/C++ build tools are there. [From install to a packaged game](../from-install-to-game#3-install-the-build-tools) explains what to do when one is missing.

Next, [create your first project](../first-project).

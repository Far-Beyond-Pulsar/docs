---
title: Windows
description: Download and install Pulsar Hub on Windows.
order: 1
icon: MonitorSmartphone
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

Next, [create your first project](../first-project).

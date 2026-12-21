---
title: Windows
description: Download and install Pulsar Hub on Windows.
order: 1
icon: MonitorSmartphone
---

Pulsar Hub is the launcher for Pulsar. It keeps your projects in one place, installs engine versions and starts the editor for you. The engine binary does not open on its own without a project, so the Hub is the normal way into the editor.

## Download

Get the Windows installer from the [Pulsar Hub releases page](https://github.com/Far-Beyond-Pulsar/Pulsar-Hub/releases/latest).

## Install

Run the installer. It installs under your user account in `%LOCALAPPDATA%\Pulsar Hub` and adds a **Pulsar Hub** entry to the Start menu. Engine versions are kept apart from the Hub itself: each one lands in `%LOCALAPPDATA%\Programs\Pulsar\<version>`, so several engines can sit side by side.

## First launch

The first run walks you through onboarding, including a theme choice and an optional GitHub sign-in. Signing in is only needed for cloud sync and multiplayer features; local projects work without an account.

The Hub updates itself when a new version ships. If an update goes wrong, the previous binary is kept next to it as `Pulsar.bak` so you can recover by renaming it over `Pulsar.exe`.

Next, [create your first project](../first-project).
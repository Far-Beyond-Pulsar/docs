---
title: "Foundations"
description: "This section introduces the parts of the engine that everything else is built on, from crates and plugins to files, settings and background work."
order: 3
icon: "Blocks"
collapsed: true
---

The Foundations section covers the parts of Pulsar that everything else is built on. Whatever area of the engine you plan to work on, you will meet these ideas, so they are a good place to start.

Begin with [What Pulsar is for](/docs/engine-dev/foundations/roadmap), which explains the aim of the engine and the principles that shape its design. Then read the [crate layout](/docs/engine-dev/foundations/crates), a map of what every crate and plugin does, how the layers separate them and how submodule versions are pinned. With the map in hand, the [engine lifecycle](/docs/engine-dev/foundations/engine-lifecycle) page shows how the editor starts and how shared state is reached through `EngineContext`.

The [plugin system](/docs/engine-dev/foundations/plugin-system) is the largest topic, because nearly every feature of the engine is a plugin. That page explains a plugin's descriptor and root crate, how one plugin uses another through contracts, how plugins are built into libraries or linked in, and how a project can carry plugins of its own.

[Nebula](/docs/engine-dev/foundations/nebula) is the build system: how work runs as jobs in CPU and GPU lanes, and how to follow what a build does.

[Packages](/docs/engine-dev/foundations/packages) explains how a project adds content from GitHub and what keeps that safe. [Native code and trust](/docs/engine-dev/foundations/native-code-trust) says which code of a project runs with your rights and when Pulsar asks first.

The remaining pages describe services that your code will use, several of them with rules that are checked automatically. All file access goes through the virtual [filesystem](/docs/engine-dev/foundations/filesystem), which is why `std::fs` is banned. Anything written to disk needs a limit, as explained under [disk usage](/docs/engine-dev/foundations/disk-usage), so read that page before adding a cache, log or database. Background work runs as [editor tasks](/docs/engine-dev/foundations/editor-tasks), threads and services, so read that page before you spawn anything. [Settings](/docs/engine-dev/foundations/settings) explains how to declare and read settings and how the settings windows work. Finally, [Problems panel and findings](/docs/engine-dev/foundations/problems) shows how to tell the user that something needs their attention. [Editor crash reports](/docs/engine-dev/foundations/crash-reports) explains what the editor saves on your computer when it crashes.

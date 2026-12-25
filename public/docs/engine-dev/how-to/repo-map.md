---
title: "Repo map"
description: "Where to look to find things in Pulsar-Native and the repositories it pulls in."
order: 10
source: ".claude/commands/repo-map.md"
sourceCommit: "90f65749d"
---

Pulsar is spread across the main Pulsar-Native repository and the repositories mounted inside it. This page does not describe the layout itself. It tells you which page owns that knowledge, so that the description lives in only one place.

## Where to start

1. Read [Architecture](/docs/engine-dev/architecture). It gives the overall picture, lists the repositories and where each one is mounted, explains the layers and says which crate owns each part.
2. Look up the crate or plugin on the [Crates](/docs/engine-dev/foundations/crates) page.
3. Find the topic on the [Engine Development](/docs/engine-dev) front page, and read that page before changing code.

## Finding a particular answer

| You want to | Open |
|---|---|
| Know what a generated game contains. | `crates/core/pulsar_project/README.md` |
| Know how a Blueprint becomes something that runs. | [Blueprint System Architecture](/docs/engine-dev/how-to/blueprint-system) (`/blueprint-system`) |
| Add a node, a component, a plugin, a language or a panel. | [Add a Blueprint Node](/docs/engine-dev/how-to/add-blueprint-node), [Add a Component](/docs/engine-dev/how-to/add-component), [Add a Plugin](/docs/engine-dev/how-to/add-plugin), [Add a Language](/docs/engine-dev/how-to/add-language) and [Add an Editor Panel](/docs/engine-dev/how-to/add-editor-panel) |
| Move a submodule or a pinned revision. | [Bump Dependency Chain](/docs/engine-dev/how-to/bump-deps) (`/bump-deps`) |
| Change the renderer or anything that draws. | The `helio-architecture` skill, in `crates/renderer/helio/.agents/skills/` |

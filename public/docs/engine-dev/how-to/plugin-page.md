---
title: "Present a Plugin to Its Users"
description: "What to put in a plugin's Cargo.toml and README so that people can tell what it does, who made it and where to report a problem."
order: 1
lastUpdated: "2027-01-01"
---

People find a plugin on its repository page or in the editor's Extensions window, and they want to know what it does before they read how it is built. This page says what to put in the root crate's `Cargo.toml` and in the README. It applies to every plugin, both the ones that come with Pulsar and the ones in your own repository.

The [JSON plugin](https://github.com/Far-Beyond-Pulsar/Plugin_JSON) is the example to copy. To create a plugin in the first place, see [Add a Plugin](/docs/engine-dev/how-to/add-plugin).

## Fill in Cargo.toml

The **root crate** is the package in the folder that holds `pulsar-plugin.toml`. Its `Cargo.toml` is where Rust tools look for the source, the authors and the license of a crate. Add these keys under `[package]`:

```toml
license = "MPL-2.0"
authors = ["Your Name or Team"]
repository = "https://github.com/your-account/your-plugin"
```

Use the license that the `LICENSE` file of your repository contains. The example above is the license of Pulsar, and yours may differ. Write the authors without email addresses, because a manifest is public.

The plugin builder warns about a plugin whose root crate does not set `repository`. The build still succeeds.

The plugin's page in the Extensions window shows the version, authors, license and repository from these keys. Documentation and a page for reporting problems go in `pulsar-plugin.toml`, and each address must start with `https://`:

```toml
documentation = "https://example.com/my-plugin"
issues = "https://github.com/your-account/your-plugin/issues"
```

[Version, author and links](/docs/engine-dev/foundations/plugin-system) lists where each value comes from.

## Write the README for users

The Extensions window shows the README on the plugin's page. A reader decides on the first screen whether the plugin is what they need. Write that part for someone who makes a game and has never read your code. Use this order:

1. The name of the plugin, as in `pulsar-plugin.toml`.
2. One or two sentences that say what the user can do with it.
3. **Get started**: the steps in the editor, with the names of the menus and components as the editor shows them.
4. **What you need**: other plugins, programs to install and supported platforms.
5. **Limits**, if there is something a user must know before they rely on the plugin.
6. **For developers**: crates, contracts, file formats, build steps and tests.

A project turns a plugin off in its `Pulsar.toml`, so tell your users the id of yours:

```toml
[plugins]
"your.plugin" = false
```

Say only what you have checked. A step that names a menu entry which does not exist costs a user more time than a missing step.

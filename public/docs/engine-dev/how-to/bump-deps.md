---
title: "Bump Dependency Chain"
description: "How to get a change made in another repository, such as Helio or a plugin, into Pulsar-Native."
order: 9
lastUpdated: "2026-12-29"
---

Pulsar-Native is assembled from several repositories. When you change code in one of them (Helio, a plugin, Graphy, SceneDB or Profiling), the change does not appear in the engine until you *bump* it, which means moving Pulsar-Native to point at the new commit. This page explains how.

Each of these repositories is a *git submodule*, a repository mounted inside another at a fixed commit, known as the *pin*. Helio is at `crates/renderer/helio`, each plugin at `plugins/vendor/<dir>` and Graphy at `crates/third-party/graphy`. Pulsar-Native uses them by path, so bumping one means moving the submodule pin, not editing a `rev =` line.

For example, you fix a shadow in Helio. The fix is merged there, and the editor still shows the old shadow. This is correct: Pulsar-Native does not say "use Helio", it says "use Helio as it was at commit `4f2a…`". This is called a **pin**. Until somebody moves it, everybody builds the old commit. The benefit is that nobody's build breaks on the day that Helio changes.

## The rule

Always merge in this order:

1. Merge the dependency's pull request.
2. Re-pin the submodule to a commit on the dependency's default branch.
3. Merge the Pulsar-Native pull request.

If you do not, the continuous integration check "submodule pins are on upstream main" (`just check-submodule-pins`) fails. The file `.github/submodule-pin-exceptions.txt` lists the rare allowed exceptions. In addition:

- **Take commit hashes (SHAs) from git, never from memory** (`git rev-parse HEAD`, or `git -C <submodule> rev-parse HEAD`).
- **Do not remove the `[patch]` sections** in the root `Cargo.toml`. They keep a single copy of each shared crate in the dependency graph.

## After a Graphy change merges

```bash
git -C crates/third-party/graphy fetch origin main
git -C crates/third-party/graphy checkout origin/main
git add crates/third-party/graphy
```

The Blueprint plugin also names Graphy by git revision, in `plugins/vendor/blueprint_editor/Cargo.toml` and `plugins/vendor/blueprint_editor/compiler/Cargo.toml`. Inside Pulsar-Native the `[patch]` section redirects these to the submodule, so they only matter when the plugin is built on its own. When you change them, change both to the same revision, in a pull request to `Plugin_Blueprints`.

## After a Helio or plugin change merges

```bash
git -C plugins/vendor/<dir> fetch origin main          # or crates/renderer/helio
git -C plugins/vendor/<dir> checkout origin/main
git add plugins/vendor/<dir>
just check-submodule-pins
```

## After a Pulsar-Native change that a plugin needs

There is nothing to bump. Plugins use Pulsar crates through `workspace = true` and are built inside the workspace. No manifest may use Pulsar-Native as a git source (checked by `just check-pulsar-native-git-deps`, issue #1662).

## Bumping SceneDB

SceneDB (the crates `pulsar_scenedb`, `pulsar_scenedb_derive` and `scenedb_api`) is the submodule `crates/external/scenedb`, and the workspace uses it by **path**. The path appears in the root `Cargo.toml` (under `[workspace.dependencies]` and `[patch."https://github.com/Far-Beyond-Pulsar/SceneDB"]`) and in `tools/workspace_hack/Cargo.toml`, as Profiling and Reflection do. The pin is therefore simply the submodule's commit.

Two places still name a git revision, because **Helio**, which is a submodule with its own manifest, depends on SceneDB through git: `crates/renderer/helio/Cargo.toml` (both crates) and `crates/renderer/helio/crates/helio_dylib/Cargo.toml` (`scenedb_api`). The root patch redirects that git source to the path, so those revisions must equal the submodule's commit. Because Helio is a submodule, **commit it first**: merge the Helio pull request into Helio's main, re-pin the submodule and then merge the Pulsar-Native pull request.

A generated game gets the same SceneDB, because `pulsar_project` copies the engine's crates into the project and writes its manifest from the engine's own (see [Game Build](/docs/engine-dev/building/game-build)). Nothing in the game tooling names a SceneDB revision.

The old and new commits cannot exist side by side, so a SceneDB bump and the code that depends on it go into one Pulsar-Native pull request. Plugins carry no SceneDB pin. The full merge order is:

1. Merge the SceneDB pull request into SceneDB's main, and take the commit hash after any squash.
2. Merge the Helio revision bump and re-pin Helio.
3. Move the `crates/external/scenedb` submodule.
4. Merge the Pulsar-Native pull request.

```bash
git -C crates/external/scenedb rev-parse HEAD
grep -n 'rev = ' crates/renderer/helio/Cargo.toml crates/renderer/helio/crates/helio_dylib/Cargo.toml | grep -i scenedb   # same sha
```

## Bumping Pulsar-Profiling

The profiler has a single home, the public Pulsar-Profiling repository (#1662). It contains `profiling_api` (the shared library, which dependents name `profiling`) and `profiling_impl` (loaded at run time). Pulsar-Native has it as the submodule `crates/external/pulsar-profiling`, and the `[patch."https://github.com/Far-Beyond-Pulsar/Pulsar-Profiling"]` section of the root `Cargo.toml` points every copy at that submodule. Helio, SceneDB and `reflection_dylib` name it by git without a `rev`, so there is no hash to keep in step (their own lock files pin one). The repository also contains `pulsar_boundary`, which is patched in the same way.

The merge order is: merge the Pulsar-Profiling pull request into its main branch, then re-pin the submodule and merge the Pulsar-Native pull request.

```bash
grep -rn 'Pulsar-Profiling' --include=Cargo.toml Cargo.toml crates/renderer/helio/Cargo.toml
git -C crates/external/pulsar-profiling rev-parse HEAD
```

## Checking that a revision exists

```bash
git -C crates/third-party/graphy cat-file -t <SHA>   # should print "commit"
```

## A common error: duplicate crate versions

```
note: there are multiple different versions of crate `graphy` in the dependency graph
```

This means two copies of a shared crate are being built. See [Debug Compile Errors](/docs/engine-dev/how-to/debug-compile-errors), and start with these commands:

```bash
grep -rn 'rev =' --include=Cargo.toml plugins/vendor
cargo tree -i graphy -e normal
```

---
title: "Continuous integration"
description: "The automated workflows that test and release the engine, what they cost, and how to run everything."
order: 2
lastUpdated: "2027-01-02"
---

Continuous integration (CI) is the set of automated jobs that check every change and build every release. In Pulsar these are GitHub Actions workflows. This page describes each workflow, what the workflows share, the rules that keep their cost under control, how releases are versioned and packaged, and how the shared libraries are released and reused.

## What happens to a change

CI checks what goes to `staging`, and not what goes to `main`. A pull request into `main` starts no checks: you test your change on your own machine before you merge it (see `AGENTS.md` for the commands).

About once a week, a version is cut from `main` to be tested. The push to `staging` runs every check, and the engine is built for five platforms, packaged, and most packages are started once to see whether the editor opens. When people have tried those packages, the same commit is released, and the Hub offers it to users (see [Release branches](#release-branches)).

A fix for that version is a pull request into `staging`. When you mark it as ready, `ci.yml` starts on a Linux machine. It checks the formatting, compiles the engine with all lints and runs the gates, for example that no core crate depends on a plugin. The docs gate (`cargo repo-check docs`) fails when a page of the pinned documentation links to a page, heading or picture that does not exist. It also fails when a page names a file that the repository does not have, or holds a JSON or TOML example that does not parse. It also runs the tests (see [Tests](#tests)) and the packaging smoke test.

## The workflows

| Workflow | When it runs | What it does |
|---|---|---|
| `ci.yml` | Pull requests into `staging` that are not drafts, pushes to `staging`, and manually | Checks formatting of Pulsar-Native's own crates (`scripts/fmt-check.sh`), runs clippy, the guards and nextest (a test runner) on **Linux**, a packaging smoke test, and the gates: layers (`just arch`), no Git dependency on Pulsar-Native, and submodule pins on their upstream `main` |
| `quick-checks.yml` | Pull requests into `staging`, and manually | Lints the workflows with `arbitre`, checks spelling with `typos`, reviews the dependencies a pull request adds (which needs the repository's dependency graph enabled), and blocks commits marked `[FORCE-RELEASE]` |
| `live-edit.yml` | Pull requests into `staging` and pushes to it that touch `tools/live_edit` or `source_changes` (drafts too), and manually | Runs clippy and the tests of the live edit tool on Linux and Windows, on a small program of its own; takes a few minutes |
| `ci.yml` (`cross-platform`, smoke test on macOS and Windows) | `staging` and `gh workflow run CI -f full=true` | A Windows and macOS compile check and packaging smoke test; never runs for each pull request |
| `security.yml` | Weekly and manually | `cargo audit` |
| `coverage.yml` | Manually | Runs the tests of this repository's crates instrumented (`cargo llvm-cov`), prints the lines each crate's tests never run and uploads the HTML report. There is no required percentage. Libraries loaded at run time are counted |
| `release.yml` | A push to `staging`, and a tag `v<version>` on `prod` | The full release gate, then `package-engine.yml`. For a tag also signing and publishing. The release stays a draft without the Windows x64 editor. |
| `package-engine.yml` | Called by `release.yml`; try it with `gh workflow run "Package engine"` | Builds and packages the editor for every platform, and the relay (see "Release packages") |
| `plugin-release.yml` | Called by each plugin repository's `release.yml` (on a push to its `main` with a version bump, or manually) | Builds the plugin root with `--features dll` for Linux x86_64, Windows x86_64 and arm64, and macOS arm64, and attaches the libraries and `sdk-versions.json` to the tag `v<version>`. It is written once here and called from the plugin repositories. |
| `comment-guard.yml` | Each new or edited issue, comment, discussion or review, every 15 minutes, and manually | Hides comments from outsiders that contain a command which downloads and runs code, and warns the owners. It uses the organisation's own action, `Far-Beyond-Pulsar/comment-guard` |
| `plugin-ci.yml` | Called by each plugin repository's `ci.yml` | Lints and builds one plugin inside Pulsar-Native's workspace (see [Plugin checks](#plugin-checks)) |
| `library-release.yml` | Called by each shared library repository's `sdk-release.yml` | Builds and publishes one shared library and its SDK (see [Shared library releases](#shared-library-releases)) |
| `nightly.yml` | Every 4 hours on `main`, and manually | Packages the newest commit of `main` (see [Nightly builds](#nightly-builds)) |
| `build.yml` | Manually only | Builds the release editor for x86_64 Linux, in the container that the packages use |
| `bench.yml` | Manually only | Counts the instructions that the script VM's and Graphy's benchmarks execute (see "Benchmarks") |
| `welcome.yml` | A first issue or pull request | Greets a new contributor |

Windows builds use the release profile in `ci.yml` and `release.yml`. A debug build of `wgpui_dylib` exceeds the linker's limit of 65535 exports (error LNK1189), and even `cargo check` links it, because some build scripts do.

The cargo steps of the smoke test job each build and then run a single package selection that includes `scenedb_impl`, `profiling_impl` and `pulsar_workspace_hack`. This matters because `cargo test` does not build the implementation libraries, and a different selection would rebuild the shared libraries under the same file names, which implementations built earlier cannot load into. [Build lessons](/docs/engine-dev/building/build-lessons) explains why.

## Shared actions

Every job that compiles needs the same setup. It is written once, as three actions in `.github/actions`, so that the workflows cannot drift apart:

| Action | What it does |
|---|---|
| `setup-packages` | Installs the system packages the engine builds with, on Linux and macOS. On Windows it does nothing |
| `setup-rust` | Installs the toolchain of `rust-toolchain.toml` and sets Cargo's environment: no incremental compilation and no debug information, also for build scripts. Its inputs are `target`, a target triple to add, and `directory`, where Pulsar-Native is checked out |
| `sccache` | Serves compiled crates from GitHub's cache (see [Caches](#caches)) |

`setup-rust` leaves `RUSTFLAGS` unset, because even an empty value replaces the flags of `.cargo/config.toml`.

A workflow that runs in another repository, such as a plugin's, checks Pulsar-Native out into a folder and uses the actions from there:

```yaml
- uses: actions/checkout@v7
  with:
    repository: Far-Beyond-Pulsar/Pulsar-Native
    submodules: recursive
    path: pulsar
- uses: ./pulsar/.github/actions/setup-packages
- uses: ./pulsar/.github/actions/setup-rust
  with:
    directory: pulsar
```

## Plugin checks

A plugin's crates build only inside Pulsar-Native's workspace. Every plugin repository therefore has a `ci.yml` that calls `plugin-ci.yml` from the `main` of Pulsar-Native, so a change to the checks is made once:

```yaml
jobs:
  ci:
    uses: Far-Beyond-Pulsar/Pulsar-Native/.github/workflows/plugin-ci.yml@main
    with:
      plugin_dir: plugins/vendor/fog
```

The workflow checks out Pulsar-Native and places the plugin's commit in `plugin_dir`. It takes the Pulsar-Native branch with the same name as the plugin's branch, and `main` when there is none. A change across repositories therefore uses one branch name in all of them, and the plugin is checked against the engine change it needs. A pull request from a fork gets the same rule, by the name of its branch. Drafts are skipped.

The input `server: true` also checks the plugin without its default features, as a dedicated server builds it.

To run the same checks on your computer, use the name of the plugin's folder in `plugins/vendor/`. The commands need `bash` and `jq`:

```bash
just plugin-ci lint fog
just plugin-ci build fog
```

`lint` checks the formatting and runs Clippy on the libraries and binaries, and any warning fails it. `build` is a release build. `just plugin-ci test fog` runs the plugin's tests and needs `cargo-nextest`. The shared workflow does not run them at present.

## Merge order

A change that touches a plugin is merged in this order, because Pulsar-Native pins a commit of each plugin:

1. Merge the pull request of the plugin into its `main`.
2. In Pulsar-Native, move the submodule to that commit of `main`.
3. Merge the pull request of Pulsar-Native.

The submodule pin check of `ci.yml` refuses a commit that is not on the dependency's `main` (see "Submodule pins" in [Crates](/docs/engine-dev/foundations/crates)).

## Cost rules

- No check runs for a change to `main`, and pushing any other branch than `staging` does not run `ci.yml`. Only scheduled workflows run by themselves there, such as `nightly.yml` and the weekly `security.yml`. A new push cancels the superseded run for that pull request.
- Changes that touch only documentation, and draft pull requests, skip CI.
- In `ci.yml`, tests run on Linux only. Windows and macOS minutes are spent on `staging`.
- Tests that need a GPU are left out by the `ci` profile of `.config/nextest.toml`, which is written from `.config/test-exclusions.toml` (see "Tests left out" below).
- To run a full cross-platform pass on a branch, use `gh workflow run CI --ref <branch> -f full=true`.

### Tests that need a GPU

A machine or container with no graphics driver has no **adapter**, which is what a program asks the graphics library for before it can use a GPU. Without one, the GPU tests of SceneDB, `engine_backend` and `engine_class_derive` print `SKIPPED` with the test's name and pass. A separate graphics card is not needed to run them: an integrated GPU or a software adapter such as lavapipe is enough. Use lavapipe from Mesa 26.2 or newer: in the 25.2.8 of Ubuntu 24.04, a Mesa bug ends `pipelines_on_device` with SIGSEGV in about half the runs.

A broken driver also gives no adapter, so a skip would look like a pass. Set `PULSAR_REQUIRE_GPU=1` where you expect a GPU, and the same tests then fail.

`scripts/run-tests.sh` ends with a count and a list of the tests that skipped, whichever crate they belong to. nextest keeps what each test printed (`.config/nextest.toml`), and `scripts/gpu-skips.py` reads it. The report has two counts: tests that found no adapter, and tests whose adapter lacks a feature such as ray queries. It also counts the tests that the `ci` profile leaves out by name. With `PULSAR_REQUIRE_GPU=1`, a test that found no adapter fails the run, even when the test itself passed. A missing feature does not fail it. On GitHub the report is also in the job's summary. A plain `cargo test` does not make this report.

A skipping test must print a line that says `skip` or `skipped` and names what is missing, for example `no GPU adapter`, or the script cannot count it.

A new test of this kind passes the adapter it asked for through `gpu_test::adapter_or_skip`, from the `gpu_test` crate in the SceneDB repository, and returns when it gets nothing. It uses `gpu_test::assert_panics` in place of `#[should_panic]`, because `#[should_panic]` fails a test that returns early. Other tests that need a GPU, the plugins' among them, do not all do this yet.

### Shader checks

A shader is compiled only when a program creates its pipeline, so three tests look for broken ones. Helio's `wgsl_validation` reads and validates every `.wgsl` file in Helio's crates, and translates each to HLSL and MSL. `plugins/installed/tests/plugin_shaders.rs` does the same for `plugins/vendor/`, with the snippets the plugins and Helio declare, and also translates each module to HLSL and MSL, which finds shaders that only DirectX or Metal would refuse. It does not run the DirectX or Metal compilers, and it skips modules with pipeline overrides. `plugins/installed/tests/pipelines_on_device.rs` creates every shipped pipeline file on a device, as the editor does, also without hardware ray queries and with the temporal upscaler. On a machine without a graphics card, set `PULSAR_NOOP_DEVICE=1`: the test then runs on wgpu's do-nothing backend, which parses and validates every module and checks every pipeline against its layouts, but runs no platform compiler and translates no shader. The shipped pipelines do not reach every assembled shader; the others, such as the voxel chunk shaders, the fluid solver, the impostors and the asset editors' viewports, are checked only where their own tests create them.

Many plugin shaders are pieces that their crate assembles in Rust, and the text of one does not validate on its own. `plugins/installed/tests/plugin_shaders/composed.txt` names them. A shader that is on the list is checked only where its pipeline is created. Add a new assembled shader to the list. Remove a line when its shader validates on its own or is gone.

### Caches

CI compiles through [sccache](https://github.com/mozilla/sccache), which stores each compiled crate and returns it when the same crate is compiled again. The action `.github/actions/sccache` keeps the entries in GitHub's cache. Only a run on `main` adds entries, and every other run only reads them, so that pull requests cannot push the useful entries out of GitHub's limited cache. In Pulsar-Native, that is mainly the nightly build.

The action is used by the jobs of `ci.yml` that build, lint and test on Linux, check Windows and macOS and run the packaging smoke test. `plugin-ci.yml` and `build.yml` use it too, and `package-engine.yml` when its caller sets `sccache`. A release leaves it off and compiles everything.

Every workflow that compiles turns incremental compilation off, which sccache needs. To use sccache on your own computer, see [Building from source](/docs/engine-dev/building-from-source#compile-faster-with-sccache).

### The TODO check

The Linux job also runs `cargo run -p todo_check`. It scans the source and configuration files tracked by Git in this repository (not the submodules) for TODO comment markers that lack an issue reference, such as `#123` or a GitHub issue URL. Existing TODOs without a reference are reported too, and they must be linked to issues before this check can pass.

## Release branches

Many changes reach `main` every day, and nobody has seen all of them on a screen. People who make games need a version that was tried first. Pulsar-Native therefore has three branches, and a commit moves from one to the next:

| Branch | What it holds | What is built from it |
|---|---|---|
| `main` | All development. Every pull request goes here | The nightly |
| `staging` | The version being tested, cut from `main` about once a week. It takes only fixes | Packages to try, attached to the run of `release.yml` for people signed in to GitHub |
| `prod` | The released version | The release `v<version>` |

The plugin repositories have no such branches. Pulsar-Native pins the exact commit of each plugin, so a tested engine version fixes the plugins too.

The script `scripts/release-branch.sh` (`just release-branch`) moves the branches. It prints what it would do, and pushes only with `--apply`. A branch only moves forward, to a commit that was on the branch before it.

1. Raise the version in `crates/core/engine/Cargo.toml` with a pull request into `main`.
2. Run `just release-branch cut --apply`. `staging` moves to `main`, and `ci.yml` and `release.yml` check it and build the packages.
3. Try the packages. Merge fixes into `staging` until they are good.
4. Run `just release-branch release --apply`. The script checks that both workflows passed (see the next paragraph). `prod` then moves to `staging`, and the tag `v<version>` starts the release.

`ci.yml` does not run for a push that changes only files it ignores (`paths-ignore`), such as documentation. When `staging` has no run of `ci.yml`, the script finds the last commit before it that passed `ci.yml`. It refuses the release if a file that `ci.yml` does not ignore changed since that commit. Runs of pull requests do not count, because they test a merge on Linux only. The script holds its own copy of the ignored paths, so change both lists together.

If a release run fails after the tag was pushed, run its failed jobs again. Never move a tag.

### Withdraw a bad release

A published release can turn out to be badly broken, for example when it damages projects. The Hub and the update check follow the release marked **Latest**, so take that mark away first. This stops new users from getting the version. It does not change copies that are already installed.

1. Mark the last good release as Latest: `gh release edit v<good version> --latest`.
2. Mark the bad release as a pre-release: `gh release edit v<bad version> --prerelease --latest=false`.
3. Point the `latest` image of the relay back, after you log in to `ghcr.io` with the right to write packages: `docker buildx imagetools create -t ghcr.io/far-beyond-pulsar/pulsar-relay:latest ghcr.io/far-beyond-pulsar/pulsar-relay:v<good version>`.
4. Edit the notes of the bad release. At the top, say what is wrong, who it affects and which version to use.
5. Tell users the same in Discord, and in an issue that they can follow. If projects are affected, say how to get them back.
6. Release the fix under a higher version (see [Fixes on staging and prod](#fixes-on-staging-and-prod)).

Do not delete the release or its tag. People who installed it need its debug symbols and checksums. Do not run jobs of its release run again, because that can mark it as Latest once more.

### Fixes on staging and prod

A fix for the version being tested is a pull request into `staging`. An urgent fix for the released version is a pull request into `prod` that also raises the last number of the version. After it is merged, `just release-branch release-fix --apply` releases it.

Merge the branch back into `main` afterwards, with a merge commit and not a squash. An urgent fix also goes into `staging` if a version is being tested there. Without this, the fix would be missing from the next version, so the script refuses to cut or release until every fix is back. If the version number conflicts, keep the higher one.

A fix may need a change in a plugin or another submodule. Its `main` has moved on since the cut, and pinning it would bring untested work into the version. Fix it in the submodule's `main` first. Then make a branch `release/<version>` there, from the commit that is pinned, copy only the fix to it, and pin that. The pin check accepts these branches on `staging` and `prod`, and not on `main`. When you merge back, keep the pin of `main`. Never delete such a branch, because a released version is built from it.

### Documentation versions

The website shows the documentation of the newest release at `/docs`, of `main` at `/docs/next` and of older releases under their number, such as `/docs/0.4.0`. The pages of a release are the commit of the docs repository that the release pins. A merge into the `main` of the docs repository therefore shows under `/docs/next`, and reaches `/docs` with the next release. Until 0.4.0 is released there is only one set of pages, built from `main`, and the version menu calls it `indev`.

To correct a page of a version that is already released, fix it in the `main` of the docs repository first. Then copy the fix to a branch `release/<version>` there, made from the pinned commit. The website uses that branch in place of the pin, and looks for changes every hour. It keeps the newest four versions, because a site on GitHub Pages can hold 1 GB. Older versions are linked on GitHub. The script `scripts/build-versions.mjs` in the docs repository builds all of this.

## Release versions

The engine version is set in `crates/core/engine/Cargo.toml` and has no suffix. A release from `staging` raises the middle number, and an urgent fix on `prod` raises the last one. Every version below 1.0.0 is an alpha by policy, but it is released normally: a full release that is marked Latest, with the `:latest` image and the normal Discord post. A suffix such as `0.4.0-beta.1` is only for a declared beta. In that case `release.yml` publishes a pre-release that is not Latest, pushes no `:latest` image and posts a pre-release message. The Hub and the update check follow the Latest release.

## Tests

Tests run at every engine version. The Linux job of `ci.yml` runs the SceneDB GPU layout tests and then `scripts/run-tests.sh`, and the packaging smoke test job follows it. `release.yml` runs `scripts/run-tests.sh` on Linux, Windows and macOS, and a failing test blocks the release. The crates that come from submodules are left out, because their own repositories are meant to test them.

Some plugins, such as physics and input, have a repository without a workflow that runs their tests. The job `untested-plugins` of `ci.yml` runs those tests when you start `ci.yml` by hand, and `release.yml` runs them before a release. The script finds these plugins by itself: a plugin leaves the list when a workflow in its repository runs `cargo test` or `cargo nextest`, or calls `plugin-ci.yml`. To run the same tests on your machine, use `scripts/run-tests.sh --untested-plugins`.

A plugin that calls `plugin-ci.yml` leaves the list, but that workflow runs no tests at present. No workflow runs the tests of such a plugin, so run them yourself when you change it (see [Plugin checks](#plugin-checks)).

Two more tests make up the job `plugin-costs`, which runs on `staging` and by hand, and not on pull requests, because it compiles for about 20 minutes. The first is `plugins/installed/tests/plugin_api_costs.rs`, which fails when a call from one plugin to another allocates memory (see "Using another plugin" in [Plugin system](/docs/engine-dev/foundations/plugin-system)). It builds the plugins as a game links them, without optimization, so it checks no times.

The second is `crates/core/pulsar_project/tests/integration/server_build.rs`. It makes a project with every plugin, and fails when the project's dedicated server would be built from anything that draws, or does not compile (see "What a dedicated server leaves out" in [Plugin system](/docs/engine-dev/foundations/plugin-system)).

### Tests for one change

`just test-affected` runs only the tests that your change can affect. It compares your checkout with `origin/main`, submodules and uncommitted work included, and tests the crates that have a changed file and the crates that use them directly, in one `cargo build` and one test run. `just test-affected --dry-run` names those crates, and also the ones further away that it leaves out. The editor binary, `installed_plugins` and the load tester use nearly every crate, so they are tested only when their own files change. A change to `Cargo.toml`, `Cargo.lock`, `.cargo/` or the toolchain can reach every crate, and the command says that it needs the full run. What goes to `staging` gets the full run, `scripts/run-tests.sh --all`.

### Test results

`scripts/run-tests.sh` writes two files to `target/nextest/ci/`. `junit.xml` holds the result of every test. `run-info.json` says what produced them: the commit, the target, the command with its cargo and `PULSAR_` settings, and the versions of nextest, cargo and rustc. `ci.yml` keeps both for 14 days as the artifact `test-results-<job>`, also when tests fail.

When a job that runs the tests fails, `ci.yml` and `release.yml` also keep `failure-artifacts-<job>` for 14 days. `scripts/collect-failure-artifacts.sh` fills it with the two files above, the images of a frame that differed from a full render (`live.png`, `truth.png` and `diff.png` under a `target/layer-flicker` folder), and the images and logs that tests wrote in `target/tmp`. A test that wants something kept after a failure writes it in `env!("CARGO_TARGET_TMPDIR")`. When the check of a packaged editor fails (`scripts/smoke-release.sh`), the artifact `smoke-failure-<platform>` holds the editor's log and the logs and crash reports of its data folder. The crash dump of a native crash is written on Windows only.

A test must not change a committed file, because the tests after it would read something else. The Linux job fails when the test run leaves one changed. The switches that rewrite reference data, such as `UPDATE_GOLDEN`, are for your own machine, and no workflow may set them.

### Tests left out

`.config/test-exclusions.toml` lists every test CI and a release do not run. Each entry is a nextest filter expression or a whole package, with the platforms it is left out on (`linux`, `windows`, `macos`), the reason, and a day to look at it again. After you edit the list, run `python3 .github/scripts/test_exclusions.py --write`. It writes the `default-filter` of the `ci` profile in `.config/nextest.toml`, and for an entry that names only some platforms it writes an override for each of them. Do not edit those blocks by hand: CI fails when they differ from the list, and after a `review_by` day. At that point run the tests again, then remove the entry or move its date. The submodules' crates are not in the list.

### Flaky tests

A **flaky** test fails now and then without a fault in what it tests. nextest runs no test a second time, so such a test fails the run and someone sees it. A retry may be added to `.config/nextest.toml` only for a test listed in `.config/flaky-tests.toml`. The entry names an owner, an issue, what would make the test reliable again, and a date to look at it again. CI fails on a retry without an entry, and after that date.

### Randomized tests

A test that makes its choices from random numbers takes them from a seed, so that a failure can be run again. It prints `rerun with NAME=N`, which the output of a failed test shows, and reads the variable `NAME`. The zone tests use `PULSAR_ZONE_SEED`, the test that kills a server uses `PULSAR_KILL_SEED`, and the tests that damage saves, level files and pak sets use `PULSAR_FUZZ_SEED`. A new randomized test does the same. A test that depends on timing, such as the one that kills a process, makes the same choices again but not at the same moments.

### Coverage of the file formats

Coverage says which lines the tests run. CI does not measure it. These are one measurement with `cargo llvm-cov`, of the code that reads and writes files a player or a colleague can hand you:

| Code | Tests that ran | Lines run |
|---|---|---|
| `level_files` | the crate's own | 93% |
| `pulsar_content` | the crate's own | 84% |
| Save games (`pulsar_game`, the `save` modules) | the `save::` unit tests | 93% |
| Network transport (`pulsar_net`) | the crate's own | 91% |
| Game networking (`pulsar_game`, the `net` modules) | the `net::` unit tests | 79% |
| Asset import (`asset_import`) | the crate's own | 81% |

The least covered parts are `asset_ids.rs`, `packer.rs` and `path_files.rs` of `pulsar_content`, which no test of that crate runs, and the native script values in `save/natives.rs`. Damaged pak, save and level files and damaged network messages are also fuzzed from a seed (see above). The model file parsers (glTF, OBJ, FBX, USD) live in the Solid3D repository and are not measured here.

Differential fuzzing compares two implementations of one format. Each of these formats has one reader and one writer, so it would compare them only with each other, which the round-trip tests already do. It is not worth adding until a second implementation exists.

## Benchmarks

Time measured on a shared runner varies too much to show that something became slower. `scripts/bench-count.py` therefore runs the benchmarks of the script VM and of Graphy under callgrind, a tool of valgrind that counts the instructions a program executes. Two runs of one build differ by less than 1%. The script needs Linux and valgrind. It does not run the GPU benchmarks or the other benchmarks of the repository.

To compare two commits on your own machine, save the counts of the old one and compare them with the new one:

```bash
python3 scripts/bench-count.py --save before.json
python3 scripts/bench-count.py --compare before.json
```

The second command fails when a count grows by more than 3%. The saved file also records, under `environment`, the revision, the target, the build settings and the versions of Cargo, rustc and valgrind that the counts belong to. `bench.yml` runs the script on GitHub when someone starts it. It puts the counts in the run's summary and in the artifact `bench-counts`. It has no schedule and does not compare runs by itself.

## Features

An optional feature can stop compiling on its own while the workspace still builds, because another crate turns on what it lacks. `scripts/check-features.sh` compiles each optional feature of the engine without the others, on Linux, and the job `features` of `ci.yml` runs it on `staging` and by hand. Add a new feature to the list in the script. Code for DirectX 12 and Metal is compiled by the Windows and macOS lanes instead.

## The browser build

The Linux job runs `scripts/check-web.sh` (locally, `just check-web`). It compile-checks `tools/page_player`, which is a game without its renderer, for `wasm32-unknown-unknown`. Code and dependencies that exist only for the browser are compiled nowhere else, so a change could break them unnoticed. The script does not run the page. To do that, use `just page-player --check` (see "Players in a browser" in [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game)).

## Clippy warnings

A warning fails CI, in this repository and in the plugins. To allow one lint in one place, write `#[expect(...)]` with a `reason`, not `#[allow(...)]`. The workspace lints warn about `allow`, and `expect` warns as soon as there is nothing left to suppress, so stale exceptions are found. Every crate takes these lints from the workspace, which `cargo repo-check manifests` checks.

The workflow `ci.yml` runs `scripts/clippy.sh`, which lints the crates of this repository and, on Linux, fails on any warning. It leaves the crates of the submodules to their own repositories. `scripts/clippy.sh --all` lints them too, as a release does, and then only errors fail. Locally, `just clippy` and `just clippy-all` run the two forms.

The build of the whole workspace's tests links only while `tools/workspace_hack` is current; see section 2 of [Build lessons](/docs/engine-dev/building/build-lessons).

## Release notes

The body of a release is written by AI. If that job fails, the list of commits since the previous tag is used, if it fits in a release body. Otherwise the body says "Release notes coming soon.", and you edit the release afterwards. Missing notes never stop a release.

The body always has two sections, **Known Incompatibilities** and **Migration Steps**. The model is told to base them on the commits, and it reads the lines of a commit body that start with `BREAKING CHANGE:`, `Migration:`, `Incompatible:` or `Known issue:`. Write such a line when a change breaks something or asks something of the user when they upgrade. If the model leaves a section out, the script adds it and says that it was not assessed. The list of commits and the "Release notes coming soon." text get both sections too, filled with those same lines of the commits.

The script `.github/scripts/generate_release_notes.py` checks each response before parsing it (the call to compare or list commits, and then the call to GitHub Models). A status other than 200, an empty body, a content type that is not JSON or invalid JSON fails the job, naming the request, the status, the content type and the first 300 characters of the body.

## Release packages

The editor ships as one archive per platform: `pulsar_engine-windows-<arch>.zip`, `pulsar_engine-macos-<arch>.app.zip` or `pulsar_engine-linux-<arch>.tar.gz`. A release has one `SHA256SUMS` file covering every asset, and one cosign signature of it (`SHA256SUMS.sig`). For releases from 0.3.0, the Hub refuses to install an engine unless this signature is valid. It looks the signing certificate up in the public Rekor log, and accepts only the certificate of `release.yml` on `main`. If you rename that workflow or sign from another branch, the Hub rejects the release, so change `src/service/release_signature.rs` of the Hub in the same change. An archive contains:

- the editor with every plugin linked in;
- the shared libraries `wgpui_dylib`, `ui_dylib`, `helio_dylib`, `reflection_dylib`, `scenedb_api` and `profiling_api`;
- the implementation libraries `profiling_impl` and `scenedb_impl`;
- Rust's standard library for the target;
- `DirectML.dll` on Windows;
- the engine SDK in an `sdk/` folder beside the editor, which holds the sources that games are built from (see [Game build](/docs/engine-dev/building/game-build));
- the sample games `coin_run`, `first_person` and `platformer_2d` in an `examples/` folder, which `scripts/package-examples.sh` copies from the files that Git tracks;
- `THIRD-PARTY-NOTICES.txt` and `RUST-STD-COPYRIGHT.html`, the licences of what the package contains;
- `manifest.json`, which records the version, target, commit and `entry`, and lists every file with its size and hash. An installer checks this file and runs from it.

A release must not ship a package of another source than its tag. Before the job `upload-release` uploads anything, it reads the `manifest.json` of every editor archive. The job fails when an archive has no manifest, or when its commit is not the commit of the tag. The release then stays a draft, and the image of the relay is not pushed.

The layouts are chosen so that Hubs released before the packages existed can still install them, so keep them.

| Platform | Layout |
|---|---|
| Windows | One folder in the zip (old Hubs flatten it) |
| Linux | Files at the top of the tar.gz (old Hubs do not flatten a tar archive) |
| macOS | `Pulsar.app` at the top of the zip, with files in `Contents/MacOS`, `manifest.json` in `Contents/Resources`, and paths relative to `Pulsar.app` |

An old Hub accepts any asset whose name contains its operating system and architecture words when nothing else matches. No other asset may therefore carry both words, and so the relay is named `pulsar-relay-{win-x64,gnu-x64,gnu-arm64,darwin-arm64}`.

The script `scripts/package-release.sh` is the one place that builds and lays out a package, and a new shared library must be added to its list. It makes the `sdk/` folder with `pulsar-sdk-export`, a program in the `pulsar_project` crate. The script `scripts/smoke-release.sh <archive>` unpacks an archive elsewhere, checks that every package the SDK lists and every sample game is there, and opens a small project in the editor. It fails when the editor ends by itself, panics, or does not have the project's level open within five minutes. It also fails when the archive is over 250 MB (`PULSAR_MAX_ARCHIVE_MB`). For a package that passes, it writes the archive's size, the unpacked size and the seconds until the level was open into the job's summary and into the artifact `measure-engine-<platform>`, which GitHub keeps for 90 days. Those seconds are measured with a software graphics driver, so compare them with earlier builds, not with a player's computer. It runs for every platform except Windows on arm64, because GitHub builds that package on an x86_64 machine. The machines have no graphics card, so the editor draws with a software driver, slowly but completely. To package for your own machine, run `scripts/package-release.sh --platform windows-x86_64` in Git Bash, or `just package-linux` on Linux. A platform whose package fails this check is left out of the release. Without the Windows x64 package the release stays a draft, and the relay's image is not pushed.

The editor is released for Windows and Linux on x86_64 and arm64, and for macOS on arm64. There is no editor for 32-bit Windows, 32-bit Linux or Intel Macs, although you can still select those platforms when you build a game.

A release build also fails when the dialog helper (`pulsar_dialog_embed`) cannot be built, so a package never ships without it. To build without the helper, set `PULSAR_SKIP_DIALOG_HELPER=1`.

### Licence notices

Most open source licences require their text to travel with the program. The script `scripts/third-party-notices.py` writes `THIRD-PARTY-NOTICES.txt` from `cargo metadata`, and `scripts/package-release.sh` runs it for each target. A crate that ships no licence file gets the standard text from `crates/core/pulsar_platforms/licenses/`. That folder also holds the terms of DirectML and ONNX Runtime, which Cargo does not know about. A packaged game gets its own file from `pulsar_platforms::notices`. The About window of an installed editor has a **Third-party licences** button that opens the file.

`ci.yml` runs `scripts/third-party-notices.py --check`. The step fails when a crate has a licence that is not in the `ALLOWED` list of the script. Before you add a licence to the list, make sure that the engine and every game made with it can meet its terms.

### Code signing

An operating system warns about, or refuses to start, a download that is not signed. `scripts/sign-release.sh` signs the Windows and macOS packages when the repository secrets below are set. Without them the packages stay unsigned and the build prints a warning. When only some of the secrets of one method are set, the build fails.

| Platform | Secrets |
|---|---|
| Windows, Azure Artifact Signing | `ARTIFACT_SIGNING_ENDPOINT`, `ARTIFACT_SIGNING_ACCOUNT`, `ARTIFACT_SIGNING_PROFILE`, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` |
| Windows, certificate file | `WINDOWS_CERTIFICATE` (a `.pfx` file, as base64), `WINDOWS_CERTIFICATE_PASSWORD` |
| macOS | `MACOS_CERTIFICATE` (a Developer ID certificate as a `.p12` file, as base64), `MACOS_CERTIFICATE_PASSWORD`, `MACOS_SIGN_IDENTITY`, `APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_APP_PASSWORD` |

A signed macOS app differs from an unsigned one in two ways. The engine sources move to `Contents/Resources/sdk`, with a link where they were. `manifest.json` leaves out the app's executable, because signing the app changes that file after the manifest is written. Signing has not run yet, because the certificates do not exist. The Hub has not been checked against a signed app.

### Linux packages are built in a container

A Linux program needs at least the version of glibc, the C library of the system, that it was built against. A package built directly on a new Ubuntu would therefore not start on older distributions. The script `scripts/in-linux-container` runs a command in a container with glibc 2.28, which `scripts/linux.Dockerfile` describes, and both the editor and the relay are built through it. You need Podman or Docker to run it.

The package carries ONNX Runtime and OpenSSL 3, because not every distribution has them in the version the editor needs. The `README.txt` in the package lists what the system must still provide.

### The macOS package finds its libraries beside the editor

On macOS a program looks for a library at the path where the library was built, and no other Mac has that path. The script `package-release.sh` therefore changes every library's path to the folder of the editor, and adds OpenSSL, which otherwise comes from Homebrew. The smoke test fails when a package still loads a library from outside itself, because on the Mac that built it such a package starts without a problem.

### Nightly builds

Every 4 hours, `nightly.yml` looks at the newest commit of `main`. If that commit has no nightly yet, the workflow calls `package-engine.yml`, so a nightly holds the same editor packages as a release, without the relay. It publishes them in Pulsar-Native as the pre-release `nightly-<commit>` and keeps the newest 14. A platform whose build fails is left out of that nightly, and the others are still published.

On Windows, `package-engine.yml` also uploads the debug symbols of each package as `symbols-engine-<platform>`. Without them, a crash report shows addresses instead of function names. With them comes `builds.txt`, which has the commit and the ID of each symbol file as a crash report names it. The upload fails if the symbols are not those of the programs in the package (`.github/scripts/symbol_builds.py`). A Windows nightly already has them beside the editor's executable. A release has them as separate files, `pulsar-symbols-win-x64.zip` and `pulsar-symbols-win-arm64.zip`: unpack the one you need beside the editor's executable. For a package from `staging`, download them from its run within 30 days.

## Shared library releases

The shared UI, reflection, profiling, SceneDB and renderer libraries (see "Shared libraries" in [Plugin system](/docs/engine-dev/foundations/plugin-system)) are released from the repository that owns each one. Each repository's `sdk-release.yml` is a short caller of one reusable workflow in this repository, `.github/workflows/library-release.yml`. When the version of its `*_dylib` crate is bumped, it builds four platforms (Linux x86_64, Windows x86_64 and arm64, and macOS arm64; wgpu's DirectX 12 shader compiler has no 32-bit Windows build). It publishes the following under the tag `shared-v<version>`, a series of its own so that the repository's other releases never count as it:

- the library, and on Windows its import library;
- `<package>-<platform>-sdk.tar.gz`, a Cargo SDK with the crates inside the library already compiled ([Cargo-SDK](https://github.com/Far-Beyond-Pulsar/Cargo-SDK), `cargo sdk`);
- `<package>-<platform>-manifest.json`, which records the toolchain, the source and the hash of the `Cargo.lock` it was built with.

The SDK is cut from `sdk_roots` (`tools/sdk_roots`), a package that depends on all six libraries and on the feature pin, so one build covers the whole chain. Helio sits on top of this, and Helio's SDK holds every crate of the six.

### How plugin builds use the SDK

Plugin builds fetch the SDK with `cargo sdk fetch` and run `cargo build` under `cargo sdk exec`, so the crates inside the libraries are served instead of compiled. A plugin release first checks that every library has a release (a different `Cargo.lock` only produces a warning). The libraries are released first, and then the plugins and the engine.

The engine release and the nightly build do **not** use the SDK. A served crate is matched by its Cargo hash, which for a path dependency does not cover the source, so an SDK released before the current Helio pin (with the same version) hands out old code. This broke the nightly build of 2026-12-02 (`helio-tasks` lacked new trait methods). macOS plugin builds do not use the SDK either, because a stale `ui_dylib` broke their link (issue Pulsar-Native#2064). Windows and Linux plugin releases still carry this risk until the SDK is matched to the source commits it was built from.

### What makes the SDK match

Cargo derives the hash in a crate's file name from its source, features, dependencies, profile, target, flags and compiler. Builds of the same workspace can give a crate different features depending on what else is in the build, and under resolver 2 the copy used by a build script or procedural macro is unified separately from the copy used by target code. The crate `tools/workspace_hack` (generated by `cargo run -p hack_gen` and checked with `--check`) lists every crate inside the libraries with the union of its features, both as a dependency and as a build dependency, for each platform. The engine, every plugin build and `sdk_roots` include it, so every build resolves to the same hashes. Regenerate it whenever a dependency of a library or plugin changes.

Measured on Windows x86_64 with one plugin and an empty target directory, a build took 640 seconds without an SDK and 222 with one (see `docs/benchmarks.md` in Cargo-SDK). The SDK for one platform is about 1 GB compressed. A release asset is limited to 2 GiB, and the workflow fails above that limit.

The shared library mechanism has been verified on Windows x86_64 only. The Cargo configuration for the other platforms (`prefer-dynamic` and rpath) and the export of native libraries are untested until their CI runners pass.

## Tools for checking your work

- [arbitre](https://github.com/jdx/arbitre) lints the workflow files. It is the new name of `jactionlint`. `just arbitre` runs it and needs `arbitre` and `shellcheck`. Its settings are in `.github/arbitre.yaml`, and a comment `# arbitre ignore=<rule>` silences one rule.
- [cargo-mutants](https://mutants.rs) judges tests. It changes the code on purpose and reports each change that no test notices, which Coverage cannot tell you. No workflow runs it. It takes a long time, so limit it to the file you changed, for example `cargo mutants -d tools/repo_check --file '**/manifests.rs'`.

## Related pages

- [Build lessons](/docs/engine-dev/building/build-lessons)
- [Building a game](/docs/engine-dev/building/game-build)

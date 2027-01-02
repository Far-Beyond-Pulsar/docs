---
title: "Packages"
description: "How a project adds content from GitHub, what the project's files record, and what a package may hold."
order: 11
lastUpdated: "2026-12-30"
---

A **package** is a GitHub repository, or a folder of one, that a project adds to get files made elsewhere. This page is about the crate `package_manager`: the files of a project and of a package, how versions are chosen, what is refused and what happens on disk. A package holds content, plugins or both. Plugins are native code, and nothing from them is built until you [allow it](#packages-with-plugins). Scripts are refused.

You use them in the Extensions window of the editor or from the command line.

```text
pulsar search [<words>…] [--refresh]
pulsar inspect <owner/repository> [--version 1.4.0 | --rev <commit>] [--folder <dir>] [--id <id>]
pulsar add <owner/repository> [--version 1.4.0 | --rev <commit>] [--folder <dir>] [--id <id>] [--with-code]
pulsar allow <id> [--yes [--try-anyway]]
pulsar disallow <id>
pulsar update [<id>]
pulsar remove <id>
pulsar restore [--locked]
pulsar new-package <folder> --id <id>
pulsar check-package <folder>
```

Each command works on the current folder, or on `--project <dir>`. `pulsar search` needs no project.

To see what a package holds before you add it, run `pulsar inspect`. It downloads the package into the app data cache and prints the versions that would change, the size, and for each plugin its crates, the build scripts they run and the contracts it needs. It adds, builds and runs nothing. The crates that the plugin's own crates need in turn are not in this list, because only Cargo can find them. `pulsar add --with-code` prints those.

## Adding twelve rocks

You need rocks, and somebody has published a package `acme.rocks`. You run one command:

```text
pulsar add acme/pulsar-rocks
```

This is what happens, and each step has a section below.

1. The engine looks at the repository's releases and takes the newest one that works with your engine, 1.4.0 ([Choosing versions](#choosing-versions)).
2. It reads the package's description and finds that it needs a second package, `acme.stone`. This one is added to the plan.
3. It checks both. Is there a script or a program inside that nobody told you about? Is a file name dangerous? If so, it stops here ([What is refused](#what-is-refused)).
4. It shows the plan and, once you agree, downloads the files and moves them into place in one step. If the connection fails in the middle, your project is as before ([Changes are all or nothing](#changes-are-all-or-nothing)).
5. `Pulsar.toml` now says "acme.rocks, 1.4.0", which is what you asked for. `Pulsar.lock` says exactly which commit that was and what the files look like. You commit both, and a colleague who opens the project gets the same rocks, byte for byte.

In the file browser the rocks are under `plugins/acme.rocks/`. You can place them but not change them. If you want to change one, "Edit in project" makes the package your own copy.

## Finding a package

A public repository, [Far-Beyond-Pulsar/Plugins](https://github.com/Far-Beyond-Pulsar/Plugins), keeps a list of packages. **Browse** in the Extensions window, `pulsar search` and the chat agent's `packages_search` all read it. A search finds the packages that have every word you type somewhere in their name, id, description, publisher, repository, tags, categories or file types. A file type is found with or without the dot. Without words you get the whole list.

Being listed does not mean that anyone reviewed the package. What you add comes from the package's own repository, and it is checked and reviewed like any other. A package does not have to be listed to be added.

The engine asks GitHub for the list when you browse or search, and when it chooses a version for an add or an update. It asks at most once an hour. **Read again** in the window and `--refresh` on the command line ask at once. When GitHub cannot be reached, you get the list as it was last read, with a note that says so.

### Listing a package

To list a package, open a pull request there that adds a file `packages/<name>.json`. It says only where the package is:

```json
{ "id": "acme.rocks", "repo_url": "https://github.com/acme/packs", "folder": "rocks" }
```

`id` is the one in the package's `pulsar-package.toml`. `folder` is for a package that is not at the top of its repository.

A workflow of that repository reads everything else from the newest release of each package and writes one file, `index.json`, which the engine downloads. A new release therefore shows up without a change to the list. The workflow only reads files. It never builds or runs a package, because anyone can ask to be listed. The reader of the file is `package_manager::registry`.

| A listing shows | Read from |
|---|---|
| Name, one sentence | `pulsar-package.toml`, or `pulsar-plugin.toml` |
| Icon (PNG, JPEG or WebP, at most 32 KB) | `icon` in `pulsar-plugin.toml` |
| Publisher | The owner of the GitHub repository |
| Newest version and its date | The release tag |
| Oldest version of Pulsar | `engine` in `pulsar-package.toml` |
| Code or content only | `plugins` in `pulsar-package.toml` |
| Categories | `categories` in `pulsar-package.toml` |
| File types | `[contributes] extensions` in `pulsar-plugin.toml` |

`categories` takes `languages`, `rendering`, `gameplay`, `assets` and `editor-tools`. The list in the window can be filtered by them.

### Deprecated packages and withdrawn versions

The owner of a listing can add two keys to its file:

- `"replaced_by": "other.id"` marks the package as deprecated. The list says which package to use instead. The package stays installed where it is used.
- `"withdrawn": ["1.2.0"]` takes a release back. An add or an update without a version does not choose it. An add that names the version still works, with a note. A project that has the release in `Pulsar.lock` restores it as before.

## Private repositories

A package can be in a private repository that you may read. The engine keeps no password and has no sign-in of its own. It uses the one that git has for `https://github.com`, for example from Git Credential Manager, from the macOS keychain or from `gh auth setup-git`. If git can open the repository on your computer, so can the engine. Git must be installed.

The engine first asks GitHub without a sign-in. Only when GitHub refuses does it run `git credential fill`, and git may then open its own window for you to sign in. GitHub gives the same answer for a repository that does not exist, so a mistyped name can open that window too. The name and password go to `github.com` only, for the repository and for its Git LFS objects. If GitHub does not accept them, the engine tells git to forget them, as git does itself, and the next try asks again.

Everyone who opens the project needs access to the repository. For someone without it, the package stays "not downloaded" and the message says that git has no sign-in for it. A build machine needs a credential helper or `GIT_ASKPASS`, because the engine never asks in a terminal.

## In the Extensions window

Packages are in the **Installed** group of the list: those the project asked for come first, then those they brought in. A package that is not downloaded is in the **Needs attention** group. Each row shows the name and the first sentence of the description, and marks a package that has an update or needs attention. The package's details show its version, its repository and its state.

- **Browse** shows the [list of packages](#finding-a-package) with a search box and a filter by category, up to 100 at a time. Each row shows the newest version, its date, the publisher and whether the package has code. It also says when the newest release needs a newer Pulsar. **Details** on one opens the add form filled in for it and shows its page, as below. A package that the project already has is marked.
- **Show details first**, on the add form, finds the commit that an add would start from (by the release tags, or the commit you gave), reads its `pulsar-package.toml` and `README.md` from `raw.githubusercontent.com` and shows the page of the package. For a package with plugins it also reads the `pulsar-plugin.toml` and `Cargo.toml` of the first one, for the authors and links. Nothing is built or run. No file of the content is downloaded and the project does not change. A private repository is fetched into the app data cache instead, so that the sign-in goes to `github.com` only. What is added is decided again from the downloaded files. **Back** returns to the form.
- The **page** of a package is the same before and after you add it, apart from the main button, which is **Add** or **Update**. It has the header, the README as formatted text, and the version, license and links. Images and HTML are left out of the README, and links open in your browser.
- **Add** takes a repository and, if you want, a version, a commit, a folder or a package id. **Download and review** fetches the package into the app data cache and shows its files, their sizes and what it needs. The project changes only when you confirm.
- **Check for updates** reads the release tags of the listed packages. It downloads no files.
- The **Versions** tab of the page lists the newest 30 releases, by the release tags. Opening it reads the tags and, for a public repository, asks `api.github.com` for the date and notes of each GitHub release. Where GitHub gives none, for example after too many requests, only the versions are listed. **Use this version** on an added package takes that version, also of another major version, and shows the review first. Before a package is added, it shows the page of that version. A downgrade is allowed. If another package needs a higher version, that one is used and the review says so.
- A removal's review names the project's files that hold a path `plugins/<id>/` or the id of one of the package's assets or classes. The list can miss uses: a path that a script builds, or a compressed file. A file over 64 MiB is not read, and the review says when it knows the list is incomplete.
- A package with plugins is marked in the review of an add, an update or a version change, and the button that adds one reads **Add and review code**. Writing its files allows nothing. The window then works out what building the plugins would compile and lists each plugin and every crate from outside the engine. **Allow this code** gives the [permission](#packages-with-plugins) for what is listed, and **Not now** leaves the package in the project and out of the game. While a downloaded package waits, the window shows a banner and the Problems panel a finding, and its details offer **Review native code**. A package waits again when a sync finds that it would now compile a crate that you have not allowed. When a sync could not find out what a package would compile, the Problems panel says that it was left out of the game, and why.
- When the content needs an engine plugin that the project has turned off, the review offers to turn it on. It stays off unless you press the button. Reopen the project afterwards.
- **Copy into project**, on a sample in the details, copies it to `samples/<id>/<folder>/` after a second press. Nothing is written over, and a sample with a class that the project already has is refused.
- The window looks at `Pulsar.toml` and `Pulsar.lock` every two seconds. After a pull or a branch switch that names other versions, it says that packages changed and offers **Apply**, or **Restore** when files are missing. Nothing is remounted or fetched before you press it.
- **Update**, **Remove** and **Restore** are on the package's details. Every change that moves a version is reviewed first. A restore of exactly what the lock names starts at once, unless it has something to say: that a release tag moved or is gone. The locked commit is installed either way. A restore refuses a locked package that needs a newer engine.
- A running job shows its step and a **Cancel** button, and appears in the Tasks window. Changes are refused while a game runs or a build is going.
- When a project opens with packages that are not downloaded, or with files that disagree, a notice offers **Restore**, and the Problems panel lists a finding. Nothing is downloaded until you press it, unless you turned on **Download Packages on Open** (Editor Settings, Source Control; off by default). With it on, opening a project whose only problem is missing files downloads what `Pulsar.lock` names, without a review, and changes neither `Pulsar.toml` nor `Pulsar.lock`. A moved or removed release tag then goes to the log, and a failed download shows the notice. Files that disagree are never resolved unasked.

The texts of this part are in `crates/editor/ui_plugin_manager/locales`. Messages from `package_manager`, such as why a package is refused, are in English.

## Suggested plugins

The editor suggests plugins from two sources. Nothing is turned on or installed without a click.

**A file that is missing something.** When you open a file that has no editor or no language server, the editor looks for a plugin that handles it. It looks at the plugins that are installed but off, and at the listed packages in the copy of the list that was already read. It sends nothing anywhere. The message offers **Yes**, **No** and **Never**. **No** asks again the next time the project is open. **Never** stops the offer for that plugin when you open files in this project.

**What the project recommends.** A project can list plugins that its team should have:

```toml
[recommended]
plugins = ["pulsar.json", "acme.rocks"]
```

The list is a suggestion. `[packages]` stays the list of what the project needs, and `[plugins]` stays what is on or off. When the project opens, one message lists the recommended plugins that are off or not installed. Installed ones start checked and the others start unchecked. **Apply** turns on or adds the checked ones and remembers the unchecked ones. **Not now** changes nothing.

A plugin that you turn on works after you open the project again. A package that you choose to add opens in the Extensions window, with the usual review. The **Recommended** section of that window shows what you answered and can undo it. Your answers are kept for you, in `plugin_recommendations.json` in the app data folder, not in the project.

## The project's files

`Pulsar.toml` records what you asked for. You may edit it by hand.

```toml
[packages]
"acme.rocks" = { github = "acme/pulsar-rocks", version = "1.4.0" }
"acme.props" = { github = "acme/pulsar-kit", folder = "packages/props", rev = "<40 characters of a commit>" }
```

`Pulsar.lock` records everything that list brings in: the exact commit of each package, a SHA-256 hash of its files and, for a package with plugins that you allowed, the [crates they compile](#packages-with-plugins). Commit both files. A second machine then gets the same bytes, as long as the repository still has the commit.

The files of downloaded packages are in `.pulsar/packages/<id>-<commit>/`. Version control ignores that folder, and you never edit it. The content of each package appears, read-only, at `plugins/<id>/`.

Two situations make the two committed files disagree: you edit `Pulsar.toml`, or a merge changes one of them. `pulsar restore` brings them to agree again. `pulsar restore --locked` fails instead, which is what a build machine wants. `pulsar package` runs a locked restore before it packages.

## Packages you are writing (`path` packages)

A package can also be a folder of the project. `Pulsar.toml` lists it by `path`, and `Pulsar.lock` records its path, version and dependencies, without a commit or a hash.

```toml
[packages]
"me.kit" = { path = "packages/me.kit" }
```

Its content appears at `plugins/<id>/` like any other package's, and there you can create, change, rename and delete files. You work under the same paths and ids that every user of the package will have, so nothing is converted when you publish it. To publish, push the folder to a repository of its own and tag it.

- **New package**, in the Extensions window, makes `packages/<id>/` with the same files as `pulsar new-package`, described under [A package](#a-package), and lists it in `Pulsar.toml`.
- **Edit in project**, in the details of a downloaded package, copies it to `packages/<id>/` and changes its entry to that path. References do not move. The entry keeps `github`, the version or commit, and the commit it was copied from.
- **Return to the published version**, in the details of such a copy, plans the published package again, at the version or commit the entry kept. The review says if that is not the commit that was copied, and lists the files of your folder that the published package does not have as they are. The folder moves to `.pulsar/trash/packages/`; it is not deleted. A folder that is not this package's, is reached through a link or holds another listed package is left where it is, and the return is refused.
- **Remove** takes the entry out of `Pulsar.toml`. The folder and its files stay. A package whose folder has been deleted or can no longer be read can still be removed.

The folder must be inside the project and reached through no link. It cannot be under `plugins/`, `extensions/`, `src/`, `target/` or a folder whose name starts with a dot. Only `path` packages are writable. Downloaded ones stay read-only.

While a `path` package is mounted, project listings leave its real content folder out, so each file is in the project once, at `plugins/<id>/`. The manifest, the README and the samples stay visible under `packages/<id>/`. Copying a folder in the file manager still takes the hidden files with it. A write under `plugins/<id>/` is refused if any part of its path is a link or leads out of the content folder, and files are replaced atomically, so a hard link is never written through.

Asset ids of a package's files are kept in its own table, `plugins/<id>/asset_ids.json`, and never in the project's `.pulsar/asset_ids.json`. A file of a downloaded package that has no id in that table cannot be given one.

The tests of `path` packages pass on Linux. Nothing described in this section has been tried in the editor.

## A package

The file `pulsar-package.toml` at the top of the package says what it is.

```toml
id = "acme.rocks"       # permanent: it is part of the path of every file
name = "Rocks"
version = "1.4.0"       # equals the tag it is released under
description = "Twelve rocks and a cliff"
license = "MIT"
engine = "0.3.3"        # the oldest engine it works with
content = "content"     # the folder shown as plugins/acme.rocks/
requires = []           # engine plugins the content needs

[[samples]]             # optional: folders a project may copy
name = "Cliff scene"
path = "samples/cliff"

[dependencies]
"acme.stone" = { github = "acme/pulsar-stone", version = "2.1.0" }
```

An id uses lower case letters, digits, `-` and `_`, in parts separated by dots. Ids that start with `pulsar.` belong to the engine.

Samples are not shown under `plugins/` and follow the same rules as the content.

`pulsar new-package <folder> --id acme.rocks` writes a package with no assets yet: a manifest, a README and `content/asset_ids.json`, an empty table of asset ids. It passes the check as it is. A package needs at least one file in its content folder, so keep the table until there are others. `pulsar check-package <folder>` checks one as adding it would. It reads the files that a commit would hold, so in a git repository it leaves out what git ignores and does not track, such as the `target/` folder of a plugin that you built. It also reports sample folders and `asset_ids.json` entries that are missing, and any asset or class id published under the newest version tag that has changed or gone. It warns about a missing license and about references to `plugins/<name>/` outside the package, its dependencies and `requires`. It exits non-zero on problems.

To release a version, push the tag `v1.4.0`. A repository that holds several packages uses `<id>-v1.4.0`.

The content folder can hold a table of asset ids, `asset_ids.json`, in the same form as a project's. Every class in a package needs its `class_id` already, because the engine never writes an id into a package class.

## What is refused

A package comes from someone you may not know, so the engine checks every file before it writes any of them into your project.

- In a content folder, and anywhere outside the plugin and crate folders, code: source files, libraries, programs, shell and script files, shader source, `Cargo.toml`, `build.rs` and `pulsar-plugin.toml`, and any file that starts like a program.
- Anything in a class folder other than `class.json`, `prefab.json` and pictures. This rule keeps scripts out whatever their language calls them.
- Symbolic links, git submodules and broken Git LFS pointers.
- Paths that would leave the package, names Windows reserves, names with characters that are not seen, and two names that differ only in case.
- Files the operating system acts on, such as shortcuts, `desktop.ini` and `autorun.inf`.
- A class name, class id or asset id that the project or another package already uses.
- More than 100,000 files, a file over 256 MiB, a package over 4 GiB, or more than 16 GiB of packages in one project.

The engine writes each file straight from git's stored objects. It never checks out a working copy, so no hook or filter of the repository runs. It only fetches from `https://github.com` and follows no redirect to another host. If your git configuration rewrites that address (`url.<base>.insteadOf`), the fetch is refused.

## What is checked, and what is not

A package is somebody else's work, and its plugins run on your computer with your rights. This table says what the engine finds out for you and what is left to you.

| Question | Checked by the engine? |
|---|---|
| Are these the files of the commit you are shown? | Yes. They are read from git by the whole commit hash, and their SHA-256 is in `Pulsar.lock` |
| Do all machines of a team get the same files? | Yes. A release tag that moves changes nothing, and a restore says that it moved |
| Are the files really from the repository that `Pulsar.lock` names? | Yes. This computer remembers the repository and commit it read a folder from. If the lock names another one, the package counts as not downloaded |
| Is there code outside the plugin folders, or a program that is already built? | Yes, by file name, by the first bytes and by the class folder rule. The package is then refused |
| Which crates from outside the engine does a plugin compile? | Yes. Each is listed with its version, source and checksum, and no other one is compiled |
| What does the code do? Is it safe? | **No.** Nobody has read it, and no scan is run |
| Who wrote it? | **No.** Signatures of commits and tags are not checked |
| Did the repository's owner publish that commit? | **No.** GitHub also hands out the commits of a repository's forks under the address of the repository. GitHub's page of such a commit says that it belongs to no branch there |
| Are the crates known to have a security problem? | **No** |
| What may allowed code reach? | **Nothing holds it back.** Build scripts, procedural macros and the plugin have all the rights of the person who builds or plays |

So the question that you answer when you allow a package is whether you trust the people who wrote it and its crates. Read the code first: the review links to it.

## Packages with plugins

A package can list plugin folders. `pulsar add <owner/repository> --with-code` writes such a package into the store and prints each plugin and every crate from outside the engine that building them compiles. It allows nothing. Read the list, then run `pulsar allow <id> --yes` to allow exactly that. The Extensions window has the same two steps. The agent tools refuse to add a package with plugins, but can restore and update one that is already there.

Both lists name the repository and the whole commit hash, with a link to that commit's files on GitHub. If you allowed the package on this computer before, in any project, they also say what is new since then:

- the version that you allowed last, with a link to GitHub's comparison of the two commits
- each crate that was not on the list then, which includes another version of one that was
- a warning if the files came from another repository then

A permission that was given before the engine kept this has nothing to compare with. The first review after it then looks like that of a new package.

Most crates come from crates.io or GitHub. A crate from another host was published where few people look at the code, so both lists name it in a warning with its host. The warning refuses nothing: you decide whether you trust the host.

A permission is for the SHA-256 of the package's files and for a set of crates, each with its version, source and checksum. It is kept in the app data, outside every project, so a cloned project brings none: run `pulsar allow <id>` to see the list, and add `--yes` to allow it, or open the package in the Extensions window.

Allowing also writes the list of crates into the package's entry in `Pulsar.lock`. Commit it. Every other machine then resolves the same versions, so your team is asked about the list that you saw and not about whatever is newest that day. The record allows nothing by itself. It is dropped when the package's files change. The entry then has a line such as this one, with one text for each crate:

```toml
crates = ["talk_sdk 1.0.0 registry+https://github.com/rust-lang/crates.io-index <checksum>"]
```

The recorded versions come before the ones in the project's `Cargo.lock`, which an engine update rewrites. The engine's own versions come before both. If Cargo cannot use a recorded version, for example because another crate of the game needs a newer one, the package is resolved without the record and waits until you allow the new list.

The crates are found with `cargo metadata`, which downloads them and runs no build script. It resolves the whole workspace that a sync would generate, with your scripts crates and plugins in it, because Cargo adds up the features that all of them turn on. The workspace is a copy in the app data, `package_review/`, so that no `.cargo/config.toml` or toolchain file of the project takes part.

A sync resolves it again before it writes the generated project. A plugin whose files are not allowed, or that would compile a crate that is not on the list, is left out of the game, and the sync's problems say why. The sync also records in `.pulsar/build/generated.json` what it left out because of its crates, which is where the Extensions window and the Problems panel read it. A build from the editor shows the sync's problems as warnings when it ends. The workspace that a platform builds is resolved on its own, so a build checks that one too, and stops if a package would compile something else there. When the list passes, the sync writes the versions it resolved into the project's `Cargo.lock`, so the build compiles what was checked. An update that changes any file of the package asks again.

To take a permission back, press **Take permission back** in the package's details in the Extensions window, or run `pulsar disallow <id>`. It is taken back for the files that the project has now, in every project on this computer that has the same files. The game is generated again without the plugins, and the package waits like one that was never allowed. An editor that has already loaded one of the plugins keeps it until you restart it, because a loaded library cannot be taken out of a running program. The crates in `Pulsar.lock` stay, so allowing the package again gives the same versions.

`pulsar package` refuses to package while a plugin that is on waits for permission. `--allow-packages` allows, for that run only, what `Pulsar.lock` names: the files of each package and the crates recorded for them. If a package would compile any other crate, or its crates were never recorded, nothing is packaged. Use it on a build machine that trusts the lock it was given.

### Another engine version

Native code is held to the engine it was written for. A package's plugin is built on the engine minor version that the package's `engine` names, for example any 0.3 release for `engine = "0.3.3"`. On another minor version the game is built without it and the editor does not load it, until the package is updated or you try it anyway. In the Extensions window, **Review native code** then warns you and offers **Try anyway**. On the command line, add `--try-anyway` to `pulsar allow <id> --yes`. The choice is kept with the permission, on your computer, for those files and that engine minor version. `--allow-packages` does not make it for you. A package that names no engine is held to the minor versions you allowed it on.

### In the editor

Once a package is allowed, its plugins are built and loaded like the project's own: **Build for the editor** in the Extensions window, described under "A project's own plugins" in [Plugin system](/docs/engine-dev/foundations/plugin-system). The project folder's permission plays no part. This needs the source checkout the editor was compiled from, so an installed editor builds the plugin into the game only, and its components cannot be placed in levels there. The plugin needs a `dll` feature and a `cdylib` crate type, or the window says that it cannot be built.

The checkout has its own `Cargo.lock`, so Cargo could pick other versions there than it did for the game. The build therefore runs in two steps. The first only resolves, with `cargo metadata`, and compiles nothing. It starts from the versions that `Pulsar.lock` records. If the plugin would then compile a crate from outside the engine that your permission does not list, the build stops. The window then names those crates and shows **Review native code** beside them, and **Build for the editor** no longer covers the package. The review lists them with the crates of the game, and allowing it lets you build again. `Pulsar.lock` does not record them, because the game does not compile them. The editor remembers such a refusal until you close it, so after a restart the first build checks again. If your permission covers every crate, the second step builds with `--locked` from that resolution, and the checkout's `Cargo.toml` and `Cargo.lock` are put back afterwards. The whole package folder is copied into the checkout for the build, without its content and samples.

A package with plugins cannot be edited in the project.

### Files from a vendor

A package's plugin can need files that it may not carry, such as a vendor's SDK. It lists them as described under "A vendor's files" in [Plugin system](/docs/engine-dev/foundations/plugin-system), and they are handled the same way. `pulsar inspect` and the review of the native code name the files, the vendor, the size and the host they come from.

Allowing the code does not accept the vendor's licence. Once the code is allowed, the package's details in the Extensions window have a "Files from its vendor" part. You read and accept the licence there, and the files are then downloaded. Until they are on your computer the game is built without the plugin, and the sync's problems say what is missing. The command line has no way to accept a licence, so on a build machine without the files `pulsar package` prints a warning and makes the game without the plugin.

## What the engine reads of a package with plugins

`preview_add` reads such a package without adding it, so that a person can be shown what it holds and needs. `pulsar inspect` prints it. No window uses it yet.

`preview_add` downloads over git into the per-user cache and returns a `Preview`. It holds the changes, the `Pulsar.lock` that the project would have, the engine plugins that would need to be turned on, the download size and one listing for each plugin. A listing names the plugin's crates, which of them have a build script or are procedural macros, the native library that a crate says it links, the engine crates, crates.io and git dependencies, the contracts it requires and provides, and the files of another vendor that it would ask to download. A `Preview` is not a plan, so nothing can apply it. Nothing is written into the project, and nothing is built or run.

Reading and adding a plugin package apply these rules on top of those for content:

- A plugin folder, and each crate folder it reaches by `path`, holds source and data only. Programs and libraries that are already built are refused, by name and by their first bytes, as are scripts and Git LFS files.
- A crate's `Cargo.toml` may not contain `[workspace]`, `[patch]`, `[replace]` or nightly features, and the package may not contain `.cargo/` or a toolchain file.
- A `path` dependency must stay inside the package. A git dependency needs an `https://` address and a full commit in `rev`. Other registries are refused.
- Every source file that Cargo is told to compile must belong to its crate.
- Plugin ids that start with `pulsar.` and editor-only plugins are refused.

The dependency lists hold what the package's own manifests name. What those dependencies depend on in turn is not listed, because only Cargo's resolution can tell, and it is not run. These checks are not a sandbox. A build script or a procedural macro that is allowed to run has all the rights of the person building.


## Large files (Git LFS)

A package may keep large files in Git LFS. The engine recognises a pointer file and asks the repository's LFS server over HTTPS for the object, with git's sign-in only if the repository is private. Each object must have the SHA-256 and the size that its pointer names. The size counts towards the same limits as any file. Objects are kept in the app data cache. GitHub limits the LFS bandwidth of a repository, so a much-used package can stop downloading until the limit resets.

## Choosing versions

A project uses one version of each package. `version = "1.4.0"` means 1.4.0 or later within major version 1. Below 1.0, the minor version must also match. Each package is used at the highest version that anything asks for. A new release changes nothing until you run `pulsar update`.

Two packages that need different major versions of a third are refused, and the message names both. `pulsar remove` never takes another package back to an older version. Instead, it lists that package in `Pulsar.toml` at the version in use.

`pulsar add` picks the newest release that your engine is new enough for. `pulsar update` stays within the major version. To move to a new major version, use **Use this version** on the **Versions** tab or run `pulsar add` with `--version`.

## Changes are all or nothing

Every operation first makes a **plan**: what is added, what changes and what goes. Nothing in the project changes while the plan is made. Applying the plan writes all the files to a staging folder, checks them and then moves them into place. If something fails or you cancel, the project stays as it was.

The Extensions window shows the plan before it applies it. In code, the functions are `plan_add`, `plan_remove`, `plan_update`, `plan_restore` and `apply`. They block, so call them from a background task.

## Agent tools

The editor's chat agent has `packages_list`, `packages_search`, `packages_plan` and `packages_apply`. `packages_search` answers with at most 50 packages of the [list](#finding-a-package), and says how many more there are. `packages_plan` changes nothing in the project but may download from any public repository into the per-user cache. Like the agent's web search and URL fetch, both run without asking. Because both write that cache, Plan mode and subagents do not get them. A plan's `changes` list holds each version change, the repository each incoming package comes from, the engine plugins it needs, the files a return would move to the trash and the project files that use what a removal takes (the first 20 of each). `packages_apply` takes that list, asks on every call with it on its card, and changes nothing if the list differs by the time it runs. It does not run while a game runs or a build is going. No tool can allow a package's code.

## Opening a project

Opening a project uses the network only with **Download Packages on Open** turned on. `status` says whether packages are missing or whether the two files disagree. `mount_installed` shows the packages that are present and returns a **lease**; the editor calls `mount_project_packages`, which keeps that lease for the open project. While an editor holds the lease, another editor does not remove those folders.

A folder is shown only after this computer has checked it against git. A cloned project can carry its own `.pulsar/packages` folder, and a lock with a hash that fits it, so those two prove nothing together. The check is recorded in the app data, outside the project, with the repository and the commit that the files were read from. A folder with no record, with a file written since, or with a record that names another repository or commit than `Pulsar.lock` does, counts as missing until `pulsar restore` checks it again. The first version of the engine that records the repository asks for one restore of each project's packages. It downloads nothing that is still in the app data cache.

## In a packaged game

Every file of every package ships with the game, because a script may name any of them. To make the game smaller, turn on **Ship Only Used Package Files** on the Game page of Project Settings. The game then gets only the package files that its levels, classes and assets use, as it does with the project's own files. A package asset that a script names ships too, unless the script puts the name together as it runs. Levels and input files that only a script names do not. [What a build includes](/docs/engine-dev/building/cook-reference-graph) describes how the build finds what is used.

## Disk and network

| Folder | What it holds | Limit |
|---|---|---|
| `<project>/.pulsar/packages/` | The files of each locked package | 16 GiB of packages a project. Unused folders go after each change |
| `<app data>/packages/` | The repositories that packages were fetched from, and their LFS objects | 8 GiB, oldest first |
| `<app data>/package_records/` | One small record for each package folder that was checked | 16 MiB, oldest first |
| `<app data>/package_code_trust.json` | What you allowed of packages' plugins | 512 entries |
| `<app data>/package_review/` | A copy of the game's crates while what packages compile is checked | 256 MiB, removed after each check |

The network is used by `add`, `update` and `remove` when a version is not yet downloaded, by `restore` when a commit is missing, and by a search when the list of packages was last read more than an hour ago. An add or an update also reads the list then, to skip withdrawn releases.

## What is not there yet

- Loading a package's plugin in an editor that was installed without the engine sources.
- One package's plugin using a crate of another package by the package's id. It can name the crate as a git dependency with a full commit, like any other.
- A picture or a rating of a listed package.
- Scanning is by file name, by the first bytes and by the class folder rule. A shader or material graph is data to these checks.

If a repository is deleted, a machine without the files cannot get them, and the lock cannot help.

## How far this is tested

The package tests, the tests of the `pulsar` commands and the tests of the Extensions window passed for content packages. The tests of `path` packages passed too, on Linux. Adding and allowing a package with plugins, recording its crates, leaving it out and allowing it for one run are covered by tests against a small stand-in engine, with a stand-in for crates.io. So is `pulsar inspect`. Finding a package is covered by tests against a small git server. `pulsar search` also read the list on GitHub, on Linux, and gave the earlier list when GitHub could not be reached; no package was listed there yet. **Browse** was not looked at in the window. Signing in with git is covered by a test against a small git server that asks for a name and password. A private repository on GitHub was opened with git's own sign-in on Windows. Git LFS in a private repository is not tested at all. The warning about another host is covered by tests of the text, and was not looked at in the window. In the editor on Windows, one package with a plugin and one crate from crates.io was reviewed, allowed and built into a game from the Build window. After that crate changed to another version, the next build left the plugin out and the Problems panel named the package. That package came from a repository on the same computer.

A package from a private repository on GitHub was also tried in the editor on Windows, in a light and a dark theme. It was added by its commit, reviewed, allowed and built into a game. After a move to a newer commit the review came back. It named the version that was allowed last and the one crate that was new, and the Problems panel said that the package waits to be allowed. After it was allowed, `pulsar` built the game with the newer version. Neither game was run, and the buttons that open GitHub were not pressed. Choosing a version by its release tag was not tried on GitHub, only against the small git server.

Building a package's plugin for the editor has not been tried, nor have the restore checks, content packages in the editor, **Return to the published version**, **Show details first**, downloading on open and the agent tools. A vendor's files for a package's plugin are covered by a test with stand-in files, and were not downloaded from a vendor in the window.

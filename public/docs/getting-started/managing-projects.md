---
title: Managing Projects
description: Find, filter and act on your projects from the Hub's Home screen.
order: 4
icon: LayoutGrid
---

The Home screen of Pulsar Hub lists every project you have opened or added. This page shows how to find a project, act on it and manage engine versions. Each project card shows a thumbnail when the project has one, its folder path and how long ago it was last open.

![The Hub's Home screen](/docs/assets/getting-started/hub-home.webp)

## Search

To filter the grid by name, type in the search box. The counter beside it reports the number of matches, for example `1 of 19 projects`.

![Searching projects](/docs/assets/getting-started/hub-search.webp)

## Project actions

Right-click a card to see its actions:

| Action | What it does |
| --- | --- |
| Open | Starts the editor with this project. |
| Git Manager | Opens the git window for the project's repository. See [Git Manager](#git-manager). |
| Project Settings | Opens the settings window scoped to this project. |
| Reveal in File Explorer | Opens the project folder. |
| Copy Path | Copies the folder path to the clipboard. |
| Remove from Recent | Takes the project off the Home grid. The folder on disk is untouched. |

![Project card actions](/docs/assets/getting-started/hub-project-menu.webp)

## Git Manager

The **Git Manager** is the window for your project's version history. In it you stage and commit changes, read differences, switch branches and look through past commits. It can also merge branches, put changes aside and delete branches.

### Merge a branch

A **merge** brings the commits of another branch into the branch you are on. To merge, press the merge button on a branch in the branch list, then confirm. Commit or stash your own changes first. The Git Manager refuses to merge over them, so that you can always go back.

A **conflict** is a file that both branches changed in ways Git cannot combine. The Git Manager lists conflicted files above your changes. For each file, choose one of these:

- **Ours** keeps the version of the branch you are on.
- **Theirs** takes the version of the branch you are merging in.
- The tick button marks a file as resolved after you have edited it yourself. It is for text files.

A binary file, such as a texture or a mesh, cannot be combined, so choose **Ours** or **Theirs**. When no conflicts are left, commit to finish the merge. To give up instead, press **Abort merge**. Aborting throws away your choices and staged changes, and keeps unstaged edits to other files.

### Stash changes

A **stash** holds changes you are not ready to commit. **Stash all changes** puts every change aside, including new files, and leaves the project as it was at the last commit. **Restore** brings a stash back and removes it from the list. Restoring needs a project without uncommitted changes to tracked files. If a restore fails or leaves conflicts, the stash stays in the list. Deleting a stash cannot be undone.

### Delete a branch

To delete a local branch, press its bin button. The Git Manager tells you how many commits exist only on that branch and would be lost. You cannot delete the branch you are on, and remote branches are not deleted from here.

## Engine versions

The **Versions** page in the sidebar lists every engine installed on this machine, with its size, install date and path. Each version offers launch, open-folder, remove and settings actions. **Install** fetches a release. **Add src** registers a local copy of the engine's source code as an engine that you can build and run.

![The Engine Versions page](/docs/assets/getting-started/hub-versions.webp)

A download can be cut short or damaged, so the Hub checks each engine before it installs it. For releases from 0.3.0, the Hub first checks the signature on the release's list of checksums, and then checks the download against that list. A **checksum** is a short value computed from a file, so a changed file has a different one. The signature shows that Pulsar's release workflow made the list. To check it, the Hub asks `rekor.sigstore.dev`, a public log of signatures. If your network blocks that address, the install fails and says so. For older releases and nightly builds, the Hub compares the download with the checksum that GitHub publishes, where there is one.

A version appears in the list only after it is completely installed. If an install fails, an earlier install of the same version stays as it was. To continue an interrupted download, install the same version again within seven days. The Hub does not remove or replace an engine while one of its files is in use, so close the engine first.

A project names the engine it wants in `Pulsar.toml`. A plain version such as `0.3.0` is a minimum. The Hub launches the newest installed engine that satisfies it and offers to install one if none qualifies. The literal value `src` always uses your local source build.

## Shortcuts

The Hub has these keyboard shortcuts:

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` | New project dialog |
| `Ctrl+O` | Add an existing folder as a project |
| `Ctrl+G` | Clone from Git |
| `Ctrl+Shift+R` | Check all projects for git updates |
| `Ctrl+,` | Open global settings |

Next, learn [what belongs in your project folder](./project-files).

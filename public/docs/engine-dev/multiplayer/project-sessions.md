---
title: "Project editing sessions"
description: "How several people work in one project in the editor: joining, file sync, trust, settings and what each editor shares."
order: 50
lastUpdated: "2026-12-31"
---

An editing session lets several people work in one project at once, in the editor. It is not the multiplayer of a running game, which is described in [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game). Joining a session is all a person has to do: there is no "share this level" step and no sharing panel. Every participant can open any file of the project in any editor, sees who is working on what, and receives missing or different files automatically. The live editing inside documents is described in [Live shared editing](/docs/engine-dev/multiplayer/shared-editing).

![The Collaboration window with cards to host directly, join directly or use a relay server](/docs/assets/project-sessions/01-collaboration.webp)

*The Collaboration window, opened with **Tools > Multiplayer**.*

The person who hosts holds the **authoritative copy** of the project and is called the authority. Everyone else is a participant. A participant's own local copy of the project is the cache: synchronising changes their own files. A guest without a copy starts with an empty folder.

## Ben joins Ana's project

Ana hosts. Ben has worked on the same project last week and has an old copy. He enters her address and she lets him in. Before he can touch anything, the two copies must become the same.

1. Both sides make a list of all files with a hash for each. A **hash** is a short number computed from the content, so two files with the same hash are the same file.
2. The lists are compared. 4,000 files are equal and need nothing. 12 changed only at Ana's, so Ben gets them. One sound changed on both sides, and no program can know which is right. This is a **conflict**.
3. Ben sees a list with that one sound at the top, listens to both and picks one. Nothing on his disk has changed until he confirms.
4. The 12 files are downloaded and checked, and what they replace goes to the trash folder of the project, where he can get it back.
5. Now Ben may edit. He opens the track, and from here on every change travels as it is made.

If the connection fails in step 4, Ben can look around but not edit. Otherwise he would work on a mixture of two versions.

## Trust and safety

Participants in an editing session are **trusted**, so no edit is checked for permission or plausibility and none is rejected for one. This applies to editing only; game multiplayer still validates everything. What protects a session is protection against outsiders and faults: the join credential and encryption, bounds on every decoded length, no path outside the project, secrets and ignored files are never sent, and concurrent writes are detected so that no work is lost.

**You must trust a relay server with your project.** The traffic through it is encrypted between the editors, but with keys made with the help of the join token, and the relay is what creates that token. A relay that is dishonest or broken into could therefore put itself between the host and a participant, and read and change everything they send, including project files. Encryption does protect the session from others who only see the traffic. Use a relay that is run by you or by someone you would give the project to. A direct connection needs no relay.

### Participants who may only look

Sometimes a person should see a project being worked on without changing it. The host can make a participant **view only**. In the Collaboration window, the button on their row switches between **Can edit** and **Can view**. The switch **People who join later can edit** sets what newcomers get. Over MCP, `session_host` takes `newcomers_view_only`, and `session_status` shows `view_only` for each person. The host is never view only, and a participant cannot change the choice.

A view-only participant still receives everything as it happens: files, shared fields, presence and the open levels. On their machine `may_edit()` is false, so saves and level edits are refused and a banner says why. The change applies at once in both directions. The choice stays with the participant when they reconnect.

The participant's machine does not decide alone. The host does not apply a file change that a view-only participant announces. A participant in **Authority is law** mode gets the host's version back, and theirs goes to the trash folder. In **Merge** mode the file is shown as a conflict. The host also drops changes to shared texts and values from that participant.

In an open level it is the participant's own editor that holds their edits back. View only prevents accidents between people who trust each other. It does not replace that trust, so invite only people you would let edit.

The authority of a level is a person who may edit it, when one of them has it open. The role moves when its holder becomes view only, or when an editor opens a level that only view-only participants hold.

## How each connection is doing

The Collaboration window says on each participant's row how their connection to the host is, and everyone sees the same.

| The row says | Meaning |
|---|---|
| **Connected, 40 ms** | An edit takes this long to the host and back. |
| **Slow, 600 ms: edits arrive late** | The same, from 250 ms on. |
| **Not responding** | Nothing was heard from them for 5 seconds. On the host's row, this editor hears nothing from the host. |
| **Connected** | Nothing is measured yet. The host's own row always reads like this while the host answers. |

The host asks each participant once a second and times the answer. The question goes the way edits go, so the time includes waiting behind a large transfer. The figure is shown again only when it moved by 20 ms and by a quarter. Over MCP, `session_status` shows `lag_ms` and `stalled` for each person. Everyone in a session needs the same version of the editor.

The status bar at the bottom of the editor shows the session too: whether it is connected, whether this editor hosts it or joined it, the number of members and, for a participant, the lag.

## File status

`engine_fs::sync_status` is the one store the whole engine reads. A path has no entry outside a session.

| State | Meaning |
|---|---|
| `Authority` | This machine holds the authoritative copy |
| `Cached` | A local copy that matches the authority's |
| `RemoteOnly` | Listed by the authority but not downloaded |
| `Syncing` | Transfer in progress, either direction, with progress |
| `Modified` | The local copy is ahead and not yet accepted by the authority |
| `Conflict` | Both sides changed; a person must decide |

Each entry also lists who is working on the file, folders summarise their contents, and a generation counter lets the UI ask whether anything changed for the price of one atomic read.

## Sync modes

Each participant picks a sync mode on first connecting to a host and can change it later in Project Settings, Multi user. It is kept with their copy and never shared.

| Mode | On every connection | Offline |
|---|---|---|
| **Authority is law** (default) | Every local file that differs is replaced by the authority's, with no conflict screen, and local files the authority does not have are removed | The project cannot be edited |
| **Merge** | The join plan below: resolve what can be resolved and ask about conflicts | Also not editable |

In both modes, ignored files and secrets are left alone, and everything replaced or removed is kept in `.pulsar/trash/`. In Authority is law mode the project is marked as a multi-user project, so opening it while not connected opens it read-only, and losing the connection makes it read-only at once. Saves made while connected but not yet confirmed are sent first on reconnect, before anything is overwritten. While connected, when two people save one file and the changes do not merge, a participant in this mode receives the authority's version at once, their own is kept in the trash and they are told (`SyncStatusStore::take_notices`, shown as a notification with "Show kept copy"). In Merge mode the file stays in `Conflict`.

With **no mode stored**, joining changes nothing. It stops at `AwaitingAccept` with the plan that Authority is law would carry out, ignores `Accept`, and does not mark the copy.

## The join plan

`engine_fs::sync_plan` compares three sorted file lists: the last synced state, the authority and the local copy.

| Situation | What happens |
|---|---|
| Changed on one side only | That side wins, deletions included |
| Text changed on both sides | Line merge; a conflict only where the changes overlap |
| Binary changed on both, or changed on one and deleted on the other | Conflict |
| First join, file only on the authority | Downloaded |
| First join, file only here | Kept, not sent |
| First join, differs, version control shows one side is older | The newer wins |
| First join, differs, no history | Conflict |

The join screen (`ui_session_sync`) lists conflicts first, each with a difference view and both modification times, and suggests the newer file. Conflicts can be settled file by file or all at once ("all mine", "all theirs", "all newer"). A deletion has no time, so it is always chosen by side. Nothing changes until the plan is accepted, and guest times are corrected by the clock offset measured at the handshake.

## Editing is locked until the copy is safe

A participant cannot change anything until their copy is synced: the plan accepted, every needed download verified by hash, and everything it replaces kept in the trash. Until then they may look, but nothing they do is written or replicated. The rule is enforced below the UI in one place: the session filesystem and the replication session both refuse while `SyncStatusStore::may_edit()` is false. A failed or interrupted sync leaves them unable to edit, and a reconnect syncs again first. The authority can always edit. `ReadOnlyBanner` shows over the editor while editing is locked, and a project opened without its host offers "Edit without the host", confirmed in a dialog.

The level editor holds its level in memory, so refusing to write files is not enough: an edit made while the connection is down would look right, reach nobody and vanish at the next sync. Its commands, undo and redo, its tools and the AI tools therefore do nothing while the copy is locked, and a message says why. The renderer moves an object while you drag it, so the editor puts the object back when that drag ends. Selecting, looking around and Play still work.

## Saving

Editors save through `virtual_fs` as usual. Before the copy is synced a participant's writes fail (`engine_fs::sync::is_edit_locked(&error)`). Afterwards each save is atomic, applies at once and is sent. A save that cannot reach the authority stays `Modified` and is retried, never dropped. The authority sends every accepted change to the others.

Code that writes a project file some other way (a native library or another program) is picked up by a rescan that runs every 30 seconds, or at once with `store().note_write(relative_path)`, and is not held back by the edit lock. Writers outside the filesystem layer, such as database files, should go through `engine_fs::sync::external_write`, which applies the lock and reports the change. Plugin libraries in DLL mode share the host's status store through `_plugin_attach_sync_status`, emitted by `export_plugin!`.

## Engine API

The editor side uses only the status store (`engine_fs::sync_status::store()`):

| Call | Meaning |
|---|---|
| `progress()` | Phase (`Idle`, `Connecting`, `Scanning`, `Comparing`, `AwaitingAccept`, `Transferring`, `Ready`, `Disconnected`, `Failed`), file and byte counts, review number, conflicts, pending uploads and failures |
| `generation()` | Changes with any status, progress or plan change |
| `subscribe(callback)` / `unsubscribe(id)` | Called after each change on the thread that made it; the callback must be quick and must not block |
| `plan()` | At `AwaitingAccept`, the join plan; at `Ready`, the conflicts that arose since |
| `send(SyncCommand::Choose { path, choice })` | Settle one conflict, or all with `path: None` |
| `send(SyncCommand::Accept)` | Carry out the plan; ignored while it has conflicts |
| `send(SyncCommand::Stop)` | Stop an accepted join; files in place stay and partial downloads resume later |
| `send(SyncCommand::Prioritize(path))` | An editor is opening this file |
| `send(SyncCommand::Rescan)` | Files changed outside the engine |
| `read_theirs(path, timeout)` | The authority's copy of a planned file, for a difference view. It blocks, so never call it on the UI thread or the task driving the replica |
| `may_edit()` | False for a participant until `Ready`, and while the host lets them only look |
| `is_synced()` | Whether the copy follows the session; true for a view-only participant who is `Ready` |
| `set_view_only(bool)`, `is_view_only()` | The host's choice for this participant; the session sets it and it does nothing for the authority |
| `file(path)`, `folder(path)` | Badges; a folder gives participants and up to four colours |

After `Accept` the engine goes to `Transferring` and then `Ready` or `Failed`. It returns to `AwaitingAccept` only when there is something new to review, which can happen without any other phase being visible to a poller, so compare `progress().review` with its previous value.

Whoever owns the transport drives the replica from one task that is never a UI thread:

```rust
let store = engine_fs::sync_status::store_handle();
store.set_waker(move || wake_the_task());            // saves leave at once
let mut replica = Replica::open(root, is_host, store, Options::default(), now_ms)?; // scans and hashes
replica.connect(participant_id, peer_is_host, now_ms);      // transport up
replica.receive(participant_id, &bytes, now_ms)?;           // one call per message; Err: drop the peer
for (participant_id, bytes) in replica.poll(now_ms) { .. }  // after receives, on wake, and every ~20-200 ms
replica.disconnect(participant_id);                         // transport down
replica.close();                                            // leave: saves state, clears the store
```

Messages are at most `engine_fs::sync::MAX_MESSAGE` (256 KiB). On a stream transport use `engine_fs::sync::frame` and `FrameReader`. The transport may lose, repeat or reorder messages. Run the replica as an editor task, because opening and joining can take seconds on a large project.

## How transfer works

The authority sends a manifest (path, size and content hash) and then only changes. Files are content-addressed, split into 64 KiB chunks, resumable, and sent several at a time, with what an editor is opening first. Small files travel many to a message and are written, flushed and renamed in parallel batches, with partial files spread over 256 folders and renames grouped by target folder. Content hashes are cached by size and modification time and computed in parallel, and folder digests mean only differing subtrees are exchanged.

Each file version carries a version vector, so concurrent saves are detected without a central order. A host and a participant are the same `Replica`; who is told of a change is the `Routing` trait, and `ThroughAuthority` is the only implementation. Text merges by line when the changes do not overlap; otherwise the version the authority received first stays and the other person keeps theirs in `Conflict` until they choose.

**Ignored files** come from the central list in `sync/rules.rs` plus every `.gitignore` in the project, read as git reads them. In Authority is law mode the authority's `.gitignore` files are fetched before the plan is shown, so that a file the authority ignores is not removed. The edit lock consults the central list only.

**Empty folders** travel as a virtual zero-byte entry that exists only while the folder is empty and is never written to disk.

**On disk:** `.pulsar/sync/` holds the last agreed versions and the merge bases (512 MiB limit), `.pulsar/cache/sync/` holds hashes and partial transfers, and `.pulsar/trash/sync/<time>/` holds everything replaced or deleted (4 GiB or 32 runs; the newest run and anything under an hour old are always kept).

### Measured speed

Release build on one desktop with one local disk, both sides in one process over a simulated pipe, so there is no network delay:

| | 20,000 files + 512 MiB | 50,000 files + 1 GiB |
|---|---|---|
| Open and hash | 1.3 s | 3.3 s |
| Reopen with cached hashes | 57 ms | 176 ms |
| First join, up to the plan | 0.8 s | 0.8 s |
| Download everything | 29 s | 55 s |
| Rejoin an identical copy | 1.3 s | 3.5 s |
| 5,000 saves reaching the authority | 14 s | 14 s |

Reproduce with `cargo test -p engine_fs --release --test integration sync_session::measure -- --ignored --nocapture`, with sizes set by `SYNC_FILES`, `SYNC_MIB` and `SYNC_UPLOADS`.

## What each editor shares

| Editor | What is shared |
|---|---|
| Level editor | Structured live editing, selections, cameras, carets and control rings in properties |
| Script editor (Rust, JS, TS, Python, Lua, TOML, Markdown and others) | Live shared text with remote carets and selections |
| Documentation window | Live shared text |
| Blueprint (graphs, macros, variables, events, metadata, prefab) | Live fields and carets |
| Material graph and render graph | Live fields and carets |
| Input actions and mappings, physics material, collision layers, skeletal physics, trait, UI widget | Live fields and carets |
| Animation assets and the skeleton, sequence and mesh panels | Live fields and carets |
| Sprite (layers as 128 px PNG tiles) | Live fields and carets |
| Plant/Clade, matter layers, asset viewer | Live fields, carets where there is a text box |
| Data table | Each committed cell writes the database, which file sync carries; open views refresh in place; cell carets |
| Mocap | Presence only, as it saves no edits |

**Live fields** (`ui::collab::{share_model, SharedModel, ModelShare}`) are how an editor without its own replication takes part. The editor gives its document as JSON, which is flattened into one shared field per leaf under `model/`. Lists whose items carry an `id` or `uuid` are keyed per item, deletions are tombstones, changes settle for 40 ms and each leaf may be 1 MiB. Only what the editor puts in the JSON replicates, and carets (`share.caret`) live under `ui/` as presence only. An editor that reads its file again on purpose calls `share.reloaded()`. While a document is live, the shell does not rebuild its tab for a changed file.

**A level edit that cannot be applied is refused as a whole.** Another participant's editor may send data this one cannot take, such as a field of the wrong type or a component under an identifier that another object has. The edit then changes nothing, also when a part of it had already been written. A snapshot of the level that cannot be written leaves the level as it was.

**Undo takes back only your own changes.** Input, physics, widget and animation documents record the fields each edit changed and restore only those that nobody has changed since. The trait editor restores only the texts, methods and parameters that are still as the edit left them. The table editor keeps the rows that each edit changed. It takes an edit back only if those cells are still as the edit left them, and then all of its rows go back together. Graph editors undo the part of a change set that is still as it was left, and sprite, plant and level undo drop or skip steps that other people's changes overtook. Items in lists carry saved ids (sprite layers, frames, tags and slices, and skeleton material slots); files without them get ids from their positions, the same for everyone who reads them, so that two items added at once both keep their places.

## Settings

| Page | What it holds | Stored |
|---|---|---|
| Project Settings, Multi user | The sync mode, and for a participant's copy "Edit without the host" (`forget_participation`) | With the project; the sync mode per participant and never synced |
| Editor Settings, Multi user | Personal settings such as the display name | With the editor |

A setting appears only once what it controls exists.

## Run your own relay

A relay is the server through which people who cannot reach each other directly share a session. To run one, start it from the engine's repository:

```bash
cargo run --release -p pulsar-relay
```

It listens on port 8080 for HTTP and on port 8443 (UDP) for QUIC, so both must be open. Everything can be set by a flag, an environment variable or a file. Two settings matter for a relay that others use:

- **`PULSAR_JWT_SECRET`** signs the sign-in for notifications. Without it, the relay makes a new secret at each start, and people have to sign in for notifications again. Put the output of `openssl rand -base64 32` in it.
- **`PULSAR_TLS_CERT`** and **`PULSAR_TLS_KEY`** name the certificate. Without them the relay makes its own, which is for development only. Set both or neither. The relay does not check client certificates, and it refuses to start when `mtls_enabled` or `client_ca_path` is set.

Anybody can create a session on a relay. One address can therefore create 10 sessions at once and then 10 a minute, and a relay holds at most 10,000. The [README of the relay](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/blob/main/crates/core/pulsar-relay/README.md) lists every setting and route.

## Where the code is

One session exists per process. It lives in `crates/editor/project_session`: `Session::host` and `Session::join` run a network thread and, as the "Project file sync" service, the file-sync replica from `engine_fs::sync`. The transport is `pulsar_net`, either directly over TCP or inside the relay's `CollabFrame`s. Both are encrypted and the host checks the join password. There are channels for control (people and levels), file sync, shared fields and levels. Direct connections reconnect by themselves, and the relay window rejoins its relay session with backoff, after which both ends repeat the handshake.

A **join token** is the signed text that the relay gives to the host, and that everybody joins with. It is good for one hour, and after that for as long as the session it was made for goes on (`RendezvousCoordinator::admit`). A person who lost the connection can therefore return after several hours, and the host can invite somebody else with the same token. The relay forgets a session when nobody has been in it for an hour, or when the host closes it. An old token does not open a later session with the same id. The relay keeps its sessions and its signing key in memory, so a token does not outlive a restart of the relay.

The Multiplayer window (`ui_multiplayer`) is the entry point. The same actions are available over MCP: `session_status`, `session_host`, `session_join`, `session_leave`, `session_sync_mode` and `session_resolve`.

The editor shell (`ui_core::app::session`) starts the shared-field system, announces the files of open tabs, draws the File Explorer badges, rebuilds a tab whose file someone else saved (with a notification if the tab has unsaved changes), and opens the sync review when a participant's copy needs one.

## Known limits

- The host remembers who is view only while it hosts. A participant who restarts their editor counts as a newcomer.
- A view-only participant can still type into a shared text or field on their own screen. Nothing of it reaches the others. If the host then allows them again, later changes to that same text may not reach the others.
- An unsaved level edit that only view-only participants still hold is lost when an editor opens that level.
- A shared value is last-writer-wins, and a list without ids is one value.
- Two concurrent additions with the same id can merge.
- A physics layer rename or widget reparent is a removal followed by an addition.
- A remote change may interrupt an animation graph node drag.
- On Windows, a database held open in a table editor tab may refuse to be replaced by another participant's version until the tab is closed (not verified).
- A multi-cursor edit or Replace All in the script editor is sent as one change.
- A change made by another program to a text file merges only if its earlier version was already kept; otherwise it is a conflict.

## Not built or not verified

- A provider that fetches files only when opened (`SessionFsProvider`): every remote file is fetched before `Ready`.
- Peer-to-peer routing between participants. The intended design uses CRDTs from an existing library and version vectors, not a voting consensus such as Raft, which would add a round trip to every edit.
- Running the sync between two processes on two machines, and on Linux or macOS (which would also need a folder flush after renames).

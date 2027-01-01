---
title: "Live shared editing"
description: "How several people change one document at once: the collab crate, scene replication, the net thread, undo and the transport."
order: 51
lastUpdated: "2027-01-01"
---

This page explains the mechanism that lets several people change one document at the same time in the editor. What a person sees when they join a session, and how files are synchronised, is described in [Project editing sessions](/docs/engine-dev/multiplayer/project-sessions).

## Two people, one lamp

Ana and Ben have the same level open. A lamp stands in it, white, with an intensity of 5. The connection between them takes 80 ms. Ana hosts.

**They change different things.** Ben makes the lamp red, and at the same moment Ana moves it. What is sent is not "the lamp now looks like this" but "the colour is now red" and "the position is now this". Both changes survive, because each names only its own field.

**They change the same thing.** Ben sets the intensity to 8 and Ana sets it to 3.

1. Ben sees 8 at once. His editor does not wait for an answer. It notes that this change is not confirmed yet.
2. Ana's change is already in place at her side, because she is the **authority**: the order in which changes reach her is the order that counts.
3. Her 3 arrives at Ben's. His editor keeps it as the confirmed value, but still shows 8, because his own change is on its way and will come later in the order.
4. Ben's 8 reaches Ana. She accepts it, now sees 8, and tells everybody. Both show 8.

Without the note in step 1, Ben's lamp would jump from 8 to 3 and back to 8.

**A change is refused.** Ana has deleted the lamp just before Ben's change arrives. There is nothing to change, so she rejects it. Ben's editor takes his change back, and the lamp disappears at his side too.

This is the whole mechanism: send small changes, show your own at once, let one side decide the order, and be ready to take a change back. The rest of the page says what is sent for each kind of data and where the code is.

## The goals

- A field is shared by declaring it on the state, and widgets inherit that. Per-control network code should be zero, and gizmos, scripts, importers and plugins are covered by capturing changes rather than by call sites.
- There is no cost when not collaborating. The `collab` cargo feature compiles the runtime out.
- Core and editor learn no kind, plugin or tool. Plugins join through one derive and one trait.
- Unannotated fields stay local, so existing code cannot leak state by accident.

## What is shared

| Class of value | Examples | On the wire |
|---|---|---|
| Shared scene data | Name, transform, parent, component fields, world settings | A typed edit that the authority orders |
| Shared document data | Code, shaders, graphs, tables | The document's own operations |
| Presence | Selection, caret, camera, focused field, active document | Latest value only; may be lost; expires |
| Personal editor state | Dock layout, tool mode, scroll, theme, own undo list | Nothing |
| Derived state | GPU rows, caches, compiled scripts | Nothing; rebuilt from the data above |

What travels are typed values with a registered schema, never memory. Before anything changes, the receiver checks the schema fingerprint, the order, that the target exists, value ranges and lengths. A whole transaction is decoded before the world is touched, and then applied at once. Every queue and decompressed snapshot is bounded, and an unknown schema is refused.

## The authority and optimistic apply

The host is the authority: it validates and orders edits. A local edit applies to the local replica at once and is sent with an operation id; the authority then acknowledges or rejects it. Each replica keeps a confirmed state (what the authority has accepted, in order) and a queue of pending local operations, and shows the confirmed state with the pending operations replayed on top.

- A remote accepted change to a field with a pending local edit updates the confirmed state and the pending edit is replayed on top, so the local value stays on screen. The authority's order decides the final value.
- A rejected operation is dropped together with every pending operation that depends on it, the display falls back to the confirmed state and the undo entry is removed.
- A `Lease` field is never applied optimistically until the lease is granted.
- A drag produces coalesced previews and one commit on release, which is one undo entry.
- On reconnect, pending operations are resent with the same ids and the authority ignores duplicates.

Value fields are last accepted write. Merging per field with logical clocks was rejected because permissions and structural edits still need an authority, which would leave two models running. Text uses a CRDT (Loro). Loro was chosen over yrs because fuzzing with 20,000 mutated updates produced no panics in Loro and 141 in yrs, some of which ran for seconds, so yrs cannot sit behind an authority that imports untrusted updates. The library's operations travel inside the engine's own envelope and no other crate names its types. Allocation bounds on crafted input, large-file memory and Loro's own undo manager have not been measured, so text undo is not offered.

## The collab crate

The generic part lives in the UI repository (`crates/ui/wgpui-component`): `crates/collab` (ids, schema, values, operations, the optimistic engine, authority, protocol, limits, presence, text and snapshots), `crates/collab-derive` (the `Replicated` derive) and `crates/ui/src/collab` (input bindings, presence markers, shared models). It depends on neither SceneDB nor GPUI, apart from the UI bindings. The one extension point is a trait:

```rust
pub trait DocumentAdapter: Send + 'static {
    type Op: Encode + Decode;                       // bounded, fingerprinted
    fn capture(&mut self, out: &mut Vec<Self::Op>); // local changes since last call, coalesced
    fn validate(&self, op: &Self::Op, who: &Participant) -> Result<(), Reject>;
    fn apply(&mut self, ops: &[Self::Op], origin: Remote) -> Result<(), Reject>; // atomic
    fn snapshot(&self) -> Snapshot;
    fn restore(&mut self, s: Snapshot) -> Result<(), Reject>; // validates fully before replacing
    fn presence(&self) -> Presence;                 // lossy lane, namespaced by DocumentId
}
```

A field declares its policy with an attribute:

```rust
#[derive(EngineClass)]
struct PointLight {
    #[property(replicate)]                       // shared, last accepted write wins
    color: Color,
    #[property(replicate(rate = OnCommit))]      // drag preview is lossy and not durable
    position: Vec3,
    #[property(replicate(lock = Lease))]         // one editor at a time
    shadow_atlas_slot: u32,
    #[property(replicate(host_only))]            // everyone sees it, only the host writes it
    quality_tier: Tier,
    #[property(replicate(presence))]             // never stored, shown as who-is-here
    debug_pin: bool,
    #[property]                                  // no attribute: local. This is the default.
    gpu_row: RowIndex,
}
```

The policy axes are mode (`Local`, `Shared`, `Lease`, `HostOnly`, `PresenceOnly`), merge (`LastWrite`, `Text`, `SetUnion`, custom), rate (`Realtime`, coalesced, `OnCommit`), minimum role and whether the change joins the author's undo group. The policy is constant data that the authority enforces; a client can never loosen it. Inputs can override it with `.replicates(..)`, but only to tighten it.

Where the fields are SceneDB components, the declaration for game worlds is SceneDB's `#[replicate(...)]`, and editor axes are meant to be added there rather than creating a second registry.

Run the tests from the engine root with `cargo test -p collab --features text --offline` and `cargo test -p ui --features collab --offline --lib collab::`. The demo is `cargo run -p ui --features collab --example collab_demo` (add `-- --selftest` for a headless check). The standalone UI workspace's lockfile does not list these crates, so build from the engine root.

## Replicating a level

Every command in the level editor passes through `execute_command`, which records the state of the objects it affects before and after. The replicated edit is the field-level difference between the two, so every command, plugin command and gizmo drag replicates with no per-kind code.

`engine_collaboration` (`crates/editor/engine_collaboration`) holds the scene adapter: `SceneAdapter<B: SceneBackend>`, which is a `DocumentAdapter`, the wire operation `SceneOp(Vec<Edit>)`, tags that keep editor-only data local, the difference function and a `MemScene` test backend. The bridge to the live world is `LiveScene` in `ui_level_editor`, which writes only what differs: a remote move rewrites the transform, and a component keeps its entity unless its class, id or position changed.

A scene is a set of node JSON values. Operations are edits by path (`name`, `transform/position`, `props/<key>`, `components/<instance id>/data/...`), plus creating, removing, reparenting (with a cycle check) and adding, removing or moving components. They are applied atomically in a batch. A component is identified by its `__instance_id`, never by its index.

**Object identity.** The level editor addresses objects by a stable string id, not by SceneDB entity bits. The creator mints an id namespaced by participant (`u<participant>-<counter>`, set through `pulsar_scene_model::set_id_namespace`), and the authority rejects a duplicate. Entity bits stay local to each peer. This avoids two participants allocating the same entity index at once.

**Sibling order** is replicated by a relative operation, `Edit::MoveSibling { id, after }`, because sibling index values come from a process-wide counter and mean nothing on another machine. Creating or reparenting an object appends it last, and undo restores the previous place exactly. Outside a session, the local snapshot history puts an object that undo brings back in its old place among its siblings. It does not restore the order after a reparent or a swap.

**Undo in a session** is the participant's own and field-level: it takes back what they did and leaves other people's edits to the same object. The editor's snapshot history is not used while a session is open and is cleared when it ends.

Opening a different level leaves the session, and Play is refused while a session is open.

**What a plugin holds beside the nodes** (the plants of a foliage volume) is replicated by `Edit::Plugin { id, kind, data }`. The plugin registers `SharedEdits` in `ui_level_editor::extend`: it gives the changes made locally after each of its undo steps, applies a change and returns what takes it back, and lists everything changed since the level was loaded. The last goes in the snapshot, after the nodes, for someone joining or resyncing; it is not part of the digest. A change must say what is to be true afterwards rather than what to do, so that it can be applied twice and replayed after a rollback. The data of one edit is at most 512 KiB.

## The net thread

The session once ran on the UI thread under the editor's state lock, and an edit took about 150 ms with jumpy drags. Changing timing constants did not help, so none of it runs on the frame loop now. Each session has one net thread, a registered service (category `collab`), which owns the transport, the host or client, the replica and the pose endpoints. It keeps stepping for 40 ms after any activity and otherwise sleeps, and the UI wakes it when it queues a command.

There is no copy of the scene. The net thread uses the same `SharedScene` as the editor and renderer, through `LiveScene`. Remote operations take the write lock for one write at a time. The difference is computed under the read lock and only the differences are written, comparing again if the world's revision moved. Interpolation and selection marks try the write lock for 2 ms and skip the step if the renderer holds it.

Local changes are found with the world's change journals. A watcher keeps cursors on transform, name, visibility, render properties, parent, sibling index, stable id, component metadata and every registered component class, and reads them only when the world's revision moved. The thread's own writes are excluded from what it reads back. A journal overflow rebuilds the index and sends a digest of the host's world, which lets guests resynchronise.

| Local change | How it travels |
|---|---|
| A recorded command | One undoable operation |
| A transform changed with nothing recording it (gizmo drag, tool) | Pose samples at 60 Hz over the lossy lane, then one exact "set transform" operation once it has rested for 300 ms; not an undo step |
| Other changes with nothing recording them (name, visibility, parent, components, create, remove) | Debounced 120 ms into absolute edits |
| Selection, camera, caret | Latest value only |

A write that bypasses the change journals altogether, such as a plugin writing raw memory, is invisible and is never shared.

`level_editor_collab_status` (an MCP tool) reports counters such as steps, operations and bytes, pose samples, lossy drops, queue depth, round-trip time and scene lock skips.

## State synchronisation for poses

`crates/core/pulsar_state_sync` replicates fast-changing values and knows nothing of editors, scenes, transports or JSON. A sender holds the latest value of each keyed entity and a receiver is told each new value and can interpolate. It is a state channel, not an event channel: only the newest value matters. Every frame carries every entity still different from what the peer has acknowledged, so a lost frame costs nothing, and an old frame can never overwrite a newer value. Values are fixed-point lanes (position to 1/2048 m, rotation to 360/65536 degrees, scale to 1/4096), sent as differences from the acknowledged baseline. Creating, deleting, reparenting and components use the reliable ordered path instead.

Limits are 4,096 entries per frame, 64 frames in flight per sender, 8 versions per entity and 256-byte keys; the editor uses 1,180 bytes per datagram. Interpolation renders about 35 ms behind the newest sample, holds the last sample for 120 ms and then settles exactly on it; there is no extrapolation. In simulation with 5 to 30% loss, 100 moving entities at 60 Hz used about 51 kB/s, and 1,000 used about 500 kB/s (about 8.3 bytes per entity per frame). These are not tuned figures.

The game's replication does not use this: copying every changed object to every player does not scale past about 50 players, so games use SceneDB's cells (see [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game)).

## Security of the direct connection

The code is `crates/core/pulsar_net/src/{secure,udp}.rs`, built on `ring`; no cryptographic primitive is implemented in the repository.

- **Handshake:** a pre-shared-key handshake with ephemeral X25519 keys and HMAC proofs checked in constant time. The secret never crosses the wire, a recorded handshake or record stream is useless, and past traffic stays secret if the secret leaks later. An unfinished handshake is dropped after 5 seconds and at most 8 may be in progress.
- **Records:** ChaCha20-Poly1305 with a per-direction counter. An edited, replayed, dropped or reordered record closes the connection. Buffering is bounded to one 4 MiB record plus one read.
- **Identity:** the host's `Roster` can issue a credential (`pc1.<id>.<secret>`) per participant, revoke it (which closes its connection) and switch off the shared token.
- **UDP lane:** datagrams are encrypted with keys derived from the TCP handshake and accepted only if newer than any accepted before. Lossy frames use UDP while an authentic datagram arrived within 3 seconds, and fall back to TCP otherwise.

Known limits: a pre-shared key exchange is not a password-authenticated key exchange, so a short custom token can be guessed offline from a recorded handshake; there is no certificate pinning; NAT traversal and firewalls have not been tested on real networks; and binding a credential's name to the participant's display name is not done, nor is a button for issuing or revoking credentials.

## What other participants look like

The level viewport shows another participant as an editor camera and an outline, and the hierarchy shows a coloured dot. The camera is an avatar drawn over the scene (see [Render graph](/docs/engine-dev/rendering/render-graph), editor markers). Selections are marked with the `RemoteSelected` component, which the renderer's mask turns into an outline in that participant's colour; your own selection stays yellow. Text fields show a caret in each participant's colour through `InputState::set_remote_carets`; in the level editor's Properties panel only the Name field currently does.

## Running the level tests

`engine_collaboration`'s tests run in debug: `cargo test -p engine_collaboration --offline` (add `-- --ignored` for the 2,000-seed soak). The live-world tests are in `ui_level_editor`, which does not link in debug (`LNK1189`), so run them in release with the implementation libraries built by the same selection:

```
cargo test --release -p ui_level_editor -p profiling_impl -p scenedb_impl --features scenedb_impl/gpu,scenedb_impl/telemetry --offline -- collab --test-threads=1
```

Set `COLLAB_DEBUG=1` to print the first handshake rounds. The `collab::tcp` filter covers the handshake, records and UDP lane. The level editor's collaboration tests and latency measurement had not been run after the net-thread change when this was recorded, and no live editor run had been observed.

## Known costs and limits

- `LiveScene::read` re-encodes every component of an object on each operation. In a release test at a 25 Hz drag this cost about 1% of a core for 16 components, 7% for 64 and 35% for 256. Skipping components for transform-only operations is unsafe, because the node read is also used as the undo state and would delete them on a revert. A per-instance dirty check would fix it.
- A plugin's component data travels as the elements that changed for long arrays (over 32 elements with at most 64 changes), cached up to 16 MiB. An operation holds 256 edits and a value may be 256 KiB; a larger change is not shared and the editor says so. A chunked binary path for large data such as a heightmap is not built and would be a versioned format owned by the plugin.
- SceneDB's shared write access is not used here: the editor's readers (renderer, construct pump, inspector, hierarchy, many plugins) read rows under the read lock with the plain API, and all of them must move to shared reads or exclusive access before any writer may use it.

## Not built

- A transport through the Studio service.
- Interest management, client-side prediction and reconciliation for the editor's state channel.

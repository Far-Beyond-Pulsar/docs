---
title: "Animation"
description: "This page explains how animation assets are stored and checked, how they run, and how the animation editors work."
order: 7
lastUpdated: "2026-12-31"
---

This page describes the engine's skeletal animation system. It explains how animation assets are stored, linked and checked; how they run (compiled graphs, state machines, Montages, inverse kinematics, retargeting and Pose Search); how notifies, events, root motion and physics ownership behave; and what the animation editors offer. Read it before you work on anything that poses a character.

All of this lives in one plugin, `pulsar.skm_editor`, located in `plugins/vendor/skm_editor`. It has three crates. `skeletal_assets` holds the file formats and the runtime, `component` holds `AnimationComponent` and the frame's animation phase, and `editor` holds the editors. The mesh that gets posed is the `SkeletalMeshComponent` of the meshes plugin, so an object with an animation has both components. The plugin's own `docs/` folder contains the first plan and audit.

A few terms appear throughout. A **skeleton** is the tree of bones a character is built on. A **sequence** (`.animseq`) is one recorded or authored motion. A **blend space** mixes several sequences according to one or two input values. A **Montage** is a timeline of clips and sections that gameplay can start and interrupt. An **animation graph** decides which of these contributes to the pose at any moment.

## A walking character

Suppose you have a character model and two recordings, a walk and a run. On screen the character should stand, walk and run as the player moves the stick, and wave when they press a key. Each part of the system takes one piece of this.

1. **The recordings** are two sequences. Each says, for every bone, how it is turned at each moment.
2. **Between walk and run** there is a jog that nobody recorded. A blend space with the input `Speed` holds the walk at 1.5 m/s and the run at 5 m/s. At 3 m/s it plays both at once, in step, and mixes the bones.
3. **When to stand and when to move** is decided by the animation graph. It holds a state machine with the states Idle and Move and a rule between them: `Speed` is above 0.1.
4. **The wave** can come at any time, while standing or walking. It is a Montage. The script plays it, and the graph has a place where it may take over the arm while the legs go on walking.
5. **The feet** should stand on the stairs and not in them. Inverse kinematics comes last: it takes the pose so far and bends the knee until the foot is on the step.

The result of all five is a **pose**: one position and rotation for each bone, for this frame. The renderer needs nothing else. This is why the runtime can be tested without a window. Give it a graph, set `Speed`, advance the time and compare the bones.

## Decisions that shape the system

Several rules apply everywhere, and knowing them up front explains much of what follows. The numbers in parentheses are the identifiers used for these decisions.

- `.montage` is the only Montage extension (D1). `anim_montage` and `anim_graph` are no longer accepted as extensions, although they remain the `KIND` strings recorded in the file index. A design mockup that uses `.animmontage` still needs to be corrected.
- The **mesh** is the only authority for the skeleton (D2). `SkeletalMeshComponent` has no authored `skeleton` field; the skeleton is read from the mesh header. An old saved `skeleton` value is read once and, if it disagrees with the mesh, reported as a repairable diagnostic. The next save drops it.
- The four newer assets (`.animretarget`, `.ikrig`, `.ikretarget` and `.posedb`) are all in scope (D3).
- The Graphy profile for animation graphs lives in `skm_editor` (`editor/src/editors/graph/canvas.rs`), and its data model is `skeletal_assets::anim_graph::catalogue` (D4). Graphy is the node graph library.
- State machine transitions are nodes (`sm.transition`), not properties of graph edges (D5).
- The project's file index has an `asset_deps` table (D6). Extractors for each kind of asset (`skeletal_assets::dependencies::extract`) fill it, and "Used By" is a query over it.
- Notify states are a separate `notify_states` list in `.animseq` (D8).
- The direct `animation` reference (and `looping`) on the component exists only for compatibility, for one release (D9). There is one runtime and not two; the details are under "Component and engine integration".
- Small generated test fixtures are committed to the repository, in `skeletal_assets/tests/fixtures` (D11).

## Assets

![The Files drawer showing a robot model imported into a skeletal mesh, a skeleton and animation sequences](/docs/assets/animation/03-imported-files.webp)

*The assets made by importing one rigged model: the skeletal mesh, the skeleton and its sequences.*

### How packaged games find assets

Components and assets link to each other by id, and the ids are stored in the files. When a game is packaged, the cook step (`pulsar_package/src/asset_ids.rs`) resolves them using the project file index, `.pulsar/asset_ids.json`, and every plugin's `pulsar_content::AssetIdReader`. This plugin registers one reader per extension in `skm_editor/src/asset_ids.rs`. The cook ships the files and everything they name, and writes a `.pulsar/asset_ids.json` for the shipped files, which the game's file index restores. If you add a new kind of asset, give it a reader; otherwise a cook of a project that has not been indexed cannot find it.

### The file formats

All files are JSON, except `.skmesh`, which is binary (the magic bytes `PSKM`, a version, a JSON header and the vertex payload). Every format carries a `version` and a stable `id`, and keeps any fields it does not know (in a flattened `extra` field), so data written by a newer version survives being loaded and saved again. In current versions a missing `id` is an error, and one is never invented while reading. The v1 migrations are the exception: they assign an id once and report it.

| File | Kind (`AssetKind::KIND`) | Rust type | Version |
|---|---|---|---|
| `.skeleton` | `skeleton` | `assets::SkeletonAsset` | 1 |
| `.skmesh` | `skmesh` | `skmesh::SkeletalMeshAsset` | 1, or 2 with morph targets |
| `.animseq` | `animseq` | `assets::AnimSeqAsset` | 1 to 6, written lazily |
| `.blendspace` | `blendspace` | `blend_space::BlendSpaceAsset` | 2 |
| `.montage` | `anim_montage` | `montage::AnimationMontageAsset` | 2 |
| `.animgraph` | `anim_graph` | `anim_graph::AnimationGraphAsset` | 2 |
| `.animretarget` | `anim_retarget` | `retarget::RetargetProfileAsset` | 1 |
| `.ikrig` | `ik_rig` | `ik_rig::IkRigAsset` | 1 |
| `.ikretarget` | `ik_retarget` | `ik_retarget::IkRetargetAsset` | 1 |
| `.posedb` | `pose_db` | `pose_db::PoseDbAsset` | 1 |

Each asset owns certain data and refers to other assets.

- A **skeleton** owns the bones, the bind pose and the sockets. Its `preview_mesh` is only a hint.
- A **skeletal mesh** owns the skin, the levels of detail and the material slots. It refers to a skeleton, and its reference is the authority.
- A **sequence** owns tracks, curves, root motion, notifies, notify states and payload schemas. It refers to a skeleton and, as a hint, to a preview mesh.
- A **blend space** owns one or two axes, samples and synchronization settings. It refers to a skeleton and to a sequence for each sample.
- A **Montage** owns slot tracks, segments, sections, blends, an interrupt policy and notifies. It refers to a skeleton and to a sequence for each segment.
- An **animation graph** owns a Graphy `GraphDescription`, parameters and sub-graphs. It refers to a skeleton, and its node properties can name sequences, blend spaces, Montages, IK rigs, retargeting assets, pose databases and linked graphs.
- A **retarget profile** (`.animretarget`) owns the mapping of bones and chains, retarget poses and a root policy. It refers to source and target skeletons and optionally to source and target IK rigs.
- An **IK rig** owns chains, goals, a solver stack (two-bone and FABRIK solvers) and joint limits. It refers to a skeleton.
- An **IK retargeter** (`.ikretarget`) owns per-chain FK and IK settings, retarget poses and root settings. It refers to source and target IK rigs.
- A **pose database** owns its sources, feature channels, sampling and search settings. It refers to a skeleton and to sequence or blend space sources.

The source of truth for these types is `plugins/vendor/skm_editor/skeletal_assets` (the `skm_editor` submodule), and the typed reference markers are in `pulsar_reflection` (`asset_refs.rs`). References to skeletons, rigs and profiles are optional, so that the create menu can write a valid empty asset. An unset reference is reported as an error diagnostic, not as a parse failure.

### Versioning and migration

`codec::read_envelope` classifies every file before it is read. A file that is not an object or not JSON is `Malformed`; one with no version where a version is required is `MissingVersion`; one newer than the build is `FutureVersion`; and one older than the build can read is `UnsupportedVersion`.

The `.blendspace`, `.montage` and `.animgraph` formats read v1 (or unversioned) files and migrate them in memory. The asset `id` is kept. Ids for samples, segments and sections that v1 never had are derived deterministically from the asset id, so migrating the same bytes twice gives the same ids.

- A v1 Montage becomes one `DefaultSlot` track. The v1 `start` (an offset into the clip) becomes `clip_start`, a looping segment becomes `loop_count: 2`, and `next_section` names become ids (a link to a missing section is dropped and reported). The v1 section `end` is kept as `legacy_end`.
- A v1 animation graph becomes `anim.sequence_player`, `anim.blend_space_player` and `anim.output_pose` nodes with the same node ids. Node names become the `title` property, and each v1 connection becomes a `pose` wire. Connections that the pose model cannot hold (several into the output or into a player, from the output, or to a missing node) are dropped, listed in the migration notes and kept under `migrated_dropped_connections`.

A `.animseq` file keeps its older version unless it uses features that require a newer one: version 4 for notify states, payload schemas or a notify with a `schema`; version 5 for transform interpolation data; and version 6 for a recording's packed keys. Unchanged legacy features therefore keep their version. The editor and the index call `parse_migrating` and rewrite a file only when an id had to be assigned; format upgrades happen the next time you save. `.animgraph` files are written with all object keys sorted (`codec::to_stable_pretty`), because Graphy documents contain hash maps, and sorting makes saves deterministic and easy to diff.

### Transform interpolation (`.animseq` version 5)

A `Keyframe` carries an outgoing interpolation mode separately for translation, rotation and scale (`Linear`, `Step` or `CubicSpline`), incoming and outgoing derivatives per second, and an optional rotation quaternion in `[x, y, z, w]` order. The writer chooses version 5 whenever any interpolation data is present. Old files with only Euler linear keys keep their version and sampling behavior. Versions 1 to 4 remain readable, including files from an earlier unversioned spline implementation. Old readers reject version 5 instead of silently discarding its curves. No binary layout changes, since `.animseq` is JSON and `.skmesh` is unaffected.

### Packed keys (`.animseq` version 6)

A bone with 32 or more keys, whose rotations are quaternions and which has no tangents (what importers and recorders produce), is written as one base64 string (`packed`) instead of a `keyframes` list. The string holds little-endian `f32` values with nothing rounded, and a position, scale or interpolation that never changes is stored only once. The module `skeletal_assets::packed` is the one reader and writer; in memory every track is still a list of `Keyframe`s. Shorter tracks stay as readable JSON. A minute of a recorded person takes about a tenth of the size it took before.

### Importing motion from `.bvh`

A `.bvh` motion capture file imports as a skeleton and an `.animseq` (in `helio_asset_compat`'s `bvh.rs`). Such files carry no unit and no root bone. The unit is inferred from the person's height, the travel over the ground is moved to a new root bone placed under the hips and smoothed (this is what root motion and Pose Search read), and keys that a straight line already reproduces are left out. The motion capture editor writes its takes as `.bvh` files (`mocap_capture::take_to_bvh`), so both go through one importer. See [motion capture](/docs/engine-dev/gameplay/mocap).

### Curves, rigs and models from other sources

Previously flattened or projected imports must be reimported from the source to recover authored tangents. Loading an old linear asset never guesses at missing spline data or silently upgrades its interpolation.

`helio_asset_compat::extract_rigs` decodes glTF's in/value/out triplets and merges only the authored channel times of each bone. To split a rotation cubic exactly, it keeps the raw quaternion polynomial values and derivatives, including radial components. Normalization happens after Hermite evaluation, never on tangent vectors or on intermediate subdivision keys. The Hermite helper shared by the runtime and the editor multiplies derivatives by the actual length of the interval. Translation values and derivatives receive the same import unit scale, while scale and quaternion components keep their source units. Each channel holds its value before its first key and after its last one, even if another channel covers a wider range. Times that are close together but distinct are kept.

A **model without a skin** (a door or a landing gear, made of plain nodes with keys) keeps its animations when the import option "Node animations" (`rig_node_animations`, off by default) is on (`extract_node_rig`). It then becomes the same set of assets as a skinned model. The bones are the mesh nodes that move, and their ancestors under a still `model_root`. Each vertex follows only its own node, meshes that never move share the still joint, and a channel that only repeats the rest value moves nothing. The geometry is baked in the rest pose, as in a static mesh, and the material slots take what the import companions make. With the option off, the model is the static mesh it always was, and the import logs the names of the animations it leaves out. A source that has a skin keeps its unskinned moving parts as still meshes.

`BoneTrack::sample` and `runtime::clip::CompiledClip` use the same cubic math. Linear quaternion keys use shortest-arc slerp, and legacy Euler keys keep their existing interpolation. An invalid or zero cubic quaternion holds the rotation from the start of the interval. Exact keys bypass interpolation, and sampling creates no heap objects for each bone. Parsing and saving refuse non-finite key data, and a save that is refused leaves the previous file intact.

The Sequence timeline already shows compact tangent guides. Inserting a key splits a cubic using its value and derivative, editing a pose keeps the derivatives and keeps quaternion values in step with the Euler controls, and moving keys keeps derivatives in per-second units. A full component curve inspector with draggable tangents is not yet built; the dope sheet is not a curve editor. Regression coverage includes a small glTF fixture with an embedded buffer (`asset_import/tests/fixtures/cubic_spline.gltf`), checked against reference values computed independently in `f64` with de Casteljau's algorithm, through import, save and reopen, pose and skinning.

### Morph targets

A **morph target** (also called a blend shape or shape key) is a second shape of a mesh, stored as how far each vertex moves from the first one. Its **weight** says how much of it shows: 0 is the mesh as modelled, 1 is the whole shape. Faces are the usual reason to have them, because a smile is hard to make with bones.

The mesh asset names its targets once (`SkeletalMeshAsset::morph_targets`), and every level of detail lists, for each target, only the vertices that it moves (`MeshLod::morphs`, a list of `morph::MorphDelta`). A file with targets is written as version 2, which an older editor refuses instead of dropping the face. A file without them stays at version 1.

**An animation curve with the name of a morph target is its weight.** There is no second kind of track. Curves already blend, layer, retarget and bake with the pose, so a face does all of that too. A target that no curve names is at 0, which is also what blending assumes for a curve that one side lacks.

Skeletons come from all three rigged formats. For USD the reader (`solid-usd`, in the Solid3D repository) turns a `Skeleton` into joint nodes posed by `restTransforms`, moves the points of a bound mesh to skeleton space by `geomBindTransform`, keeps the four strongest weights of each point, and turns the `SkelAnimation` named by `skel:animationSource` into one clip. Characters whose clips share a name share the clip. Dual quaternion skinning is read as linear, and layer time offsets are not applied.

The importer reads morph targets from glTF and FBX (in `helio_asset_compat`'s `rig_morphs.rs`):

- Meshes of one skin that have a target of the same name, such as a head and its lashes, share that target.
- Displacements under 0.01 mm are left out, because exporters write noise for every vertex. When the source has no normals for a target, the importer works them out from the moved triangles.
- The animated weights of a clip become float curves of its `.animseq`. Keys that lie on a straight line between their neighbours are left out, and a cubic curve is read 30 times a second.
- A mesh without a skin becomes a skeletal mesh when a clip animates its weights and the import option "Node animations" is on.
- The simplifier that makes the lower levels of detail counts how far the targets move a vertex, so that lips that part do not collapse into one surface.

`SkeletalMeshComponent::set_morph_target` holds a weight from code, and wins over the curve until it is set to `None`. Scripts have the same through **Hold Morph Target**, **Release Morph Target** and **Morph Target Weight**. A held weight belongs to the running object and is not saved.

### Notify payload schemas and states

A **notify** is a marker on a timeline that raises an event when playback passes it, and a **notify state** covers a range of time. Both can carry data. In `notify_schema.rs`, a `NotifyPayloadSchema` (a stable id and typed fields of bool, int, float or string, with defaults and required flags) is referenced by notifies and notify states through `schema`. `check` enforces names, types (an int widens to a float) and required fields, and `resolve` fills in defaults to give the payload that an event carries. A notify without a schema keeps free-form fields. Within one asset, notifies and states share a single id space, because the Blueprint descriptor `animseq::<sequence>.<id>` must name exactly one of them.

## Sockets while the game runs

`SocketAttachmentComponent` (`component/src/sockets.rs`) sits on the object that is held. It names the holder, a socket or bone, and an offset. `follow_sockets` runs in the tick phase `skeletal_animation_sockets`, after the scripts. At that point physics and scripts have moved the holder and the animation phase has posed it, so the held object is never a tick behind. The bone comes from the pose on the mesh, including the bones that physics drives, or from the shared pose when the character shows one with others.

The script methods `anim_attach_to_socket` and `anim_detach_from_socket` on `AnimationComponent` add and remove that component on the held object.

## The animation graph model

The file `anim_graph/catalogue.rs` lists the nodes and pins that the editor profile draws and the compiler lowers. It has 48 node types, each with pins, typed properties (`PropKind`), the kinds of graph it may appear in, and an `EvalContract` (an evaluation summary, how root motion and curves flow, the source of notifies, whether it keeps state, and whether it needs a skeleton).

![An animation graph in which a parameter drives a Blend Space Player that feeds the Output Pose](/docs/assets/animation/12-anim-graph.webp)

*A small animation graph. The parameter on the left drives the blend space.*

The pin types (`AnimPinType`) are `Pose`, `AdditivePose`, `Float`, `Bool`, `Int`, `Vector`, `Transform`, `Name` and `StateFlow`. They map to Graphy `TypeInfo` strings such as `anim::Pose` and `f32`. Pins connect only when their types are equal, so an additive pose never feeds a pose input.

### Kinds of graph

There are several kinds of graph: `Main` (which ends in `anim.output_pose`), `Layer`, `StateMachine` (with `sm.entry`, `sm.state` and `sm.transition` nodes), `StatePose` (ending in `anim.state_result`) and `TransitionRule` (ending in `rule.result`). A state machine is a node (`anim.state_machine`) whose `machine` property names a sub-graph, and its states and transitions name further sub-graphs. Because a Graphy input takes only one wire, the wiring inside a state machine runs `sm.entry.start → state.default`, `state.leave → transition.from`, and `state.arrive → transition.to`.

### Available nodes

The nodes are Sequence Player, Blend Space Player, Pose Search, Reference Pose, Blend, Blend Multi, Blend by Bool or Int, Make and Apply Additive, Layered Blend per Bone, Slot, Save and Use Cached Pose, Get Curve, Modify Curve, Two Bone IK, FABRIK, IK Rig, Retarget Pose, State Machine, Layer, Linked Graph, the output, layer and state terminals, parameter and math or logic value nodes, the vector and transform nodes (Vector, Make Vector, Make Transform and Get Bone Transform, which IK effectors need as producers), and the rule context nodes (State Time, Time Remaining and State Complete). `Layer Input` is also allowed in a main graph, so that a linked graph can take an input pose.

### Validation

`anim_graph::validate` reports problems, each with the graph and node where it occurs and a repair hint when one exists. It finds unknown nodes, wrong graph kinds, missing or duplicate terminals, bad or missing properties, stale pins, dangling wires, wrong pin types, multiple wires into one input, unconnected required inputs, cycles (including cycles through cached poses), unused nodes, duplicate or missing cached poses, missing or wrong-kind sub-graphs, layer recursion, state machine topology problems (no default state, duplicate names, a self transition without re-entry, ambiguous priority, unreachable states, bad endpoints), parameter problems and unmet skeleton requirements. `validate_against_skeleton` checks bone properties, masks and the shape of IK chains.

## References and compatibility

Every authored link is an `AssetRef<K>`, which is a UUID string with a kind checked at compile time. Paths are only resolved locations, and reverse references are never stored in assets.

A `.skmesh` names its skeleton, and the component takes the mesh's skeleton. All animations, blend spaces, Montages, graphs, rigs and pose databases used on it must be made for that skeleton.

### Dependency checking

`dependencies::extract(kind, bytes)` reads an asset with its real codec and lists its edges as `AssetEdge` values, each with the target kind and id, a role (hard or hint), what it is used through, and a skeleton rule. `preview_mesh` is a hint: it appears in Used By but checks ignore it. The skeleton rules are `SameAsOwner`, `Unconstrained` (for skeleton references themselves and IK retargeter rigs), and `OwnerSource` or `OwnerTarget` (for the rigs of a retarget profile; a graph's retarget node needs a profile or retargeter whose **target** skeleton is the graph's).

`dependencies::check_closure(source, kind, id)` walks the hard edges and reports `dep.missing`, `dep.ambiguous`, `dep.unreadable`, `dep.wrong_kind`, `dep.stale_id`, `dep.skeleton_mismatch`, `dep.skeleton_unset` and `dep.cycle`. `report::asset_report` combines the codec, the asset's own diagnostics and the closure check, and it is the validator that the editors and CI use. The `picker` module is the data side of asset pickers: it describes an asset file and filters candidates by kind and by the owner's skeleton, hiding or flagging incompatible ones.

### The file index

Schema version 4 of `engine_fs::ProjectFileIndex` added the table `asset_deps(source_path, source_kind, source_id, target_kind, target_id, role, via, expect)`. Its rows are deleted when the file's row is deleted and they follow `move_path`. The API consists of `replace_asset_deps`, `clear_asset_deps`, `asset_deps_of`, `asset_used_by` (the "Used By" query) and `assets_of_kind`.

`skm_editor::core::asset_index` records an asset's id and edges whenever the skeleton, mesh or animation editors or libraries open or save a file, and whenever the high-level asset editor opens or saves. `ProjectAssetSource` resolves a `(kind, id)` pair through the index for the validators, and reports missing, ambiguous and wrong-extension as separate results.

## The runtime

The module `skeletal_assets::runtime` turns validated assets into poses. It is pure, headless and deterministic: no result depends on the wall clock or on hash map iteration order. The only mutable state is owned by `AnimationComponent`.

The runtime is split into these modules.

- `pose` has `BoneTransform` (translation, rotation and scale), `Pose` (bones, curves, root motion and additive kind), `RuntimeSkeleton` (index based and in topological order), conversion between mesh and local space, additive make and apply, and weighted blending.
- `clip` has `CompiledClip`, with per-bone quaternion tracks, curves, root motion across loop seams and removal of root motion from the pose.
- `blendspace` solves one and two dimensional blends. The 2D case uses a Bowyer-Watson Delaunay triangulation built once from samples sorted by `(x, y, index)` in axis-normalized coordinates. An input outside the hull is projected to the nearest edge, collinear samples fall back to a line, and weights are never negative and sum to 1.
- `ik` and `ikrig` provide an analytic two-bone solver (with pole, stretch and limits) and FABRIK (with precision, iterations and limits). An IK rig is an ordered stack of solvers working against goals, each with its own position and rotation alpha.
- `retarget` builds one plan for both `.animretarget` (by bone or by chain) and `.ikretarget` (FK per chain, plus IK goals through the target rig). It applies mesh-space rotation differences from the source retarget pose onto the target retarget pose, with translation modes, a root policy and scale.
- `posesearch` builds a deterministic index from a `.posedb` (pose and trajectory features in the root frame, standardized) and finds the exact nearest pose using groups of similar poses (`pose_tree`, which skips a group whose bounding box is farther away than the best pose found). It reports a cost breakdown per channel, biases toward the continuing pose, mirrors left and right by a name-based table, and writes a binary payload for the derived cache.
- `montage` has `CompiledMontage` and `MontageSet`, with play, stop, pause, rate, priority, jump, set next section, blend in and out, a group interruption policy and deterministic one-shot results.
- `graph` has `compile` (validate, resolve assets and build immutable `Program`s), `instance` (the update and evaluate passes and sync groups) and `machine` (state machines).
- `anim_instance` has `AnimInstance`, which holds parameters, Montages, the evaluated and previous pose, fixed or variable time stepping, scrubbing and hot reload adoption.
- `playback` has `NotifyTracker`, which treats each Sequence Player, blend space sample, Pose Search cursor, Montage segment and Montage timeline as a separate playback and produces notify and notify state begin, tick and end events.
- `rootmotion` has `RootMotionMode`, `RootMotionPolicy` and the math that moves the owner.
- `memory` has `MemorySource`, an in-memory `AssetSource` for tests, tools and hosts that already hold their assets.

### Who owns what

Compiled data is immutable and shared: `CompiledGraph` and its `Program`s, `CompiledClip`, `CompiledBlendSpace`, `CompiledIkRig`, `RetargetPlan`, `CompiledPoseDb`, `CompiledMontage`, and one `RuntimeSkeleton` with its list of bone names for each skeleton asset (`component/src/rig.rs`). Two components that play the same graph hold the same `Arc`.

Per-character state is kept in an `AnimInstance` inside each `AnimationComponent`. It is never serialized and never cloned, so a duplicated component starts its own playback. It holds the parameters, node state (clocks, cross-fades, state machine states, the Pose Search cursor and query history), the `MontageSet`, the evaluated and previous poses, curves, the root motion of the latest advance and the queue of pending notifies. Nothing from the running game is ever written back into `.animgraph`, `.montage` or any other asset.

### Compilation

`compile_graph(asset, &dyn AssetSource)` runs `validate` first. Any error returns diagnostics and **no graph**, so compilation is all or nothing. Everything a node names is resolved at compile time: sequences, blend spaces and their samples, IK rigs, retarget profiles and retargeters, pose databases, linked graphs, bone names and masks. Failures are diagnostics with `graph/node` locations and a repair, such as `graph.sequence_unavailable`, `graph.skeleton_mismatch`, `graph.mixed_skeleton`, `graph.linked_cycle`, `graph.ik_goal` and `graph.pose_search_unavailable`.

The only fallback at runtime that the catalogue promises is that Pose Search plays its `fallback` input when the database cannot be used. It is accepted only when a fallback pose is connected, and the graph then compiles with the diagnostic `graph.pose_search_fallback`.

Nodes that feed a Retarget node's `source` input work on the profile's **source** skeleton. Sequences there are checked against that skeleton rather than the graph's, and a node that would feed both skeletons is reported as `graph.mixed_skeleton`. For the same reason, the dependency check treats those edges as `Unconstrained` (`validate::retarget_source_nodes`).

`ProjectAnimSource`, in the plugin's `component` crate, is the `AssetSource` backed by the project: ids resolve through the file index, and files are read with each asset's own codec. The derived Pose Search index is stored at `.pulsar/cache/posedb/<db id>-<hash16>.bin`, keyed by the database's settings and the content hash of every source sequence (`PoseDbAsset::index_key`). It is written atomically and rebuilt when the key changes. It also stores how the poses are grouped, so an older file without that data is refused by its length and built again.

### The two passes of an update

Each update runs in two passes, with a step between them for synchronized nodes.

1. **Update** decides the weights and advances the clocks. Only contributing nodes (those with a weight above 0) are touched. A branch with no weight does not advance, and a player that becomes relevant again restarts from its `start_position`. Value nodes that read a pose (Get Curve and Get Bone Transform) return the value from the previous update here, because weights must be known before poses can be sampled. Players in a sync group register instead of advancing.
2. **Sync resolve** runs only if a group registered. The leader is the explicit leader with the highest weight, otherwise an automatic member, otherwise a follower, with ties broken by the lower node key. The leader's normalized phase becomes the group's phase, and followers land on the same phase.
3. **Evaluate** samples poses from the decisions made earlier. Each node is evaluated at most once per update however many wires read it, so cached poses need no special case, and value nodes see the fresh pose.

### Behavior worth knowing

- A Sequence set to `looping: inherit` **loops**, because a sequence asset carries no loop flag. `once` holds the last frame, and the `State Complete` rule needs `once`.
- Playback rate may be negative in Sequence Player and Blend Space nodes (see "Reverse playback" below). On the component, `playback_rate` scales time by its size, and its sign only picks the direction of the internal single-sequence player.
- Blend space axis smoothing uses `k = 1 - exp(-3·dt/τ)`, so the input reaches about 95% of a step in `smoothing_time`. With `SyncMode::Phase`, all contributing samples share one phase, and the cycle length is the weight-averaged length or the leader's. With `Markers`, only samples that name a `sync_group` are phase aligned (the asset carries no marker positions), and ungrouped samples run on their own clocks.
- A local additive pose is applied as `t += Δt; r = base.r · Δr; s *= Δs`. A mesh additive pose applies `Δr · base_mesh.r` in mesh space. Application is scaled by alpha, and curves add.
- In Layered Blend per Bone, a bone's weight is the mask weight times the layer weight. A layer without a mask drives the whole body, and `mesh_space_rotation` blends rotations in mesh space. Curves follow `curve_blend` (`base`, `layer`, `max` or `sum`), and root motion follows `root_motion_from`.
- IK effectors are `Transform` values built by `Make Transform` (a location plus Euler degrees XYZ) or `Get Bone Transform`. With `effector_space: bone`, the effector is offset from the end bone's current mesh transform. Mesh space is Y-up.

### Pose Search

Pose Search picks the recorded pose that best matches what the character is doing. It gives the same answer as measuring every entry in the database while measuring only a few of them. It reports `candidate_count` entries, and ties break to the lower entry. Characters that spawn together search in different frames after their first search.

The query's path is the character's own path (`runtime/trajectory.rs`): where it was in the last two seconds and, ahead of it, the way that whoever moves it says it will take (`pulsar_scene_model::motion::Course`). The path goes around corners, never speeds up or brakes faster than it can, and ends with a stop. The animation places a `Course` on its object and on the objects above it, and an NPC's agent and the character component fill it in every frame. When nothing does, the character is assumed to carry on as it is. A speed or direction given to the node replaces all of this with a steady one.

A Bool parameter can fill itself too. **Filled by** offers **Whether it crouches**, **Whether it swims** and **Whether it is in the air**. The values come from `pulsar_scene_model::motion::Posture`, which the character component places on its object every frame. The animation reads the `Posture` of its object or of an object above it. The example humanoid's `humanoid_locomotion.animgraph` uses these for its crouch, swim and falling states.

Clips move along +z of the object that shows the mesh, while objects look along -z. A mesh that faces +z therefore goes on a child object turned by 180 degrees. Mirrored sources use a left and right table derived from bone **names** (`Left`/`Right`, `_L`/`_R`, `.L`/`.R`, `L_`/`R_`), and sided bones without a partner are reported by `MirrorTable::unpaired`.

Nobody who was recorded walks at exactly the character's speed, and the feet would slide by the difference. The found motion therefore plays up to 1.3 times faster or 0.75 times slower, chosen at each search (`rate_in_step`). With *Root Motion From Everything*, the clip moves the character and plays as recorded.

### State machines

Each state holds live graph instances. A transition rule is evaluated before the state advances, using the source state's time, the primary player's remaining time and completion. The first true rule among the allowed transitions fires, in order of `(priority, node id)`. Firing starts a blend from the weights the machine has **right now** toward the target, so a transition that interrupts another one mixes smoothly instead of snapping.

A transition in progress allows new transitions from its source states (`interrupt: source` or `both`), from its target (`target` or `both`), or neither (`none`, which lets it finish). A transition from a state to itself needs `allow_reentry` and starts a fresh instance while the old one fades out. With `reset_on_entry: false`, the instance of a state that was left stays dormant and resumes when the state is entered again, although its time still restarts. A machine that becomes relevant after a gap restarts at its default state, and after a graph hot reload it resumes in the state with the same name.

### Montages

Each component has a `MontageSet`. `play(montage, rate, section)` applies the Montage's group policy first. `ReplaceGroup` interrupts the other instances in the group, which report `Interrupted { by }`. `RejectIfBusy` and `StartIfHigherPriority` return `PlayRefused`, and `Overlap` plays alongside them. Every instance reports exactly one `MontageResult` (`Completed`, `Interrupted`, `Stopped` or `Cancelled`), plus `Started`, `SectionChanged` and `BlendingOut` events. A section whose `next` is `None` ends the Montage at the end of that section, `set_next_section` overrides the links for one instance, and `jump_to_section` and `seek` raise nothing for the skipped time.

A Slot node `(slot, group)` overlays every instance that has a track on that slot. Instances apply from lower to higher priority, with ties broken by start order, so the highest priority ends up on top. Track masks limit which bones are driven, and a full-body track at full weight stops the source from being updated unless `always_update_source` is set. Curves supplied by the Montage override the graph's in proportion to the weight. Root motion follows the Montage's setting: `montage` replaces the graph's by weight, `graph` leaves it alone, and `ignore` blends it toward zero.

## Using animation from the engine

### Component and engine integration

`AnimationComponent.animation_graph` is the single authored source of animation. The older direct `animation` and `looping` keys are kept for compatibility for one release (D9). They decode into an internal single-sequence player, which is a compiled one-node graph (`single_sequence_graph`) inside the same `AnimInstance` with no `.animgraph` file, and they are written back under the same keys so no scene loses its animation. They are hidden from the property panel. A graph takes precedence over the old sequence (diagnostic `component.sequence_shadowed_by_graph`).

Code can use `play_sequence` to set the internal player, and `scrub_sequence(sequence, seconds)` to show one moment of a sequence and hold it, for a part that gameplay poses from its own state. Scripts and Blueprints have `anim_play_sequence`, `anim_scrub_sequence` and `anim_set_sequence_time`. A time that is set while the sequence or skeleton is still loading is applied once it arrives. All three refuse a component that runs a graph.

Materials for a skinned mesh come from `meshes_component::mesh_materials::skinned_sources`. Each section draws with the material that its slot names in the `.skmesh` (by id, or otherwise by path), and uses the default surface when the slot names none.

### Order within a frame

`pulsar_game::TickLoop::run_tick` runs these steps in order:

1. Input is flushed.
2. The **animation phase** runs (`AnimationPhase`, a hook that the plugin registers). It runs in pieces of about half a millisecond, and a frame that waits for the scene may be drawn between two of them. Characters move and show their new poses in the last piece, all at once.
3. The ECS schedule runs; physics reads `bone_world_pose` here.
4. The component lifecycle tick runs. An animator has none; the system `pulsar.animation.notify_events` registers what the live animators can raise, each asset once per session.
5. Actors run, and physics poses are written back.
6. The `AfterSystems` flush runs, followed by scripts.
7. Notifies are delivered (`flush_animation_notifies`; targets that are class variables are resolved through `ScriptDriver::entity_variable`).
8. The `AfterScripts` and `EndOfFrame` flushes run.

Parameters and Montage commands written by scripts or Blueprints therefore take effect in the **next** frame's animation phase.

### Who writes the pose

Animation drives the skeleton. A physics rig owns only the bones that its dynamic bodies drive (`apply_physics_bones`), and the animation keeps running (see "Physics authority" below). Taking ownership of the whole pose with `apply_physics_pose` never stops the animation clock. The animation keeps advancing and the drawn pose blends toward the physics pose by `set_physics_blend_weight` (1 by default; `physics_blend_weight()` reads it). `clear_physics_pose` returns ownership, and the animation is already where it should be.

The skinned mesh component (`meshes_component::SkeletalMeshComponent`) is the only writer of its bone palette (`bone_palette`, set through `set_palette`, with the previous one kept in `previous_palette`). It is written under the scene write lock and never directly on the GPU: the skin cache uploads all the palettes of a frame's poses in one write. The skin cache (`meshes_component::skin_cache`) blends the two palettes into the instance's posed vertices once a frame, and only when the palette changed and the instance is in view, traced, or casting into a live shadow face. The shadow cull answers the last question, with `SKIN_SHADOW_REACH`, and the answer is read back a few frames late. When the cache is full, it keeps what is in view and lets shadow-only casters draw their rest pose. Previous positions for motion vectors come from the previous palette and never from reading the cache. A pose that has stopped only marks its row as settled. Every drawer and the ray-traced scene read this cache.

Morph targets are added in the same pass, before the bones move the vertex (`skin_cache.wgsl`). The previous position uses the previous weights, so a face that moves on a still head has motion vectors, and its shadow and its ray-traced surface follow without any code of their own. The pool `skeletal_morphs` holds, for each vertex, the targets that move it. Each vertex therefore adds up its own targets and the result does not depend on the order of the work, which scattering each target into a shared buffer with atomics would not give. An instance whose weights are all 0 skips the lookup.

### Crowds

To keep large numbers of characters affordable, small and distant ones share poses (`component/src/share.rs`). Characters less than a twentieth of the view's height share a pose, and beyond 400 larger characters, the smallest of those do too. Their clocks still run as usual (state machines, Montages, notifies and Pose Searches); what is skipped is sampling the pose. Where frames are shorter than the 1/30 s of a clip that one pose stands for (1/15 s for characters under a fiftieth of the view's height), a character's clocks advance once per pose by the whole interval, each in its turn (`clocks_due`), so its notifies and state changes can arrive at most that late. Where a character stands is read only when its turn may have come (`asks_where_it_is`), and its speed is measured over all the time since the last reading. A character that plays a Montage, has root motion or shows its own pose moves every frame.

`AnimInstance::look` describes what a pose is made of (which clips, the position in them in steps of 1/30 s, and how much of each, in quarters). Every character with the same answer shows the same `helio_component::skinning::SharedPose`. The first one to need a pose makes it with its own graph, and it is kept while shown and for about ten seconds after. Nothing is authored or baked, and any graph works. The size of a character comes from its meshes (`SkinnedMeshAccess::span`, written by the skin cache for every view when the size changes by a twentieth, and every 40 to 72 milliseconds while it does not; the largest value from the last tenth of a second counts, and a quarter of it for a character out of view).

Some characters never share: one whose bones are held by physics, one that nothing draws, and whatever a graph adds on top of its clips (IK and turned bones), which is indistinguishable at that size. A character with root motion samples its own pose to get the motion. `AnimationComponent::animated_pose` is the pose being shown in either case, while `bone_world_pose` is only the character's own. The mesh component is not written while a pose is shared; a `ShownShared` marker next to it says which pose it shows, the skin cache skins that pose once for each mesh, and the ray-traced scene has one bottom-level acceleration structure for it.

The cost of the animation phase was measured with `tests/many_characters.rs` (run with `--ignored`; 60 bones, clips with a key in every frame, release build, 4-core machine). Runs differ by up to 1 ms.

| Scenario | Time |
|---|---|
| 1,000 characters, each with its own pose | 4.2 ms |
| 1,000 characters sharing poses | 0.9 ms |
| 10,000 characters sharing poses | 7.1 ms |

The time of the 10,000 is mostly spent waiting for memory, because each character's state is read and written in place. A change there should keep what every frame touches small and together.

Level of detail for bones and curves is not built; crowds share poses instead.

### Levels of detail of a skinned mesh

A skinned mesh shows the level whose `screen_size_threshold` its on-screen size falls under (`skeletal_mesh_component/geometry.rs`), so everything that draws, poses or traces it works on that many vertices. An import whose source has only one level generates up to five simpler ones (`meshes_component::import::simpler`), each with 40% of the triangles of the one before, shown where its error is under one pixel at 1080. A mesh imported before this feature gets these levels when it is imported again.

### Which meshes an animator drives

One animator drives every skinned mesh of its owner that is bound to its skeleton, so a modular character (body, head and gear on one skeleton) needs only one animator (`component/src/notifies.rs`, `assign_meshes` and `driven_meshes`). The leader is the owner's n-th skinned mesh, where n is the animator's position among the owner's animators, or the first skinned mesh if that position has none. The animator plays the leader's skeleton. Every other mesh on that skeleton shows the pose too, except a mesh at another animator's position, which stays with that animator. Meshes that no animator's position reaches go to the lowest animator on their skeleton, so no mesh has two animators. When the set of driven meshes changes, `note_driven_meshes` makes the current pose show again, so a mesh added later receives the current pose instead of its bind pose. An animator with no owner drives the mesh on itself.

### Time control and teardown

Pausing is `playing = false` (or a zero time step), and `playback_rate` scales time. `AnimInstance::advance` supports `TimeStep::Fixed { step, max_substeps }`, where the remainder carries over and excess time is dropped, and `UpdateMode::Scrub`, which reports no playback spans or Montage events. Seeking the single-sequence player never raises notifies. A component that is disabled or loses its owner tears down its instance (Montages report `Cancelled`) and starts fresh when it is enabled again.

### The gameplay API

The component offers `set_animation_float`, `bool`, `int` and `vector` (which validate the name, type and finiteness), `play_montage` (which compiles and caches per skeleton) and `play_compiled_montage`, `stop_montage` and `stop_montage_group`, `pause_montage`, `set_montage_rate`, `jump_to_montage_section`, `set_montage_next_section`, `take_montage_events` and `animation_root_motion`.

Notifies from every playback that the instance reports (graph players, blend space samples, Pose Search, Montage segment clips and Montage timelines) go through the component's `NotifyTracker`, and are published with the canonical descriptor of the owning asset. Blueprint discovery (`component_animation_notify_events`) resolves the component's graph and everything it can reach through the asset index, without walking the whole project: Sequence Players, blend space samples, pose database sources, linked graphs, and the sequences of Montages that have a track on one of the graph's slots.

## Notifies, events, root motion and physics

Everything in this section is headless and deterministic. `skeletal_assets::runtime::playback` and `::rootmotion` are pure functions, and `AnimationComponent` connects them to the engine.

### Rules that apply here

A **playback instance** is one clock playing one asset timeline: a Sequence Player node, one contributing blend space sample, a Pose Search cursor, one segment of one Montage instance, or a Montage instance's own timeline. It is keyed by the owning graph or Montage instance and its position in the graph, so two components, two Montage instances or two nodes playing one clip never share notify state (D12). A playback that is not reported in an update (its weight is zero, its node left the graph, or its Montage ended, was interrupted or stopped) is over, and if it returns it is a new playback instance (D13).

The tracker judges continuity: a span whose start is not where the previous one ended is a **jump**, caused by a seek, a section jump or link, or a Pose Search switch. A looping span that only restarts its cycle count, as in Pose Search, is rebased and is not a jump (D14). Pause, scrubbing and fixed-step remainders count as no update at all, so nothing begins, ticks or ends, and a preview scrub reports no spans, so it cannot raise gameplay events (D15).

`root_motion_mode` defaults to `IgnoreRootMotion`, which extracts root motion and discards it, exactly as scenes saved before root motion was applied behaved (D16). Physics owns **bones**, not the whole skeleton: `apply_physics_bones` replaces the configured bones in the drawn palette, and the animation clock never stops for them. Ownership of the whole pose also leaves the clock running and blends by a physics weight (D17).

### How notifies fire

Each component has a `NotifyTracker`, which is never serialized or cloned. It turns the spans that one advance reports (`UpdateReport::spans`, `montage_timelines` and `finished_montages`) into `NotifyOccurrence`s.

A **notify** fires when the playhead passes it, excluding the departure point and including the arrival point, forward or in reverse and across any number of loops. A **notify state** is entered when the playhead is inside `[start, end)`, or `(start, end]` in reverse. Each activation raises `Begin` once, `Tick` on each update while inside (or per `tick_interval`, carrying the time spent inside as `delta`), and `End` once with a reason. A state whose range lies within a single large step raises Begin, Tick and End in that one update. Looping gives one activation per cycle (the `cycle` value says which), and a `disabled` state is silent.

Within one span, events are ordered by distance along the playhead path, then Tick before End before Begin before Notify, then loop cycle in the playback direction, and finally the asset's own order. Across playbacks, the order follows the playback keys and is deterministic. The work per span is bounded: more than a million (state × cycle) pairs or notify crossings is an error, and nothing from that span is reported.

The `end_reason` of an active state depends on what happened.

| Situation | `end_reason` |
|---|---|
| The playhead leaves the range (any direction, a wrap or a large step) | `completed` |
| The clock jumps (a section jump or link, a seek without telling the tracker, a Pose Search switch) | `jump` |
| The owner seeks or restarts (`seek_animation`, `restart_animation`, `stop_animation`) | `seek` |
| The playback stops contributing, or its Montage ends, is interrupted or is stopped | `stopped` |
| The asset behind the playback was replaced (hot reload of a graph, sequence or Montage, or a mesh or skeleton rebind) | `reload` |
| The component is disabled or its owner removed while the owner is still alive | `teardown` |

A component whose owner has been despawned drops its queue, since there is nothing left to deliver to.

**Sources of notifies.** Sequences own `notifies` and `notify_states`. Montages own theirs too (`AnimationMontageAsset::notifies` and `notify_states`, on the Montage timeline), and they are compiled into `CompiledMontage`. A Montage instance reports its own timeline plus one playback for each segment clip in each loop cycle, so a Montage raises its own events as well as those of the clips it plays.

### How events are delivered

Events are delivered only through the owning component and never published globally.

- The component event `AnimationComponent.animation_notify` (`AnimationNotifyEvent`) carries every notify and every state phase. Its fields are `sequence_id` (the id of the owning asset, whatever its kind), `source_kind` (`animseq` or `montage`), `notify_id`, `notify_name`, `clip_time`, `playback_time`, `cycle`, `generation`, `playback_instance`, `notify_phase` (`notify`, `begin`, `tick` or `end`), `tick_delta` and `end_reason`.
- Each asset also raises canonical events on the target entity's channel (the owner object, or the class variable that the notify names): `animseq::<sequence id>.<notify or state id>` and `montage::<montage id>.<id>`. Their fields are those above, with `entity` and `source` first (the target and the owner), followed by the authored typed payload.
- The Montage lifecycle is raised both as the component events `AnimationComponent.montage_started`, `montage_blended_in`, `montage_section_changed`, `montage_blending_out`, `montage_ended` and `montage_interrupted`, and as the canonical events `montage::<montage id>.lifecycle_<kind>`. These `MontageLifecycleEvent`s have `montage_id`, `instance`, `section_from` and `section_to`, `result` (`completed`, `interrupted`, `stopped` or `cancelled`) and `interrupted_by`. `ended` fires exactly once per instance, and an interruption also raises `interrupted`. Within one advance the order is started, blended in, section changed, then notifies, then blending out and ended.

If a publication fails, the unaccepted remainder is retried next frame, and the animation is held while events wait. Descriptors are registered when events are first delivered, and on every tick for Montages that are playing. Blueprint discovery registers nothing on a bus.

### Blueprint

Discovery (`component_animation_notify_events`) reads the component's reachable assets through the asset index on every call, without a cache per open editor. It returns the notifies and states of every sequence the graph can play and, for each Montage with a track on one of the graph's slots, the Montage's own notifies, states and six lifecycle events. The compiler and the palette treat `animseq::...` and `montage::...` identically: a node is bound to one `AnimationComponent` reference through `component_ref`, is filtered to its asset by its canonical name, and is never a global broadcast. The graph asset itself raises no events of its own, because state machines are traced rather than evented.

The nodes are world methods of the component, so they appear in the palette and in the TypeScript declarations like every other component method, and they take the component reference or its object. They are `anim_set_float`, `bool`, `int` and `vector` (graph parameters; an unknown name, wrong type or non-finite value is an error), `anim_play_montage` (which takes a Montage asset id or unique file name, a rate and a section, and returns an instance handle; the group policy may refuse), `anim_stop_montage`, `anim_stop_montage_group`, `anim_pause_montage`, `anim_jump_to_section`, `anim_set_next_section`, `anim_set_montage_rate` (negative plays in reverse) and `anim_is_montage_playing`. Commands apply in the next animation phase, in the order they were called.

### Parameters that follow the character

A float parameter can declare what fills it (`GraphParameter::follows`, shown as "Filled by" in the graph editor): either how fast the character moves over the ground (in cm/s) or which way it moves (in degrees from the way it faces, positive to its right). The animation phase fills it from the position of the object that shows the character, whatever moves it: an NPC, physics, a sequence or a moving platform. Nothing has to connect the two. Once a script sets such a parameter, the script owns it from then on, so a character that sets its own `Speed` works as before.

`runtime::trajectory::Pace` measures from position change to position change and not from frame to frame, so something that moves in steps a few frames apart (a distant NPC, a physics tick) has one steady speed. Falling counts as no speed, and being teleported does too. Projects therefore do not need to compute these values in an event graph of their own.

### Reverse playback

- In **Sequence Player and Blend Space nodes**, a negative `play_rate` plays backwards. A looping clip wraps below zero, and a one-shot holds its first frame. Sync-grouped nodes and phase-synced blend space samples need forward time, so a negative rate leaves the group and the node runs on its own clock (the phase of a phase-synced space runs backwards). Root motion is the inverse of the forward motion over the same stretch.
- In a **Montage**, a negative rate plays the timeline backwards within the current section. At the section's start, the playhead continues into the section that links to it (itself if it loops, otherwise the first such section in asset order), and if there is none the Montage completes. Notifies and states mirror the forward order.
- On the **component**, a `playback_rate` below 0 plays the internal single-sequence player backwards. Graph nodes and Montages have their own rates.

### Root motion

Root motion is movement of the root bone that should move the character itself. The instance extracts it (see the passes above), and the component applies it according to `root_motion_mode`.

| `root_motion_mode` | Extraction | The owner moves by |
|---|---|---|
| `NoRootMotionExtraction` | None; the root bone moves in the pose | Nothing |
| `IgnoreRootMotion` (default) | Yes | Nothing; the delta is dropped |
| `RootMotionFromEverything` | Yes | Graph players and Montages, as blended |
| `RootMotionFromMontagesOnly` | Yes | Only Montages in `Montage` root motion mode (`montage_root_motion`) |

Two settings constrain the movement: `root_motion_rotation` (`NoRotation`, `YawOnly` by default, or `FullRotation`) and `root_motion_vertical` (off by default, because height belongs to gravity and ground contact). The delta is composed on the right in the owner's **local** frame, its translation is scaled by the owner's scale, and it is written to the owner's `Transform` once per frame in the animation phase, before the ECS schedule, so that physics and everything after it see the moved owner. These moves go through the same `MotionGate`s as script moves, so a `Static` object is not moved and the delta is dropped.

Precedence is decided per Montage: `montage` replaces the graph's motion by blend weight, `graph` leaves it, and `ignore` blends it toward zero. Loop seams compose exactly, because the clip's motion per cycle is added whole. A Montage's section links and jumps contribute only the time actually played, since the playhead is reported in continuous runs, and slicing the time differently gives the same total travel. An owner that is a dynamic rigid body should use `IgnoreRootMotion` or `NoRootMotionExtraction` and let physics move it, because the animation phase runs first and physics wins afterwards.

### Networked root motion

In a multiplayer game the server decides what plays and where things are.

**Montages.** What the server asks of a Montage (play, stop, rate, pause, jump and next section) is written to `AnimationComponent::net_montages`, a replicated property, and every player's machine does the same (`component/src/montage_net.rs`). Each machine runs its own clock, so positions are not sent every frame; they are said again twice a second for a player who joins while something plays. A player's machine that started a Montage itself, before the server answered, takes the server's word for that one and does not start it again. A Montage the server never plays keeps playing on that machine only. Graph parameters are not sent this way; replicate the variables that drive them.

**Root motion.** An object the server moves (`motion::Mirrored`, on players' machines) is not moved by its animation too. A character that a player controls ([control of characters](/docs/engine-dev/multiplayer/multiplayer-game#control-of-characters)) is turned by its root motion at once, but how far it goes is left in `motion::Drawn` on the character. The character plugin shares that out among its next movement steps (`piloted::Step::drawn`), and the physics plugin walks it with the rest of the step. So the movement collides like walking, the player's own character does not wait for the server, and a correction plays it again. Both machines play the Montage on their own clocks, so during it the two can differ by a few frames of movement, which the usual soft correction evens out. They agree once it ends.

A Montage that only the server starts (a hit reaction) begins on the player's machine one trip later, so their character is pulled along until it catches up. To have it start at once, play it on the player's machine as well as on the server.

`root_motion_authority` (`RootMotionAuthoritySetting`) is not needed for any of this and stays `Standalone`. Its other values make the component log each advance as a `RootMotionMove` (`drain_root_motion_moves()`), or, for `SimulatedProxy`, never move its owner. Nothing in the engine reads the log.

### Physics authority

Each frame, the animation phase evaluates first (`bone_world_pose` is then the animation's own pose, which is what physics reads), followed by the physics step and write-back, and then `apply_physics_bones`. The drawn palette takes the rig's dynamic bones, their descendants follow them, and everything else stays animated. The component is the only writer of the palette and of `bone_world_pose`; the rig writes through the component during write-back, sequentially, so there is no race. `skeletal_rig` reports only bones with dynamic bodies, and kinematic bodies keep following the animation. An empty list gives every bone back.

For **ownership of the whole skeleton** (`apply_physics_pose`), the rig hands over a mesh-space pose for every bone. The drawn palette is the animated pose (including owned bones) blended toward the physics pose per bone by the weight, with translation and scale interpolated linearly and rotation by slerp. A weight of 1 draws the physics pose exactly and 0 draws the animation. `bone_world_pose` remains the animation's own pose, so physics never reads its own output. The clock, graph, state machines, notifies, Montages and root motion run at every weight, so giving the pose back is a blend and not a restart. This is tested by `whole_skeleton_physics_ownership_blends_the_drawn_pose_and_never_stops_the_animation`.

### State machine events

In each update, a state machine records `Entered` (a state became current, either when the machine starts or at the start of the transition into it), `TransitionStarted`, `Exited` (the state stopped carrying weight because its transition blend finished) and `TransitionCompleted` (a blend ran to its end). A transition that is replaced by another one while in flight is never completed; the interrupting one starts instead. An immediate transition produces all four events in one update, in the order started, entered, exited, completed. Quiet updates (preview scrub and refresh) raise none, a machine first started by a quiet update reports its entry at the first real update, and adopting a hot reload raises no entry.

Delivery is limited to the component, like Montage lifecycle events: `AnimationComponent.anim_state_entered`, `anim_state_exited`, `anim_transition_started` and `anim_transition_completed` (`AnimStateEvent`, with `graph_id`, `machine`, `state`, `from_state`, `to_state`, `transition` and `generation`), plus the canonical events `animgraph::<graph id>.state_<entered|exited|transition_started|transition_completed>` on the owner's entity channel. Blueprint discovery offers these four for every graph the component plays that contains a state machine (palette group *Animation Graph*, node title *On Animation State*). A machine inside a linked graph reports the id of the graph that the component plays, and `machine` names the machine.

### Hot reload

The project's file watcher (the one that the file index starts, `engine_fs::watchers`) publishes `AssetUpdated(Custom("animation"))` on any creation or modification of an existing `.skeleton`, `.animseq`, `.blendspace`, `.montage`, `.animgraph`, `.ikrig`, `.ikretarget`, `.animretarget` or `.posedb` file. The animation plugin's root registers this kind (`engine_fs::AssetChangeKind`, `runtime::animation_change`). The editor's own saves publish nothing, so the watcher is the only publisher and a save causes one reload.

`engine_backend::scene::reload_updated_asset` reloads a graph or sequence that a component holds directly through SceneDB, and calls the plugin's `reload_animation_dependencies`. Every component whose compiled graph's `dependencies` (resolved to canonical paths when the graph loads) include the file gets its graph again from disk, compiled once for all of them, and swaps it in place. The adoption (`set_graph`) keeps clocks, state machine states and parameter values for nodes that survive, and active notify states end with `reload`. A graph that no longer compiles keeps running as it was and reports diagnostics. Montage compiles are cached per component and dropped on any animation change, and an instance that is already playing finishes with the version it started with.

A changed file affects more than the world assets that it is. `engine_backend::scene::game_hooks` has `AssetChangedRegistration { origin, on_changed(world, path) -> usize }` (an `inventory` registration, enabled per plugin) and `notify_asset_changed(world, path)`, which runs every enabled hook and adds up what they updated. `reload_updated_asset` calls it after queuing the world assets that the file is or feeds. The animation plugin (`skm_editor/component`) submits a hook, `animation_asset_changed`, which ignores files that are not animation assets (such as textures and meshes) and otherwise calls `reload_animation_dependencies`. A graph that names a changed sequence, blend space, rig or Montage therefore recompiles even though no world asset is that file.

### Links are resolved when they change

`AnimationComponent` and `SkeletalMeshComponent` turn each link (a typed id) into an `AssetId` in `attach_assets`, which runs on every write of a link, and keep the result. SceneDB counts these on both sides of every `get_mut` and looks nothing up: the animator through `collect_animation_assets`, and the skinned mesh through its `mesh_asset_id` field, which the `SceneStore` derive counts automatically (an `AssetId` field is a reference). A link that resolves to no file is logged once (`engine_fs::first_unresolved`).

The other case is the file index changing under a link. `engine_fs::asset_link_generation` counts changes to which file carries which id (recorded, moved, removed, or index opened). `engine_backend::scene::asset_links` compares it in `pump_assets` with one atomic load, and when it has moved, runs every `AssetLinksChangedRegistration`. `relink_animators` and `relink_skeletal_meshes` resolve each distinct link once and attach again only the components whose id differs. A link that stops resolving keeps its last id, so loaded content stays until the link is written or the level is loaded again. A graph that compiled without an asset it names keeps that asset's id (`LoadedAnimationGraph::unresolved`). Once the index knows it, `relink_animators` reloads the graph's source, so every animator running it gets the new compile.

## Skinned meshes without an animator

### Resting pose

`SkeletalMeshComponent` uses its skeleton asset's rest pose for every joint whose bone the shown pose does not name, which is every joint when there is no animator. It composes the pose the same way the animator does (`RuntimeSkeleton::to_mesh_space`), so an armature root's scale and turn apply either way. The mesh's loader reads the skeleton together with the `.skmesh` on its worker thread, without the animation plugin, and the bounds follow the pose (see below). A skeleton that is indexed after the mesh has loaded is found by `relink_skeletal_meshes`, and a changed `.skeleton` file reloads the meshes resting on it (`skeleton_file_changed`, an `AssetChangedRegistration`). That file update is published by the animation plugin's watcher kind, so if the plugin is disabled, an edit applies at the next load. A mesh with no readable skeleton shows its stored vertices.

### Ragdolls

`helio_component::skinning::SkeletalPoseAccess` has two registrations: the animator's, and the meshes' (`of_mesh`, `meshes.skeletal_pose`), which holds the pose of a skinned mesh that no animator drives. Physics runs one rig behavior over each. The animation phase names the meshes that its animators drive (`SkinnedMeshAccess::set_animated`). The meshes mark those (only marked meshes are visited each frame), and a marked mesh's own pose is `None`, so adding or removing an animator during play swaps the rigs through the mesh's change journal. A driven bone keeps the scale it holds.

The mesh holds whatever it showed when a rig first drove it: the skeleton's rest pose, or the last pose of a removed animator, from which the new ragdoll starts. Removing the rig shows it again. As with an animated ragdoll, a physics component in the level starts the simulation. A rig's matrices carry no scale, so under an animator too, a driven bone keeps the pose's scale (`runtime::pose::keep_scale`).

`RagdollComponent` (the physics plugin, `components/ragdoll.rs`) says when the rigs of an object are simulated. Turned off, a rig has no bodies. The rig first notes where each driven bone lay, then blends those bones back to the pose source over `get_up_seconds` and releases them. The blend is made in the physics plugin, between the pose that `SkeletalPoseAccess::pose` returns and the lying pose, so it works for animators and for meshes without one. Turned on, the bodies start from the shown pose with the speed that the last two poses give. A rig's bone colliders carry their object in `user_data` (`space::bone_of`), and `space::Hooks` keeps them from touching that object's other colliders.

### Bounds that follow the pose

`SkeletalMeshComponent::bounds_local` is a sphere around the posed mesh, not the stored one. The loader finds, once per mesh, a sphere around the vertices that each joint influences (`skeletal_mesh_component/bounds.rs`). A skinned vertex is a weighted average of its joints' matrices applied to it, so those spheres carried by the palette contain every vertex, and the sphere around them all is the bound. Each sphere grows by the most that the morph targets at work move one of its vertices. The bound is computed only when the palette or a weight changes, at a cost proportional to the number of joints. Every consumer reads this one field: the object rows used by camera, occlusion and shadow culling, the skin cache, the ray-traced scene (`RayScene::rebound`), and picking and focusing, where a ray that reaches the bounds is tested against the posed triangles.

## Limits

- A mesh with morph targets is drawn as an ordinary mesh with levels of detail, and never as virtual geometry.
- The default weights that a source file gives its morph targets are not kept. The import logs a warning when it has any that are not 0.
- An FBX in-between shape is not kept: only the last shape of its channel is. Morph targets (blend shapes) are not read from USD.
- Characters that share a pose in a crowd are told apart by their clips and by the weights held on them, but not by a curve that only a **Modify Curve** node sets.
- Notify state ticks happen once per update, not once per `tick_interval` sub-step inside an update, so a large step gives one tick with the whole `delta`.
- In a looping Montage segment, a notify state that covers the whole trimmed range keeps running across each loop seam as one activation (ticks continue), while states that do not span the seam begin and end each cycle as authored. A segment can opt out (`restart_states_on_loop`, the inspector toggle *Notify states on loop*) to end and begin every state each cycle. An instant notify exactly at the cycle start is still not fired again at the restart.
- A Montage that a player's machine plays and the server refuses is not taken back there (see "Networked root motion").

## The animation editors

All ten animation editors are in `plugins/vendor/skm_editor/editor/src/` and are built into the editor application. They were rebuilt in December 2026 on one shared framework called the **animation studio**, so every editor has the same command row, docks, transport controls, 3D stage, property rows and status bar. The rules and open issues are in the plugin's `docs/STUDIO.md`, and the approved look is in `docs/mockups/`.

![The blend space editor with an Idle and a Walk sample on a speed axis and a preview of the blended pose](/docs/assets/animation/09-blend-space-preview.webp)

*The blend space editor.*

![The sequence editor with the bone list, a preview of the walking robot and the key timeline](/docs/assets/animation/04-sequence-editor.webp)

*The sequence editor.*

### How the code is organized

| Path | Contents |
|---|---|
| `studio/` | The framework, which knows no asset kind: the shell, clock, fields, bone tree, clip cards, GPU canvas (`surface.rs`, `surface.wgsl`), time lanes (`lanes.rs`), 3D stage (`stage.rs`) and the character it shows (`rig.rs`) |
| `editors/` | One thin view per asset kind over its headless model (`sequence`, `montage`, `blend_space`, `graph/`, `ik_rig`, `retarget`, `pose_search`, `skeleton`, `mesh`); `events.rs` holds the notify rows shared by Sequence and Montage |
| `anim_editors/document.rs` | `AnimDocument<T>`: the typed asset value, undo and redo on the `plugin_editor_api::undo` history, the dirty flag, a content hash conflict check on save and atomic writes; keyed edits merge one gesture into one undo step |
| `anim_editors/*_model.rs`, `notify_edit.rs`, `bone_mask_edit.rs`, `skeleton_masks.rs` | The headless models, which are the only place an asset is edited and what the tests drive |
| `anim_editors/selection.rs`, `refs.rs`, `kinds.rs` | The typed selection, reference checks and Used By through the project file index, and the single place where an asset kind is opened |
| `anim_editors/skin_preview.rs`, `graph_preview.rs` | Poses from the real runtime for the stage |
| `core/asset_index.rs` | One background scan per project and run that records every animation asset, plus content revisions so an open editor sees saves made in another tab |
| `rendering/viewport/` | The stage renderer: skinned mesh, bones, ground, ribbons, joints and axis widget |

### What each editor offers

- **Sequence** (`.animseq`): a bone tree; a stage with rotation rings, onion skinning and a motion trail; a dope sheet and curves on one GPU canvas; and notifies, notify states and float curves. Edits made in the stage or the properties write a key at the playhead.
- **Montage** (`.montage`): section cards that show what follows each one; tracks with trim, split and play rate; notifies and states; and blend ramps drawn over the lanes. The stage plays the Montage over a clip.
- **Blend Space** (`.blendspace`): the character and the map side by side, live sample weights, a puck you can drag, an auto-drive mode, and samples from the Assets tab.
- **Animation Graph** (`.animgraph`): the Graphy canvas for pose graphs, and a GPU canvas for state machines whose arrows show their rule and blend time. Simple rules are edited as one line in the properties and turn into a rule graph on request. A live preview offers parameter sliders.
  - **Masks**: a Layered Blend layer names a mask of the skeleton (`masks[n] = { "profile": "UpperBody" }`) or holds an inline one. The runtime resolves names from `RuntimeSkeleton::mask_library` when compiling a graph or Montage; an unknown name is `graph.mask_profile` or `montage.unknown_mask`. Library masks are edited in the Skeleton editor.
- **IK Rig** (`.ikrig`): limbs in solve order, and goals dragged on the character through the real solver.
- **Retargeter** (`.animretarget`, `.ikretarget`): source and target side by side or overlaid, one row per limb or bone, pose matching, and baking a clip for the target.
- **Pose Database** (`.posedb`): you ask a question (a clip, a moment and a wanted speed) and see the best matches, what each costs channel by channel, and the cost of every pose over time.
- **Skeleton** (`.skeleton`): bones, sockets and masks.
- **Skeletal Mesh** (`.skmesh`): materials, statistics, the skin that a bone holds, detail levels and the colliders of its physics rig. A mesh with morph targets has a slider for each, to try it on its own or on top of a clip. Nothing of that is saved.
- **Component details** (in the level editor and Blueprint component details, shared and not Blueprint code): `SkeletalMeshComponent` exposes `mesh`, and `AnimationComponent` exposes `animation_graph`, `playing`, `playback_rate`, `root_motion_mode`, `root_motion_rotation` and `root_motion_vertical` with `#[property]`. `ui_common::asset_ref_editor` registers the pickers for `Option<AssetRef<SkeletalMesh>>` and `Option<AssetRef<AnimationGraph>>`. The mesh row also shows the skeleton resolved from the mesh header, read-only, because the mesh is the only authority for it. The JSON codecs for the optional references are registered in `pulsar_reflection::asset_refs`.

### Previews use the real runtime

A preview of a Montage, blend space or graph is a temporary `AnimInstance` that runs over the **unsaved** document (`OverlaySource`). Every advance uses `UpdateMode::Scrub`, so no gameplay event, span or Montage timeline is produced, and this is tested. Moving the playhead back rebuilds the instance on the same compiled graph, so a given time always gives the same pose. IK and retargeting run the real solver and plan. The character shown is the skeleton's `preview_mesh`, or otherwise the first mesh made for that skeleton; without one, only the bones are drawn.

### The Pose Database index

`PoseIndex::build_with(.., progress)` stops as soon as the progress callback returns `false`. The editor builds the index on a background executor thread and stores the result under `.pulsar/cache/posedb/`, one index for each database. Channel weights, cost biases and search settings are not part of the index (`PoseDbAsset::settings_hash`), so changing them reweighs the poses immediately without rebuilding anything.

## Testing

- `cargo test -p skeletal_assets` covers codecs, migration, validators, the dependency closure and the whole runtime, including formats and pose search. Setting `REGEN_FIXTURES=1` rewrites the generated `v2/` fixtures.
- The plugin's `component` crate tests component links, notifies, Montages through the component, teardown and hot reload from disk.
- `cargo test -p engine_fs --lib asset_dep` and `cargo test -p pulsar_reflection --lib animation_kind` cover the dependency index and the reference kinds.
- `plugins/installed/tests/integration/node_animations.rs` runs the component in a world with every plugin.
- `cargo test --release -p skeletal_animation_editor` (with the implementation DLLs; see [build lessons](/docs/engine-dev/building/build-lessons)) covers every editor model, canvas layout and hit tests, the runtime previews and the renderer. GPU tests are skipped when there is no adapter.
- `editor/examples/studio.rs` opens one asset in its own window and plays a script (`STUDIO_SCRIPT`: click, drag, type and take a picture), which lets you look at a change without starting the editor.
- `cargo test -p installed_plugins --test plugin_contracts skeletal_component_property_editors` checks the component's property editors and optional references.

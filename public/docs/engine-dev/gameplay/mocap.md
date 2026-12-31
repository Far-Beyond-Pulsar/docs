---
title: "Motion capture (pulsar.mocap)"
description: "This page explains how the motion capture plugin records performances from cameras and devices, how cameras are calibrated, and how a take becomes an animation."
order: 8
lastUpdated: "2026-12-31"
---

Motion capture records how a person moves so that a character can move the same way. This page describes the engine's motion capture plugin: how it captures from cameras and devices, the file format it records into, how several cameras are calibrated and fused into one body, and how a recording (a **take**) becomes an animation.

The plugin is `pulsar.mocap`, a project plugin at `plugins/vendor/mocap`. It lives in its own repository (`Plugin_Mocap`) and is included in the engine as a submodule. It provides camera and device capture, a streaming take file format (`.mocap`) and an editor for it.

The goal is a performance capture session that an animator can trust: low latency live preview, no samples dropped on disk, calibration done once, retargeting to the project's skeletons, and clean up and baking to `.animseq`. It is not meant to be a demo. The following is built: the file format, the recorder, the editor, body tracking from cameras, calibrating several cameras and triangulating what they see, fusing sources into one body, and turning a take into an animation. The following is **not built**: hands, reading a face from a camera, IMU suits (suits built from motion sensors), several people at once, clean-up tools (foot locking and outlier rejection), a take browser, timecode synchronization and streaming to a character in a level.

## From a jump in a room to a jump in a game

Two webcams stand in a room, and somebody jumps. This is the way of that jump into a game, with the section for each step.

1. **Each camera finds the body in its picture.** A neural network marks 17 points: shoulders, elbows, knees and so on. The result is flat, in pixels ([Body tracking from cameras](#body-tracking-from-cameras)).
2. **Where are the cameras?** Two flat points give a point in space only if you know where both cameras stand. You find this out once, before the first take, by moving in front of both or by waving a small light ([Calibrating several cameras](#calibrating-several-cameras)).
3. **When did each picture happen?** The cameras are not in step. If one is 50 ms late, a hand that moves fast is in two places. The plugin compares how both sources move and shifts one until they match ([One clock](#one-clock)).
4. **One body.** For each moment the solver looks for the body that fits what all cameras saw and whose bones keep their length. An elbow that nobody saw is filled in from the shoulder and the wrist ([One body](#one-body)).
5. **The take is written while it happens**, block by block. If the computer crashes in the middle, you lose the last block and not the session ([The `.mocap` file format](#the-mocap-file-format)).
6. **The take becomes an animation** on your project's skeleton ([From a take to an animation](#from-a-take-to-an-animation)).

The page describes the file format first, because every other part writes or reads it. If you want to know how the measuring works, start with step 1.

## How the plugin is organized

The plugin has four crates.

| Folder | Package | Contents | Depends on |
|---|---|---|---|
| `format/` | `mocap_format` | The `.mocap` container, the take data model, rig profiles and signal tools (resampling, the One-Euro filter and gap filling). It has no GPUI or engine code and no policy about I/O | `crc32fast`, `lz4_flex`, `serde` |
| `capture/` | `mocap_capture` | `CaptureSource`, the frame bus, device sources (VMC/OSC over UDP and synthetic), the camera source (the `camera` feature), the pose estimator interface, calibration and the recorder, which streams a take into `.mocap` as it is captured | `mocap_format` |
| `editor/` | `mocap_editor` | The workspace, camera viewport, sources, timeline and inspector | `mocap_capture`, `ui`, `gpui-ce`, `ui_helio_viewport` |
| Root | `mocap_plugin` | The plugin descriptor and `build`: the file type, the editor provider and the contract `pulsar.mocap.api` | All of the above; the editor parts are behind the `editor` feature |

Only the root crate registers things with the engine. Other plugins read `mocap_format` through the `pulsar.mocap.api` contract.

## The `.mocap` file format

The format uses the magic bytes `PMOC`. It was designed around four requirements, in order of importance: a crash during a take loses at most the last block; a take of an hour opens instantly and can be scrubbed without loading it all; the schema is open (any rig and any channel) and versioned; and nothing is lossy unless the author chose it.

```
file   = header chunk*
header = "PMOC" u16 version u16 flags
chunk  = fourcc[4] u32 payload_len u32 crc32(payload) payload
```

A file is a header followed by chunks, each with a four-character type code, a length, a checksum and a payload.

| Chunk | Payload | Notes |
|---|---|---|
| `META` | The take: id, name, frame rate (rational), start timecode, creation time, performer, notes and sources | JSON; the first chunk |
| `RIGG` | The channel schema, a `RigProfile`: name, joints with parents, and channels with kind, unit and quantisation | JSON; the second chunk |
| `CALB` | Calibration: per-source offsets, a T-pose snapshot and scale | JSON; optional and repeatable (the last one wins) |
| `BLCK` | One block of `block_frames` frames of every channel, encoded as delta plus zigzag varint (lossless `f32` bit pattern) or as 16-bit values quantised against a range per block, then compressed with LZ4 | The data stream, appended as it is captured |
| `EVNT` | Markers and events (slate, clap sync and user marks) with a frame and text | JSON; repeatable |
| `INDX` | For each block, the first frame, file offset and frame count, plus the take's frame count | The last chunk; if it is missing, the reader rebuilds it by scanning the chunks (a crashed take) |

Channels are dense columns of one `f32` sample per frame. There are four kinds (`ChannelKind`): `Position3`, `Rotation4` (a unit quaternion, kept in a continuous hemisphere when written), `Scalar` and `Confidence`. A missing sample is `NaN`, representing a gap, and never zero. A reader skips an unknown chunk using its length, and refuses with a message a file whose major version is newer than its own. Every chunk has a checksum; a bad `BLCK` is reported with its frame range, and the rest of the take still reads. Writing only appends (`TakeWriter`), so a recording streams to disk from the capture thread without keeping the whole take in memory.

The reader always scans the chunk headers to find blocks. `INDX` is meant for external tools and is not required to open a take that crashed.

## Capturing

```mermaid
flowchart LR
  source["CaptureSource"]
  bus["PoseBus<br/>(bounded SPSC, drop-oldest, counted)"]
  proc["Processor"]
  rec["Recorder (.mocap)"]
  mail["VideoMailbox<br/>(latest frame wins)"]
  view["Viewport / PoseEstimator"]
  source -->|poses| bus --> proc --> rec
  source -->|video| mail --> view
```

A **source** is an object that owns its own thread. It is described by a `SourceDescriptor` (id, kind, label and capabilities) and has a `SourceStatus` that the editor lists. Cameras are found by listing those of the computer (`enumerate_cameras`), and you add a VMC source by its port.

Video and poses are handled differently. **Video** is never queued: the viewport and any pose estimator read the newest frame from a `VideoMailbox`, so a slow consumer loses frames rather than gaining latency. **Poses** go into a bounded queue. When it overflows, the oldest is dropped and counted. The session display shows the drops, and the recorder refuses to claim a clean take if any occurred.

### The sources that are included

- **VMC** (OSC messages over UDP, the protocol spoken by VRM trackers and by bridges for Rokoko and Xsens) provides bones, the root and blendshapes.
- **Synthetic** is a deterministic animated figure, used for demos, tests and continuous integration without hardware.
- **Camera** (with the `camera` feature, using `nokhwa`) enumerates cameras, opens one in a chosen mode and puts RGBA frames into the mailbox. A camera shows live video and records it as a reference. It produces joints only through a `PoseEstimator`, which takes a video frame and returns a pose (see "Body tracking from cameras").

Each channel is processed with a One-Euro filter (smoothing that adapts to latency, a standard for live motion capture), gap filling on playback and hemisphere continuity for quaternions. Processing never edits the recorded raw take. It is a stack applied when the data is read, and baked on export.

### Mixing several sources

Any number and mix of sources can run at once: cameras, VMC performers, OSC sensors and synthetic figures. An `OscSensorSource` has declared maps from addresses to channels, and the preset for an inertial measurement unit uses `/imu/quat`, `/imu/accel` and `/imu/gyro`. Each source has its own `PoseBus` and `VideoMailbox`.

Poses and sensors are merged by a `Mixer` into one stream with one rig (`merge_rigs`). With one source, the names are kept; with several, they are namespaced as `<source id>/<name>`. The set of recorded sources is fixed while recording. A source that is silent for longer than `MAX_HOLD_S` becomes a gap. Cameras are shown as tiles in the viewport (`tile_rect`, with one texture and uniform buffer per feed). A camera alone has no joints until a pose estimator provides them, so recording needs a pose or sensor source, and the display says so.

Recording needs no target skeleton; a take keeps the rigs of its sources. An animation made from it has the bones of the character that the scene shows.

## The editor

Each open `.mocap` file or live session has one dockable, resizable, restorable workspace (`Workspace` with `DockChannel`).

| Panel | What it does |
|---|---|
| Viewport | A `wgpu_surface` fed by `FrameBlit` shows the camera feed as a texture, with the skeleton and keypoints drawn over the video and a thin header of view toggles. There are no floating cards |
| Scene | A 3D view of everything captured (described below); it replaced an earlier Skeleton panel |
| Sources | A virtualized list of sources with their status, where you add VMC sources and start or stop them |
| Timeline | Virtualized tracks (`v_virtual_list`) next to a canvas of curves, with scrubbing, zoom, markers and resizable tracks |
| Setup | Camera setup and calibration as a scrolling column of numbered steps: cameras ready, method (with its illustration), distances, the action, guided movements, the result and the neutral pose |
| Inspector | The take, the selected channel and the live filter, in dense scrolling rows |

A toolbar above the dock holds record, marker and calibration state, and a status bar below shows a status line, recording statistics and live sources. The right dock has Setup and Inspector as tabs, the left has Sources, the center has the camera and scene, and the bottom has the timeline. Overlays (`PanelCanvas`) are not used: anything that needs room is a panel, and anything small goes into the toolbar or status bar.

Every asynchronous job (enumeration, opening a camera, recording and baking) is an editor task (see [editor tasks](/docs/engine-dev/foundations/editor-tasks)). The camera runs on its own capture thread, registered as a service, and the viewport only reads the mailbox.

## Body tracking from cameras

Choosing `Track body` on a camera adds an `EstimatorSource` named `pose:<camera id>`. It runs a pose model on the camera's newest frame, stamps the result with the frame's capture time, and delivers poses like any other source, so they mix, record and plot with the rest. The output is the COCO-17 rig in image space (`coco17_rig`): for each of 17 keypoints, `(x, y)` as fractions of the frame and `z` as confidence. A keypoint with confidence under 0.25 counts as a gap. The overlay draws them on that camera's tile.

The backend is `OnnxPoseEstimator` (the `pose` feature, using ONNX Runtime through `ort`; the runtime is fetched by `ort`'s build and linked in). The input layout, size and element type (`f32`, `i32` or `u8`) are read from the model, and the output is the first tensor, 17 × `(y, x, score)`, in the style of MoveNet. It loads the bundled model in about 0.15 s. The `tract` library was tried first and rejected, because version 0.21.10 ran out of memory (8 GB and growing) while typing the MoveNet file. If the input range is not 0 to 255, `PULSAR_MOCAP_POSE_SCALE` (`unit` or `signed`) sets it.

The model is built in. `capture/build.rs` fetches MoveNet SinglePose Lightning (Apache-2.0, Xenova's ONNX conversion, a pinned revision and SHA-256, cached in `~/.cargo/pulsar-mocap-models`) and embeds it. Offline builds set `PULSAR_MOCAP_POSE_MODEL_FILE`, and a build without it asks you for a model. A model file takes precedence over the built-in one: first the path chosen with `Pose model`, else `PULSAR_MOCAP_POSE_MODEL`, else `<project>/.pulsar/models/pose.onnx`.

There are two limits. ONNX Runtime has no build for Intel macOS or for 32-bit x86 and ARM, so on those platforms `ort` is not a dependency (`capture/Cargo.toml`, with the `onnx_runtime` cfg set in `build.rs`) and `OnnxPoseEstimator` only reports that body tracking is not available. Also, only one person is tracked.

## The Scene panel

The Scene panel is one 3D picture, which you can orbit, of everything captured. It is built by `mocap_capture::build_scene` from the merged rig and the live or recorded pose, in one metric space with +Y up, figures facing +Z and their left at +X. For now one subject is assumed (marking and labelling several comes later), so every source shaped like a body is fused into a single character, "Subject 1".

- **Body sources** (VMC, suits and synthetic figures) have their joint rotations and root positions averaged by joint name, and are then posed on the richest skeleton.
- **Camera keypoints** (from `Track body`): the best camera, meaning the one with the highest total confidence in this frame, has its keypoints lifted into 3D (`lift_keypoints`: torso-sized, with hips at hip height). No geometry is invented between uncalibrated views. These fill the limb joints that no body source observes, which are highlighted. With no body source, they are the character, shown flat and flagged as 2D; depth needs triangulation from several calibrated cameras.
- **Sensors** appear as an RGB axis triad per orientation channel, placed next to the character and listed as unassigned.
- **Cameras** that are running appear as small frustums in front, looking at the stage.

A legend lists every item. The camera view's overlay (the Skeleton toggle) still draws bodies and keypoints on each video tile.

## Calibrating several cameras

To triangulate, the program must know where each camera is. Cameras are not assumed to be anywhere, and the calibration card offers a choice of **method** (`CalibrationFlow.method`, `Method`). No pose model takes several cameras at once (MoveNet is single-image and single-person, and multi-view models such as VoxelPose need calibrated cameras), so each method is a different way to work out the camera positions.

### Layout method

If you place the cameras in a Ring, Arc or Line (`mocap_capture::layout`) and enter the distance, lens height and field of view, the result is exact to the accuracy of your measuring, instant and requires no movement. `arrange` places the cameras on the arrangement, aimed at the middle of the subject (with Y up and the subject at the origin), and `rig_from_placements` makes the `CameraRig` (with zero reprojection error and a note that the positions were entered). `SessionModel::apply_camera_layout` assigns the cameras in the order of their tracker sources.

Each method shows a setup diagram: a rendered PNG illustration in `editor/assets/` of a room with a mannequin, the cameras on tripods with their fields of view, and the distances and clear space that matter. They are made by `editor/tools/render_setups.py` (Blender, run headless with `blender -b -P render_setups.py -- <out dir> [samples] [name...]`), embedded with `include_bytes!` and decoded once (`diagrams.rs`). The frame is handed to the UI as decoded RGBA, as the UI's own image loader does, because swapping it to BGRA first shows wrong colors.

### Body method

With two or more cameras running `Track body`, **Calibrate cameras** walks the subject through guided movements: stand still, raise the left hand, raise the right hand, arms out, swing the arms, walk in place, jog in place and turn around. This is the least exact method, and it needs cameras that see overlapping parts of the subject.

`Guide` detects each movement from the subject's own keypoints, measured in torso lengths from the camera that sees them best. Samples are collected only while the movement is being done, tagged with the step. When the steps are done (or when you choose **Solve now**), `Calibrator::solve` runs as an editor task:

1. For pairs of cameras, the essential matrix is found from keypoint correspondences (the 8-point method with RANSAC) and decomposed by cheirality, and the poses are chained from camera 0.
2. Metric scale comes from priors on human bone lengths (the median over all bones and samples), multiplied by `body_scale` (the subject's height divided by 1.75 m).
3. The result is refined by alternating triangulation, rescaling and per-camera Levenberg-Marquardt optimization of rotation, translation and focal length, to minimize reprojection error.
4. The world is aligned to the subject, with +Y along the torso, the floor at the ankles, the origin under the average hip position, +Z the way the subject faces and the left at +X.

The solve refuses, with a reason, when there are too few cameras or samples, when a camera shares too little of the subject, when the poses are degenerate or when the fit is worse than 8 px. `Calibrator::validate` then checks the result against the steps (a raised hand reads as up in 3D, and the arm span matches the body).

The camera model assumes a pinhole with the principal point at the image center and a focal length starting from a 70 degree field of view and then refined. Metric scale is only as good as the subject is close to the priors, so set the body scale when the height is known. Once calibrated, every merged frame gets 17 triangulated world keypoints (`subject3d/kp3d.*`, from weighted direct linear transformation, where a view that disagrees by more than 12 px is dropped and a point worse than 15 px is dropped). They are recorded in the take, the take stores the camera calibration, and the Scene draws the cameras where they are and uses the 3D keypoints as the subject, or to complete it. In tests against synthetic ground truth, four cameras around a moving, turning subject are located within 15 cm and 3 degrees, and triangulated joints are within 3 cm after rigid alignment.

#### Robustness and diagnostics

Calibration tries to work with little and to explain failure.

- **A few shared keypoints are enough.** Keypoints are labelled (index 5 is always the left shoulder), so every shared label is a direct correspondence, pooled over the whole capture. A sample links two cameras when they share at least two keypoints whose reliabilities add up to 1.1: a shoulder and anything, an elbow and a wrist, or a knee and an ankle qualify, while two wrists or two eyes do not. No camera has to see the whole body. In the tests, two cameras sharing only a left elbow and wrist calibrate to within about 4 percent of the true baseline.
- **Scale needs one shared bone** (two connected keypoints); without one, the error says so.
- **World alignment uses whatever was seen.** Up comes from any bone that points up (torso, legs, head and, weakly, arms), left from any left and right pair, and the floor from the lowest part seen. When a cue is missing, the rig lists the assumption in `CameraRig::notes` (an arbitrary heading, a guessed floor, or up derived from the arms only) instead of failing.
- **It copes with a real detector.** Keypoints are weighted by confidence and reliability, and the fit uses a soft-clipped (robust) residual. The acceptance measure is a trimmed RMS that ignores the worst tenth (the detector's gross misses), and each camera must also fit on its own (9 px). RANSAC is adaptive (up to 6000 draws at 99.5 percent confidence) and is polished on its inliers.
- **Held poses are averaged** (`HoldAverager`, the median of 10 frames of steady keypoints only), which removes noise, gross misses and timing error between cameras for those samples.
- **The guided steps are forgiving.** A held pose survives gaps of 0.4 s, a wrist scored 0.25 counts, a hand at ear level counts, and the card shows a hint (cannot see your wrist, raise higher, or that is the other hand). After the steps, free movement continues to be collected until there are 100 samples.
- **Failures say why.** `Calibrator::shared_report` lists, for each camera pair, the keypoints both saw, how often and how much they moved. The error names what each unplaced camera shared, warns when the shared keypoints barely moved or were only on the head and torso, and with three or more cameras says which one to remove (the camera whose removal lets the rest calibrate).

The known limit is that the pairwise-then-chained solve is sensitive when cameras see very different parts of the body. A camera listed first that sees only part of the body is refused by name rather than used as the reference, and two complementary partial cameras next to full ones are refused with the culprit named. A global bundle adjustment would be the next step. Camera lens distortion is not modelled in this method, time offsets between cameras are not handled (frames within 80 ms count as simultaneous), only one subject is tracked across views, and a calibration cannot be saved for a later session.

### Light method

The body method is limited because keypoints are blurry, the body is nearly flat and the lenses are guessed. A better method needs no printed target: wave a point of light (a phone flashlight, an LED or a lit ball) through the space that the cameras share. This is the multi-camera self-calibration of Svoboda and others.

The `LightTracker` in `capture/src/blob.rs` learns, for each camera, what each part of the picture normally looks like, and finds a patch that is suddenly brighter, bright and small, so monitors, windows and lamps that stay still do not matter. It reports why it sees nothing ("learning", "no new bright point", "more than one is moving" or "too much changed"), and the Setup panel shows this. `find_light` is the simpler version: it finds the one bright compact patch in a frame with sub-pixel accuracy (a weighted centroid), and returns `None` when there is none, when two are of similar strength, or when it is too faint, too large or the frame is washed out.

`WandCalibrator` (`capture/src/wand.rs`) collects moments in which at least two cameras saw the light (keeping the pixel for each) after it has moved 14 px since the last one. It then solves: the essential matrix of the pair that saw it most (with RANSAC), the other cameras by resection (direct linear transformation inside RANSAC) with a pose-only adjustment after each, and then a full bundle adjustment (focal lengths and then radial distortion `k1` and `k2`) with a robust loss, dropping outliers and running a second pass. A single measurement, the distance between two cameras, sets the size. The world is aligned with up taken from the cameras standing level (their right vectors span a horizontal plane), the floor at the lowest point the light reached, and +Z along the first camera's view.

The optimizer (`capture/src/bundle.rs`) is Levenberg-Marquardt over every camera (rotation, translation, log focal length, `k1` and `k2`) and every point, with a Cauchy loss, eliminating the points through the Schur complement, so the system that is solved has nine unknowns per camera. `CameraModel` has `k1` and `k2`, stored in the take's `CALB` chunk and zero by default. `project` is the ideal pinhole and `project_raw` includes the distortion, and detections are undistorted on the way in (`normalise` and `pixel`), so the solver and triangulation see a pinhole. The Setup panel's Light method shows the running cameras (no Track body needed), the size measurement, a live count and image coverage per camera, and a ring on the light in each camera view.

On synthetic data (four cameras with different focal lengths and distortion, 0.6 px of noise, 5 percent dropouts and 1 percent gross misses), the focal lengths are found within 0.3 percent (starting from a guess of 785 per width), the camera spacing within 3 cm and the reprojection error is 0.7 px.

### What is not built in calibration

Board-based calibration (ChArUco or checkerboard, which gives intrinsics, extrinsics and metric scale and is the standard of Pose2Sim and OpenCap) is not built, although the light covers the same need. Also missing are saving a calibration for reuse, per-camera position entry for a custom layout, diagrams for the board method and tangential distortion.

## Fusing sources: one clock and one body

Studios treat several sources as one estimation problem, with every source on one clock and in one coordinate frame, and one body model fitted to all of it. Two of these three are built, and the third is the open work.

### One clock

The mixer (`capture/src/sync.rs` and `mix.rs`) keeps a 12 s `History` for every source. The merged stream is a fixed grid of 60 Hz, 0.1 s behind the newest data, and each source is sampled at each grid instant by interpolating between its own frames (`ColumnPlan`: quaternions by normalized linear interpolation and everything else linearly). A dropout is a gap and never an invented value, and a source that is silent for `MAX_HOLD_S` around the instant is a gap.

Each source has a clock offset, which is how late its time stamps are. `Mixer::align(reference, window)` estimates the offsets from how the sources moved: it makes a motion signal per source (the summed change of its columns, at 100 Hz), cross-correlates it with the reference's within ±0.6 s and refines the peak with a parabola. An estimate is applied only if it beats every other lag by a margin of 0.05 and correlates at least 0.3, so a source that did not move, or that matches several lags because it moves periodically, keeps its offset. The model keeps offsets when the mixer is rebuilt (`clock_offsets`), and the Setup panel's Clocks section aligns and resets them.

### One body

`BodySolver` (`capture/src/solver.rs`) replaces triangulating each keypoint on its own. For each frame it finds the 17 joints that minimize the robust (Cauchy) reprojection error of every camera's detections (weighted by score and by per-keypoint reliability), the difference of each bone from its length, and a weak pull toward where the joint was last. Bone lengths are learned from frames that fit well (the median of 30 samples, with left equal to right) and then held fixed. The face, which COCO does not connect to the body, has loose links to the shoulders with priors scaled by the learned shoulder width. A joint that only one camera sees is placed where its ray meets the sphere around a placed neighbor at the bone's length. A joint that nobody sees is carried for 6 frames and then dropped, and a joint whose detections cannot be reconciled (25 px) is dropped.

On the synthetic test suite (three cameras and webcam-grade noise), compared with independent triangulation:

| Measure | Body solver | Independent triangulation |
|---|---|---|
| RMS joint error | 2.3 cm | 4.3 cm |
| Standard deviation of forearm length | 3 mm | 34 mm |
| RMS error with 15 percent gross misses | 4.1 cm | 9.0 cm |
| Joints answered per frame when each camera sees only part of the body (of 17) | 16.4 | 10.4 |

### Joints nobody sees

`Anatomy` (`capture/src/anatomy.rs`) is applied by `BodySolver` unless `use_anatomy` is off, and `Solved.estimated` says which joints it filled in. Estimates come from the joints that are seen, the learned bone lengths and how a skeleton bends.

- The torso is completed first. Missing hips go below the shoulders along the torso direction, which is measured while both ends were seen and relaxes toward up when they are not, so that a guess never feeds on its own guesses. Missing shoulders are filled the same way in reverse, and one of a pair is filled from its partner and the pair's width.
- A limb whose middle joint is seen continues at the bend it last had (or a resting bend). When only its end is seen, two-bone inverse kinematics places the middle joint on the circle that the two bone lengths allow, with elbows back and knees forward. When neither is seen, the limb hangs, with the forearm a little forward.
- Elbows and knees are hinges with flexion limited to between -4 and 150 degrees, bending toward the front for elbows and the back for knees. A limb that would hyperextend is bent back, whether it was seen or estimated.
- Estimates are smoothed halfway against their last value and flagged, so a viewer can show them as less certain.

On the synthetic suite with joints hidden from every camera, the errors are about 3 cm for hips, 11 cm for knees and elbows, and 23 to 26 cm for swinging ankles and wrists (a hanging limb cannot know how it swings). All 17 joints have an answer in every frame, whereas the raw solver has none for a joint nobody sees. The test subject also has a version with human knees (`common::human`), since the original one bent its knees forward.

### What is not built in fusion

A VMC or sensor source is not registered into the camera coordinate frame (their rotations are used as they arrive, and a heading offset to the body is not estimated), sensor rotations are not used as constraints in the solver, there is no hardware synchronization (genlock or timecode; the estimate above is the software substitute), there is no board or wand calibration with a bundle adjustment over intrinsics and lens distortion (the accuracy of the cameras still limits everything above), and only one subject is handled.

## The character in the Scene panel

The Scene panel shows a skinned humanoid rather than a stick figure.

`Character::from_glb` (`capture/src/character.rs`) loads a glTF or GLB file with one skin using the `gltf` crate (no textures): the mesh, joint hierarchy, rest pose and inverse bind matrices. It finds bones by name, following common naming schemes (VRM, Mixamo, Blender's `.L` and `_l`, Quaternius and others), ignores fingers and twist bones, and treats whatever lies between hips and neck as the spine. The file must face +Z with +Y up, which is the glTF convention.

`Character::pose` builds the pose from `BodyPoints`, which come from the COCO-17 joints or from joints named by VRM. The pelvis and the base of the neck fix the position and a uniform scale. The torso, spine, neck and head get full orientation frames (from the hip line, the shoulder line, and the nose and ears for the head). Limbs are aimed bone by bone along the subject's limbs (swing only, since twist cannot be known from positions), and hands and feet keep their rest rotation relative to the forearm and shin. The result is one skinning matrix per joint. It is tested against the subject's joints: elbows and knees land within 6 cm and wrists and ankles within 10 cm of the subject's, scaled to its torso.

The view in `editor/src/character_view.rs` is a wgpu pass with GPU skinning, 4× multisample antialiasing, depth, and key, fill and rim lights, using the same orthographic orbit camera as the panel's overlay lines so that cameras, sensors and the floor line up. A test renders the posed character to a texture on the machine's GPU. In `editor/src/panels/scene_mesh.rs`, `Character...` loads a different glTF file and `Show skeleton` returns to lines. A flat figure made from one camera's keypoints is posed in its own plane, facing the camera.

The bundled character is a stand-in, a smooth mannequin built by `editor/tools/make_character.py` in Blender. You can replace it with a professional humanoid (for example a Quaternius Universal Base Character, licensed CC0) through `Character...`, or by replacing `editor/assets/character.glb`. Textures and materials (there is one base color), facial and finger animation, twist from the forearm and a second character for a second subject are not built.

## From a take to an animation

`mocap_capture::take_to_bvh` writes the posed bones of the character as a `.bvh` file, and the project's importer turns it into a skeleton and an `.animseq` (which you can retarget with an `.ikretarget`). Using one format in between keeps the handling of the root bone, key reduction and the skeleton in one place, the importer (see [animation](/docs/engine-dev/gameplay/animation)).

A performer that streams over VMC can send the face too, as blendshape values that the take records in its `blend.*` channels. A `.bvh` has no place for a face, so `take_to_bvh` writes each value that is not 0 all along as a joint of its own under the hips, named `blend.` and the shape's name, with the value as its X position. The importer turns such a joint into an animation curve with the shape's name and not into a bone. A character with a [morph target](/docs/engine-dev/gameplay/animation) of the same name then moves its face, also after the animation is retargeted. Other tools still open the file, and show a small extra bone for each shape.

The names must match exactly: the recorded ones are the 17 presets of VRM, such as `Blink`, `Joy` and `A`. Other shapes that a sender streams are not recorded.

## Design decisions

- The extension is `.mocap` and the magic bytes are `PMOC`. It is not Foxglove's MCAP, which is a log container for robotics, whereas this is a typed animation take. The magic bytes do not conflict.
- The raw recording is never modified. Filters and retargeting are views over the raw take.

## What has not been verified

The camera backend and the path that draws camera frames have not been run against real hardware. VMC is implemented from the published specification and has not been tested against a live application.

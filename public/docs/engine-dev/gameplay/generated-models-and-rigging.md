---
title: "Generated models and rigs (feasibility)"
description: "A study of whether generative models can produce rigged characters for the engine, with a candidate pipeline, model licenses and open risks."
order: 9
lastUpdated: "2027-01-01"
---

This page answers [Pulsar-Native#365](https://github.com/Far-Beyond-Pulsar/Pulsar-Native/issues/365): can generative models produce a character with a skeleton that the engine can animate? It is a study and not a description of a feature. **Nothing on this page is built, and no model was run.** Licenses and memory figures were read from the projects' pages in late December 2026 and on 1 January 2027, and can change. Check them again before you ship anything.

A few terms come first. A **mesh** is the surface of a model. A **rig** is a skeleton plus **skin weights**, which say how much each bone moves each vertex. **Retargeting** plays an animation made for one skeleton on another. **VRAM** is the graphics card's own memory.

## The answer

It is feasible, and the engine's side is mostly there already. Run the models outside the editor, exchange **glTF binary** (`.glb`) files, and let the existing importer do the rest. The two weak points are the names of the generated bones and the textures.

```mermaid
flowchart LR
  picture["Picture"]
  cutout["Background removal<br/>(BiRefNet)"]
  mesh["Mesh generation<br/>(TripoSG)"]
  clean["Cleanup<br/>(fewer triangles, UVs)"]
  rig["Rigging<br/>(UniRig)"]
  names["Bone naming<br/>(to be written)"]
  import["Engine importer<br/>(.skeleton, .skmesh)"]
  picture --> cutout --> mesh --> clean --> rig --> names --> import
```

## What the engine already has

- **Import.** The meshes plugin reads skins, skeletons and clips from glTF, FBX and USD and writes `.skeleton`, `.skmesh` and `.animseq` files (see [Animation](/docs/engine-dev/gameplay/animation)).
- **Skeleton format.** `.skeleton` is JSON: a list of bones, each with an `id`, a `name`, a `parent` and a bind transform relative to the parent. A bone's id is made from its name in the source file.
- **Skin format.** A `.skmesh` vertex has at most 4 influences. A rig with more per vertex loses the weakest ones.
- **Retargeting.** `.animretarget`, `.ikrig` and `.ikretarget` move clips between skeletons. The editor can match bones by name.
- **Pose estimation.** The [motion capture plugin](/docs/engine-dev/gameplay/mocap) runs MoveNet (17 body points) through ONNX Runtime, and can triangulate points seen by several cameras.

No new interchange format is needed, and no new skeleton format.

## Models

| Step | Candidate | License | VRAM stated | Notes |
|---|---|---|---|---|
| Background removal | [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) | MIT | not read | Replaces the RMBG models that the mesh projects use |
| Mesh | [TripoSG](https://github.com/VAST-AI-Research/TripoSG) | MIT (code and [weights](https://huggingface.co/VAST-AI/TripoSG)) | 8 GB | Its example code uses RMBG-1.4. Treat it as making a shape only |
| Rig | [UniRig](https://github.com/VAST-AI-Research/UniRig) | MIT (code and [weights](https://huggingface.co/VAST-AI/UniRig)) | 8 GB | Reads `.obj`, `.fbx`, `.glb` and `.vrm`, and writes a rigged `.glb` |
| Rig, newer | [SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) | MIT (code and [weights](https://huggingface.co/VAST-AI/SkinTokens)) | 14 GB | UniRig's successor. Its training data includes ModelsResource (see below) |
| Rig, humanoids only | [Make-It-Animatable](https://huggingface.co/jasongzy/Make-It-Animatable) | Apache-2.0 | not read | Trained with Mixamo data |
| Rig, alternative | [Puppeteer](https://github.com/Seed3D/Puppeteer) | Apache-2.0 | not read | Exports FBX through Blender's Python module |

Models that were considered and are **not** recommended as defaults:

- **[OpenPose](https://github.com/CMU-Perceptual-Computing-Lab/openpose/blob/master/LICENSE)**, which the issue names, is licensed for noncommercial research only. It cannot ship with the engine. The engine's MoveNet (Apache-2.0) covers body points. If hands and feet are needed, look at RTMPose's whole-body models (check their license and weights first).
- **[TRELLIS.2](https://github.com/microsoft/TRELLIS.2)** makes textured models and is MIT itself, but it needs 24 GB, is tested on Linux only, and depends on parts with other terms: [nvdiffrast](https://github.com/NVlabs/nvdiffrast/blob/main/LICENSE.txt) is noncommercial, [RMBG-2.0](https://huggingface.co/briaai/RMBG-2.0) is CC BY-NC 4.0, and [DINOv3](https://huggingface.co/facebook/dinov3-vitl16-pretrain-lvd1689m) has Meta's own license and is gated.
- **[Hunyuan3D 2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE)** excludes the European Union, the United Kingdom and South Korea, including the use of its outputs there, and needs a separate license above 1 million monthly users. It needs about 29 GB for shape and texture together.

Hosted services that generate and rig models also exist. They avoid the hardware problem, but cost money per model, send the project's pictures to another company, and have their own terms on outputs. None was compared here.

### Training data

A permissive license on a model does not settle where its training data came from. Rigging datasets draw on Objaverse, whose models have many different licenses, on VRoid and Mixamo characters, and in SkinTokens' case on ModelsResource, a site of models taken from published games. Someone who can judge legal risk should decide which of these is acceptable, before the engine recommends a model to users.

## Local or remote

**Run the models as a separate process**, on the same machine or on a server, behind one small interface: send a picture or a mesh, get a `.glb` back. The models are Python and CUDA projects with many dependencies. Do not link them into the editor, and do not assume they can be converted to ONNX. An 8 GB NVIDIA card is the floor for TripoSG and UniRig one after the other. Users on AMD, Intel or Apple hardware would need the remote form.

## From pose estimation to a skeleton

Pose estimation finds body points in a **picture**. It does not make a skeleton with skin weights. The rigging model does that from the **mesh**. Pose estimation is useful for the step in between, naming:

1. Render the rigged mesh from several known viewpoints.
2. Run the motion capture plugin's estimator on each render, and triangulate the points.
3. Give the generated bone nearest each point a standard name (left shoulder, left elbow and so on), and follow the parent links for the spine and the rest.

With standard names, matching by name and one shared `.ikrig` work for every generated humanoid, so the project's existing walk and run clips can be retargeted to it. This is an idea to test, not a known result: MoveNet was trained on photographs and may fail on renders of stylized or untextured characters. A rule based on the shape of the bone tree is the fallback. Creatures have no such standard and need a person to make the IK rig.

## Risks and open points

- **Textures.** TripoSG gives shape. A texturing step with terms that suit the engine was not found in this study.
- **Topology.** Generated meshes usually have many unevenly placed triangles, which bend badly at joints and need reduction and UVs.
- **Rig quality.** The projects publish their own measurements. Nothing was measured here. Fingers and faces are the likely failures.
- **Units and axes.** Generated files have no real-world size. The cleanup step has to scale the character to its height.
- **Fixing mistakes.** The editors show skin weights, but no tool for painting them was found, so a bad rig means fixing it in another program or generating again.

## Suggested next steps

1. On one machine with an NVIDIA card, run UniRig on five characters (two humanoids, one stylized, one animal, one object), import each `.glb`, and play a retargeted walk. This tests the riskiest part first and needs no engine code.
2. Write down how many minutes of hand fixing each needed.
3. If that is acceptable, build the bone naming step and an import action that calls the external process.
4. Add mesh generation after rigging works on hand-made meshes.

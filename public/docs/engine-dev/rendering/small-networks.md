---
title: "Small networks in shaders"
description: "How a few hundred fitted numbers stand in for a function that is too slow to compute in a frame, and how a plugin adds one."
order: 54
---

Some functions are too slow to compute in a frame. An example is the light that turns hundreds of times inside a cloud. A **small network** can stand in for such a function: a few hundred numbers fitted to its true values. This page explains when a network is the right tool, who owns its parts and how a plugin adds one.

## How it works

A path tracer or another slow method computes the true values once, on a developer's computer. **Training** then adjusts the numbers of the network until its answers are close to those values. The result is an ordinary shader function with the numbers written inside it. It needs no texture, buffer or binding, and every graphics card that runs Pulsar can run it.

Helio's crate `helio-network-fit` does the training, scores the result and writes the shader function. It knows nothing about clouds, smoke or any other kind of object, and nothing in a frame depends on it. The plugin that needs the network owns everything specific to it: the code that computes the inputs, the program that makes the true values, and the generated file.

These networks exist:

| Network | Plugin | Numbers | What it gives |
|---|---|---|---|
| `cloud_sun_network` | Sky | 244 | Light of a sun that turned more than once in a cloud, for four kinds of droplet |
| `cloud_sky_network` | Sky | 124 | Light of the sky that reaches the eye from inside a cloud, for the same droplets |
| `cloud_ground_network` | Sky | 124 | The same for the light of the ground |
| `neural_fluids_scattering` | Neural Fluids | 514 | Light that turned more than once in smoke |

The smoke's network was trained before the shared crate existed, by a separate program. Its numbers were moved into the shared form unchanged.

## When to use one

A network suits a smooth function of about four to sixteen numbers. For fewer inputs, a texture is faster and exact at its texels. Where a formula or a few more samples give the answer, use those, because they need no training and cannot go out of date.

A network can only be as good as what it is told. The networks of the clouds improved most when they were told how much light reaches the cloud around a point, not when they were given more numbers.

## Add a network to a plugin

The frame and the training must compute the inputs in the same way, or the network answers a different question from the one it learned. For this reason the first step puts that code in one shared place.

1. Put the code that computes the inputs in a WGSL snippet, and use the snippet both in the pass and in the training.
2. Write a generator, for example an ignored test, that computes the true values. Give each example the scene it comes from.
3. Hold some whole scenes back from the training. Trust the error on those scenes, because the network has never seen them.
4. Save the generated function as a `.wgsl` file, declare it with `wgsl_snippet!` and call it from the pass.
5. Add a test that compares the network with the true values, so that a later change to the inputs cannot go unnoticed.

Helio's `docs/custom-render-pass.md` names the functions for each step under "A small network in a shader". The test `cloud_light_gpu.rs` in the sky plugin is a complete example.

## Known limits

- A network is only valid for the inputs and the shader code it was trained with. After a change to either, it must be trained again.
- The networks run as plain matrix arithmetic. They do not use the matrix hardware of recent graphics cards.
- A subsystem outside rendering should not depend on Helio to train a network. None does.

## Related pages

- [Sky texture layer](/docs/engine-dev/rendering/sky)
- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)

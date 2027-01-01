---
title: "What a frame costs as a scene grows"
description: "How the frame time changes with the number of drawable objects, lights, plain entities and triangles, each varied on its own, and how to measure it."
order: 30
icon: "Activity"
lastUpdated: "2027-01-01"
---

A scene grows in several directions at once, so one slow frame does not say which of them is to blame. The `move_benchmark` program of the meshes plugin varies four of them one at a time. They are the drawable objects, the lights, the entities that draw nothing and the triangles for each object.

## How to measure

Build the program from the root of Pulsar-Native, then run it. `--sizes`, `--lights` and `--entities` each take a list, and `--segments` sets how many triangles each object has. Give several values to the count you want to study and one value to each of the others.

```sh
cargo build --release -p meshes-examples -p scenedb_impl -p profiling_impl -p pulsar_workspace_hack \
    --features "scenedb_impl/gpu,scenedb_impl/telemetry" --lib --bin move_benchmark
target/release/move_benchmark --sizes 1000,4000,16000,64000 --lights 64 --entities 0 --out bench_out
```

The program needs no window. Start it with the Rust library folder and `target/release` on the library search path (`PATH` on Windows, `LD_LIBRARY_PATH` on Linux). It prints a table of median times and writes every frame to a file in the `--out` folder.

Each run times three workloads. In **idle** nothing changes. In **move one** one object moves. In **editor resync** one object moves and every object is written to the world again, as the editor does on each frame of a drag.

## One set of results

These times are from 1 January 2027, on a GeForce RTX 4090 with Vulkan, at 320 by 180 pixels. Each is the median of 40 frames of the whole frame, in milliseconds. The small picture keeps the graphics card's share low, so that the work of the processor shows.

Drawable objects, with 64 lights and no plain entities:

| Objects | Idle | Move one | Editor resync |
|---:|---:|---:|---:|
| 1,000 | 1.51 | 1.88 | 1.82 |
| 4,000 | 1.33 | 1.77 | 2.14 |
| 16,000 | 1.90 | 2.44 | 3.63 |
| 64,000 | 3.70 | 4.23 | 10.05 |

Lights, with 4,000 objects:

| Lights | Idle | Move one | Editor resync |
|---:|---:|---:|---:|
| 16 | 1.15 | 1.54 | 1.85 |
| 64 | 1.06 | 1.35 | 1.77 |
| 256 | 1.15 | 1.38 | 1.85 |
| 1,024 | 1.67 | 2.07 | 2.31 |

Plain entities, with 4,000 objects and 64 lights:

| Entities | Idle | Move one | Editor resync |
|---:|---:|---:|---:|
| 0 | 1.11 | 1.40 | 1.76 |
| 10,000 | 1.11 | 1.44 | 1.87 |
| 100,000 | 1.22 | 1.52 | 1.88 |

Triangles, with 4,000 objects and 64 lights:

| Triangles in the scene | Idle | Move one | Editor resync |
|---:|---:|---:|---:|
| 2.3 million | 1.33 | 1.77 | 2.14 |
| 36.9 million | 3.45 | 3.75 | 3.92 |

## What they show

- Moving one object costs about the same at every size. The time that does grow from 1,000 to 64,000 objects is mostly the graphics card drawing more.
- The editor resync is the exception. Its processor work rises from 0.09 ms at 1,000 objects to 5.44 ms at 64,000, because it writes every object again.
- A hundred thousand entities that draw nothing add about 0.1 ms.
- Going from 16 to 256 lights changes little here. At 1,024 lights a frame takes about 0.5 ms longer than at 64.
- More triangles cost time on the graphics card, not on the processor.

Runs differ by a few tenths of a millisecond (compare the two results for 4,000 objects), so do not read meaning into smaller differences.

---
title: "Nebula, the build system"
description: "How Pulsar runs builds as jobs in CPU and GPU lanes, follows what they do and records it."
---

Nebula is Pulsar's build system. A build is a set of jobs, and a job that needs another one waits for it. Each job runs in a lane: a CPU lane is one compile slot of a processor, and a GPU lane is one graphics card. A lane runs one job at a time.

At present Nebula runs builds on your own machine, and the only builds that go through it are lighting bakes. A cluster of several machines with redundant coordinators is planned but not built.

## Where the code is

| Place | What it holds |
|---|---|
| [`Far-Beyond-Pulsar/Nebula`](https://github.com/Far-Beyond-Pulsar/Nebula), in `crates/external/nebula` | `nebula-proto`, which defines jobs, graphs, lanes and events, and the bakers |
| `crates/core/pulsar_nebula` | The executor, the recorder and the re-exports that the rest of the engine uses |

Engine code and plugins depend on `pulsar_nebula` and never on a Nebula crate directly. `pulsar_nebula` knows no kind of object. Whoever owns a kind of work names it and supplies the function that does it.

## Running a build

Create a `Build` with a `BuildId`, add each job with a `JobSpec` and a closure, and call `run` on an executor. `pulsar_nebula::local()` is the executor that the whole process shares, and you should use it so that two builds do not use the graphics card at the same moment. `run` returns when every job has ended. It blocks the calling thread, so do not call it on the thread that draws the editor.

Among the jobs that are ready, the executor starts the one with the longest chain of work waiting behind it. It judges that from `JobSpec::expected_ms`. A job that fails skips the jobs that need it, and the other jobs still run. If you run a `BuildId` a second time, the work does not run again and you receive the first report.

## Following a build

Every change is an `Event` with a sequence number that starts at 1 for each build. `Local::events` returns the events after a number you give, so a reader that stopped can carry on. An `Observer` receives each event as it happens. It is called while the executor holds its lock, so it must return quickly and must not call the executor.

## Recordings

With the `record` feature, `pulsar_nebula::record::Recorder` is an observer that writes a `.pprec` recording, the format that the [profiler](/docs/engine-dev/editor/profiler) uses. Each machine is a process, each lane is a thread, each job is a span, and the steps of a job are spans inside it. Log lines are on a thread of their own. A job is written when it ends, and `Recorder::running` lists the jobs that have not ended. The module documentation of `record` gives the exact layout.

Nothing in the editor records builds yet.

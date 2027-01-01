---
title: "Nebula, the build system"
description: "How Pulsar runs builds as jobs in CPU and GPU lanes, records what they do and shows it in the Nebula window."
---

Nebula is Pulsar's build system. A build is a set of jobs, and a job that needs another one waits for it. Each job runs in a lane: a CPU lane is one compile slot of a processor, and a GPU lane is one graphics card. A lane runs one job at a time.

At present Nebula runs builds on your own machine, and the only builds that go through it are lighting bakes. A cluster of several machines with redundant coordinators is planned but not built.

## Where the code is

| Place | What it holds |
|---|---|
| [`Far-Beyond-Pulsar/Nebula`](https://github.com/Far-Beyond-Pulsar/Nebula), in `crates/external/nebula` | `nebula-proto`, which defines jobs, graphs, lanes and events, and the bakers |
| `crates/core/pulsar_nebula` | The executor, the recorder and the re-exports that the rest of the engine uses |
| `crates/editor/ui_nebula` | The Nebula window of the editor |

Engine code and plugins depend on `pulsar_nebula` and never on a Nebula crate directly. `pulsar_nebula` knows no kind of object. Whoever owns a kind of work names it and supplies the function that does it.

## Running a build

Create a `Build` with a `BuildId`, add each job with a `JobSpec` and a closure, and call `run` on an executor. `pulsar_nebula::local()` is the executor that the whole process shares, and you should use it so that two builds do not use the graphics card at the same moment. `run` returns when every job has ended. It blocks the calling thread, so do not call it on the thread that draws the editor.

Among the jobs that are ready, the executor starts the one with the longest chain of work waiting behind it. It judges that from `JobSpec::expected_ms`. A job that fails skips the jobs that need it, and the other jobs still run. If you run a `BuildId` a second time, the work does not run again and you receive the first report.

## Builders

A builder is a kind of work that a plugin registers, and it turns input bytes into output bytes. Because a builder reads only its input and what its host lends it, such as a graphics device, the same job can run on any machine that has the same builder. Register one from your plugin's root crate:

```rust
pulsar_nebula::inventory::submit! {
    pulsar_nebula::Builder {
        origin: pulsar_plugins::origin!(),
        id: "plant.clade",
        version: 1,
        lane: LaneKind::Cpu,
        build: build_clade,
    }
}
```

Raise `version` whenever the same input may give a different output. Add a job with `Build::builder_job`, and pass a `ResultStore` if the output should be kept. Outputs are stored under a hash of the builder, its version and the input, so a job whose output is already there ends as cached without running. Give the store a size limit.

`pulsar_nebula::installed()` lists the builders of this machine as a `PluginSet`, and `Build::check` reports what a set cannot run: a builder that is missing or has a different version. A cluster's leaders will publish their set in this form.

The lights plugin registers `bake.lightmap` and `bake.probes`, and the meshes plugin registers `bake.visibility` (see [baked lighting](/docs/engine-dev/rendering/baked-lighting)). A `NamedOutput` is a `ResultStore` that keeps one output under one name of a `ByteStore`, so that the store stays small when inputs change.

## Following a build

Every change is an `Event` with a sequence number that starts at 1 for each build. `Local::events` returns the events after a number you give, so a reader that stopped can carry on. An `Observer` receives each event as it happens. It is called while the executor holds its lock, so it must return quickly and must not call the executor.

## Recordings

With the `record` feature, `pulsar_nebula::record::Recorder` is an observer that writes a `.pprec` recording, the format that the [profiler](/docs/engine-dev/editor/profiler) uses. Each machine is a process, each lane is a thread, each job is a span, and the steps of a job are spans inside it. Log lines, builds and skipped jobs are each on a thread of their own. A job is written when it ends, and `Recorder::running` lists the jobs that have not ended. The module documentation of `record` gives the exact layout.

A recorder can make its file at the first build and start a new one when a file grows large. It flushes the file at the end of each build. `Recording::refresh` in `profiling_store` returns what was written since a recording was opened, so a reader can follow a build that is still running.

## The Nebula window

The Nebula window shows what builds do and what they did. To open it, choose **Nebula** in the Tools menu or click its button in the status bar.

The editor records its own builds from startup. It makes no file until something builds. One editor session writes one recording, and a recording that passes 128 MiB continues in a new file. The recordings are in `.pulsar/nebula/` in your project, or in the temporary folder when no project is open. The folder has a size limit, which [disk usage](/docs/engine-dev/foundations/disk-usage) describes.

The window opens on the recording of the current session if it has built something. Otherwise it lists the saved sessions. Each session has these tabs:

| Tab | What it shows |
|---|---|
| **Overview** | Every build with its progress, the jobs that are running now and each machine that ran jobs |
| **Build lanes** | Each lane of each machine on a timeline, with how busy the lane is in the visible time |
| **Statistics** | The scheduling efficiency, how busy the CPU and GPU lanes were, the time for each kind of job and the slowest jobs |
| **Alerts** | Jobs that failed, and jobs that were skipped because a job they need failed |
| **Log** | The lines that jobs wrote |

The **scheduling efficiency** of a build is the shortest time the build could have taken, as a share of the time it took. The shortest time is the longest chain of jobs that need each other, or all the work shared between every lane, whichever is longer. Builds that run at the same time share the lanes, which lowers the number.

The window shows only what a recording holds. It does not show the processor, memory or disk use of a machine, because nothing measures them yet.

### Long recordings

A recording can hold more jobs than fit in memory as individual spans. The window draws the lanes in the same way as the [profiler](/docs/engine-dev/editor/profiler) does. It reads only the visible time, at the level of detail that the zoom needs, and it loads data on a background task. Jobs that are too short to see are drawn as one bar, and you can click it to zoom in.

The example `nebula_history` writes a recording with as many jobs as you ask for and times the queries that the window makes. The example `nebula_window` opens the window without the editor:

```text
cargo run --release -p ui_nebula --example nebula_history -- history.pprec 1000000
cargo run --release -p ui_nebula --example nebula_window -- history.pprec
```

On a Linux virtual machine with four cores, a history of one million jobs was a file of about 700 MB. It opened in about half a second, and reading its builds took about one second more.

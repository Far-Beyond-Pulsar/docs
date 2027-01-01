---
title: "Nebula, the build system"
description: "How Pulsar runs builds as jobs in CPU and GPU lanes, on this machine or on a cluster, records what they do and shows it in the Nebula window."
---

Nebula is Pulsar's build system. A build is a set of jobs, and a job that needs another one waits for it. Each job runs in a lane: a CPU lane is one compile slot of a processor, and a GPU lane is one graphics card. A lane runs one job at a time.

Lighting bakes, texture cooking, packing and the editor's `cargo` builds go through Nebula. They run on your own machine unless you configure a **cluster**. A cluster is a group of machines with coordinators that hand out jobs and agents that run them.

## Where the code is

| Place | What it holds |
|---|---|
| [`Far-Beyond-Pulsar/Nebula`](https://github.com/Far-Beyond-Pulsar/Nebula), in `crates/external/nebula` | `nebula-proto`, which defines jobs, graphs, lanes and events, and the bakers |
| `crates/core/pulsar_nebula` | The executor, the cluster client, the recorder and the re-exports that the rest of the engine uses |
| `crates/core/pulsar_cook_builders` | The engine's own builders, for textures and the final pack |
| `tools/pulsar_builder_host` | The program that a cluster agent starts to run builders |
| `crates/editor/ui_nebula` | The Nebula window of the editor |

Engine code and plugins depend on `pulsar_nebula` and never on a Nebula crate directly. `pulsar_nebula` knows no kind of object. Whoever owns a kind of work names it and supplies the function that does it.

## Running a build

Create a `Build` with a `BuildId`, add each job with a `JobSpec` and a closure, and call `pulsar_nebula::run`. It runs the build on the cluster when one is configured, and otherwise on `pulsar_nebula::local()`. The local executor is the one that the whole process shares, so that two builds do not use the graphics card at the same moment. A plugin library uses the executor of the program that loaded it. `run` returns when every job has ended. It blocks the calling thread, so do not call it on the thread that draws the editor.

Among the jobs that are ready, the executor starts the one with the longest chain of work waiting behind it. It judges that from `JobSpec::expected_ms`. A job that fails skips the jobs that need it, and the other jobs still run. If you run a `BuildId` a second time, the work does not run again and you receive the first report.

### Builds that grow

Some work finds its parts only as it goes, such as a cook that follows what each file names. For such work, call `Local::open`, which returns a `Live` build, and call `Live::run` for each part. Each part is a job with its own state, time and log, and it runs on the calling thread. The build ends when you drop the `Live`.

A job of a growing build may run a build of its own, as a cook handler does. On a machine with one lane of the job's kind, the job therefore takes no lane.

## The jobs of a package

When the engine cooks and packs a project, most parts of the work are jobs of one build. Each job's title is its kind, a colon and a name:

| Title | Job |
|---|---|
| `Scripts: <project>` | Compiling the project's scripts |
| `Class: <name>` | Cooking one class |
| `Level: <path>` | Cooking one level |
| `Asset: <id>` | Running the cook handler of one asset. An asset that did not change since the last cook has no job |
| `Pack: content` | Writing the pak set on your machine |

Textures are cooked in a build of their own, and so is the pack when it runs on a cluster. The `cargo` build and the platform's packaging are not jobs.

## Builders

A builder is a kind of work that a plugin registers, and it turns input bytes into output bytes. Because a builder reads only its input and what its host lends it, such as a graphics device, the same job can run on any machine that has the same builder. Register one from your plugin's root crate:

```rust
pub(crate) fn build(p: &mut pulsar_plugins::PluginBuilder) {
    p.add(pulsar_nebula::Builder {
        origin: p.origin(),
        id: "plant.clade",
        version: 1,
        lane: LaneKind::Cpu,
        build: build_clade,
    });
}
```

Add the builder through `p.add` and not through `inventory::submit!`. A plugin library has its own `inventory` lists, which the editor and a builder host do not see. A crate that is linked into a program, and belongs to no plugin, can use `inventory::submit!`.

Raise `version` whenever the same input may give a different output. Add a job with `Build::builder_job`, and pass a `ResultStore` if the output should be kept. Outputs are stored under a hash of the builder, its version and the input, so a job whose output is already there ends as cached without running. Give the store a size limit.

`pulsar_nebula::installed()` lists the builders of this machine as a `PluginSet`, and `Build::check` reports what a set cannot run: a builder that is missing or has a different version. A cluster publishes its set of builders too, and `pulsar_nebula::cluster::check_build` asks it whether it can run a list of them.

The following table lists the builders. A **cook handler** is the function of a file type that turns a project file into the files that a package holds.

| Builder | Registered by | What it makes |
|---|---|---|
| `cook.texture`, `pack.content` | The engine | Cooked textures and the final pack |
| The lightmap and probe bakes | Lights plugin | [Baked lighting](/docs/engine-dev/rendering/baked-lighting) |
| The visibility bake | Meshes plugin | Baked visibility |
| `mesh.virtual_geometry` | Meshes plugin | [Virtual geometry](/docs/engine-dev/geometry/virtual-geometry) of a mesh |
| `mesh.clade` | Meshes plugin | A plant's `.clade`, its report and the composed plant |
| `mesh.impostor` | Meshes plugin | An impostor atlas, on a graphics card |
| `audio.cook_sound_graph`, `audio.cook_music` | Audio plugin | The packaged sound graph or music file |
| `particles.cook` | Particles plugin | The packaged effect |
| `sprites.cook_tile_set` | Sprites plugin | The packaged tile set |
| `npcs.cook_behavior` | NPCs plugin | The packaged behaviour and its compiled task graphs |
| `ui.cook_widget` | UI editor plugin | The packaged widget |

A cook handler reads the project files on your machine, puts their bytes into the input of its job and waits for the output. It calls `pulsar_nebula::call`, or `pulsar_nebula::run_job` for a job that needs something of its host. A cook job keeps no result in a store, because the work is cheaper than a lookup would save.

An asset preparer may lend a builder something that only exists in its own process, such as the task to report progress to. The builder then does the same work without it on an agent. The impostor bake works this way. Its input holds the component, the bake options and every project file that the bake reads: the `.mesh`, the material documents and graph folders, their textures and the project settings. On your machine the builder reads the project in place. On an agent it writes the files into a temporary project of its own. Both stage the mesh with the same code, and both check that the loaded materials match the fingerprint that the input names.

A `NamedOutput` is a `ResultStore` that keeps one output under one name of a `ByteStore`, so that the store stays small when inputs change.

`pulsar_nebula::run_here` runs one job on the calling thread, after it waits for a free lane. Use it for work that cannot move to another thread or machine. A plugin library reaches the executor of its program this way too.

## Splitting a bake across graphics cards

One bake on one card leaves the other cards of a cluster idle. A bake is therefore cut into **pieces**, which are jobs that each do an independent part, and a **merge job** that puts their outputs together. `pulsar_nebula::baking::bake` runs such a bake. It cuts a bake only when the cluster has several cards, into at most two pieces for each card and 32 pieces in total. Without a cluster, each bake is one job.

| Bake | One piece | Cards |
|---|---|---|
| Lightmap | A band of rows of the atlas | One kind only |
| Reflection probes | A run of probe positions | Any |
| Visibility | A batch of cells | Any |

The merged result is the same, byte for byte, as the result of one job on the same card. The tests of the two bake crates compare the two. Different kinds of card can round differently. The parts of a probe set or a visible set do not meet in a way that shows that. The bands of a lightmap do, so they all run on one kind of card:

- The engine picks the card name that the most cards of the cluster have, and each band requires it (`Requirements::gpu`). The name of a card is the one that its agent gives in `--gpu`.
- Each band records the graphics adapter that baked it. The merge job fails if two bands differ.

A split bake that fails runs again as one job. The output is stored once, as for one job, and a stored output is not baked again. In a cluster of cells the engine is not told which cards there are, so a lightmap stays one job, and the other bakes are cut for eight cards.

## Running builds on a cluster

A cluster is useful when a machine is too slow or too busy for a build. The cluster software is Nebula's own: `nebula-coordinator`, `nebula-agent` and the `nebula` command. This section says how the engine uses a cluster that already runs.

### Connect the editor

The engine needs the addresses of the coordinators and the **submit key**, which allows a program to send builds. In the editor, open **Editor Settings > Build Cluster** and fill in **Coordinators** and **Submit Key**. The **Submit Key** field is masked. The editor keeps the key in the credential store of your operating system: Windows Credential Manager, the macOS Keychain or the Linux Secret Service. The other settings are saved in the editor's configuration folder. Pulsar never writes the key into a project.

An earlier build of the editor saved the key as plain text in `editor/nebula.toml`. The editor moves such a key to the credential store when it starts and removes it from the file. Without a credential store, for example on a Linux machine with no Secret Service, the save reports an error and the key lasts until the editor closes. Set `NEBULA_SUBMIT_KEY` instead on such a machine.

A program without those settings reads `NEBULA_COORDINATORS` (addresses separated by commas) and `NEBULA_SUBMIT_KEY`.

The editor is built with cluster support, which is the `nebula-cluster` feature of `pulsar_engine`. Until a cluster is configured it uses the network for nothing. `pulsar_package` takes the same support with its feature `cluster`.

A game never links that code.

### What runs where

The following table shows what goes to the cluster.

| Work | Where it runs |
|---|---|
| A builder job, such as a bake, a texture or virtual geometry | On an agent |
| A job that is a closure | On your machine, after the jobs that it needs |
| A builder job that needs a closure job | On your machine |
| The final pack, when you package with a cluster | On an agent, as one job |
| The compiles of `cargo` | On agents, through `nebula-rustc` |

The engine uploads the input of each builder job, follows the events of the build and downloads the outputs. The events go to the same observers as local ones, so the Nebula window and recordings show the machine that ran each job.

A builder reads only its input and the outputs of the jobs that it needs. A texture job therefore carries the image file, an impostor job carries the mesh, its materials and its textures, and the pack job carries every file of the game and the project's content key. Use a cluster only if you trust its machines with them.

### Compiles

For a compile, the editor and `pulsar_package` set `RUSTC_WRAPPER` to `nebula-rustc` on the `cargo` command. The engine looks for the program in `NEBULA_RUSTC`, then beside its own executable and then on `PATH`. A release has it beside the editor. A build of the engine from source does not make it, so run `cargo build --release -p nebula-rustc` in `crates/external/nebula` and set `NEBULA_RUSTC` to the program. It also passes the coordinators and the submit key in the environment of `cargo`, so build scripts of your dependencies can read the key. The engine leaves a `RUSTC_WRAPPER` that you set yourself.

A compile runs only on an agent with the operating system, processor and compiler version of your machine. A Windows editor therefore needs an agent on Windows, and with Linux agents alone its Rust code compiles on your machine. The **Alerts** tab of the cluster view says so. A cluster of cells does not, because the window is not told every agent.

### When the cluster cannot run a build

The build runs on your machine instead, and the log says why. That happens when no coordinator answers within 15 seconds, when the cluster does not have a builder or has another version of it, or when it refuses the submission.

### Offer your builders to the cluster

An agent runs builders through a **builder host**, a program that loads the plugin libraries the way the editor does. The host and the plugins must come from one build, so make them together:

```text
just nebula-plugins <folder> --release
```

The command writes the host and the libraries into `<folder>`. It writes one manifest for each plugin that has builders, and one for the engine's builders, into `<folder>/nebula`. Add each manifest with `nebula plugins add <manifest> --sign-key-file <file>`. Then start the agents with `--host <folder>/pulsar_builder_host`, and on Linux set `LD_LIBRARY_PATH` to `<folder>`. A GPU builder needs an agent with a `--gpu` lane. The editor, the coordinators and the agents must speak the same protocol version of Nebula, so update them together.

The **host version** in a manifest names the compiler, the builder ABI (the layout that a plugin and the host share) and the versions of the dependencies. A cluster does not give a plugin to a host of another version. Add the plugins again after you update the engine.

### A cluster in Docker on one machine

`tools/pulsar_builder_host/cluster` holds a cluster for one machine with Docker, such as Docker Desktop on Windows. It is a way to try the cluster path and to test it. It does not make builds faster, because every container shares the processors of the machine.

From the engine checkout, with its submodules, run one of these:

```text
powershell -ExecutionPolicy Bypass -File tools\pulsar_builder_host\cluster\up.ps1
tools/pulsar_builder_host/cluster/up.sh
```

The script builds one image that holds Nebula's programs, the builder host and every plugin. The first build is long and needs about 40 GB of disk. It then makes keys in `cluster.env` and `sign.env` beside itself, starts three coordinators and two agents, publishes the plugin set and prints the state of the cluster. Keep both files private. Run the script again after an engine update.

In **Editor Settings > Build Cluster**, set **Coordinators** to `127.0.0.1:7440,127.0.0.1:7441,127.0.0.1:7442` and **Submit Key** to the `NEBULA_SUBMIT_KEY` line of `cluster.env`. The ports are published on `127.0.0.1` only, so other machines cannot reach the cluster.

### Windows agents

The containers run Linux, so they cannot compile for Windows. After `up.ps1`, `windows.ps1` beside it runs four agents on the Windows machine itself, and passes their ports on to the containers:

```text
powershell -ExecutionPolicy Bypass -File tools\pulsar_builder_host\cluster\windows.ps1 start
powershell -ExecutionPolicy Bypass -File tools\pulsar_builder_host\cluster\windows.ps1 check
powershell -ExecutionPolicy Bypass -File tools\pulsar_builder_host\cluster\windows.ps1 build
powershell -ExecutionPolicy Bypass -File tools\pulsar_builder_host\cluster\windows.ps1 stop
```

`check` builds a few small libraries on the agents, which shows within minutes whether they work. `build` builds the editor from nothing on them, as a release build. The agents use the processors of the same machine, so that build is not faster than a local one.

Set these variables before you run the script to change its limits:

| Variable | Default | What it limits |
|---|---|---|
| `PULSAR_BUILD_JOBS` | 4 | Compiles at once while the image builds |
| `PULSAR_AGENT_MEMORY` | `4g` | Memory of each agent |
| `PULSAR_AGENT_CPUS` | 4 | Processors of each agent |
| `PULSAR_AGENT_LANES` | 4 | Jobs at once on the CPU agent |

Graphics jobs run on a software Vulkan device, because a Linux container gets no Vulkan graphics card from Docker Desktop. They are slow. The agents are Linux machines, so a Windows editor compiles its Rust code on your machine.

To stop the cluster, run `docker compose -f tools/pulsar_builder_host/cluster/compose.yaml down`. Add `--volumes` to remove its data too.

### Known limits

- The outputs of a cluster build are held in memory until the build ends.
- Each piece of a split bake uploads the whole scene.
- An agent cannot bake an impostor whose files are outside the project folder. The job fails and names the files.
- An agent bakes an impostor with the default device settings and no user settings, and it keeps no checkpoint. The tasks window shows no progress bar for it.
- A pack on a cluster writes the whole pak set. A pack on your machine keeps what did not change.
- Some cook handlers stay on your machine because they only copy bytes or list dependencies. These are the handlers of navigation meshes, NPC types, skeletal meshes, sprites, material graphs and mesh assets. A job would send the bytes to an agent and receive the same bytes.
- The render graph rewrite in `pulsar_package` is not a job.
- The jobs of a package build run on the machine that packages. Only the builds of their own that they start go to a cluster.
- A package cooks its assets one job at a time, so a cluster does not make many small cooks faster.
- The NPC behaviour builder compiles graphs with the Blueprint plugin, so its agent needs that plugin too.
- The texture and pack builders are tested on a cluster with a builder host. The Clade builder and the impostor builder were not run through a cluster agent. Their tests run the builder in this process or in a second process.
- The builder host is tried on Linux only. On Windows it does not yet keep the printed text of a plugin out of its replies.
- `just nebula-plugins` makes a manifest for the platform of the machine that runs it.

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
| **Build lanes** | Each lane of each machine on a timeline, with how busy the lane is in the visible time. Each bar says the unit that the job built. The timeline opens on the last 30 minutes of the recording, and **Fit** shows all of it. While the editor records the session and has a cluster, the tab shows [the lanes of this machine and the cluster](#the-build-lanes-of-a-cluster) instead |
| **Statistics** | The scheduling efficiency, how busy the CPU and GPU lanes were, the time for each kind of job and the slowest jobs |
| **Alerts** | Jobs that failed, and jobs that were skipped because a job they need failed |
| **Log** | The lines that jobs wrote |

The **scheduling efficiency** of a build is the shortest time the build could have taken, as a share of the time it took. The shortest time is the longest chain of jobs that need each other, or all the work shared between every lane, whichever is longer. Builds that run at the same time share the lanes, which lowers the number.

A recording view shows only what the recording holds. It does not show the processor, memory or disk use of a machine, because nothing records them.

### Watch a cluster

The window can also show a running cluster, so you can see why a build waits or fails on another machine. The view needs an editor built with the `cluster` feature and a [configured cluster](#connect-the-editor). The start screen then has a **Connect to Cluster** button.

With the feature but no configured cluster, the start screen says what to enter. Its **Open Settings** button opens **Editor Settings > Build Cluster**. An editor built without the feature shows a warning there only when a cluster is configured.

The window asks the cluster for news in the background, so a slow coordinator does not block the editor. The cluster view has these tabs:

| Tab | What it shows |
|---|---|
| **Overview** | The coordinators and which one leads, the builds, and each agent with its lanes, memory and graphics cards. With cells, the agents are grouped by cell |
| **Build lanes** | [The lanes of this machine and of every agent](#the-build-lanes-of-a-cluster), with the jobs of the last 30 minutes |
| **Statistics** | Counts of agents, lanes, jobs and builds, and the lanes and memory in use for each platform |
| **Plugins** | The cluster's plugin set, how many agents have each plugin, why an agent refused one, whether signatures are required and the build check |
| **Alerts** | Coordinators, cells and agents that are gone, lost quorum, agents that cannot take the plugin set, refused plugins, plugins still being fetched and failed builds |
| **Log** | The output of the build that you click in **Overview** |

An agent that cannot fetch a plugin tries again, and jobs that need the plugin wait for it. The window says that the agent is still fetching the plugin. It says that a plugin is refused only when the agent will not try again.

The **build check** asks the cluster whether it can run the builders of this editor. The answer says that the builders run, run slowly or do not run, and names what is missing.

The cluster view has these limits:

- The cluster keeps the last 20,000 jobs that ran on its lanes, for every window to read. It does not say when a job had fetched its inputs.
- A job that the cache answered runs in no lane, so it has no bar.
- Only the lanes have a history. The other tabs show the present state.
- A cell can borrow jobs from another cell. The window is not told which lane runs a borrowed job until the job ends.
- A coordinator stops listing an agent that it loses. The window reports the agent as lost only if it saw the agent while it was open.

### The build lanes of a cluster

The lanes show this machine first and then the agents, each in a panel with one line for each lane. The time runs from left to right and ends now. The buttons above choose how far back the left edge is, from 30 seconds to 30 minutes.

- **Each bar is a job**, and it says the unit that the job builds, such as a crate. Pointing at a bar shows its full title, its build, its lane, how long it took and, if it was not given to the cluster, why.
- **Short jobs that follow one another share a paler bar.** It says the names of the longest ones and how many more there are, and a line along its foot shows each job. To zoom in until they have bars of their own, click it.
- **The colour of a bar is its build and the kind of work.** The legend names every build and gives its compiling, build scripts, macros, linking, cooking and packing a colour each, as far as it has them. To point a build out, click it in the legend, or choose it in the menu of the session. The line below the legend then says how many of its jobs have ended, how many ran on each machine and what kept jobs on this machine. Red is a job that failed, grey is the time a job spent fetching its inputs, and an outline is a job that still runs.
- **The number of a lane is coloured by the load of the core with that number**, from blue for idle to red for full. Jobs are not tied to cores, so it is the load of the machine's core and not that of the job beside it. A number without a colour has no core, because the machine has more lanes than cores. The number of a GPU lane has the load of its graphics card, when the machine tells it.

Agents that were started together on one computer, such as `windows-1` to `windows-4`, are one panel, with their lanes numbered straight through. The window takes agents for one computer when their names differ only in the number at the end and their platform, memory, disk and number of cores are the same. Two equal computers with such names therefore share a panel too. Give them different names to keep them apart.

A compile that Cargo asked for reaches the cluster as a build of its own, so the cluster alone cannot say which build it is part of. Those that this editor asked for are shown as part of its build. The others are together under **Rust compiles**.

The line at the bottom says how many agents are online, how many lanes are building and how many jobs wait for a lane. Once this editor has built something, it also says how many of its jobs the cache answered. The title shows the number of errors, which are listed under **Alerts**.

The window asks for jobs only for the cells with an open machine. It opens the first 16 agents by itself, and you can close any of them.

### Long recordings

A recording can hold more jobs than fit in memory as individual spans. The window draws the lanes in the same way as the [profiler](/docs/engine-dev/editor/profiler) does. It reads only the visible time, at the level of detail that the zoom needs, and it loads data on a background task. Jobs that are too short to see are drawn as one bar, and you can click it to zoom in.

The example `nebula_history` writes a recording with as many jobs as you ask for and times the queries that the window makes. The example `nebula_window` opens the window without the editor:

```text
cargo run --release -p ui_nebula --example nebula_history -- history.pprec 1000000
cargo run --release -p ui_nebula --example nebula_window -- history.pprec
```

To open the cluster view without the editor, build the example with the `cluster` feature. Set `NEBULA_COORDINATORS` and `NEBULA_SUBMIT_KEY` in the environment first:

```text
cargo run -p ui_nebula --features cluster --example nebula_window -- --cluster
```

On a Linux virtual machine with four cores, a history of one million jobs was a file of about 700 MB. It opened in about half a second, and reading its builds took about one second more.

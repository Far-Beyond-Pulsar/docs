---
title: "Editor tasks"
description: "This page explains how the editor runs background work as tasks, threads and services, and what to use before you spawn anything yourself."
order: 7
lastUpdated: "2027-01-01"
---

An editor constantly does work that takes longer than a single moment: loading levels, building projects, importing assets, watching files. When one of these goes wrong, someone needs to be able to find out what happened. Pulsar therefore runs everything that is more than one callback of GPUI (the user interface framework) as a **task** in the `editor_task_queue` crate. A task can be listed, logged, audited, cancelled and diagnosed when it stalls.

![The Editor Tasks window listing tasks with their state, and tabs for threads, services and renderers](/docs/assets/editor-tasks/01-tasks-window.webp)

*The **Editor Tasks** window: every task with its state, and tabs for threads, services and renderers.*

This is also how you find out why a tab did not load or why a viewport stayed blank. Open the Tasks window from the status bar, find the task, and read its log.

The task system is for editor work only. Game and runtime work never goes here, because `pulsar_game` has its own scheduling.

## A thread that nobody can see

Suppose you generate preview pictures and start a thread for it with `std::thread::spawn`. It works. Two months later a user writes "the editor uses one core at 100% and I do not know why". You cannot answer. The thread has no name, no log and no button to stop it, and if it crashed, nobody noticed.

The same work as a task:

```rust
global().submit(TaskDescription::new("Preview of oak.mesh", category, Short), |ctx| {
    ctx.info("Drawing 128 by 128 pixels");
    // the same work
});
```

Now the user opens the Tasks window and sees "Preview of oak.mesh, running for 40 minutes". They can read what it logged and cancel it. If it panics, it is in the list as failed, with the message. If it stops making progress, the engine notices by itself and says so.

This is why the rules below leave so little freedom. The list is useful only if everything is on it.

## The rules

1. **Do not spawn editor work by hand.** Do not use `std::thread::spawn`, `cx.spawn`, `smol::spawn` or `tokio::spawn` for work whose progress or failure someone may need to understand. Use one of the four entry points described below.
2. **Log with `tracing`, inside the task.** Do not invent your own log destination. Anything emitted while the task's future is being polled lands in that task's log.
3. **Name your phases.** Call `ctx.set_phase("Reading level file")`, or the equivalent, before each stage. A stall report says which phase the task stopped in, and without phases it can only say "none set".
4. **Wait with `.await`, never by blocking inside async code.** A task that holds its worker thread inside one poll is reported as blocked.
5. **Framework paths are enforced.** Building an editor tab and Helio's first-frame initialisation always run as tasks. Plugins cannot opt in or out of this, and you should not add a second way to build an editor or a renderer.
6. **The UI thread never blocks.** Its job is to build and update views. Disk access, the file index, running a process, the network, a lock held by another thread and heavy parsing each run in a task, which sends its result back with `cx.in_task(desc, work, apply)` (`ui_common::in_task::InTask`). This rule is checked automatically, as described under [The UI thread never blocks](#the-ui-thread-never-blocks).

At most 4096 submitted tasks wait for a worker at once. A task submitted past that is recorded as failed and never runs, and whoever awaits its result is told. Saves go through `editor_task_queue::writes`, which has no such limit, so a save is never refused.

## Entry points

There are five ways to start a task. A *future* here is Rust's representation of asynchronous work, and an *executor* is the machinery that drives it.

| Call | Use it for | Where it runs |
|---|---|---|
| `global().submit_async(desc, \|ctx\| async move { .. })` | Input/output and waiting. This is the default. | A pool worker, as a future (which need not be `Send`) |
| `global().submit(desc, \|ctx\| { .. })` | Blocking work such as builds, imports and thumbnails | A pool worker, which it blocks by design |
| `global().submit_in_series(series, desc, \|ctx\| { .. })` | Many blocking jobs of one kind, such as a bulk import. The tasks of one series run one at a time, and a waiting one holds no worker | A pool worker |
| `editor_task_queue::tracked(desc, future)` | A future that an executor already owns, for example inside `cx.spawn` | That executor |
| `editor_task_queue::scope(desc, \|ctx\| { .. })` | Work that must stay on the calling thread, such as building a GPUI entity or first-frame GPU setup | Inline |

`scope` and `tracked` return whatever the work returns. If that is a `Result`, an `Err` marks the task as failed, and a panic is recorded with its message and then continues to unwind. For pooled work, describe the task with `TaskDescription::new(title, category, Short | Long)`. For `scope`, use `TaskDescription::foreground(title, category)`.

Short work shares an on-demand pool of workers, while long work uses a dedicated pool, so that a build cannot starve a short interaction. Starring a queued task raises its priority.

## Tasks that start tasks

A task submitted from another task is independent of it. Submit it with `TaskQueue::submit_child` instead, and cancelling the parent cancels it too, and its own children with it. This holds also when the parent has already finished. A child submitted by a cancelled task never runs.

## How logs belong to tasks

Each task owns a log buffer limited to 5,000 lines. Lines reach it in two ways.

The first is through **tracing spans**. A span is a named context that the `tracing` library attaches to log events. Every task runs inside a root span called `editor_task`, which carries `task_id`, `title` and `category`. The task's future is wrapped in a type called `Tracked`, which enters the span for the duration of **each poll** and leaves it when the poll returns. A logging layer named `TaskLogLayer`, installed in `engine/src/logging.rs`, sends every event emitted inside the span to that task's buffer. As a result, two tasks that take turns on one thread cannot mix their lines: a line goes to whichever task was being polled. The same lines also reach `engine.log` and Mission Control, prefixed with the span (`editor_task{task_id=7 ..}`).

The second way is through **lifecycle lines**. The queue writes lines such as queued, started, phase, stalled and finished directly into the buffer, so they exist even when no log subscriber is installed. These direct lines carry a `task_direct` field so that the logging layer does not add them a second time.

### Work started from a task

Work that you start from inside a task does not inherit its span, because `tokio::spawn`, `std::thread::spawn` and executors detach from it. Either attach the parent's span to the child, with `future.instrument(ctx.span())` or `ctx.span().in_scope(..)`, or give the child a task of its own. A line logged from a thread with no span goes only to the engine log, never to a task.

The task span is deliberately created at the ERROR level, so that a restrictive `RUST_LOG` setting still keeps lines attributed to tasks. The events inside the span still obey `RUST_LOG`, so set `RUST_LOG=debug` to see `debug!` lines in a task's log.

## Auditing stalls

A call to `global().snapshots()` returns the live state of each task. A snapshot carries the task's `activity` (`Polling`, `Pending` or `Finished`), how long it has been in that activity, the number of polls, the idle time since its last log line, progress update or phase change, its `worker`, its `origin` (the file and line of the code that created it) and `stall: Option<Stall>`.

A watchdog thread checks every second. When a stall begins, it writes a `stalled:` warning into the task's log, and when the stall clears it writes `no longer stalled`. The default thresholds (`StallThresholds`) are these:

| Stall kind | What it means | Reported after |
|---|---|---|
| `QueueWait` | The task is queued and every worker in its pool is busy. | 10 s |
| `NeverPolled` | A `tracked` future was never polled, because it was built but not awaited or spawned. | 5 s |
| `BlockedPoll` | An async task is stuck inside one poll, which means synchronous work in async code. | 2 s |
| `BlockedThread` | A `scope` task is holding its (UI or render) thread. | 1 s |
| `Pending` | An async task is waiting, with no log, progress or phase change. | 15 s |
| `NoProgress` | A blocking task shows no log, progress or phase change. | 30 s |

A future that is dropped before it finishes ends in the `Cancelled` state with the message "dropped before it completed". This is what a `cx.spawn` cancelled by being dropped looks like.

## Why a task started late

`editor_task_queue::timeline` lays the recorded tasks out in the order they were submitted. For each it gives the task that submitted it, how long it waited to start, how long it ran and which tasks ran while it waited. The MCP tool `tasks_timeline` returns the same, and can list only the tasks that waited longer than a time. It covers the tasks still on record. It does not know what a running task is awaiting.

### Queue waits in a profile

A profiler recording shows how long jobs waited for a worker, in the editor and in a game. As a worker takes a job, these counter lanes get a value:

- `task queue: waiting` is the number of jobs still waiting.
- `task queue wait: <category>` is how long that job waited, in milliseconds.
- `task queue bottleneck: <category>` gets the same value when the wait was 100 ms or more, so that long waits stand out by themselves.

The category is the one in the job's `TaskDescription`. Nothing is recorded while no profiler records. The values come from `engine_backend::services::task_counters`, which a host sets up once.

## The UI thread never blocks

If the UI thread blocks, the whole editor freezes, so three separate checks watch for it. All three report a **failed** task in the category `ui`, which puts them in the Tasks window's Failed tab together with the place to fix.

### Blocking calls

The function `editor_task_queue::blocking_call(what)` is called first by every function in `engine_fs::virtual_fs` and every method of `ProjectFileIndex`; all of them are marked `#[track_caller]`. When one of them runs on the UI thread, a report such as `Blocking call on the UI thread: virtual_fs::read_file` is produced, with the caller's file and line, how often it happens, and what the UI thread was running. Each call site is reported at most once a minute, and `blocking_snapshots()` lists every site, busiest first.

### Slow UI work

The UI framework (wgpui) brackets each piece of work it runs on the UI thread in a timing measurement called `ui_work`. This covers each window-system event, each foreground future (identified by the file and line where it was spawned), each view `render` (by view type), each action, and each click, mouse, key or scroll listener (by the listener's type, which identifies the function that wrote the closure). The engine installs a budget of 50 ms. A report looks like `Slow UI work (120ms): Main: WindowEvent::MouseInput > click listener ui_file_manager::...::{{closure}}`. Only the innermost slow piece is reported; its parent is reported only for time that the parent's reported children do not explain.

### An unresponsive UI thread

Stall detection covers work that is already a task. Work on the UI thread that is not a task, such as a synchronous directory walk in an event handler or a lock that the UI waits on, is caught by a heartbeat called the UI beat. `engine/src/main.rs` runs a timer on the UI thread's own executor that calls `ui_beat()` every `UI_BEAT_EVERY` (100 ms), so it can only fire when the thread is free. A watcher thread (`ui_watch`) checks the beat. When the beat stops for longer than `UI_UNRESPONSIVE_AFTER` (500 ms), the watcher samples what the UI thread is running (the task being polled on it and its phase, or "untracked work") until the beats resume. It then records a failed task such as `UI thread unresponsive for 3.2s`, whose log lists what it saw by share of samples. Anything shown as "untracked work" is work that should be moved into a task. If the watcher's own sampling has a gap (a debugger paused the program or the machine slept), the episode is discarded.

One real problem was fixed this way. A cargo build writes tens of thousands of files under the project's `target/` folder. The file-index watcher reindexed each one, and the file manager rebuilt its folder tree on the UI thread for every event, waiting on the index's lock, until the editor showed as "Not responding". The watcher now drops anything under `engine_fs::UNINDEXED_DIRS` (`file_index::is_unindexed_path`), combines bursts of events and runs as a service task, and the file manager rebuilds the tree with `refresh_folder_tree`, a pooled task that rebuilds once per burst.

### Costs, strictness and gaps

Away from the UI thread, `blocking_call` costs one thread-local read. Before `ui_work::install` has run, the framework's brackets cost one atomic load.

Setting `PULSAR_STRICT_UI_THREAD=1` makes a blocking call on the UI thread panic at the call, which is useful in tests and debugging. By default the call is only reported, while existing call sites are being migrated. For a call that truly must block, such as a modal native dialog, `allow_blocking(reason, || ..)` provides a scoped and named exception. Keep its use rare.

The fix for any of these reports is the same: move the work into `cx.in_task`. A view that needs "latest request wins" behaviour, where a refresh is requested while one is already running, keeps the task and a stale flag, as `refresh_folder_tree` in `ui_file_manager` does.

### A task that does not finish

A task can end without a result. It can panic, and the user can cancel it while it is still queued, which drops the work without running it. `cx.in_task` calls `apply` only when there is a result. If the view raises a flag or shows a spinner before it starts the task, use `cx.try_in_task` instead. It calls `apply` with an error in both cases, so the view can lower the flag and say what happened.

Work that is submitted to the queue directly holds an `editor_task_queue::OnDrop` for each flag it raised. Move the guard into the closure. Its release runs when the work returns, when it panics and when the task is dropped unrun.

### Writes, copies and documents

A write that leaves the UI thread still has to happen in order, so it does not go to the task pool. `editor_task_queue::writes` has two threads for it. `write` and `write_to` put a save on the first, `copy` puts long work, such as copying a folder, on the second, so that a save does not wait behind a copy. Order is kept where it matters: a copy starts after every save asked for before it, and `write_to` names the paths it writes, so that a save of a file that is being copied runs after that copy. `wait` blocks until both threads are done. Quitting uses `wait_timeout`, which gives up after two minutes and logs it, so that a write that never ends cannot keep the editor from closing. `wait_for(path)` blocks until what a reader of that path must see is written.

An editor that holds a file uses `ui_common::document_io`. `read` and `read_in` read off the UI thread, and the editor shows a loading view until the result is there, so nothing can be typed that the read would replace, and nothing half read can be saved. Dropping the returned task, as replacing it with a newer one does, discards the older result. `write` and `write_in` hand the outcome back to the editor, which marks the document saved only if the file holds what the document holds now.

Two things are not covered yet. Observer and subscription callbacks are timed together as one "effects" piece rather than individually. Copies of GPUI inside dynamic plugin libraries have their own static variables, so their work is not measured.

## Locks and blocking on critical threads

A **critical thread** is one whose delay a person sees: the user interface (UI) thread, the threads that draw, the game thread of Play in Editor and the network thread of a game. This section records an audit of the locks and blocking calls on those threads. The audit read the code of `crates/core`, `crates/editor`, `crates/subsystems`, the renderer and the plugins. It was not exhaustive: it did not follow every lock that a called function takes, and it only searched the text of the editor plugins for interfaces.

The check in `editor_task_queue::blocking_call` only sees calls that report themselves, which today are file operations of `engine_fs`. It does not see a wait for a lock or a thread.

On the UI thread, take the renderer with `lock_for_ui` (`ui_level_editor`, `renderer_lock.rs`). It gives up after 100 ms, so a first build of a renderer does not freeze the editor.

### Places that can still make a person wait

| Where | What happens |
|---|---|
| `ui_level_editor`, `GameThread::stop` | The UI thread joins the game thread. The game thread reads the stop command only between frames and after it has started, so a long load, or native code that blocks, delays the editor until it returns. A script cannot loop for ever, because each event has an instruction budget. A project can set that budget very high. |
| `engine_backend`, `pie_host.rs` | The scene stays locked for writing from the time the game library takes the lock until it gives it back. A library that hangs blocks every UI read of the scene. |
| `ui_level_editor`, after a save and on discard | The UI thread deletes recovery files itself, and can wait for the autosave that holds the same lock. |
| `ui_level_editor`, `workspace/panels/hierarchy.rs` | A plugin callback that creates an object runs while the shared state is locked for writing. A callback that locks the same state again never returns. No plugin does that today. |
| Virtual geometry (`meshes`, `vg-shade` and `vg-raster`) | When there is no other way to draw the pixels, the render thread waits for a pipeline to compile. This is on purpose, and shows as a hitch on first use. |
| Fluids, `Shared::with` | The game thread can wait for one step of the fluid simulation. |

### Lock order

The audit found one pair of locks that two places take in opposite orders. `ui_level_editor`'s `state/scene.rs` takes the collaboration session while it holds the scene for writing, and in other functions reads the scene while it holds the session. The two cannot deadlock today, because every caller first holds the outer editor state, and the first path holds that state exclusively. A new caller that skips the outer state can deadlock, so take the scene before the session in new code.

No other opposite order was found.

## The Tasks window

The Tasks window is implemented in `ui_log_viewer::components::task_panel` under the window name `EditorTasksWindow`, and the status bar opens it by that name. It lives in the Mission Control crate, which is a tool rather than part of the core editor, because it embeds that crate's log view (`LogDrawer`). The core editor shell opens it by name and depends on no tool.

The list has tabs for All, Waiting, In Progress, **Stalled**, Failed and Succeeded. Selecting a row opens a detail pane with the task's origin, thread, model, phase, what it is doing now, the reason for any stall, and its log, shown in the same table and with the same level filters and search as Mission Control. `LogDrawer::for_task(Arc<TaskLog>)` follows the log buffer with a cursor, so a task that logs quickly pays nothing for being watched.

## Where tasks are enforced

- Every built-in and plugin editor is created inside `scope("Open editor: <file>", "tabs")`, in `create_editor_for_file_with_project_root` in `plugin_manager::editors`. This is the only route from a file to an editor; layout restore, waking tabs, the chat panel and manual tools all use it. Panel restorers (`plugin_manager::PanelRestorers::restore`) are scoped the same way. In both cases a build that takes longer than `BUILD_BUDGET` (100 ms) is reported as failed UI work naming the editor. A constructor should therefore start its reads in a task and paint a loading state.
- The Helio renderer in `engine_backend` performs its lazy first-frame initialisation (the scene renderer, render graph and pipelines) in `prepare_for_render`, inside `scope("Initialize Helio renderer", "render")`.
- `asset_import`, `ui_build`, `ui_common::thumbnails`, and the save paths of Play in Editor and Blueprints already use `submit`.

A raw `cx.spawn` is not blocked by any check. Raw threads, tokio runtimes and rayon pools are, as the next sections explain.

## Every thread, not just tasks

Tasks describe what work is happening. The thread registry (`editor_task_queue::threads`) describes what every thread is doing, including threads that run no task. The Tasks window offers four views:

| View | What it shows |
|---|---|
| **Tasks** | Finite work that is queued, running, stalled, failed or done. A strip under the tabs summarises micro tasks. |
| **Threads** | Every registered thread, grouped by role (UI, Render, Services, Editor task workers, Async (tokio), Compute (rayon), I/O, Other), with its owner and pool, whether it is running or waiting and for how long, its busy time, the phase it named, and the task being polled on it. Clicking a row with a task opens that task's log. |
| **Services** | Persistent tasks, with heartbeat rate, the time of the last pass, phase and any stall. |
| **Renderers** | The engine's [render runtimes](/docs/engine-dev/rendering/render-runtimes) (category `categories::RENDER_RUNTIME`). Each row is what the runtime says about itself in `TaskSnapshot::details`: owner, scene, size, update mode, state, visibility, CPU frame time, graph textures and frames. Its log is what its renderer logged while drawing. |

### Persistent tasks (services)

Some threads live as long as the thing they serve, such as a render loop, a file watcher or a language-server client. Such a thread is a **persistent task**. It never succeeds; instead it has a heartbeat that shows it is alive.

To create one, call `spawn_service(ServiceDescription::new(title, category, thread_name, role).owner(..).heartbeat(every), |ctx| { loop { ctx.heartbeat(); .. } })`. This creates and registers the thread, runs the loop inside the task's span (so its `tracing` output becomes its log), and ends the task if the loop returns or panics.

Inside the loop, call `ctx.heartbeat()` (or `ctx.tick(work_time)`) once per pass, and call `ctx.set_phase(..)` as the loop changes what it is doing. A loop that waits for work on purpose should call `ctx.set_idle(true)`, so that its silence is not treated as a stall, and `set_idle(false)` when it resumes. A `NoHeartbeat` stall is reported when beats stop for longer than the interval given to `heartbeat(every)`, which defaults to 5 s; `no_heartbeat()` turns the check off. Examples are `render_runtimes` in `engine_backend` (the "Helio runtimes" scheduler, one beat per pass), `pipelines.rs` (the "Render pipeline assets" watcher, idle between events) and `input_thread.rs` in `ui_level_editor`.

### Persistent tasks without a thread

Some things live as long as what they serve but are driven by another loop. A render runtime is drawn by the runtimes' scheduler, and a game window's renderer is driven by the window's event loop. These are registered as a `PersistentTask` with `global().persistent_task(TaskDescription::persistent(title, category), heartbeat)`.

The owner is responsible for the task. It beats once per frame with `ctx.tick(work)`, names phases to report its state, marks itself idle while it is doing nothing on purpose, enters `ctx.span()` around its work so that its logs are its own, and publishes `ctx.set_details(vec![(label, value), ..])`, which a view that lists one category as a table reads. Dropping the object ends the task. Categories that a view lists on their own are constants in `editor_task_queue::categories`.

### Stalls in a game

The watchdog runs in a game too, as soon as the game has a task, and it writes a stall into the game's log and again when the work moves on. Three things are watched:

| What hangs | Task | Reported after |
|---|---|---|
| A tick of the game loop, in a window, a headset or a dedicated server | "Game tick" (`pulsar_game::tick`) | 5 s |
| Drawing a frame | "Helio runtimes", the scheduler that draws every renderer | 3 s |
| A network thread: a server's delivery, its gateway, the post to another zone, the zones' desk | one service each (`pulsar_game::net`, `pulsar_game::zones`) | 5 s |

Jobs are tasks, so the same rules as in the editor report them. A report is a warning in the log and nothing else: the game is not stopped and no crash report is written. A headless test run (`--headless --frames N`) does not watch its ticks, because it loads levels inside the tick that asks for them.

### Plain threads

`spawn_thread(ThreadSpec::new(name, role).pool(..).owner(..), f)` returns the same `io::Result<JoinHandle>` as `thread::Builder::spawn`, and `spawn_named` panics on failure like `std::thread::spawn`. Use these for helper threads that are not a loop worth a heartbeat. A thread created by someone else can join the registry with `register_current_thread(spec)`, for as long as the returned guard is held, and `current_thread()` returns a handle for `set_phase`, `mark_running` and `mark_parked`. The state lives in atomic variables that the thread writes itself, so reading the registry never has to sample the operating system.

### Micro tasks

`micro("name", || work)` keeps only counters for each name: the number of runs, the total time and the maximum. Use it for work measured in microseconds, where a record, span and log would cost more than the work. A single run longer than 50 ms is also kept as its own finished task (`Slow micro task: name`), so that an outlier is not hidden in the average.

### The engine's rayon pool and tokio runtime

At startup, `engine/src/runtime.rs` calls into `editor_task_queue::pools`, which sets up the shared pools for parallel work (rayon) and asynchronous work (tokio).

- `install_rayon_global(None)` builds rayon's global pool with a `spawn_handler`, so that every worker is registered (role Compute, pool `rayon`). `par_iter`, `rayon::join` and `rayon::spawn` anywhere then run on it. Rayon offers no hook for when a worker parks, so its workers show the state "Not reported".
- `spawn_background(work)` is for long parallel work that no frame is waiting for. It runs on a second rayon pool (`rayon-background`) with half of the cores and a lower priority, and every `par_iter` inside it runs there too. This matters because a frame waits for each of its own `par_iter` calls, and a worker finishes what it is already doing first, so work lasting many milliseconds on the global pool would hold up every frame until it was done. `in_background(work)` runs on the same pool and waits for the result, for a thread of its own that loads something while the game plays, such as the thread that prepares a level. `in_loading(work)` does the same on a third pool (`rayon-loading`), for a load that the tick may wait for while it holds the scene's lock, such as the cells of a streamed level. Background jobs take that lock, so a load that waited for a background thread could wait for ever. Nothing that takes the scene's lock runs on the loading pool.
- `build_tokio_runtime(workers, on_start)` creates the tokio runtime. Its workers register when they start and report parked or running through tokio's park and unpark hooks. `tokio_handle()` returns the engine's runtime for code that needs to do async work and has no runtime of its own, and `tokio_metrics()` gives the number of workers, live tasks and queue depth. Per-task hooks would need `--cfg tokio_unstable`, which is not enabled: it would have to be added to every `[target.*] rustflags` entry in `.cargo/config.toml` (these override `[build]`), and it rebuilds everything.

A job that panics on either rayon pool ends alone. The pool logs which job it was, and the editor [reports it](/docs/engine-dev/foundations/crash-reports) and goes on. Without this handling, rayon would end the whole process. A panic inside `par_iter` or `rayon::join` still reaches the caller, as before.

The code that waits for a job's result must expect that none comes, or it waits for ever. If the job sends its result through a channel, the receiver sees `Disconnected` once the job is gone. Treat that as a failure: let go of the job, and start the work again after a pause or mark it as failed. Do not start it again in the next frame, because whatever made it panic may still be there.

The registry cannot capture a crate that builds its **own** pool or runtime, for example with `ThreadPoolBuilder::new().build()`, `Runtime::new()` or `reqwest::blocking`.

### Helio-layer threads and jobs (`helio_tasks`)

Helio and the plugins' feature and world crates (the voxel world, its residency and sun planners, its query workers, Helio's encoder-finish pool, its shader watcher and its pipeline compiles) cannot depend on `editor_task_queue`. They start threads through an interface that Helio provides, called `helio_tasks`:

- `helio_tasks::spawn_service(ServiceSpec::new(title, thread).owner(..), |ctx| ..)` is for a loop. Wait for work inside `ctx.wait(|| inbox.recv())`, so that a host can tell an idle loop from a stalled one.
- `helio_tasks::submit(JobSpec::new(title), |ctx| ..)` is for one piece of blocking work.

At startup, `engine/src/runtime.rs` calls `editor_task_queue::helio::install()` next to setting up the rayon pool. From then on, each such service is a persistent task in the editor's queue (its thread registered with its role and owner, with a heartbeat, and idle while waiting), and each job is a blocking task on the dedicated pool. A process that installs nothing, such as Helio's own examples and tests, runs them on named standard threads. A game installs `editor_task_queue::helio::install_for_game()`: the same threads, but a job's thread lets all others go first, so that a compile or a mesh load does not take a core from the tick or the render thread.

### The raw-thread ratchet

A ratchet is a test whose list of exceptions may only get shorter. `crates/core/editor_task_queue/tests/raw_threads.rs` fails when a file in `crates/core`, `crates/editor`, `crates/subsystems` or `plugins/vendor` calls `thread::spawn`, `thread::Builder::new`, `Runtime::new`, `Builder::new_multi_thread`, `new_current_thread` or `ThreadPoolBuilder::new` without being listed, with a reason, in `architecture/raw-threads-allowed.txt`. Items marked `#[cfg(test)]` are ignored, but code after a test module is checked. Calls are matched as written, so `ScriptRuntime::new` does not count as `Runtime::new`.

Do not add a line to the list; use the task system instead, and remove a line when you migrate a file. What remains on the list is mostly plugin repositories (which are separate submodules), private runtimes in `ui_multiplayer`, `ui_fab_search` and `friends_engine`, and Mission Control's own allocation-tracking threads.

## Extending the system

- To add a new status or diagnostic, extend `TaskSnapshot` and `diagnose` in `lib.rs`. The Tasks window reads only snapshots.
- To add a new inline framework path, call `scope`, call `set_phase` for each stage, log with `tracing`, and return a `Result` so that failures are recorded.
- Tests are in `crates/core/editor_task_queue/src/tests.rs`. To show that logs are attributed correctly when tasks are interleaved, use `queue.track` with a `futures::future::join` on one thread. To test stalls, call `set_stall_thresholds` with values in milliseconds.

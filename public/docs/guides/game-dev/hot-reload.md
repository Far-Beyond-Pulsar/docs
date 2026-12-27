---
title: "Hot Reload"
description: "Change your game's Rust code while the game is running"
category: "game-dev"
position: 26
icon: "RefreshCw"
---

# Hot reload

**Hot reload** brings a change to your game's Rust code into the game while it runs. You save a file in `src/`, and the running game does the new thing with every object where it was. Without hot reload, you would have to build and start the game again to see each change. This guide turns it on, changes a spinning cube while it spins, and explains what happens underneath.

Hot reload works for a game started with **Build & Run** on Windows or Linux, on the same computer as the editor. It runs one copy of the game, and a **Shipping** build never has it.

## Before you start

You need a project with a Rust class that is placed in the level. A **class** is a kind of object that you can place, with its own data and behaviour. [Writing game code in Rust](/docs/guides/rust-game-code) shows how to write one.

This guide uses a cube that turns. Its class is in `src/spinner.rs`. The `tick` method runs every frame and adds to the angle of the cube:

```rust
use pulsar::prelude::*;
use pulsar::scene::Transform;

#[pulsar::class(manual_default)]
pub struct Spinner {
    #[property]
    pub degrees_per_second: f32,
    turned: f32,
}

impl Default for Spinner {
    fn default() -> Self {
        Self { degrees_per_second: 90.0, turned: 0.0 }
    }
}

impl Class for Spinner {
    fn tick(&mut self, cx: &mut Cx, delta_seconds: f32) {
        self.turned = (self.turned + self.degrees_per_second * delta_seconds) % 360.0;
        let turned = self.turned;
        cx.edit::<Transform, _>(|transform| transform.get_mut().rotation[1] = turned);
    }
}
```

## Turn it on

Hot reload is a step of a **build configuration**, which is a saved list of what the editor does when you build and run. The step is off by default. Open the list next to the play button and choose **Edit Configurations…**.

![The list of build configurations with Edit Configurations at the bottom](/docs/assets/hot-reload/01-play-menu.png)

Select **Build & Run**, scroll to **Build steps** and switch on **Hot reload**. The line under the configuration's name now ends in **Hot reload**.

![The Build Configurations window with the Hot reload step switched on](/docs/assets/hot-reload/02-build-steps.png)

## Run the game

Press **Build & Run**. The first build takes longer than the ones without hot reload that you made before, because the game is compiled with its extra feature. The game opens in its own window.

![The running game with the cube on its floor](/docs/assets/hot-reload/03-game.png)

## Change the code

Leave the game running. In `src/spinner.rs`, make the cube turn twice as fast by changing the first line of `tick`:

```rust
self.turned = (self.turned + self.degrees_per_second * delta_seconds * 2.0) % 360.0;
```

Save the file. A few seconds later the cube turns faster, from the angle it was at. The game was not restarted.

The **Build Dashboard** shows the game's log, which ends with the time the change took. On the computer these pictures were made on, it was a little over two seconds.

![The Build Dashboard, whose last lines say that the game runs the new code](/docs/assets/hot-reload/04-game-log.png)

## When the code does not compile

A mistake does not stop the game. To try it, save a misspelling, for example `self.turnd`. The game goes on with the code it had. The compiler's message is in the **Problems** panel, under **Project**.

![The Problems panel with the compiler error of a misspelled field](/docs/assets/hot-reload/05-compile-error.png)

Fix the line and save again.

## How it works

The editor watches the `.rs` files in `src/` while your game runs. When you save, it compares the new source with the source the game is running, item by item. An item is a piece such as a function or a type. The editor then picks one of two ways to apply the change, as the diagram shows.

```mermaid
flowchart TD
    A[You save a file in src] --> B{What changed?}
    B -->|Only comments or formatting| C[Nothing happens]
    B -->|Code| D[Compile while the game keeps running]
    D -->|Errors| E[The game keeps the old code]
    D -->|A function body or a new function| F[Patch the running game]
    D -->|Fields, types, files| G[Save, restart and load the save]
```

### A patch

A **patch** adds new code to the game and keeps it running. The editor compiles only your game's crate, which is the Rust package that holds your code. It links the new functions into a small library that uses the engine already inside your game, and sends the library to the game.

The game loads the library between two ticks. A **tick** is one update step of the game, so no code is running while it changes. The patch does not touch the game's memory, so objects keep their values. The next time the engine calls a class, it calls the new code.

### A new start

Some changes cannot be applied to objects that already exist. A new field, for example, changes how much memory an object needs. For these changes, the editor compiles first. It then asks the game to save, ends it, builds it again and starts it from that save. The log says why, for example `Starting the game again from where it is: the struct Spinner in spinner.rs changed.`

A save keeps a class's `#[property]` fields and the scene. It does not keep private fields, so those start from their default values. See [Save Games](/docs/guides/game-dev/save-games).

The table below shows which way each kind of change takes.

| You change | What happens |
|---|---|
| The body of a function, a new function, an import, a constant that no type depends on | Patch |
| A class's fields or attributes, a type, a trait or its implementation, a `static` or `thread_local!`, a macro, a new or removed file, code in `scripts/` | New start |
| Code that does not compile | The game keeps the old code |
| Comments and formatting | Nothing |

## Limits

- **Keeping your place across a new start does not work in the current Windows build.** The game cannot write the save and logs `The game starts from the beginning, its state could not be saved`. It then starts from the beginning. Patches are not affected.
- A class that declares `requires(StaticMeshComponent)` makes **Build & Run** fail while it packs the content. Leave `requires` out and add the component to the object in the level instead.
- Work that your game stored before the patch keeps the old code. Examples are a closure or function pointer that you keep, a `dyn Trait` object and a running thread.
- A patch is never removed from memory. After 200 patches the game is started again.
- macOS and devices are not supported.
- Changes to `scripts/` crates are not followed while the game runs.
- If your multiplayer settings start more than one copy of the game, hot reload is off for that run.

## Related

- [How hot reload is built](/docs/engine-dev/building/hot-reload), the technical description
- [Build and Package](/docs/guides/game-dev/build-and-package)
- [Writing game code in Rust](/docs/guides/rust-game-code)

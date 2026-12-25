---
title: "Debug Compile Errors"
description: "How to understand and fix the compile errors that come up most often in this codebase."
order: 8
source: ".claude/commands/debug-compile-errors.md"
sourceCommit: "90f65749d"
---

Some build errors in Pulsar have causes that are not obvious from the message. This page collects the ones that come up most often, explains why each happens and shows how to fix it.

## "multiple different versions of crate `X`"

```
note: there are multiple different versions of crate `graphy` in the dependency graph
  944b114 ... this is the expected type
  d18837c ... this is the found type
```

**Cause.** Two copies of a shared crate are being built. Because Rust treats types from different copies as unrelated, this produces confusing type mismatches. The usual reason is a git `rev =` dependency that the root `[patch]` tables do not redirect to the copy inside the source tree.

**Fix.**

- Check the `[patch."https://github.com/Far-Beyond-Pulsar/<repo>"]` tables in the root `Cargo.toml`. They redirect git references to Pulsar-Profiling, Graphy, Pulsar-Reflection, WGPUI and others to the submodules. Without them, Cargo builds a second copy.
- Find the git pins in the plugins:
  ```bash
  grep -rn 'rev =' --include=Cargo.toml plugins/vendor
  ```
  No manifest may name Pulsar-Native as a git source (`just check-pulsar-native-git-deps`).
- Run `cargo tree -i <crate> -e normal` to see which package pulls in each copy.
- For `pulsar_scenedb` (an error like "expected `World`, found `World`"), remember that the workspace uses the submodule `crates/external/scenedb` by path. Check that the root `[patch]` for the SceneDB git source is present, and that the revisions in `crates/renderer/helio/Cargo.toml` and `crates/renderer/helio/crates/helio_dylib/Cargo.toml` equal the submodule's commit (see "Bumping SceneDB" on [Bump Dependency Chain](/docs/engine-dev/how-to/bump-deps)).

## Blueprint compile errors

### "No event nodes found in graph"

The Rust compile target needs at least one event node, such as Begin Play, Tick or a custom event. Add one, or switch the toolbar to the VM target.

### "... Use the VM compile target for this class."

The function `pulsar_script_codegen::actor::generate_actor` refuses classes that subscribe to events scoped to a component, because an exported Rust actor has no runtime event context with which to resolve the component reference. Switch the class to the VM target.

### "data flow analysis failed: ..."

The validation stage (`run_validation_stage` in the plugin's `src/features/compilation/compiler.rs`) ran Graphy's data-flow analysis on the graph, after expanding macros, and found a broken connection or an unknown node type. A node type must exist in the `pulsar_std` catalogue (`pulsar_std::get_all_nodes()`), be a `native::<name>` native function, or be one of the compiler's own kinds of node.

## A generated game does not compile

The game's Cargo files are generated (see [Game Build](/docs/engine-dev/building/game-build)), so do not edit them. Build and Play first run `pulsar_project::sync`, which rewrites these files, copies the engine's crates into `.pulsar/sdk/`, and, when the engine has changed, seeds `Cargo.lock` from the engine's copy.

- **`couldn't read .../.pulsar/sdk/.../assets/...`** means an engine crate embeds a file from outside its own folder. List the file in the root `Cargo.toml` under `[workspace.metadata.pulsar] sdk-files`. The command `cargo repo-check sdk` names what is missing.
- **`SyncError::Unowned`** means a file that the generator wants to write already exists and did not come from the generator. Move it out of the way.
- **Errors in a copied crate that the engine compiles without trouble** mean the running editor is older than the sources. Rebuild the engine.

## "panic in a function that cannot unwind" or `BorrowMutError` in GPUI

```
thread 'main' panicked at 'BorrowMutError'
note: panicked at 'panic in a function that cannot unwind'
```

**Cause.** A `cx.listener` closure borrows the entity mutably. Calling `.update(cx, ...)` on the same entity from inside the listener borrows it a second time, which panics. At the boundary with the operating system's events (the Objective-C boundary on macOS), the panic cannot unwind.

**Fix.** Use `cx.defer` to run the update after the borrow has ended:

```rust
cx.listener(|this, _, _window, cx| {
    let val = this.field.clone();
    let entity = this.other_entity.clone();
    cx.defer(move |cx| {
        entity.update(cx, |other, cx| {
            other.handle(val, cx);
        });
    });
})
```

If you need `&mut Window` inside the deferred closure:

```rust
let handle = window.window_handle();
cx.defer(move |cx| {
    let _ = cx.update_window(handle, |_, window, cx| { ... });
});
```

## "revision XXXX not found"

```
error: failed to get `graphy` as a dependency of package `blueprint_compiler`
  revision 2e17bb904ecf5eaef7d8d9fa8c7b8a0dfedfd7e8 not found
```

**Cause.** A commit hash (SHA) was written incorrectly: truncated, wrong or reconstructed from memory. Always take hashes from git, never from memory: use `git rev-parse HEAD` after pushing, or `git -C <submodule> rev-parse HEAD`. You can check that a hash exists with:

```bash
git cat-file -t <SHA>   # prints "commit" if valid
```

## "expected function, found macro `println`"

```
error[E0423]: expected function, found macro `println`
```

**Cause.** `pulsar_std` exports a function called `println`, which is a Blueprint node. Without `use pulsar_std::*;` (or `use pulsar_std::println`) in scope, the compiler sees Rust's built-in `println!` macro instead and rejects a call that has no `!`.

**Fix.** Import the function, or call it by its full path: `pulsar_std::println(message)`.

## "type mismatch in function arguments" on `cx.spawn`

```
error[E0631]: type mismatch in function arguments
   cx.spawn(async move |cx: AsyncApp| {
```

**Cause.** GPUI's `App::spawn` takes a closure of the form `async move |cx: &mut AsyncApp|`, borrowing the context rather than taking an owned `AsyncApp`, and `Context<T>::spawn` takes `async move |this: WeakEntity<T>, cx: &mut AsyncApp|`. The exception is `TestAppContext::spawn`, which passes `AsyncApp` by value.

**Fix.**

```rust
// Wrong:
cx.spawn(async move |cx: AsyncApp| { ... })

// Correct:
cx.spawn(async move |async_app: &mut AsyncApp| { ... })
```

For timers inside such a closure, use GPUI's executor, not the one from the `smol` library:

```rust
// Wrong (wrong executor):
smol::Timer::after(Duration::from_millis(250)).await;

// Correct:
async_app.background_executor().timer(Duration::from_millis(250)).await;
```

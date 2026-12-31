---
title: "Testing"
description: "Test an interface with simulated keys and clicks, without a window on the screen or a graphics card."
order: 9
lastUpdated: "2026-12-31"
---

You can test a WGPUI view like any other Rust code. The test opens a window that exists only in memory, sends it keys or clicks, and looks at the result. It needs no screen and no graphics card, so it also runs on a build server.

## Turn on the test tools

The tools are behind a feature, so that your finished program does not contain them. Turn it on for development builds only, as shown in [Your first window](/docs/wgpui/getting-started#add-wgpui-to-a-project).

## Write a test

This test checks the keys of the task list. It adds two tasks, moves to the second one and ticks it:

```rust
#[gpui::test]
fn keys_add_and_finish_a_task(cx: &mut TestAppContext) {
    cx.update(bind_keys);
    let (view, cx) = cx.add_window_view(|window, cx| {
        let store = cx.new(|_| TaskStore { tasks: Vec::new() });
        TaskList::new(store, window, cx)
    });

    cx.simulate_keystrokes("n n down space");

    view.read_with(cx, |view, cx| {
        let done: Vec<bool> = view.store.read(cx).tasks.iter().map(|t| t.done).collect();
        assert_eq!(done, [false, true]);
        assert_eq!(view.status, "Finished: Task 2");
    });
}
```

- `#[gpui::test]` takes the place of `#[test]` and gives your function a `TestAppContext`, which is an application made for tests.
- Import what you need by name. In a module with `use gpui::*`, a plain `#[test]` means the macro of WGPUI and does not compile.
- `add_window_view` opens the window. It returns the view and a second context that can send input to that window.
- `bind_keys` is the task list's own function that sets its key bindings. The test calls it because `main` does not run.

For typed text use `simulate_input`, and for the mouse use `simulate_click` with a position. To find that position, mark the element with `debug_selector` and ask for its place with `debug_bounds`.

## Wait for background work

Tasks do not run by themselves in a test. Call `run_until_parked`, which runs everything until nothing is left to do:

```rust
view.update(cx, |view, cx| view.load(cx));
cx.run_until_parked();
```

Time does not pass by itself either. If the code waits for a timer, move the clock forward with `cx.executor().advance_clock(duration)`. A test of something that takes a minute therefore finishes at once.

Tasks run in an order that is made from a number, the **seed**, so a test gives the same result each time. To look for mistakes that depend on the order, let the test run with many seeds:

```rust
#[gpui::test(iterations = 20)]
```

A failing run prints its seed. Set the environment variable `SEED` to that number to repeat it.

## Known limits

- These tests do not draw, so they cannot tell whether a colour or a picture is right. By default the text is also measured in a simplified way, so do not check exact widths of text.

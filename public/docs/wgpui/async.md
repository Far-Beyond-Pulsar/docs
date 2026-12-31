---
title: "Background work"
description: "Run slow work on other threads, bring the result back to the interface and stop work that is no longer wanted."
order: 6
lastUpdated: "2026-12-31"
---

WGPUI runs your handlers and draws on one thread, the **foreground** thread. While a handler reads a large file there, the window cannot draw or react. This page moves such work to other threads and brings the result back.

## The pattern

Entities can be used only on the foreground thread, so background work cannot change them directly. The usual solution has two parts. A foreground task starts the slow work, waits for it without blocking, and then updates the view.

The **Load** button of the task list makes ten thousand tasks in this way:

```rust
fn load(&mut self, cx: &mut Context<Self>) {
    self.loading = Some(cx.spawn(async move |this, cx| {
        let titles = cx
            .background_spawn(async {
                (1..=10_000)
                    .map(|number| format!("Loaded task {number}"))
                    .collect::<Vec<_>>()
            })
            .await;
        // An error means that the window was closed in the meantime.
        this.update(cx, |this, cx| {
            this.loading = None;
            this.store.update(cx, |store, cx| {
                for title in titles {
                    store.add(title, cx);
                }
            });
            cx.notify();
        })
        .ok();
    }));
    cx.notify();
}
```

- `cx.spawn` starts the foreground task. It may touch entities, but it must not do slow work itself.
- `cx.background_spawn` runs its part on another thread. It receives no context, so give it copies of the data that it needs.
- `this` is a weak handle to the view. The view may be gone when the work is done, and `update` then returns an error.

The first `cx.notify()` renders the view with its "Loading" text, and the last one removes it.

## Who keeps the task alive

Both calls return a `Task`. **Dropping a task cancels it**, which is the most common reason for work that never finishes. Do one of these things with every task:

| What you do | What happens |
|---|---|
| Keep it in a field, as above | It is cancelled when the view is dropped, or when you replace it with a newer one. |
| Call `detach()` | It runs to its end, whatever happens to the view. |
| Call `detach_and_log_err(cx)` | The same, and an error that the task returns goes to the log. |
| `await` it in another task | It lives as long as that task. |

A field is the best choice when only the last request counts, as in a search that starts again with each letter. Assigning the new task cancels the old one.

Work that is cancelled stops at its next `await`. A long calculation without one runs on until it is done, although nobody uses the result.

## Wait for some time

To do something later, wait for a timer in a task: `cx.background_executor().timer(Duration::from_millis(300)).await`. Do not use `std::thread::sleep`, which stops the whole window when it is called on the foreground thread.

The example [`examples/learn/async_tasks.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/async_tasks.rs) shows progress, cancelling and several tasks at once.

---
title: "State and views"
description: "Keep an application's data in entities, change it, and let the screen and other parts follow."
order: 2
lastUpdated: "2026-12-31"
---

An interface shows data, and the data changes. This page explains where WGPUI keeps that data, how you change it and how the window finds out. The examples are from the [task list](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/task_list.rs).

## Entities own the data

Several parts of an interface often need the same data. In the task list, both the count at the top and the rows below read the tasks. Rust allows only one owner that can change a value, so WGPUI takes that role: it stores the value and gives you a handle.

A value stored in this way is an **entity**, and the handle is an `Entity<T>`. Copies of the handle all refer to the same value. The value is dropped when the last handle is gone.

You create an entity with `cx.new`. You read it with `read` and change it with `update`:

```rust
let store = cx.new(|_cx| TaskStore { tasks: Vec::new() });

let count = store.read(cx).tasks.len();

store.update(cx, |store, cx| {
    store.add("Buy milk", cx);
});
```

Inside `update`, use the `cx` that the function receives, not the one outside it. The inner one is a `Context<TaskStore>`, and it knows which entity you are changing.

Do not update an entity from inside its own `update`. WGPUI has lent the value out at that moment, so a second attempt panics.

## Say when something changed

WGPUI does not compare the data with what it was. After a change that others should see, call `cx.notify()`:

```rust
fn add(&mut self, title: impl Into<SharedString>, cx: &mut Context<Self>) {
    self.tasks.push(TaskItem {
        title: title.into(),
        done: false,
    });
    cx.notify();
}
```

When you notify a view, WGPUI renders it again for the next frame. If you forget the call, the data is right and the window still shows the old state. That is the first thing to check when a window does not follow.

## Observe and subscribe

`TaskList` is the view, and `TaskStore` is a separate entity. The view has to know when the store changes, and there are two ways to follow an entity:

- **Observe** it to be called each time it notifies. You learn that something changed, but not what.
- **Subscribe** to it to receive its **events**. An event is a value that says what happened.

An entity declares each kind of event that it sends, and sends one with `cx.emit`:

```rust
struct TaskFinished(SharedString);

impl EventEmitter<TaskFinished> for TaskStore {}

// In TaskStore::toggle:
cx.emit(TaskFinished(task.title.clone()));
```

The view follows the store in both ways when it is created:

```rust
let subscriptions = vec![
    cx.observe(&store, |_, _, cx| cx.notify()),
    cx.subscribe(&store, |this, _, event: &TaskFinished, _| {
        this.status = format!("Finished: {}", event.0).into();
    }),
];
```

The first line renders the view again after every change of the store. The second one remembers which task was finished last. It does not notify, because `toggle` also notifies the store and the first line then takes care of it.

Both calls return a `Subscription`, and following ends when that value is dropped. Keep the subscriptions in a field of the view, as the task list does with `_subscriptions`. If you drop them at once, nothing is ever called.

## Avoid handles that go in a circle

If two entities hold an `Entity` of each other, neither is ever dropped, and its memory is never freed. Let one of them hold a `WeakEntity` instead, which you get from `entity.downgrade()`. A weak handle does not keep the value alive, so its `update` returns an error once the value is gone.

## Values that the whole application shares

Some values, such as the colours of a theme, are needed everywhere. Passing a handle to each view would be tedious. A **global** is a value that exists once in the application and is found by its type:

```rust
struct Theme {
    accent: Hsla,
}

impl Global for Theme {}

cx.set_global(Theme { accent: rgb(0x89b4fa).into() });

let accent = cx.global::<Theme>().accent;
```

`cx.global` panics if the value was never set, so set it before you open the first window. Use `cx.try_global` where it may be missing.

Next, read [Layout and style](/docs/wgpui/layout-and-style) to arrange what the view shows.

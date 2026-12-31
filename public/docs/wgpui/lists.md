---
title: "Scrolling and long lists"
description: "Scroll content that does not fit, and show thousands of rows by building only those that are visible."
order: 5
lastUpdated: "2026-12-31"
---

Content is often taller than its window. This page explains how to scroll a box, and why a long list needs an element that builds only the rows on the screen.

## Scroll a box

For content of moderate size, such as a page of settings, give the box an id, a limited height and `overflow_y_scroll()`:

```rust
div()
    .id("settings")
    .flex_1()
    .overflow_y_scroll()
    .children(rows)
```

The box must not be able to grow with its content, or there is nothing to scroll. `flex_1()` inside a column of fixed height does that, and so does a height such as `h(px(300.))`.

All children of such a box are built and arranged, also those outside the visible part. With thousands of children this takes longer than one frame should, and the window feels slow.

## Rows of the same height

`uniform_list` builds only the rows that you can see. It asks your function for a range of rows, and the range follows the scroll position. The task list shows its tasks in this way:

```rust
uniform_list(
    "tasks",
    count,
    cx.processor(|this, range: Range<usize>, _window, cx| {
        let store = this.store.read(cx);
        range
            .map(|index| {
                div()
                    .id(index)
                    .w_full()
                    .h(px(28.))
                    .child(store.tasks[index].title.clone())
            })
            .collect::<Vec<_>>()
    }),
)
.flex_1()
```

- `count` is the number of all rows, which gives the list its full scroll length.
- `cx.processor` is like `cx.listener`, but the function returns something. Here it gives the function access to the view.
- The list measures one row and uses its height for all of them. Rows of another height overlap or leave gaps.

To scroll from code, for example to a row that a key selected, keep a `UniformListScrollHandle` in the view. Pass it to the list with `track_scroll(&self.scroll_handle)`, and call `scroll_to_item(index, ScrollStrategy::Nearest)` on it.

## Rows of different heights

There are two elements for rows that differ in height. Choose by whether you know the heights:

- **`vlist`** takes the height of every row before it draws. Use it when you can calculate the heights. The example [`examples/learn/virtual_list.rs`](https://github.com/Far-Beyond-Pulsar/WGPUI/blob/main/examples/learn/virtual_list.rs) shows it, with buttons that scroll to the first and last row.
- **`list`** measures rows as they come into view. Use it when only the layout can tell the height, as with wrapped text. The view keeps a `ListState` for it, and you must tell that state when rows are added, removed or changed.

Next, read [Background work](/docs/wgpui/async) to fill the list with something that takes time to get.

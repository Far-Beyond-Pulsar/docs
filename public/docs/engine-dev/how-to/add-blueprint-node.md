---
title: "Add a Blueprint Node"
description: "How to add a new callable node to the Blueprint graph, such as a debug print, a maths operation or a game function."
order: 4
---

A *Blueprint* is a visual script made by connecting nodes in a graph. Each node performs one operation, such as printing a message, adding two numbers or calling a game function. This page shows how to add a new node of your own. You write an ordinary Rust function, mark it with an attribute, and the editor picks it up.

![The node palette of the Blueprint editor, grouped by category](/docs/assets/blueprint-basics/04-palette.webp)

*The node palette, where a new node appears under its category.*

## Where nodes live

The standard library of nodes is in the `pulsar_std` crate, under `Pulsar-Native/crates/core/pulsar_std/src/engine/nodes/`. Each category of node has its own directory, such as `debug/`, `math/` or `string/`.

The `#[blueprint]` attribute registers each function in `pulsar_std`'s compile-time registry, which you can read with `pulsar_std::get_all_nodes()`. The Blueprint editor builds its node palette and its graph checks from that registry (see `plugins/vendor/blueprint_editor/src/std_nodes.rs`), so you do not write any separate description of the node.

## Step 1: implement the function

Add your function to the module file for its category:

```
crates/core/pulsar_std/src/engine/nodes/<category>/mod.rs
```

```rust
/// # My New Node
/// Short doc comment shown in the editor tooltip.
#[blueprint(type: NodeTypes::pure, category: "Math", color: "#4A90E2")]
pub fn my_new_node(arg1: f64, arg2: String) -> bool {
    // implementation
    true
}
```

The documentation comment becomes the node's tooltip in the editor. The `type` argument chooses the kind of node. An *execution pin* is a connection that controls the order in which nodes run.

- `NodeTypes::pure` is a node with no execution pins; it just computes a value.
- `NodeTypes::fn_` has an execution input and output.
- `NodeTypes::control_flow` decides which path runs next.
- `NodeTypes::event` is a starting point triggered by an event.

The function's parameters become the node's input pins, and its return value becomes the output pin. A return type of `()` means the node has no data output. The simple scalar types you can use are `f64`, `bool`, `String` and `i64`.

## Step 2: control-flow nodes

A control-flow node has several execution outputs. Declare each one by calling `exec_output!("Label")` in the body of the function.

```rust
#[blueprint(type: NodeTypes::control_flow, category: "Flow", color: "#BD10E0")]
pub fn branch(condition: bool) {
    if condition {
        exec_output!("True");
    } else {
        exec_output!("False");
    }
}
```

Some nodes, such as `delay` and `do_once`, cannot be expressed as ordinary function calls, so the Blueprint compiler generates their code itself. Such nodes also take `intrinsic: true` in the attribute.

## Step 3: check your work

1. Run `cargo check -p pulsar_std` to make sure the code compiles.
2. Run `cargo test -p blueprint_editor_plugin --test std_nodes` to confirm that the node appears in the editor's catalogue.

Before you finish, confirm that the `#[blueprint(...)]` attribute is on the function, that the function is in a module that `pulsar_std` already includes, that the check passes, and that the node appears in `pulsar_std::get_all_nodes()` with the pins you expect.

The [Blueprint System Architecture](/docs/engine-dev/how-to/blueprint-system) page explains what happens to a node after it is registered.

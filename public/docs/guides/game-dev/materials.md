---
title: "Materials"
description: "Edit a material graph: add a node, connect it, compile and save"
category: "game-dev"
position: 4
icon: "Palette"
---

# Materials

A **material** describes how a surface looks, for example its colour and how shiny it is. In Pulsar, you build a material as a graph. This guide darkens and then brightens the crate material that was made when you [imported the model](./importing-models).

A material graph has a few parts. A **node** is one step, such as reading a texture or multiplying two values. A **texture** is an image that is wrapped onto a surface. A **pin** is a connection point on a node, and you drag from one pin to another to pass a value along.

The graph ends in the node **fragment_output**, which collects the final values for the surface. Its inputs include these:

| Input | What it sets |
|---|---|
| `base_color` | The colour of the surface |
| `metallic` | Whether the surface behaves like metal |
| `roughness` | How blurred or sharp reflections are |
| `normal` | The direction the surface faces when it is lit, which adds fine detail |
| `emissive_color` | Light that the surface gives off itself |
| `opacity` | How solid or see-through the surface is |

## 1. Open the material

In **Files**, double-click `crate.material`. The editor shows the **Material Preview** on the left, the graph in the middle and **Shader Details** on the right. In the imported graph, a node reads the crate texture and passes its colour to `base_color`.

![The material editor](/docs/assets/materials/01-material-editor.webp)

## 2. Compile to see the preview

To see what the graph produces, you must **compile** it, which turns the graph into a shader that the graphics card can run. Click **Compile** (F7).

![The compiled preview](/docs/assets/materials/02-compiled.webp)

## 3. Add a node

To change the colour of the crate, you add a node between the texture and `base_color`. Right-click empty space in the graph to open the node **Palette**. The Palette groups nodes by category, such as Color, Math, Noise and Texture.

![The node palette](/docs/assets/materials/03-add-node-menu.webp)

Type `multiply`, then click **color_multiply**. This node multiplies a colour by a number.

![Searching the palette](/docs/assets/materials/04-search-multiply.webp)

The new node appears in the graph. It has no effect yet, because nothing is connected to it.

![The new node](/docs/assets/materials/05-node-added.webp)

## 4. Connect it

The texture colour must pass through the new node on its way to `base_color`.

1. Drag from the `result` pin of **sample_texture** to the `color` pin of **color_multiply**.
2. Drag from the `result` pin of **color_multiply** to `base_color`. The new connection replaces the old one.

Select **color_multiply**. In **Shader Details**, **Factor** is the number that the colour is multiplied by. It starts at `0`, which makes the surface black. Set it to `0.5` for a darker crate.

![The connected node with Factor 0.5](/docs/assets/materials/06-connected.webp)

## 5. Try another value

A factor above 1 makes the colour brighter than the texture. Set **Factor** to `1.5` and click **Compile** again. The preview is brighter.

![A brighter preview with Factor 1.5](/docs/assets/materials/07-tinted-preview.webp)

## 6. Save

Click the disk button in the toolbar. The mark next to the material's name disappears, which shows that no changes are unsaved.

![The saved material](/docs/assets/materials/08-saved.webp)

Whether a crate already placed in an open level updates immediately was not verified.

## Use the painted colours of a model

A model can have **vertex colours**, which are colours painted on its corners in a 3D tool. The node **vertex_color** gives you the painted colour at each point of the surface. It is white where the model has no painted colours, and in the **Material Preview**.

To tint a surface, multiply its texture colour by **vertex_color** and connect the result to `base_color`. To blend two textures, use one channel of the node as the mask, for example red for moss.

Two things do not show painted colours yet: a rigged model, and the simpler mesh that stands in for a far square of a large level.

## When a material does not compile

A graph can be drawn and still not be a shader that the graphics card can run. After **Compile**, the **Compiler Output** panel says **Build Failed** and lists the message. The editor checks the finished shader as well as the graph, so read the first line that starts with `error`.

These are three common mistakes and their messages.

| Mistake | Message | What to do |
|---|---|---|
| A texture node has no texture. | `Texture read '<node>' has no texture asset selected for` followed by the name of the pin | Select the node and choose a texture. |
| Two nodes feed each other, so neither has a value to start from. | `shader graph compile failed: Cyclic dependency detected in pure-node data flow` and the names of the nodes | Remove one of the connections between them. |
| The graph holds a node that the compiler does not know. | `no definition in scope for identifier: node_<node>_result` | Delete the node and add one from the Palette instead. |

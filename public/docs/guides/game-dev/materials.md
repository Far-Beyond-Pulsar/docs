---
title: "Materials"
description: "Edit a material graph: add a node, connect it, compile and save"
category: "game-dev"
position: 4
icon: "Palette"
---

# Materials

A material describes how a surface looks. It is a graph of nodes that ends in **fragment_output**, with inputs such as `base_color`, `metallic`, `roughness`, `normal`, `emissive_color` and `opacity`.

This example tints the crate material made when [importing the model](./importing-models).

## 1. Open the material

In **Files**, double-click `crate.material`. The editor shows the **Material Preview** on the left, the graph in the middle and **Shader Details** on the right. The imported graph samples the crate texture into `base_color`.

![The material editor](/docs/assets/materials/01-material-editor.png)

## 2. Compile to see the preview

Click **Compile** (F7).

![The compiled preview](/docs/assets/materials/02-compiled.png)

## 3. Add a node

Right-click empty space in the graph to open the node **Palette**. Nodes are grouped by category, such as Color, Math, Noise and Texture.

![The node palette](/docs/assets/materials/03-add-node-menu.png)

Type `multiply`, then click **color_multiply**.

![Searching the palette](/docs/assets/materials/04-search-multiply.png)

![The new node](/docs/assets/materials/05-node-added.png)

## 4. Connect it

1. Drag from the `result` pin of **sample_texture** to the `color` pin of **color_multiply**.
2. Drag from the `result` pin of **color_multiply** to `base_color`. This replaces the old connection.

Select **color_multiply**. In **Shader Details**, **Factor** starts at `0`, which makes the surface black. Set it to `0.5` for a darker crate.

![The connected node with Factor 0.5](/docs/assets/materials/06-connected.png)

## 5. Try another value

Set **Factor** to `1.5` and click **Compile** again. The preview is brighter.

![A brighter preview with Factor 1.5](/docs/assets/materials/07-tinted-preview.png)

## 6. Save

Click the disk button in the toolbar. The mark next to the material's name disappears.

![The saved material](/docs/assets/materials/08-saved.png)

Whether a crate already placed in an open level updates immediately was not verified.

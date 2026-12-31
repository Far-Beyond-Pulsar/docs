---
title: "Web browsers"
description: "Build a WGPUI application as WebAssembly and open it in a browser that supports WebGPU."
order: 10
lastUpdated: "2026-12-31"
---

A WGPUI application can also run in a web browser. The code is compiled to **WebAssembly**, a format that browsers run, and drawn with **WebGPU**, the browser's access to the graphics card. This page builds the example that comes with WGPUI and names what is different on the web.

## Build the example

The example is in the folder [`wasm/hello_world`](https://github.com/Far-Beyond-Pulsar/WGPUI/tree/main/wasm/hello_world) of the WGPUI repository. It shows a few coloured boxes, a moving ball and a menu.

1. Install the tools with `rustup target add wasm32-unknown-unknown` and `cargo install wasm-pack`.
2. In the folder of the example, run `wasm-pack build --target web --out-dir pkg`.
3. Serve the folder with any local web server. A page that you open directly from the disk cannot load WebAssembly.
4. Open the address of the server in a browser that supports WebGPU, such as a recent version of Chrome or Edge.

On Windows, the script `serve.ps1` in the same folder does steps 1 to 3.

If the page stays black, open the browser's developer tools. The console says whether the browser could not provide WebGPU.

## What is different on the web

- The program is a library with the crate type `cdylib` instead of a program with `main`. The function that starts it is marked with `#[wasm_bindgen(start)]`.
- `std::time::Instant` does not work in the browser. The example asks the browser for the time instead.
- There is no file system, so load your data in another way.

## Known limits

- The example was only checked to compile for this page. It was not opened in a browser.
- The other examples in the WGPUI repository are for the desktop.

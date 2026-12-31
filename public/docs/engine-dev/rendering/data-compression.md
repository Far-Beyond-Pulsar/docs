---
title: "Texture and buffer compression"
description: "The rules for compressing textures and packing GPU buffers, what exists today and why neural texture compression is not built."
order: 53
lastUpdated: "2026-12-30"
---

Video memory is the first thing that a large level runs out of. A single texture of 2048 by 2048 texels takes 16 MiB when each texel is stored as four plain bytes. A material often has three such textures, and a level has hundreds of materials. Stored in the block format **BC7**, the same texture takes 4 MiB, and the graphics card reads it just as fast, because it decodes the format in hardware.

So why not compress everything? Because somebody has to undo it. The card decodes texture formats by itself. For any other data the shader has to do it, and then every shader that reads the data must know the trick. If one of them does not, it reads nonsense. Two examples show the two sides:

- **A texture in BC7.** The shader asks for a colour and gets a colour. It does not know that the texture is compressed. This is safe.
- **A mesh vertex with its normal packed into fewer bits.** The shader reads a number that is not a normal yet and has to unpack it. This is safe only if everyone who reads vertices uses the same unpack function.

This page sets out what may be compressed in GPU data, who is allowed to do it, what is compressed today and what has been proposed but not built.

## The rules

These are firm project rules. In one sentence each: whoever owns a buffer may pack it and must supply the function that unpacks it, and a texture may use any format as long as a shader cannot tell.

For **buffers**:

1. **SceneDB never packs, encodes or generates read functions.** It stores the element type it is given, and reading it is a plain generic buffer read. No SceneDB macro option, enum or registry applies to packing buffers.
2. **The owner of the component that writes the data and of the pass that reads it may pack it.** The packed layout is then their own row contract: they write it and unpack it.
3. **With other readers, the contract lives in the consumer's api crate**: the Rust element type, any vertex layout, one WGSL unpack snippet that others include (`//!use`), and layout tests on both sides. No copies. A layout change updates every writer and reader at once and deletes the old path.

For **textures**: shader declarations, bindings and sample calls stay as they are, and **every channel a sample returns is the channel it returns today**, up to the error of a lossy format. No channel is dropped, moved, replaced by a constant or left for the shader to rebuild. It is not decided whether an owner may choose otherwise for textures that it alone writes and reads.

## What exists today

| Data | Form |
|---|---|
| Material textures in video memory | BC7, or RGBA8 where the device lacks BC or a side is not a multiple of 4. They live in SceneDB and stream by mip (see [Texture streaming](/docs/engine-dev/memory/texture-streaming)). |
| Normal maps | A texture group may opt into BC5 by the user's choice. |
| Mesh vertices (`PackedVertex`, 36 bytes) | f32 position and first UV; second UV as f16; normal, tangent and vertex colour in 4 bytes each, packed by the meshes plugin. |
| Virtual-geometry pages | Quantised on the GPU and [coded without loss on disk](/docs/engine-dev/geometry/virtual-geometry). |
| Component rows and pools | Uploaded as handed in. |
| Packaged content | zstd blocks, then encrypted. A shipping package for a computer holds the source images and the [cooked textures](/docs/engine-dev/building/game-build#textures-ready-for-the-gpu). |

Normal mips keep the length of the mean normal in alpha, for specular anti-aliasing. This is why a normal map cannot use a 4-bit format and why BC5 loses information.

## Which texture formats keep the rule

| Texture | Allowed (bits per texel) |
|---|---|
| Alpha not 1 everywhere | BC7 (8), ASTC 4×4 to 8×8, RGBA8 |
| Alpha 1 at every mip | BC1 (4) or BC7 (8), ASTC, RGB8-class ETC2 |
| HDR, non-negative, alpha 1 | BC6H (8), ASTC HDR |

BC4, BC5, EAC one- and two-channel formats and R8/RG8 fallbacks are excluded, because a sample would return constants in the missing channels. This holds even where today's shaders read only red, since the guarantee would otherwise depend on every future reader. Do not pad or resize a texture to fit a block size: padding moves UVs and resizing changes what is sampled.

Because textures are already BC7, only textures that qualify for a 4-bit format could save further video memory, and only half of theirs. That should be measured before anything is built.

## Proposals that are not built

- **Compression declared on a component field**, for example `#[gpu(texture(content = Color, quality = Standard))]`. The field's GPU side would stay a `u32` slot in the place readers already look, with SceneDB choosing the format, encoding on a worker through an installed encoder and releasing on removal. Whether alpha is used would be measured, never declared.
- **Reporting compressed against uncompressed size** for textures in the VRAM Map.
- **A shared storage codec** (`Raw`, `Zstd`) between SceneDB's derived cache and the package format.
- **A packed mesh vertex**, owned by the meshes plugin with the contract in `helio-mesh-api`. Keeping f32 positions first avoids changing either acceleration-structure build; half floats for the first UV as well would give 32 bytes against 36. Its readers are the vertex layouts of six raster passes, two acceleration-structure builds, the ray shaders, the skinning shader (which has its own copy of the decode that must first move into a shared snippet), picking, thumbnails and the mesh file format.

Note that the `#[gpu]` derive in SceneDB silently ignores a field attribute it cannot parse, so a mistyped option compiles and does nothing. Making that an error should come before adding any new option.

## Why neural texture compression is not built

Neural compression stores a material's textures as small latent textures plus a small network. Every mode that saves video memory needs a decoder or a page lookup in the shader, which the texture rule forbids. The one allowed mode decodes at load time into ordinary block textures, which saves only stored and shipped bytes, at the price of a second lossy step, load time and a fast block encoder that does not exist here.

Cooked textures ship in packages, beside the source images. The recommendation is to measure the size of packages with them. If it is a problem, compare it with rate-distortion-aware block compression plus zstd. If neural compression wins clearly, it should be an optional plugin that reads its own asset and hands the existing texture path an ordinary block texture, with no change to shaders, Helio or SceneDB.

## Compression that faults on access is impossible

A shader cannot fault into engine code, and it computes addresses itself, so resident data must have a fixed rate. The only things the GPU decodes invisibly are hardware texture formats. Everything else must be restored before the shader can see it. To save resident buffer memory without packing, look at pool slack, holes left by unloads and per-scene duplicate pools; these are memory management problems, not compression.

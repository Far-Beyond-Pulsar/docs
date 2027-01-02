---
title: "One asset system: handles, processing and GPU residency"
description: "How components refer to assets by handle, and how SceneDB loads, shares and releases them."
order: 4
lastUpdated: "2026-12-31"
---

An *asset* is a file the project uses, such as an image, a material or a mesh. In Pulsar, a component that needs an asset does not load it itself. It names the asset and holds only its handle, and the database does the rest: it loads the file, runs the processor supplied by the code that owns that kind of asset, shares the result both in main memory and on the GPU, and releases it once nothing uses it. This page explains how that works, because every component that touches a file depends on it.

![The Files drawer showing the meshes, materials and texture made from an imported crate](/docs/assets/importing-models/04-files-models.webp)

*Native assets made from one imported model, in the Files drawer.*

The system is SceneDB's asset layer, the module `pulsar_scenedb::assets`. It provides reference counts for each world, loading on worker threads, quality tiers, priorities, memory budgets, reloading, a budget for the payload cache, `Residency<T>` for CPU-side forms of an asset and `derive_cached` for results cached on disk.

## Two crates and one picture

Two crates in a level use the same texture, `wood.png`. Follow the texture through its life.

1. Each crate's component stores an `AssetId`, which stands for "the image at this path". It does not open the file.
2. The database sees an id that it has no data for, and loads the file on a worker thread. It does this once, although two components ask.
3. The code that owns images gets the bytes, turns them into the form that the graphics card reads, and hands them back.
4. Both crates now show the same copy in video memory.
5. You delete one crate. The texture stays, because one user is left. You delete the other one, and the texture is released.
6. You save a new `wood.png` in a paint program. The database loads it again, and everything that uses it shows the new picture.

The author of the crate component wrote no code for any of this. That is the reason for the first rule below.

## The rules

The asset system rests on five rules.

1. **Components never load, encode or upload.** They store an `AssetId`, which identifies the asset.
2. **SceneDB does not know about types.** It runs whatever an asset's owner has registered. It never packs or decodes buffer data itself. The code that writes a buffer and the code that reads it own its layout, and a shader still reads an ordinary buffer.
3. **One source can have several GPU forms.** A GPU form is identified by the asset together with the *variant* its owner asks for. For an image, the variant is what the image is used for. The asset id stays the same.
4. **An asset may need other assets**, as a material needs its textures. These are references of exactly the same kind as a component's references, and they are loaded, shared, reloaded and released by the same rules. No loader decodes another asset itself, and no plugin keeps a reverse map of who uses what.
5. **Lifetime follows use.** A GPU form that no live asset or component needs is released. It follows that **whoever keeps a slot must also reference the asset the slot came from.**

Some things are deliberately outside this model: images compiled into the program (icons, the UV grid and the moon map), previews and viewers that exist only in the editor, and render targets and simulation buffers. None of these are project assets shared between components.

## Import errors

Every error that `asset_import` returns for a file names the file, the problem and what the user can do about it. An importer says what the user can do through `Importer::remedy`. Return `None` there for a problem that the importer knows nothing more about, and the service gives a general answer.

An importer can also tell the import window what an import would make. It returns `true` from `Importer::previews` and gives label and value pairs from `Importer::preview`, which reads and converts the source and writes nothing. The window calls it on a background task.

## GPU textures

GPU textures are held in a single table, `pulsar_scenedb::gpu::shared_textures`, whose operations are `acquire`, `holds` and `release`, using the types `TextureRequest` and `TextureImage`. Entries are keyed by the texture store, the asset and the variant. The table is shared per graphics device and, because it lives in the asset registries, by every plugin library. The crate `helio_component` supplies the texture processor, which chooses the format, cooks the data and applies the detail bias (see [Texture Streaming](/docs/engine-dev/memory/texture-streaming)). Mesh geometry is shared on the GPU in a different way, through an interned pool keyed by content.

## Assets that need assets

Some assets are built from others. An owner registers such a kind with `register_composer(kind, dependencies, compose)`. The world holds everything the payload needs as references, loads each one like any other asset, and then composes the parent on a loader thread once each need has either loaded or failed. It composes again whenever one of them changes.

A parent counts as `complete` when its needs are complete. When choosing what to load first, a need is ranked according to whatever needs it. A cycle of dependencies fails, and dropping a cached parent releases everything it held. The function `compose_asset_now` performs the same composition outside a world.

The compose step belongs to the *owner* of the asset, so a need does not name a particular GPU form. For example, a material's compose step prepares each of its textures for the use that the material graph makes of it, through `LoadedTexture::prepare`. The functions `needed_texture` and `collect_texture` record which uses each file is wanted for, so that the texture loader does not encode forms that nobody wants. That record is only an optimisation: whoever binds a texture still prepares anything that is missing.

Materials are a good example (they are registered through `AssetLoaderRegistration::compose`). The loader reads the material graph and names its textures, but decodes none of them. Textures load in a coarse version first, so a material appears quickly and then sharpens. Each texture's GPU copy follows the version of the texture, not of the material, so a texture that sharpens re-uploads only itself. A component and a material that show the same file share one slot.

## Assets that cannot be loaded

A mesh whose file was deleted leaves an object with nothing to see, and a missing material is drawn with a plain surface. Neither says what is wrong. The world therefore answers two questions, and the level editor shows the answers in the [Problems panel](/docs/engine-dev/foundations/problems).

- `World::failed_assets` lists the assets in use that failed to load, with the source and the reason of each. When a material fails because of its texture, only the texture is listed. The call is cheap and reads no component.
- `asset_users::objects_using` in `engine_backend::scene` finds the objects that use given assets, directly or through an asset that needs them. It walks the components of the world (`World::asset_users`), so call it off the frame thread.

Some entities hold an asset for several components at once. The meshes that draw with one material, for example, share an instance of it, and the instance belongs to no object. A plugin with such components submits an `AssetHolderRegistration` that says which of them use an instance. Without it, the asset is not listed for these objects. The meshes plugin has one. Voxel terrain does not yet.

## Release

An asset is in use while a component references it, or while an asset that is in use needs it. Once it has been out of use for the number of pumps set by `set_asset_release_delay` (120), the world's texture store gives back its slots by calling `shared_textures::release`. A *pump* is one pass of the asset system's update loop.

## Readers that stay outside the system

A few pieces of code read textures without going through this system, each for a reason.

| Reader | Why it stays outside |
|---|---|
| `materials/component/src/preview_program.rs` | It is the material editor's preview, which exists only in the editor. |
| `meshes/snapshot/src/renderer.rs` | It is the offline snapshot tool. |
| `sky/feature/src/sky_texture.rs` | It handles one panorama that the renderer feature owns and streams, and no components share it. Moving it into the asset system would mean the sky component naming a panorama asset whose GPU form is its floating-point mip chain. |

## What is not built

The following limitations remain.

- KTX2 and Basis textures and arrays of textures cannot be imported.
- There is no setting and no per-component option. The release delay is fixed at 120 pumps, the texture format and quality follow the graphics device, and no component can ask for its own.
- The function `resolve_slot_material` (in the meshes code, used for drawing outside a world's instances) can take texture slots in a world's store without holding a reference. If the same file was also referenced in that world and then fell out of use, the slot is given back while it is still being used.
- If a texture is wanted for a second use only after it has already loaded, it is encoded for that use by whoever composes or binds it. For a component, that is the frame thread.
- A material composes again each time one of its needs sharpens. A graph with five textures rebinds its users up to five more times while loading.
- Load time and video memory with coarse-first materials have not been measured.

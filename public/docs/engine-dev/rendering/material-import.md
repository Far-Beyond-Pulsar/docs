---
title: "Material graphs from imported models"
description: "How material graphs store textures and coverage, and how materials are built when a model is imported."
order: 6
lastUpdated: "2026-12-30"
---

When you import a model, the engine creates materials for it as **material graphs**: node graphs that are compiled into shader code and describe how a surface looks. This page explains how a material graph stores its textures, how it decides what parts of a surface are covered and which sides are visible, what the importer writes for each file format, and how glass, translucent leaves and other surface effects work.

## One file from start to finish

A model file and an engine describe surfaces in different words. The importer translates. To see what it has to decide, follow a file `tree.glb` with two materials, `bark` and `leaves`.

The bark is the simple case. It has a colour image, a normal map and a roughness value of 0.9. The importer writes a graph `tree_bark.material` with one texture node for each image, and puts 0.9 into the roughness input. The bark is solid and one-sided, so there is nothing more to say.

The leaves are flat pieces of geometry with a picture of leaves on them. Three things have to be right, and each of them has a section below:

| Question | What the file says | What the importer writes |
|---|---|---|
| The picture has gaps between the leaves. Are they drawn? | `alphaMode: MASK`, cutoff 0.5 | A **cut-out**: where the picture's alpha is below 0.5, nothing is drawn ([Coverage](#coverage)) |
| Is a leaf visible from below? | `doubleSided: true` | A two-sided material ([Sidedness](#sidedness-and-coverage-the-graph-does-not-state)) |
| Does the sun shine through a leaf? | Nothing, because glTF cannot say it | Nothing. You set it yourself ([Thin surfaces](#thin-surfaces-that-let-light-through-foliage-translucency)) |

If the first answer is wrong, each leaf is a solid rectangle. If the second is wrong, the crown of the tree looks empty from the ground. If the third is missing, leaves against the sun are black instead of glowing green.

The `.mesh` keeps the file's own answers as well. You can therefore replace a material with a graph of your own that says nothing about sides or gaps, and the leaves stay right.

## Material graph textures

A material graph can sample as many textures as it likes. Each graph material keeps its textures as a list of slots in the texture table, in the graph's own order (`materials_component::graph::texture_assets`). The list is stored in an interned variable-length pool called `material_graph_textures` (`helio_mats::MATERIAL_GRAPH_TEXTURES`). The material's texture data holds the offset of the list (`MaterialTextureData::graph_textures`), and the bind group of the texture table carries the pool after the entry buffer. In WGSL, `//!declare scene_texture_table` emits the function `material_graph_texture(list, ordinal)` to read it.

![The material editor with a texture sample node wired to the base colour of the output](/docs/assets/materials/01-material-editor.webp)

*A material graph that samples a texture.*

The five role fields on the material row are not the graph's storage. They hold only the textures that really play a role (`materials_component::graph::role_textures`): base colour or the cut-out mask, normal, packed roughness and metalness, emissive, and occlusion. These fields exist for readers that do not run the graph, namely depth and shadow cut-out, surface evaluation for rays and global illumination, and debug views.

## Coverage

Coverage means which parts of a surface are drawn and how solid they are. The graph decides how its material covers, and the alpha of the imported surface on the mesh slot does not stack on top of it.

| Graph output | Resulting material row |
|---|---|
| `opacity_mask` fed by a texture's alpha | Cut out below the `alpha_cutoff` property (0.5 when there is none) |
| Constant `opacity` below 1, or the `blend` property | Blended and drawn only in the transparent pass, with that opacity as alpha |
| Neither | Opaque, or cut out at the source's cutoff as described below |

## Sidedness and coverage the graph does not state

Each mesh slot keeps the imported surface of its source material (`SurfaceValues`, the slot's `surface` field in the `.mesh`). This records the source's sidedness (`double_sided`, from glTF `doubleSided`) and cut-out (`alpha_cutoff`, from glTF `alphaMode: MASK` and its cutoff). A graph material placed on the slot inherits these values where its own output says nothing:

- If `fragment_output` has no `double_sided` property, the row is two-sided when the source was. Setting the property to `false` or `true` overrides the source.
- If there is no `opacity_mask`, the material is not translucent, and it has a base colour role texture, the row cuts out by that texture's alpha at the source's cutoff.

In both the graph and the inherited case, a texture whose every texel is fully opaque cuts nothing out, so the row is not treated as a cut-out (`GraphMaterial::nothing_to_cut`, `LoadedTexture::is_opaque`). This matters because exporters also mark leaves that are modelled to their outline as `MASK`, and every pass would otherwise sample a texture only to reject no pixels.

Classic mesh drawers, virtual geometry and Clade all read the same material row, so they agree with each other. A `.mesh` imported before these fields existed reads as one-sided and opaque until it is imported again. Graphs generated by the current importer also state sidedness and coverage themselves, as described below.

## The double-sided switch

A material's sidedness has three states, saved as the `double_sided` property of the graph's output node:

- **From mesh** means there is no property, and the source surface decides.
- **On** makes the material two-sided.
- **Off** makes it one-sided.

Off and From mesh count as different keys for the impostor bake.

The material editor's Details panel shows the switch on the output node. Changing it is an ordinary graph edit, so it is undone and saved along with the graph. The file manager also offers it in the context menu when one or several `.material` assets are selected (through `plugin_editor_api::AssetSwitch`, a generic switch that plugins can provide). There the change is saved at once, so the level updates, and Ctrl+Z in the file manager takes the whole selection back in one step. An editor that is showing one of those materials takes the same state on its canvas. The `.mat` surface documents are not listed in the file manager and have no switch.

### Sidedness in USD files

In USD, `doubleSided` is an attribute of the mesh. It is false when not authored, and parent namespaces do not pass it down. The reader (`solid-usd`, in the Solid3D repository) puts the value on the material that the mesh draws. If two meshes share a material but disagree, each gets its own copy, and the second is named with the suffix `..._doubleSided` or `..._singleSided`. The import keeps the value on the mesh's slot and, when it is true, sets `double_sided` on the material graph it writes. A material that already exists is kept as it is. A material whose name suggests two sides but that has no authored attribute is listed in the Problems panel, in the same way as for FBX and OBJ.

## What the importer writes

![The import window for a glTF file, with scale, up axis, normal map and material generation settings](/docs/assets/importing-models/02-import-window.webp)

*The import settings of a glTF file. Generate materials is at the bottom.*

### glTF and GLB

glTF and GLB files describe their materials completely, so no images are guessed from file names. Each surface carries its constants (`plugin_editor_api::SourceFactors`) and alpha mode. Factors multiply their images (`color_tint`, `multiply`), or fill the input pins that have no image. The alpha mode `BLEND` becomes the `blend` property with the factor's alpha as opacity, `MASK` becomes a cut-out at the file's cutoff, and `OPAQUE` ignores the texture's alpha. `doubleSided` becomes the `double_sided` property.

There is one special case. A `BLEND` surface with a factor alpha of 1 whose base colour is a stencil (solid parts, with more fully clear texels than partly clear ones, as in foliage) is imported as a cut-out at 0.5. A surface without any image still gets its own material.

### FBX and OBJ

For other formats, missing texture roles are filled from images named after the material or model, and a packed roughness and metalness map counts for both roles. A base colour with holes in its alpha is imported as a cut-out.

FBX and OBJ files do not state sidedness, so their materials are one-sided. A material name that suggests otherwise, such as `Leaves.DoubleSided`, sets nothing by itself. Instead, the import lists the material in the Problems panel, whose "Make double-sided" button saves `double_sided` on its output node. A re-import keeps the graph.

### Materials shared between meshes

A source file that is split into several meshes gets **one material per source material**, named `<model>_<material>.material`, and it is assigned to every mesh slot that draws it. This works because `asset_import` runs companion generation once per source.

A glTF file imported before mesh slots kept sidedness can be repaired by importing it again. The mesh is rewritten, its material assignments and graphs are kept, and the graphs then inherit the values.

### Not imported

- Images that are read from a third or later UV set are read from set 0 instead, with a warning, because a mesh stores two sets.
- Normal scale and occlusion strength are not imported.

## Glow that does not light the scene

A material with non-zero emission, or a graph that feeds `emissive_color`, is a light source. Its row carries the flag `FLAG_EMITS`, and the ray-traced scene built for meshes gives each section that uses it an emitter slot. The switch `emissive_lights_scene`, true by default, turns this off. A graph sets it on its output node (**Emissive Lights Scene** in the Details panel). A `.mat` surface document has a field of the same name, which you change by editing the file because it has no editor. A graph that says nothing keeps the value of its source surface.

When the switch is off, the row carries `FLAG_GLOW_ONLY` instead of `FLAG_EMITS`, with these effects:

- There is no emitter slot, so the surface gives no direct light.
- There is no bounce light either. A `SurfaceDetail::Diffuse` hit (global illumination probes, the radiance cache and diffuse bounces) reads no emission from it, on meshes and on voxels. Keeping the emission there would still light the scene, only noisily, because an unlisted emitter is found by chance.
- The surface still glows on screen and blooms, and full-detail hits such as reflections still see the glow.

The path-traced reference view ignores the switch. It traces full-detail hits for every bounce, so it shows the physically correct result.

## Glass (specular transmission)

A graph is glass when its output sets `specular_transmission`, a value from 0 to 1 that corresponds to glTF `KHR_materials_transmission`. The other glass properties are:

| Property | Meaning |
|---|---|
| `ior` | Index of refraction, 1.5 by default |
| `thickness` | Thickness in mesh units, where 0 is a thin wall |
| `attenuation_color`, `attenuation_distance` | Absorption from `KHR_materials_volume`; without them the glass is clear |
| `specular_transmission_texture` | A texture whose red channel scales the transmitting share per texel |

None of these is a shader pin, so other graphs compile exactly as they did before.

The importer writes these properties from the glTF extensions (`helio_asset_compat::gltf_materials`, the companion's `add_coverage`), together with `blend` and the source's own opacity (alpha 1 for opaque glass). The transmission texture is imported as an image with the role `SourceImageRole::Transmission`. Volume absorption is not baked into the base colour.

Some programs load a glTF or GLB file directly, without importing it, such as the example `interior_walk`. They call `helio_asset_compat::load_scene_file`, which reads the same extensions and puts the glass on the material rows, so a window in such a scene is see-through as well. It reads the values only: a directly loaded file does not use `specular_transmission_texture`.

The material row carries the glass data (`helio_mats::MaterialGlass`, `FLAG_SPECULAR_TRANSMISSION`, `class_params[1..3]`, and the index of refraction in `roughness_metallic[2]`), which WGSL reads as `material_glass`. The share for each texel comes from the graph (`material_graph_transmission`).

Glass is drawn and lit as follows:

- The transparent drawer (`helio-pass-transparent`) runs the material's own template and graph, and draws the glass refracted, tinted and absorbed over the opaque scene. See the Transparency section of [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph).
- The ray-traced scene treats glass as sheets. Probe and reflection rays pass through it, while shadow rays and the sun are tinted (`MaterialGlass::shadow_transmittance`). The setting `transparency.opaque_shadows` makes glass block the sun instead.
- Shadow maps tint by the surface only, unless the shadow setting "Glass Shadow Thickness" (`pulsar.lights`, `ShadowSettings::glass_thickness`, off by default) is on. When it is on, the shadow maps also absorb light according to the metres crossed, measured from the casters' faces in a second layer of the transmittance atlas (`shadow_transmittance.wgsl`, `fs_thickness`; read by `budget_glass_tint`). The measurement and lookup work for every reader of the shadow maps (deferred, forward, fog and the atlas tracer). Traced shadows do not have it. The result is wrong for meshes that are not closed, including a window made of a single quad, and a receiver between two panes takes the absorption of both volumes.

Two things are not imported: the thickness texture (the drawer measures the thickness of the body from its back faces), and the UV transform and UV set of the transmission texture.

## Thin surfaces that let light through (foliage translucency)

A leaf is a thin two-sided surface that lets some light through. A material graph declares this with the output node's `transmission` property, from 0 to 8 (`materials_component::graph::TRANSMISSION`, `helio_mats::TRANSMISSION_MAX`). The value is the light that leaves one side after arriving on the other, as a multiple of the base colour. A leaf's colour is dark and it can pass several times its colour, so the frame bounds the value by energy and not by the colour: colour plus transmitted light is at most one in each channel (`surface_transmission_bound`). A value of 1 is a real leaf or blade at its natural colour, which passes about as much light as it reflects.

Like `blend` and `alpha_cutoff`, this is a property and not a shader pin. A graph without it compiles to the same source as before, so its pipelines and the cached impostor atlases of its meshes stay valid. The editor has no field for it: an importer sets it, or you set it in the saved graph (`shader_graph_save.json`, under the output node's `properties`).

A transmitting graph is used as follows:

- The graph's override body becomes the frame's two-sided surface (`SURFACE_FLAG_TWO_SIDED`, `subsurface_color = albedo * share`; `helio_mats::radiant::GRAPH_TRANSMISSION_BODY`). Deferred lighting therefore lights the back of the leaf with each light's own shadow and with the through lobe of the BSDF (the scattering function), which is a Lambert response on the far side (`surface_bsdf.wgsl`).
- The row carries the share (`class_params.x`) with `FLAG_TRANSMISSIVE` (`1 << 12`). `material_transmission` reads it for every reader that cannot run the graph: a ray hit, the voxel drawer and the impostor bake. The bake keeps the share in the fourth channel the atlas already had (`BakeResult.transmission`). A transmitting graph's atlas has a different identity, so it is baked again once.

The view-dependent forward-scatter lobe that other engines use for foliage is not built. The lobe stays Lambert, which the energy test requires.

The importer does not write this property yet. glTF carries no thickness, and a rule based only on the alpha stencil would turn every cut-out texture, including fences and chain link, into a leaf. A project therefore sets the property on the materials that are foliage.

## Surface response in a graph

- A graph's `normal_map` node decodes on the mesh's tangent frame (`material_graph_normal_map` in `material_surface.wgsl`), which is the same decoding as for a material's own normal map, in every stage: raster, virtual geometry shading, impostor baking and ray hits. The derivative-frame helper from PSGC (the engine's shader graph compiler) is removed when the graph is adapted (`graph::use_mesh_normal_frame`).
- A graph's roughness passes through `specular_aa_roughness`, which accounts for the spread of the normal map and the turn of the geometric normal to reduce specular aliasing.
- Materials add these nodes (`graph_nodes.rs`): `detail_normal` (overlays a tiled detail normal map, with slopes adding), `micro_roughness`, `instance_color`, `instance_roughness` and `grazing_gloss`. Their defaults are modest and apply to an amount that is not wired. The per-instance nodes vary only where the drawer sets `material_instance_key`, which today is virtual geometry shading.
- When the importer treats a blended base colour as a foliage stencil, it adds `grazing_gloss` and `instance_color`.

## Thin bevels seen from far away

A **facet** is a flat part of a mesh with one normal, such as the strip that a bevel leaves along an edge. Once a facet is narrower than a pixel, a pixel whose centre lands on it would show its whole highlight, and the next pixel would show none of it. A dark metal model would then be covered in white dots.

Specular anti-aliasing prevents such dots by making a surface rougher where its normal turns within a pixel. The shader sees that turn in the triangle it draws, and a flat facet shows none. The meshes plugin therefore measures each facet in advance, and the shaders read the result:

- **What is stored.** `mark_facets` (`helio_mesh_api::facets`) gives each vertex one byte. The byte holds the width of the vertex's facet, to the nearest power of two, and how far the surface turns at the facet's sides. It lies in the top byte of `PackedVertex::normal`, which was free, so a vertex takes no more memory.
- **When it is stored.** The importer marks a mesh when it writes the `.mesh`. A `.mesh` from before version 7 is marked when the engine reads it, so you do not have to import a model again. Virtual geometry made before the change is made again by itself.
- **How it is drawn.** `mesh_facet_turn` (`facets.wgsl`) compares the stored width with the size of the pixel on the surface. A facet that is two pixels wide or more keeps the roughness of its material, and so its highlight. The facet reaches its full widening at one pixel, and gains more as several facets share a pixel. The drawer passes the result to the material in `specular_aa_facet_turn`.

Smoothly shaded bevels store 0, because their normals already turn across the triangle.

Some surfaces do not use the byte yet. Ray hits, impostor atlases and volume cells ignore it. A mesh that a program builds while it runs has facets only if the program calls `mark_facets`.

## Related pages

- [Preparing assets](/docs/engine-dev/rendering/asset-preparation)
- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)

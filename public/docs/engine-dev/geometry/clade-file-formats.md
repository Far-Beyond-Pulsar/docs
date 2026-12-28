---
title: "Clade file formats"
description: "The plant source, cooked plant, composed plant and edit layer files, their layouts, limits and storage rules."
order: 51
---

A [Clade](/docs/engine-dev/geometry/clade) plant moves through three binary files. The source (`.plantsrc`) is what an artist or a tool provides. The cooked plant (`.clade`) is the source with a chain of geometry levels for every piece. The composed plant (`.cladevg`) is the form the renderer loads. All three are little-endian, end with an FNV-1a 64 checksum of everything before it, and are written to a temporary file that is then renamed into place.

Nothing is ever expanded. A plant with tens of millions of triangles on screen is a few megabytes on disk, because each part is stored once.

## The source: `.plantsrc`

The source is defined in `helio_clade_format::source`. It has three levels, which is how plant libraries and generators author plants:

- **Meshes** (also called pieces) are geometry in their own space, where each triangle names a material.
- **Prototypes** are meshes placed in the prototype's space. A branch with its leaves is one bark mesh placed once and a few leaf meshes placed hundreds of times. A trunk is a prototype of one mesh.
- **Placements** are prototypes placed in the plant's space.

The layout is as follows.

| Bytes | Content |
|---|---|
| 32 | Magic `MPSR`, version u32, flags u32 (0), four u32 counts (materials, meshes, prototypes, placements), one reserved u32. |
| Per material | Role u32 (solid or foliage), flags u32 (`ALPHA_TESTED` 1, `TWO_SIDED` 2, `OPACITY` 4), alpha cutoff f32, linear base colour as 3 f32, name (u32 length and UTF-8), albedo path (u32 length and UTF-8, relative to the file's folder, may be empty). With `OPACITY`: width u32, height u32 and that many bytes. |
| Per mesh | Vertex count u32, triangle count u32, vertices (position, normal and uv, 8 f32), triangles (3 indices and a material, 4 u32). |
| Per prototype | Piece count u32, then pieces (mesh u32 and a transform of 12 f32). |
| Per placement | Prototype u32 and a transform of 12 f32. |
| 8 | Checksum. |

A transform is the rows of a 3x4 matrix that acts on column vectors, so a point in world space is `m * [p, 1]`. A negative determinant is a mirror image and is kept as authored.

The version is 1, or 2 when a material holds an opacity image. Decoding checks the magic, version, size, checksum and every index. A source is the user's own asset, so no disk budget ever deletes it, but each file is limited to 512 MiB (`MAX_SOURCE_BYTES`), both when writing and when reading.

## The cooked plant: `.clade`

The cooked file is defined in `helio_clade_format::cooked`. It keeps the source's three levels and adds, for every mesh, a chain of levels from finest to coarsest. Bark meshes made of several disconnected pieces are split into one mesh per piece, so a branch becomes its individual twig tubes and limbs, and each piece makes its own level and thinning decisions.

| Bytes | Content |
|---|---|
| 48 | Magic `MPLT`, version u32, cook revision u32, plant word u32, source hash u64, options hash u64, four u32 counts (materials, meshes, prototypes, placements). |
| Per material | As in the source. |
| Per mesh | Vertex count u32, level count u32, bounding sphere centre (3 f32) and radius f32, tube radius f32 (0 if not a tube), vertices (8 f32 each), then per level: error f32, grow f32, widen f32, triangle count u32 and the triangles (4 u32 each). |
| Per prototype | Piece count u32 and the pieces. |
| Per placement | Prototype u32 and a transform of 12 f32. |
| 8 | Checksum. |

The fields of a level mean the following:

- `error` is how far the level deviates from level 0, in the mesh's own units, including any enlargement.
- `grow` enlarges foliage about the mesh's centre so that it covers the same area as before simplification.
- `widen` multiplies the radius of a bark tube, moving each vertex along its normal, so a thinner simplified tube is not drawn too narrow. Growing bark about its centre would move branches, which is why tubes are widened instead.

A level's mesh may have more vertices than level 0 uses, because re-meshed tubes and leaf outlines bring their own. A reader that derives a shape from a mesh must read level 0's vertices only.

The **plant word** records what the cook chose for this one plant (see [per-plant tuning](/docs/engine-dev/geometry/clade-cooking)). It is made of integers only, so no graphics card needs 16-bit float support to read it.

| Bits | Meaning |
|---|---|
| 0 to 8 | Leaf enlargement exponent. |
| 9 to 17 | Twig enlargement exponent. |
| 18 to 19 | Twig growth cap: 0 is the project setting alone, then 4, 8, 16. |
| 20 to 22 | Foliage thinning size: 0 is the setting alone, then 2, 1.75, 1.5, 1.25 pixels. |
| 23 to 24 | Twig thinning width: 0 is the setting alone, then 1, 0.75, 0.5 pixels. |
| 25 to 26 | Leaf growth cap: 0 is the setting alone, then 4, 6, 8. Only an edit layer sets this. |

Exponents are stored on a grid of 1/256 between 0.5 and 1.5. The code is the grid index XOR 128, so an exponent of exactly 1 is stored as 0, and a word of 0 means "the settings alone".

The format version is 4. A file of any other version is refused when decoding and counts as stale when peeked, so it is cooked again. A file may be at most 256 MiB (`MAX_ASSET_BYTES`).

## The composed plant: `.cladevg`

The composed file is written by `meshes_component::clade_vg`. It holds what the virtual-geometry passes need:

- Per material, whether it is foliage.
- Per placement, its prototype, transform, thinning rank offset, bounding sphere, coarsest error and the share of the sky that the crown hides from it.
- Per prototype, a content id, triangle and root cluster counts, its part rows (48 bytes each) and its `.vgeo` cluster asset.
- The **proxy**, if there is one: the whole plant merged and simplified into one small asset, with its error, the screen width under which it is used, and its crown occlusion.
- The **mean look**: the average albedo, coverage, normal and visibility of the plant in the 64-byte row layout that far points use for impostor atlases, followed by the covered share in eight height bands.
- Optionally, the number of triangles drawn at the hand-over (tagged `HAND`), and the edit layer's section overrides and options hash (tagged `LAYR`).

The header is the magic `CLVG`, the version, the source hash, the two cook revisions and the counts of materials, prototypes and placements. The format version is 8. Since version 8, a leaf that is cut out by its texture hides only what its solid part covers. The version is part of every prototype's content id, so an old cluster asset is never mistaken for a new one. A value of zero for a placement's sphere or error means "not known", and nothing may be culled because of it.

## When a plant is cooked again

A plant is current, and nothing is cooked, only when both cooked files match all of the following.

| Input | `.clade` | `.cladevg` | It changes when |
|---|---|---|---|
| FNV-1a 64 of the `.plantsrc` bytes | yes | yes | The source is written with different bytes. |
| `helio_clade_build::cook::COOK_REVISION` | yes | yes | A build changes the Clade cook. |
| Options hash combined with the edit layer's hash | yes | yes | An edit or override in `.plantedit` changes what is cooked. |
| `helio_vg_build::COOK_REVISION` | no | yes | A build changes the virtual-geometry cook. |
| File format version | yes | yes | A build changes a format. |

No project setting is part of the key. Settings choose levels while drawing and never change what is cooked, so two projects with the same source can share cooked files by copying them. When only the `.cladevg` is stale, the job reads the stored `.clade` and rebuilds only the composed form.

If you change the cook so that its output differs, you must raise the matching revision. Otherwise old files are read as current.

## The edit layer: `.plantedit`

A `.plantedit` file is an optional JSON file beside the source, at most 16 MiB (`helio_clade_build::layer`). It can hold edits to placements, per-plant tuning overrides and material overrides. The editor no longer writes it, but the cook still reads it.

A placement is identified by a key made from its prototype's content hash and its transform rounded to a grid (0.1 mm for position and 1e-4 for the rest), not by its index. An edit whose placement no longer exists is logged and never dropped silently.

Two overrides are commonly written by hand or by the species panel:

```json
{ "overrides": { "max_boost": 6, "twig_px": 0.75 } }
```

`max_boost` (4, 6 or 8) lets foliage survivors grow larger so that fewer are drawn. `twig_px` (1, 0.75 or 0.5) changes the width under which twigs are thinned.

## Where the files live

The cooked files sit beside the source: `beech_B.plantsrc` gives `beech_B.clade`. They are part of the project, ship with it and are rewritten in place, so they never accumulate. A game pairs a mesh with a source by name: `beech_B.mesh` uses `beech_B.plantsrc`.

If the asset folder cannot be written, the files go to `.pulsar/cache/clade/` instead. The same folder holds all derived plants (see [Cooking a Clade plant](/docs/engine-dev/geometry/clade-cooking)), with at most five files per mesh: the source, the cooked plant, the composed plant, the cook report (`.cladereport`) and a stamp (`.cladederived`, at most 16 KiB). The whole cache is held to 8 GiB and 1,024 files after every save (`meshes_component::clade_store::CACHE`), which is about 200 derived plants. The oldest idle files are removed first and are made again when needed.

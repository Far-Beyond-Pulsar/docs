---
title: "Stored foliage file format"
description: "The binary layout of a .foliage file, the plant record forms, versions and limits."
order: 56
lastUpdated: "2026-12-31"
---

The plants of a [foliage volume](/docs/engine-dev/geometry/foliage-volumes) that are kept one by one are stored in a binary `.foliage` file beside the level, or anywhere in the project. The format is defined in `helio_foliage_api::stored_file` and `stored_record`. A file is used instead of level data because records are packed to 16 bytes and the GPU can read them directly, without expanding them into wide rows. Shaders decode them with `STORED_SNIPPET`, and the cull, the impostor vertex shader, the shadow caster cull and the proxy rule all share that one decoder.

The asset loader (kind `pulsar.foliage.stored`) decodes the file on a worker, and the component binds the result into GPU columns (`foliage_stored_instances`, `foliage_stored_cells`, `foliage_stored_types`). The frame thread only takes the finished result, so loading trees never costs a frame. The columns are interned by content, so two volumes of one file share memory.

The size of the file follows from one decision. An ordinary transform needs a position, a rotation and a scale, which are 40 bytes or more. A tree does not need all of that. It stands upright or leans a little, one number is enough for its size, and its position is known well enough as a place within its cell. That fits into 16 bytes, so four million trees take 64 MB. The sections below say how the bytes are used.

## Layout

All values are little endian, in this order:

1. **Header**, 32 bytes: magic `PULFOLI\0`, version, cell edge, then type, cell and record counts and the length of the head.
2. **Type table**: one entry per plant type.
3. **Counts**: how many plants there are of each type, a `u32` each.
4. Zero padding to a multiple of 16.
5. **Cell table**: 32 bytes per cell.
6. **Cell checksums**: the FNV-1a 64 of each cell's records.
7. Zero padding, then an FNV-1a 64 checksum of everything before it. The head ends here, on a multiple of 16.
8. **Instance records**: 16 bytes each, stored so they can be handed to the GPU unchanged.

Everything before the records is the head. It can be read and checked without the rest of the file (`decode_head`), and it says where the records of each cell are (`StoredHead::cell_range`). Any cell can then be read and checked on its own (`StoredHead::decode_cell`). A packaged game uses this to [load plants by distance](/docs/engine-dev/geometry/foliage-volumes#loading-by-distance). The editor reads the whole file.

A cell with a wrong checksum is reported with its number and place. Reading the whole file refuses all of it if one cell is damaged, because a layer that was opened without some of its plants would lose them at the next save.

A cell is a square of ground, 128 m on a side by default, covering `coord * edge` to `(coord + 1) * edge`. Its entry holds the grid coordinate, the first record slot, the plant count, the lowest and highest base height and the highest point of any plant in it. The cull tests the cell's box before it looks at any plant. The plants of a cell are contiguous and sorted by type.

Precision is 2 mm in x and z over a 128 m cell, 0.24 degrees of tilt and 0.05% of scale.

## Versions

| Version | Type table entry | Cells |
|---|---|---|
| 1 | mesh, material overrides (JSON), radius, height | upright plants |
| 2 | a plant kind id (text), a blob length (`u32`), then the blob | upright plants |
| 3 | as version 2 | may use the other record forms |
| 4 | as version 2 | as version 3, with a checksum of their own |

The only kind read today is `mesh`, whose blob is a version 1 entry, so a version 1 file reads as mesh plants. **A file with an unknown kind is refused.** The writer emits version 4. Files of versions 1 to 3 have a zero word in place of the length of the head, no counts and no cell checksums, and one checksum of the whole file at its end. They are read whole and become version 4 when they are next saved. An engine from before version 4 refuses the new files.

## Record forms

How a plant may be turned is a property of its cell, held in the top two bits of the cell's `first` field. A plant's index is that of its first 16-byte slot.

| Form | Bytes | Holds | Used for |
|---|---|---|---|
| `Tilted` | 16 | yaw, then tilt x and tilt z up to 30 degrees (`Rx * Ry * Rz`), one scale | upright plants, and every file written before the forms |
| `Slope` | 16 | the same fields in the level's rotation order (`Ry * Rx * Rz`) | cells with leaning plants |
| `Free` | 32 | any rotation, stretch or mirror: the axes of a `helio_mesh_api::MeshInstanceRecord` at 1/32767 of the longest | plants leaning more than 30 degrees, stretched by more than 0.5% or mirrored |

`Tilted` applies the tilts outside the yaw, so at a yaw of 90 degrees both tilts turn the plant about the same axis and a plant on a slope cannot lean sideways at all. It remains readable but is no longer written for leaning plants. Free plants are placed in a cell of their own with the same coordinate, so only they pay for the second 16-byte slot. A third 24 or 28 byte record was rejected: position, type, seed and a stretch bound take 12 bytes and a matrix with stretch and mirror at least 14, and a pool indexed in 16-byte slots cannot use the saving.

A plant's bounding sphere, wind lean and far-point rectangle follow its own up axis (`stored_up`); those of a `Tilted` cell stay vertical, so old files draw and cull as before. Cells with leaning or hanging plants are culled with an extra margin on every side (`stored_cell_margin` and `stored_cell_lean`; picking uses `StoredCell::margin`).

## Limits

| Limit | Value |
|---|---|
| Cells per layer | 32768 (`MAX_CELLS_PER_LAYER`); a file with more fails to load |
| Layers in view | 64 (`MAX_LAYERS`) |
| Visible plants listed | 4,194,304 (`VISIBLE_CAPACITY`) |
| Near plants listed | 1,048,576 (`STORED_NEAR_LIST_CAPACITY`) |
| Edited plants per volume | 1,000,000 |
| Draw distance | 65,535 m |

Mirrored plants of a volume without virtual geometry draw as impostors at every distance, because the classic near drawer has one triangle winding per draw. Impostor atlases hold views from above by default, so a plant seen from under its base (a hanging one seen from above) shows the nearest view available; levels with many such plants should set `impostors.bake_views_from` to `sphere`. The ground-conforming near rows leave plants that lean more than 45 degrees alone.

Grass and other ground cover are never stored; they are placed on the GPU around the camera.

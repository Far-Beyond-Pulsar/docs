---
title: "Mesh instance sets"
description: "Drawing one mesh millions of times from a binary file of placements."
order: 3
lastUpdated: "2026-12-30"
---

A large level may place the same piece, such as a rock or a plank, hundreds of thousands of times. Giving each copy its own object in the scene would cost far too much memory and processing time. **Mesh instance sets** solve this. A single component, `InstancedMeshComponent` (from the plugin `pulsar.meshes`), draws a mesh many times from a binary file of transforms, with no scene object, component or CPU row for each copy. It was made for levels with hundreds of thousands to millions of placed pieces drawn with [virtual geometry](/docs/engine-dev/geometry/virtual-geometry), which draws large meshes as small clusters of triangles at whatever detail the screen needs.

This page describes the file format, the component, how the renderer draws the sets, what it costs, the settings and the limits. A short Python writer for the file format is included.

Compare the two ways for a town with 300,000 roof tiles, all the same mesh. As objects, each tile has a name, a transform, a component and rows on the GPU. As a set, all tiles together are one object with one component, and each tile is one short record in a file: where it is, how it is turned and how large it is. The price is that a single tile is not an object any more. You cannot select it in the Hierarchy or give it a script.

## The file

A set of placements is stored in a `.meshinstances` file (version 2, little endian). One file holds any number of **sets**, where a set is the placements of one mesh with one choice of materials. A component names the file and one set in it. Version 1 files, which were JSON written by an earlier importer, are refused with a message asking you to import the source again. Nothing ever placed them.

A file consists of a header, a table of sets, a list of cells, a list of records and the names.

### Header

The header is 64 bytes long.

| Offset | Type | Field |
|---|---|---|
| 0 | 8 bytes | The magic value `PULMINS\0`. |
| 8 | u32 | Version, 2. |
| 12 | u32 | Number of sets. |
| 16 | u32 | Number of cells in all sets. |
| 20 | u32 | Number of records in all sets. |
| 24 | u64 | Byte offset of the set table (a multiple of 8). |
| 32 | u64 | Byte offset of the cells (a multiple of 32). |
| 40 | u64 | Byte offset of the records (a multiple of 32). |
| 48 | u64 | Byte offset of the names. |
| 56 | u32 | Number of bytes of names. |
| 60 | u32 | 0. |

### Sets

Each set entry is 32 bytes and holds these fields:

- `name_offset u32`, counted from the start of the names.
- `name_length u32`, in UTF-8 bytes. The name is the mesh's path relative to the folder of the file itself, or empty.
- `first_cell u32` and `cell_count u32`.
- `first_record u32` and `record_count u32`.
- `custom_at u32` and `custom_floats u32`. These reserve room for real data per instance: an optional side column of `custom_floats` f32 values per record, in the order of the records, starting `4 * custom_at` bytes into the file. No reader uses it yet. Write 0 and 0; a reader ignores a column it does not know.

Sets follow one another: set *i+1* starts where set *i* ends, in both cells and records.

### Cells

A **cell** groups nearby records so that they can be culled (skipped when not visible) together. Each is 32 bytes: `min f32 x3`, `first u32`, `max f32 x3`, `count u32`. The box covers the *positions* of the records, not the extent of the mesh. `first` is the index of the first record counted **from the set's first record**, and `count` is between **1 and 64**. The cells of a set follow one another and cover all its records. The records in a cell must be close to each other: sort them by the Morton order of their positions and then cut every 64. The cell is the unit by which the renderer culls.

### Records

Each record describes one instance in 32 bytes.

| Offset | Type | Field |
|---|---|---|
| 0 | f32 x3 | Position in the component's object space, in metres. |
| 12 | i16 x9 | The three columns of the 3×3 matrix (x axis xyz, y axis xyz, z axis xyz), each stored as `round(value / 2^e * 32767)`. |
| 30 | i8 | `e`, the smallest integer such that every absolute value is at most 2^e (from -126 to 127). |
| 31 | u8 | The instance's random value from 0 to 255, which keys a material's variation between instances. Derive it from the piece itself (for example a hash of its position) and not from its place in the file. |

A point of the mesh is placed in the world by `p_world = object * (M * p_mesh + position)`. Any affine matrix fits, including rotation, stretch, shear and mirroring (a negative determinant). The error of a stored value is at most 1.6e-5 of the power of two of the largest value, which is under 0.7 mm at 20 m from the pivot of an unscaled piece.

### A writer in Python

The following writer uses numpy. `sets` is a list of `(name, positions (n,3) float, matrices (n,3,3) float with the axes in COLUMNS, randoms (n,) uint8 or None)`.

```python
import numpy as np

def morton(p):
    lo, hi = p.min(0), p.max(0)
    q = ((p - lo) / max((hi - lo).max(), 1e-9) * 0x1fffff).astype(np.uint64)
    def spread(v):
        for shift, mask in ((32, 0x1f00000000ffff), (16, 0x1f0000ff0000ff), (8, 0x100f00f00f00f00f),
                            (4, 0x10c30c30c30c30c3), (2, 0x1249249249249249)):
            v = (v | (v << np.uint64(shift))) & np.uint64(mask)
        return v
    return spread(q[:, 0]) | (spread(q[:, 1]) << np.uint64(1)) | (spread(q[:, 2]) << np.uint64(2))

RECORD = np.dtype([("position", "<f4", 3), ("axes", "<i2", 9), ("exponent", "i1"), ("random", "u1")])
CELL = np.dtype([("min", "<f4", 3), ("first", "<u4"), ("max", "<f4", 3), ("count", "<u4")])

def random_of(positions):
    w = np.asarray(positions, "<f4").view("<u4").astype(np.uint64).reshape(-1, 3)
    h = (w[:, 0] * np.uint64(0x9e3779b1)) & np.uint64(0xffffffff)
    for k in (1, 2):
        h = ((h ^ (h >> np.uint64(15)) ^ w[:, k]) * np.uint64(0x85ebca6b)) & np.uint64(0xffffffff)
    return ((h ^ (h >> np.uint64(16))) & np.uint64(0xff)).astype(np.uint8)

def write_meshinstances(path, sets):
    table, cells, records, names = [], [], [], b""
    cell_total = record_total = 0
    for name, positions, matrices, randoms in sets:
        order = np.argsort(morton(np.asarray(positions, "f8")), kind="stable")
        p = np.asarray(positions, "<f4")[order]
        axes = np.asarray(matrices, "f8")[order].transpose(0, 2, 1).reshape(-1, 9)  # x axis, y axis, z axis
        assert len(p) and np.isfinite(p).all() and np.isfinite(axes).all()
        largest = np.maximum(np.abs(axes).max(1), 2.0 ** -126)
        mantissa, exponent = np.frexp(largest)             # largest = mantissa * 2^exponent, mantissa in [0.5, 1)
        exponent = np.clip(exponent - (mantissa == 0.5), -126, 127)
        r = np.zeros(len(p), RECORD)
        r["position"], r["exponent"] = p, exponent
        r["random"] = random_of(p) if randoms is None else np.asarray(randoms, np.uint8)[order]
        r["axes"] = np.rint(axes / np.exp2(exponent.astype("f8"))[:, None] * 32767)
        starts = np.arange(0, len(p), 64)
        c = np.zeros(len(starts), CELL)
        c["min"], c["max"] = np.minimum.reduceat(p, starts), np.maximum.reduceat(p, starts)
        c["first"], c["count"] = starts, np.minimum(64, len(p) - starts)
        text = name.encode()
        table.append((len(names), len(text), cell_total, len(c), record_total, len(r), 0, 0))
        names += text; cells.append(c); records.append(r)
        cell_total += len(c); record_total += len(r)
    sets_at, cells_at = 64, 64 + 32 * len(table)
    records_at = cells_at + 32 * cell_total
    names_at = records_at + 32 * record_total
    with open(path, "wb") as f:
        f.write(b"PULMINS\0" + np.array([2, len(table), cell_total, record_total], "<u4").tobytes()
                + np.array([sets_at, cells_at, records_at, names_at], "<u8").tobytes()
                + np.array([len(names), 0], "<u4").tobytes())
        f.write(np.array(table, "<u4").tobytes())
        for part in cells + records: f.write(part.tobytes())
        f.write(names)
```

## The component

| Property | Meaning |
|---|---|
| `mesh_asset` | The `.mesh` file, relative to the project. |
| `material_slots` | Materials as for a `StaticMeshComponent` (JSON). Empty means the mesh's own materials. Whether a surface is two-sided is decided by the material. |
| `instances` | The `.meshinstances` file, relative to the project. |
| `set` | Which set in the file, where 0 is the first. |
| `virtual_geometry` | Draw the mesh's clusters (on by default). When off, or for a mesh that cannot be virtual geometry, the classic path is used. |
| `cast_shadows` | On by default. |
| `receives_decals` | On by default. When off, no decal paints the set's placements (`MESH_SET_NO_DECALS`). A group of placements that differs in this setting must be a separate set. |
| `reverse_culling` | Show the faces that point away from the camera instead of those that point towards it (off by default). A mirrored placement in such a set shows its own faces again. Normals remain those of the mesh. |
| `fade_start`, `draw_distance` | Distances in metres from the camera to an instance's bound. The instance dissolves from the first to the second and is not drawn beyond the second. If they are equal, or the start is beyond the end, the cut is hard. A `draw_distance` of 0 means never cut. The shadow ends at `draw_distance` without a dissolve. |

## How it works

### Ownership

All of this belongs to the meshes plugin. The file, the record and the GPU rows with their shader code (WGSL) are in `helio-mesh-api` (`instance_sets`). The component, loader and memory management are in `meshes_component`, and the render passes are in `helio-pass-instance-sets`. The core of Helio, the renderer, knows nothing about instance sets. The mesh itself is held by the existing holder for owners without objects (`OwnedGeometryWant`): one hidden holder for each distinct mesh, which cooks and streams its clusters and keeps its fallback mesh. In a level that streams, the meshes of far sets are [released](/docs/engine-dev/geometry/mesh-instance-streaming).

Instance sets are a second source of work for the existing cluster rendering path. Virtual geometry already draws "runs" over instances that another pass lists, and sets are one such run, `VgRun::SETS`. The culling, raster and shading passes are used unchanged.

### GPU stages in a frame

1. **Cells, early.** One thread per cell of up to 64 tests the box against the view, draw distance, size on screen and the previous frame's depth. A cell rejected only by depth is set aside as a whole.
2. **Instances, early.** One workgroup per passing cell, with one thread per instance, applies the same tests to the mesh's own box under the instance's matrix (exact even for stretched instances). An instance hidden by depth is set aside as a bit. Survivors get a `GpuVgInstance` and an object row for each section, or a classic draw. The row carries the random value and the dissolve level, which the raster stage tests with the engine's dissolve (`mesh_dissolve_keeps_geometry`).
3. The run's early culling, rasterisation and depth pyramid run, as for other geometry.
4. **Late.** What was set aside is tested against this frame's depth. Survivors are appended and queued for the run's late culling. As a result, nothing is drawn a frame late and nothing hidden costs a row.
5. The run's late culling, rasterisation and shading follow.

### Shadows

The sets have their own shadow drawer in the `ShadowCasters` phase, and the shadow drawer for ordinary meshes is unchanged. For each static shadow face that lights redraw, of every kind of light, it lists cells and then instances, 8 bytes each, into one indexed draw per section, using the mesh's fallback mesh.

A face draws at most 24 million triangles, set by the project setting `mesh_instances.shadow_triangles`. A face of the shadow atlas with fewer than 1024 texels per side gets proportionally less by area, but no less than a quarter. Beyond the budget, the pass first draws small casters as boxes, which costs nothing of the shade and leaves no caster out. Each mesh of a set has one box of 12 triangles, made once on the CPU when the mesh loads. Its corners are the mesh's outermost vertices towards the corners of its bounding box, and it is then enlarged until its silhouettes, seen from seven directions, cover as much as the mesh's own. A caster is drawn as its box only while it is narrow enough in shadow texels that the two outlines differ by about half a texel: the worse the box fits, the narrower that is. A mesh the box cannot stand for (scattered parts, or a silhouette more than a third wrong) has none, and neither does a mesh with a cut-out or undrawn section, because a box has no texture coordinates to cut leaves out by. A face keeps drawing boxes until its meshes would fit in three quarters of the budget, so it does not alternate. The project setting `mesh_instances.coarse_shadows` turns boxes off.

Where the face still does not fit, the pass chooses a width in texels below which only some casters are drawn. A piece half as wide as that width is drawn with a probability of a quarter, matching its share of the area, and is drawn as wide as that width when it is chosen. The shade on the ground therefore stays as it was, produced by fewer and coarser casters. Leaving out the smallest casters altogether kept only 57% of the shade on the test field of 178,469 pieces. The choice is made from a number derived from the record's position in its set, so splitting a set or loading its parts in another order keeps the same casters. One pass adds up triangles by width and a second finds the cut, so the result is right the first time the face is drawn.

The set of casters can change as the camera moves, but only in limited ways. A face is drawn again only when its cascade moves by a step of its lattice (or grows by an eighth of an octave), or when a light or a set changes. The cut then stays as it is while what it leaves is between three quarters and all of the budget. Beyond that it moves to where seven eighths of the budget are drawn, and the remaining casters change by a few, in width steps of an eighth of an octave. The same view can therefore be cut in more than one way, depending on what the face drew before (for instance while the level was loading). A change to a set or to the budget finds every cut again. The choice depends on the width in texels on that face, never on the distance from the eye, so the next cascade out leaves out more.

A finding in the Problems panel and the statistics `meshes.set_casters_left_out` and `meshes.set_caster_texels` report how many casters were left out. The statistics `meshes.set_instances_drawn`, `meshes.set_clusters_drawn` and `meshes.set_triangles_drawn` report what the view drew.

Where the sun is read from shadow maps, the sets are also culled and drawn into the sun's shadow pages, next to the ordinary static meshes. The mesh shadow drawer publishes the frame's page views (`MESH_SUN_PAGE_VIEWS`, `helio-mesh-api`), the sets' shadow drawer draws into them, and `mesh_sun_page_resolve` copies the pages out. A page view picks detail by its own texel size and draws up to the whole of `mesh_instances.shadow_triangles`, although it is only 512 texels a side: the window of a coarse level holds as many casters as a cascade. The triangles of one frame are therefore bounded by that budget for each view the frame draws, which the pages planned a frame bound. What a view leaves out is reported like a face's. A page is kept once drawn, so the pages are drawn again when a casting set changes, and, for a set with a draw distance, when the eye has moved an eighth of the smallest one.

A source that lists its own casters (`ShadowCasterSource`) cannot draw into a page yet, so a scene with one reads the sun from the cascades alone.

### Classic path, motion and ray tracing

When virtual geometry is not used, the same list of instances serves as a `ClassicInstanceSource` for the ordinary G-buffer drawer. For motion vectors, a set has a current and a previous object matrix; its records themselves do not move.

For ray tracing, at most 4,096 instances from all sets (`mesh_instances.ray_instances`) are put into the acceleration structure (`crate::instanced_mesh_rays`). These are the ones that look largest from the eye among those that the ray-tracing culling settings keep. A worker thread finds the cells and reads only their records, taking twice as many as are kept, because a cell that spans a jump in the sort order is wide. Each is an instance of the holder's acceleration structure (built from the fallback mesh), with no light of its own to sample.

### Many small sets

Sets that share a mesh and materials form a group. They share the mesh's holder, its sections and its draws (one per section and winding in the classic list, and one per section in a shadow face), however their objects, distances and flags differ. No set has its own bind group, pipeline or dispatch. A set costs one row of 160 bytes and at least one cell. On the CPU, a frame with no change only compares counters, and objects that move are looked up among the objects that sets stand on.

Every loop is bounded by the 64 records of a cell, the sections of a mesh or a declared capacity. Rows grow from the counts read back from the GPU, up to a ceiling the device allows. Anything that does not fit is counted and reported as a finding. Classic and shadow draws have a triangle budget too.

## Costs

### Memory

For 2,292,380 records in 806 sets, the records take 70.0 MiB, the cells 1.7 MiB, the set-aside lists 0.6 MiB and the set rows 0.2 MiB. The rows for visible instances take about 0.35 KiB per instance and section (45 MiB at 131,072 instances). Giving each piece its own object would need 512 MiB of object rows alone. On the CPU, only the cells are kept (44 bytes each, 1.6 MiB, used for picking and for [releasing far meshes](/docs/engine-dev/geometry/mesh-instance-streaming)). A worker reads the records from the file, uploads them and then discards them.

### Scaling and measurements

GPU work grows with the number of cells (flat, 64 per workgroup), then with visible instances and then with visible clusters. CPU work grows only with the number of sets that changed. Nothing is uploaded when nothing changes.

The measurements below were taken on a 4090 with nothing else running, at 2560 × 1440, as medians of 120 frames (the test `many_small_sets_draw_what_one_large_set_draws` prints them). One mesh of 76,800 triangles was used. The shadow maps had settled, so drawing a dense shadow face anew is not included.

| Instances | Sets | Seen: instances, clusters, triangles | GPU, whole frame | CPU, whole frame |
|---|---|---|---|---|
| 0 | 0 | | 4.6 to 5.0 ms | 3.6 to 4.5 ms |
| 1 | 1 | 0 | 5.0 ms | 3.3 to 5.6 ms |
| 1,000 | 1 | 732, 6,161, 0.6 million | 5.4 to 5.6 ms | 5.6 to 5.7 ms |
| 100,000 | 1 | 52,621, 448,703, 45 million | 10.0 to 10.2 ms | 4.0 to 5.6 ms |
| 178,469 | 1 | 130,688, 1,073,786, 108 million | 12.1 to 12.2 ms | 4.7 to 8.1 ms |
| 178,469 | 1,121 | The same | 12.2 to 12.3 ms | 4.1 to 10.3 ms |

Splitting the same instances into more sets has no visible cost; what you pay for is what you see. At 178,469 instances, cluster rasterisation takes 4.7 ms, culling cells and instances 0.44 ms and culling clusters 0.44 ms. The shadow pass takes 0.09 ms while nothing changes. Only the GPU knows in time whether a cascade of the sun moved, so its faces are gone over, as one batch, in every frame in which the lights' atlas is asked for them. The CPU times are noisy because the machine was compiling.

## Settings

These are in Project Settings, group `mesh_instances`. All take effect immediately, without a restart. When a limit changes the picture, a finding names the setting.

| Key | Default | Range | What it does |
|---|---|---|---|
| `shadow_triangles` | 24 (millions) | 1 to 200 | Triangles in one shadow map. Compare the statistic `meshes.set_shadow_triangles` with its `_limit`. |
| `coarse_shadows` | On | | Beyond that budget, small instances of solid meshes cast the shadow of a box of 12 triangles first. The statistic `meshes.set_casters_coarse` counts them. |
| `share_shadows` | On | | Beyond that budget, some small instances cast shadows for the others. When off, the smallest cast none and the ground becomes lighter. |
| `max_instances` | 1,048,576 | 65,536 to 4,194,304 | Instances drawn in a frame, counted once per material section. Compare `meshes.set_instances_drawn` with `meshes.set_instances_limit`. |
| `classic_triangles` | 64 (millions) | 1 to 512 | Triangles drawn in a frame without virtual geometry. Compare `meshes.set_classic_triangles` with its `_limit`. |
| `ray_instances` | 4,096 | 0 to 16,384 | Instances that traced light can see. Compare `meshes.set_ray_instances` with its `_limit`. |

Clusters have no limit of their own: `virtual_geometry.max_visible_clusters` applies to the sets' run as to the others.

## Limits

- An instance is not an object. Nothing collides with it and no script can find it. The editor can select and show it but cannot move it.
- Transparent and forward-only sections are not drawn, and a finding names the mesh. The same applies to a mesh of more than 256 sections.
- The classic path (with `virtual_geometry` off, or before the mesh is cooked) has no material variation between instances, as for objects, and draws at most 64 million triangles per frame. Anything beyond that is not drawn, and a finding says so.
- Sets are drawn only in the main view, not in portals, planar reflections or captures with their own view.
- Shadows come from the fallback mesh, and a set whose object moves redraws the lights' static shadow maps.
- A file that is written again on disk is read only when the level is loaded again.
- Ray tracing sees 4,096 instances by default, and an emissive section lights only what a ray hits it from.

## Where the code is

| Part | Where |
|---|---|
| The record and its decoding, for any kind that places geometry freely | `helio-mesh-api`: `instance_record.rs`, `shaders/instance_record.wgsl` (`//!use mesh_instance_record`) |
| File, rows and their WGSL | `helio-mesh-api`: `instance_sets.rs`, `instance_set_rows.rs`, `shaders/instance_sets.wgsl` |
| Component | `meshes_component::components::instanced_mesh_component` |
| Reading, memory residency, rows and findings | `meshes_component::instanced_mesh_host` |
| Picking an instance by its number | `meshes_component::instanced_mesh_pick` |
| Ray tracing | `meshes_component::instanced_mesh_rays` |
| Passes | `helio-pass-instance-sets` |
| The importer that writes the file | `meshes_component::import::instances` |
| Tests | `helio-pass-instance-sets/tests/{shaders,gpu}.rs`, `plugins/installed/tests/mesh_instance_sets.rs` (pictures compared with single objects, and the costs it prints), and `helio-mesh-api/tests/script.meshinstances` (a file written by the script above, read by the Rust reader) |

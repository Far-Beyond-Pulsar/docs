---
title: "Water surface meshes"
description: "Rivers and lakes whose surface is a mesh: the .watersurface format, how it draws and its limits."
order: 60
---

A water volume normally has one flat rest height, which cannot describe a river that falls along its course. A `WaterVolumeComponent` can therefore name a `.watersurface` file (`surface_file`, project-relative; empty means the flat surface). The water plugin (`plugins/vendor/water`, `helio-water-api::surface`) owns the format.

## File format

All values are little endian:

1. The magic `PWSF`.
2. A `u32` version.
3. A `u32` vertex count and a `u32` index count.
4. The vertices, four `f32` each: `x`, `y`, `z` in the volume owner's space in metres, and the water depth over the bed in metres (0 on the bank).
5. The indices, `u32`, three per triangle.

A damaged file is refused. A vertex on the bank should be placed slightly under the ground, so the shoreline is where the surface leaves the ground.

## Rivers from splines

The editor's Water tool (`water_editor::river`) writes these files from a spline: three vertices across at each sample
(bank, middle, bank), level across and following the curve's height. The width and depth are read back from the loaded
surface, so nothing but the file and `surface_file` is stored. Files are `water/rivers/<object>_a.watersurface` and
`_b` in turn, so a rebuild is loaded and undo finds the previous one.

## Drawing

The file is decoded on a worker (asset kind `pulsar.water.surface`) into two content-interned GPU pools, `water_surface_vertices` and `water_surface_indices`. All mesh surfaces are drawn in one non-indexed draw over the index pool: the vertex shader finds the volume that owns each index (at most 8 volumes) and places the vertex at the volume's owner, frame-relative so that large worlds work. Shading is the normal water material: refraction, absorption, in-scatter, Fresnel reflection, sun glint and contact foam, with aerial perspective applied.

A mesh surface has no single plane, so it has no planar reflection capture, no wave crests, and the camera cannot be inside it (no underwater fog, shafts or caustics). The flat surface draws the first live volume that is not a mesh.

## Shallow white water

`shallow_foam_depth` (metres, default 0, off) turns the existing foam on where the surface is close to the ground behind it. It does not look right yet: the surface and terrain share a coarse 25 to 50 m triangulation, so the depth is effectively interpolated across large triangles and shows as a zigzag across the river. Making it right needs a finer river surface or a filtered depth texture beside the file. An earlier per-vertex foam term was removed for the same reason.

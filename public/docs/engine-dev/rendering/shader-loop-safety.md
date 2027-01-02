---
title: "Shader loop safety"
description: "Why every shader loop must be bounded by a constant, how to do it and which loops are still data-bounded."
order: 51
lastUpdated: "2026-12-29"
---

A GPU thread that walks a list of unbounded length can run for seconds. The driver then resets the device (Windows TDR, DXGI error `0x887A0005`), and the engine panics on the destroyed buffers. A level was lost this way when its impostor atlases became resident and a traced shadow lookup ran without a bound.

It is easy to write such a loop, because it looks harmless. This one adds up the lights near a surface:

```wgsl
for (var i = 0u; i < light_count; i++) {
    total += light_at(i, surface);
}
```

With 20 lights it takes no time at all. The number `light_count` comes from a buffer, though. If a level has 100,000 lights, or if the buffer holds garbage for one frame, every pixel of the screen runs the loop that many times. The bounded version differs in one line:

```wgsl
let count = min(light_count, MAX_LIGHTS);
for (var i = 0u; i < count; i++) {
    total += light_at(i, surface);
}
```

Now the worst case is known before the shader runs. A scene with too many lights loses some of them, which you can see and report. The unbounded version loses the whole program.

## The rule

**Bound every loop in the shader with a constant.** A count read from a buffer, a buffer length or a data-dependent exit is not a bound.

A good bound has four parts:

1. A constant shared by the Rust side and the WGSL, checked by a test (for example `reach_tests::the_lookup_s_bounds_are_the_core_shader_s`).
2. A count or report of what the bound cut, so that the cost of the cap is visible (a statistic, or a finding in the Problems panel).
3. A GPU test showing that a crowded input finishes with bounded work.
4. The same test showing that an ordinary input is unchanged.

A CPU-side cap on a list is not enough on its own: the shader must clamp the count it reads.

## Status of audited loops

The list comes from a static reading of the `.wgsl` files under `crates/` and `plugins/`, updated on 22 December 2026. Nothing in it was run on a GPU, and the bounds added then have CPU tests only.

### Still unbounded

| Loop | Why it is left |
|---|---|
| Lightmap bake (`nebula/.../nebula-light/.../lightmap.wgsl`): every texel tests every triangle in one dispatch. | Any cap would drop geometry from the bake. The fix is a BVH or splitting the dispatch. |
| Volumetric fog media (`volumetric_fog.wgsl`, `global_count()` and `local_count()` past 64): scans every entity row. | Rows are indexed by entity, so a row cap would drop real media. It needs compact lists, as lights have. |
| Voxel chunk generation (`chunk_generate.wgsl`): every unbaked brush that touches the chunk. | Cutting the list changes the terrain. The CPU would need to split or bake the list. |

### Bounded

| Loop | Bound |
|---|---|
| Fog lights in one froxel | `FOG_MAX_FROXEL_LIGHTS` (4096), reported when exceeded. |
| The z-binned light list, read by deferred, forward, particle and water lighting | The culler caps lights at `LIGHT_ZBIN_MAX_LOCAL` (65536) and the header clamps every count. |
| Shadow Heatmap debug view | 4096 lights and 256 shadow casters a pixel; cut pixels are magenta. |
| Light sampler tree walk | 4096 nodes (not counted). |
| Traced impostor shadow lookup | 512 references and 328 march steps a pixel, counted in `impostors.traced_lookups_cut`. |
| Decal collection | The mask holds `MAX_DECAL_LIMIT` rows and the count is clamped. |
| Selection outline instance walk | Ends at the instance slot table. |
| Parallax occlusion march | At most `MATERIAL_PARALLAX_STEPS` (setting `texture_sampling.parallax_steps`, at most 128). |
| Ray queries through the meshes' `ray_occlusion.wgsl` | `MESH_RAY_CANDIDATES` (1024); ray fog counts cuts in `ray_fog.rays_cut`. |
| Virtual-geometry traversal waves | At most `WAVE_MAX` (2^15) waves a dispatch, counted and logged when cut. |

Other ray-query loops (`rayQueryProceed`) are bounded by the acceleration structure. `sun_rays.wgsl`, `mesh_rays.wgsl` and `ray_ground.wgsl` cap alpha tests but not candidates.

### Worth another look

These were read but not judged: the compare-exchange retry in the VG cull, a bare `loop {}` in the impostor bake shader (`bake_trace.wgsl`), triangle loops over float extents in the VG compute rasteriser, counts read from buffers in `gi_gather.wgsl` and the 2D radiance cascades, and the lens table searches.

## Repeating the audit

Search the `.wgsl` files for `for`, `while` and `loop`, and for each loop whose bound is a buffer length, a count read from a buffer or a data-dependent exit, ask what limits the trip count. Rank it high if the count grows with scene size and each step is heavy, medium if only the CPU caps it, and low if it is small by construction.

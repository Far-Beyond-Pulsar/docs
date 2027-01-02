---
title: "Foliage lighting and shadows"
description: "Sun shadows of stored plants, canopy sky occlusion, leaf transmission, tint and ground conforming."
order: 58
lastUpdated: "2026-12-29"
---

Stored plants have no entity, so their lighting inputs are offered to other plugins through contracts. This page lists what is there and its limits. See also [Stored foliage rendering](/docs/engine-dev/geometry/stored-foliage-rendering) and [Impostor shadows](/docs/engine-dev/geometry/impostor-shadows).

For a mesh object, the renderer finds out by itself what shades it and what it shades. A stored tree is only a line in a file that the GPU reads, so nothing finds it. Each effect of light therefore needs its own way to ask for the plants. Stand on a forest floor and look around, and you need all of these:

| What you see | How the plants take part | Section |
|---|---|---|
| Patches of sun and shade on the ground | Each tree casts the shadow of its impostor | [Sun shadows](#sun-shadows-of-stored-plants) |
| The floor is darker than the meadow outside, also where no shadow falls | Boxes that describe the crowns block part of the sky | [Canopy volumes](#canopy-volumes-and-sky-occlusion) |
| The trees in the mirror of a pond | Rays meet three crossed cards for each tree | [Reflections and bounced light](#plants-in-reflections-and-bounced-light) |
| Leaves against the sun glow | Leaves let light through | [Leaves and grass](#leaves-and-grass) |

## Sun shadows of stored plants

Two paths exist, and a plant must never be counted twice on the same surface.

- **Shadow maps** (`StoredShadowSource`, offered through `ShadowCasterSource`). For each static sun face the drawer asks each source for plants. A compute pass lists the cells and plants the face's frustum reaches, expands them (one depth band, no thinning) into impostor rows, and they are drawn inside the face's own depth pass, marched along the light. Buffers hold one face at a time, so memory does not grow with the number of faces. Rows grow to what the busiest face needed, up to the budget; plants past it are dropped and counted. `revision()` tells the drawer when cached faces must be redrawn.
- **Traced** (`stored_traced.wgsl`, through `TracedCasterSource`). On frames when the tracer's grid is rebuilt (the eye moved 512 m, or the sun, plants or atlases changed), it adds the plants of its window as placed casters. Nothing is done on other frames.

Which of the two is used follows from the settings in the table below. When the sun's surfaces are traced, stored plants are not also drawn into the maps unless `stored_traced_in_maps` (on) asks for it. Rays shadow surfaces while fog, lens flare and transparency still read the maps, so putting plants into both gives fog shafts through forests without shading surfaces twice.

| Key | Default | Meaning |
|---|---|---|
| `stored_shadows` | on | Stored plants cast sun shadows |
| `stored_traced_shadows` | on | Use the tracer |
| `stored_traced_in_maps` | on | Also cast into maps for fog, flare and transparency |
| `stored_traced_casters_k` | 1024 | Most placed traced casters, in thousands |
| `stored_shadow_row_budget_mb` | 256 | Memory for shadow rows |
| `stored_shadow_row_shrink_builds` | 32 | Builds before rows shrink |

Near plants drawn as geometry cast no real-geometry shadows; they cast through their impostor proxies.

## Canopy volumes and sky occlusion

The floor of a forest is shaded by the crowns above it, but screen-space methods cannot see them. The foliage plugin describes its plants as `CanopyVolumes` (`helio_mesh_api`): boxes per cell, with finer 4 by 4 boxes per cell (`fine_volumes_near`) for the cover grid, which removed visible squares 128 m across. The meshes plugin uses them in two ways:

- **Cover grid** (`canopy_cover`, 256 by 256, `canopy_cover_radius` 4000 m).
- **Sky occlusion pass**, which darkens the floor's sky light with an indirect-occlusion target (`canopy_sky_occlusion`, 1). It needs hardware ray tracing.

The return of light from the canopy is modelled by `canopy_return_model` (`canopy` or `crown`), with leaf reflectance of (0.06, 0.12, 0.05), transmittance of (0.03, 0.09, 0.01) and `canopy_crown_leaf_area` 4. The boxes are not in the ray-traced scene: the sun reads the crowns from the cover grid at a distance and from the shadow maps nearby. After changing ray settings, verify in the editor that the crowns still shade the ground.

Global illumination probes were tried for stored plants and gave no measurable gain for several milliseconds.

## Plants in reflections and bounced light

A stored plant is not an entity, so the ray-traced scene does not hold its mesh. Each stored plant within `ray_tracing.plant_radius` (1000 m; 0 leaves them out) is in that scene as three crossed triangles that read the pictures of its impostor. A ray that meets one receives the plant's colour, normal, roughness, transmission and occlusion, and passes through where the picture has a hole. The plants of one cell form one group, and the top-level structure holds the nearest 4096 groups.

Three limits follow from this:

- A plant needs an impostor to be seen by rays.
- The cards do not sway in the wind.
- Only rays that ask for every caster, which are those of reflections and bounced light, meet the cards. Shadow rays do not, and neither do the rays that continue a screen-space reflection.

The cost was measured on an RTX 4090 with 518,400 rays of each kind and trees in every direction:

| Plants within | Plants | Memory | Bounced light | Mirrors | Mirror rays that hit |
|---|---|---|---|---|---|
| 250 m | 15,720 | 9 MB | 0.66 ms | 0.74 ms | 78 % |
| 500 m | 39,300 | 17 MB | 0.67 ms | 1.03 ms | 88 % |
| 1000 m | 146,720 | 55 MB | 0.71 ms | 1.21 ms | 97 % |
| 2000 m | 550,200 | 197 MB | 0.57 ms | 1.18 ms | 99 % |
| 4000 m | 2,103,860 | 746 MB | 0.67 ms | 1.07 ms | 99 % |

The time of a ray hardly depends on the radius. Memory and build time grow with the area.

## Leaves and grass

- `foliage.blade_transmission` (1) is how much light painted blades pass through. Transmission plus albedo is bounded by energy.
- Leaves and blades take no contact shadow from a traced sun, because the search in the depth buffer meets the leaf itself. Where the sun casts contact shadows, opaque receivers take the smaller of traced and contact visibility (`with_traced_contact` in `deferred_lighting.wgsl`).
- A per-plant colour tint comes from the plant's record: the variant carries a seed (0 means none), flagged by `INSTANCE_FLAG_TINT_SEED`, and the impostor's `impostor_tree_tint` in the `mesh_impostor_mean` snippet applies it, so crowns are not all one colour.

![Grass blades from a foliage volume casting shadows around a cube and a crate](/docs/assets/foliage/06-taller.webp)

*Grass blades of a foliage volume under a directional light.*

## Following the ground

With `near_ground_conform` (on), each near plant's vertices are lifted to the ground under it, using a 3 by 3 grid of ground samples per plant (`stored_near_ground.wgsl`, `INSTANCE_FLAG_GROUND_CONFORM`). This stops patches floating or sinking on slopes. The ground mesh must be flagged `foliage_ground`. It costs nine rays per near row, and it is a deliberate difference from the reference renderer.

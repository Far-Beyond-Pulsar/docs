---
title: "Clade research and design choices"
description: "The published techniques for close-range foliage, which of them Clade uses, and why voxels, flat cards and other options were rejected."
order: 56
---

Drawing trees close up is hard because many leaves and twigs are smaller than a pixel. An element smaller than a pixel cannot be drawn correctly as triangles at any count below the source: either it is drawn, at a cost per element, or it is dropped, and coverage is lost. Published systems that handle this stop drawing such elements one by one and draw an aggregate instead: a statistical stand-in such as voxels, points, or a random subset with corrected area. This page explains which of these ideas [Clade](/docs/engine-dev/geometry/clade) took.

## What Clade uses

| Technique | Source | How Clade uses it |
|---|---|---|
| A plant as instanced parts, with transforms composed while the cluster hierarchy is walked | A commercial virtual-geometry system's published foliage method (2025) | Built: prototypes and placements drawn as composed instances. |
| Software rasterization of pixel-sized triangles into a visibility buffer | Karis, Stubbe and Wihlidal, SIGGRAPH 2021; Schütz and others, 2026; Burns and Hunt, JCGT 2013 | Built: the virtual-geometry compute raster and deferred material shading. Published software rasterizers are about three times faster than hardware on pixel-sized triangles. |
| Stochastic pruning: draw a random subset and scale survivors to keep the area | Cook, Halstead, Planck and Ryu, SIGGRAPH 2007 | Built: rank thinning. A subset that changes each frame passes the fidelity floor better, but shimmers more in the engine, so it is off by default. |
| Merging instances before simplifying, for coarse levels | van Antwerpen and others, 2026 | Built: merged levels above the pieces. It loses at the hand-over distance and wins far away. |
| Splitting bark (kept as surfaces) from sub-pixel detail | Loubet and Neyret, CGF 2017 | Applied with triangles: bark is split into tubes, and sub-pixel twigs keep their width. |
| Hashed alpha testing | Wyman and McGuire, I3D 2017 | Used by the classic near drawer. |
| GPU-driven culling in two passes against depth | Haar and Aaltonen, SIGGRAPH 2015 | Built for stored plants and clusters. |

## Options considered and rejected

**Voxel or volumetric levels for sub-pixel leaves.** This was the one published idea Clade lacked, so it was built and measured on the CPU. Each cell is drawn or not according to its coverage, redrawn randomly each frame and averaged.

The first trial looked clearly worse than triangle levels at the same number of drawn pieces: about half the contrast, 1.2 to 2.7 times the colour error on branches, and 29 to 65% more pixels on whole trees. Two causes were found. A slanted view counted a cell's depth up to 1.7 times over (fixed), and the cells were 1.5 to 3.4 pixels wide. With both addressed, cells matched the triangle levels only at about half a pixel, where a beech branch at 10 m needs as many cells as the original has triangles (about 52,000), 27 times the triangle level. Cells are cheaper than triangles only for branches under about 20 pixels across, where the whole plant is already near its impostor. No GPU stage was built. A ray march through bricks, whose cost follows pixels rather than cells, was not measured.

**Flat cards, billboard clouds and quads merged from leaves** (Décoret and others, SIGGRAPH 2003, and similar) lost about 9% of the covered area in our measurements and fail when seen edge-on. Close range is real geometry only; the impostor is the only flat form.

**Occlusion culling inside crowns** removed only 1 to 3% of triangles. This matches the published work, which relies on drawing less, not on occlusion, inside porous crowns.

**Mesh shaders, work graphs and opacity micromaps** are not practical here: mesh shaders in our graphics library are experimental and limited to Vulkan, and the other two are not available.

**Neural prefiltering** (Weier and others, SIGGRAPH 2023) is aimed at path tracing and was only recorded.

**Ray tracing of animated foliage with deforming cages** (Gruen, 2026) may matter later for bringing Clade plants into the ray scene and global illumination, which do not see them today.

## Where our situation differs from the published work

- Our quality bar is stricter than theirs: no worse than a quarter-pixel move against the full source. The published systems report no image-difference bound.
- Our hand-over is close (about 200 pixels for a 25 m tree), so published switches to voxels may fall outside it.
- Our plants have many more parts than the published example (hundreds of placements of a few prototypes, and up to 168,000 leaf instances before grouping), so the cost of culling per part matters more.

## Sources

- Karis, Stubbe and Wihlidal, the course talk on a virtual-geometry system, SIGGRAPH 2021, Advances in Real-Time Rendering in Games.
- Schütz, Lipp, Kristmann, Wimmer, "CuRast: Cuda-Based Software Rasterization for Billions of Triangles", 2026: https://arxiv.org/abs/2604.21749
- Cook, Halstead, Planck, Ryu, "Stochastic Simplification of Aggregate Detail", SIGGRAPH 2007, DOI 10.1145/1276377.1276476.
- Loubet, Neyret, "Hybrid Mesh-volume LoDs for All-scale Pre-filtering of Complex 3D Assets", CGF 36(2) 2017, DOI 10.1111/cgf.13138.
- van Antwerpen, Gautron, Biddulph, Kubisch, Schmid, Stich, "Real-Time Path Tracing of Massive Dynamic Foliage", 2026, DOI 10.1145/3820021.
- Deussen, Colditz, Stamminger, Drettakis, "Interactive Visualization of Complex Plant Ecosystems", IEEE Visualization 2002.
- Burns, Hunt, "The Visibility Buffer", JCGT 2(2) 2013: https://jcgt.org/published/0002/02/04/
- Wyman, McGuire, "Hashed Alpha Testing", I3D 2017.
- Décoret, Durand, Sillion, Dorsey, "Billboard Clouds for Extreme Model Simplification", SIGGRAPH 2003.
- Heitz, Dupuy, Crassin, Dachsbacher, "The SGGX Microflake Distribution", SIGGRAPH 2015.
- Haar, Aaltonen, "GPU-Driven Rendering Pipelines", SIGGRAPH 2015 Advances.
- Runions, Lane, Prusinkiewicz, "Modeling Trees with a Space Colonization Algorithm", 2007 (used by the species generator).
- meshoptimizer, used for simplification: https://github.com/zeux/meshoptimizer

---
title: "Plant species generator"
description: "The editor-only plugin that grows spruce, pine, oak, birch and heather as instanced plant sources."
order: 55
---

The species generator grows new plants that are already in the repeated-part form that [Clade](/docs/engine-dev/geometry/clade) needs. It exists because some species in the reference forest have no source asset at all, so scenes had to use stand-ins (an aspen for a pine, for example). Imported library plants can replace generated ones later through the same cook.

![The Plant Species window with a Norway spruce preview and its growth parameters](/docs/assets/clade-species-generator/01-window.webp)

*The **Plant Species** window, opened from the Tools menu.*

## Using it

The plugin is `pulsar.plant_species` (`plugins/vendor/plant_species`), marked `editor_only`, so a game never links it. It requires the meshes plugin. The command **Generate Plant Species** opens a panel with five presets, each in variants A, B and C. Height, crown radius, crown base, trunk radius and leaf area index can be changed within a range around the preset. The preview is a CPU still without textures, turned in steps of an eighth of a circle. "Open in Clade editor" opens the saved file.

Saving writes, under one name:

- `<species>_<variant>.plantsrc`, the instanced source that Clade cooks;
- `<species>_<variant>.mesh`, the whole plant written out, with one material slot per source material, which is what a level places (saving again keeps the names, so placed plants update; more than 20 million triangles is refused);
- `<name>_textures/`, the generated maps as PNG files.

There is no glTF output. The `.plantsrc` already holds the branch hierarchy and instance list, so a second format could only drift from it.

## How a plant is grown

The generator crate is `plant_species_gen`. It is pure CPU code and deterministic: the same parameters and seed give identical bytes.

- **Conifers** grow by whorls: a single stem with rings of branches, with branch angle, droop, upturned tips and hanging branchlets.
- **Broadleaves and shrubs** grow by space colonisation: branches grow toward attraction points inside a crown shape (cone, umbrella, dome, ovoid or mound), with gravity and light weights. Branch radii follow the pipe model, where the areas of child branches add up to the parent's.
- **Bark** is swept tubes of 3 to 12 sides by radius. Each branch is one connected tube; separate cones per segment made thousands of tiny tubes that simplified badly.
- **Twigs** are 6 to 10 prototypes per species, each a stem with leaf, needle, scale-leaf or flower pieces.
- **Two calibrations** make each plant match its preset: the plant is grown twice from the same random draws, the second time scaled to the preset's crown radius, and twigs are placed densely and then thinned to the preset's leaf area index.

Leaves and scales are flat (no fold along the midrib), so simplification reduces their coverage evenly from every direction. A needle is one tapering blade of one or two triangles.

## The presets

| Preset | Height (m) | Crown radius (m) | Leaf area index | Notes |
|---|---|---|---|---|
| Norway spruce, `picea_abies` | 28.8 | 3.0 | 3.0 | Narrow cone with needle shoots. |
| Scots pine, `pinus_sylvestris` | 14.6 | 3.0 | 2.2 | Flat irregular crown, crown base at 60% of the height. |
| Pedunculate oak, `quercus_robur` | 17.8 | 6.5 | 4.0 | Broad dome, leaves in tip clusters. |
| Silver birch, `betula_pendula` | 15.6 | 3.2 | 3.0 | Ovoid crown with hanging twigs and white bark. |
| Heather, `calluna_vulgaris` | 0.61 | 0.45 | 2.5 | Fourteen stems, scale leaves and pink flower buds. |

The tests require each variant to be within 10% of the preset's height and crown radius and within 15% of its leaf area index.

## Cooking results

The cook's results for these species are given in [Cooking a Clade plant](/docs/engine-dev/geometry/clade-cooking). Spruce is the one species that does not meet the per-plant triangle budget while passing the fidelity gate. Birch states a twig thinning width of 0.5 px in its preset, because widened twigs spread its white bark over more pixels.

## Known gaps

- The colours come from published values and have not been calibrated against reference pictures.
- Leaf underside maps and transmission maps are written but not used: a material has one set of textures for both sides and one transmission number per species.
- Bark tiles, so nothing changes with height (a pine's upper flakes or a birch's dark base).
- Pine's bark is one material instead of two by height.
- The oak leaf's 4.5 lobes, sampled with eight segments, alias into a single waist.
- The branch ends are open, not capped.
- The generated species were not swapped into the reference forest scene, so their effect on matching the reference pictures is unmeasured.

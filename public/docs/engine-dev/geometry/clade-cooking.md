---
title: "Cooking a Clade plant"
description: "How the cook builds and accepts detail levels, how thinning and per-plant tuning work, and how plants without a source are derived."
order: 52
lastUpdated: "2026-12-29"
---

Cooking is the offline preparation of a [Clade](/docs/engine-dev/geometry/clade) plant. It runs on the preparation thread through the asset preparer registered as `meshes.clade` (`meshes_component::clade_prepare`), in the editor and when packaging. A game never cooks. A job reads the source, cooks it, saves the `.clade` with a report beside it, then builds the composed `.cladevg`. It can be cancelled between phases. The file formats are described in [Clade file formats](/docs/engine-dev/geometry/clade-file-formats).

The cook is deterministic: the same input gives the same bytes.

## What the cook does to a beech

The source of a beech lists a trunk, a few kinds of branch and twig, and where each copy goes. Drawn in full, that is tens of millions of triangles. The cook prepares everything that the renderer may want to draw instead, and checks each piece of it. It has four jobs:

1. **Make simpler versions of each part.** A leaf also gets outlines of six triangles or fewer, down to two. A branch gets tubes with fewer sides along the same curve. These are the **levels**.
2. **Make simpler versions of the whole plant.** From far away even two triangles for each leaf are too many. The cook gathers neighbouring leaves into one, and in the end builds one small mesh of the whole beech, the **proxy**.
3. **Decide how leaves are thinned.** Between those two, the renderer leaves out some leaves and enlarges the rest. The cook measures how far it can go with this beech before the crown looks different.
4. **Judge the result.** The cook draws the full plant and the simplified one side by side from 48 cameras and compares the pictures. This is the **gate**.

The test in step 4 needs a measure of "looks the same". Two pictures of leaves are never equal pixel by pixel, even if you only move the tree a little. So the cook compares the full plant with itself, moved by a quarter of a pixel. A simplified plant passes if it differs by no more than that.

The sections below follow these four jobs in order. After them come plants whose source is missing or drawn by hand, and the ideas that did not work.

## Levels for each piece

Every level is real geometry. The cook makes candidates for each piece and keeps those that pass acceptance:

- Edge-collapse simplification by halves.
- Vertex clustering where the piece's topology stops edge collapse, as with thin bark tubes and separate leaf islands.
- For leaves, outlines of two to six triangles.
- For bark, tubes meshed again around the branch's own curve.

A simplification library's own error estimate cannot be trusted here, because it misses what vanishes entirely. A 14,000-triangle branch reduced to 76 triangles reported an error of 4 mm. A level's error is therefore taken from the picture: it is the smallest pixel size from which the level still passes the acceptance test, multiplied by the pixel error.

**Acceptance** (`helio_clade_build::acceptance`) renders each level as it will be drawn (grown or widened) from the 26 directions of a cube, at the size where it would first be chosen. It keeps the level only if its soft overlap with level 0, summed over the directions, is no worse than level 0 moved by a quarter of a pixel.

Stricter rules were tried and rejected. Bounds on covered area per piece, or per direction, refuse almost every level (a beech went from 348,000 to 3.1 million triangles). Calibrating each level's enlargement to restore its projected area moved generated species further from the target, and under-measured thin needles.

## Levels above the pieces

A plant with thousands of placements would still cost about 60 clusters per placement however small it is on screen, if every part stayed separate. The cook therefore continues the hierarchy upward (`helio_clade_build::coarse` and `anatomy`):

- **Merged levels** of a prototype are made again from the full prototype for one cell size. Tubes follow straightened curves, neighbouring leaves are gathered into one with their combined area, and hidden material is gathered from farther away. Bark stays as closed tubes, because one-sided materials have their back faces culled.
- **The plant's own levels** do the same over the whole plant. The finest one that passes at some screen width becomes the **proxy**.

The rules for merged levels are these. A level is kept only if it passes the coverage floor and its covered area is within 3% of the original. A merged level is drawn whole, with no per-piece thinning, so it is kept only if it has no more triangles than the thinned pieces would draw where it takes over. A level takes over only at sizes where its bark is within 0.75 pixels of where the full branch's bark is. Without that last rule a level once showed branches the plant does not have, because coverage alone cannot tell a twig from the same twig a few pixels away. The longest twig of a gathered group therefore stands for the group in its own place.

A prototype should end in at most eight root clusters. When it does not, when no proxy passes, or when there is no mean look, the cook reports an error in the Problems panel (keys `clade-gate:prototype-roots:<i>`, `clade-gate:proxy` and `clade-gate:mean-look`).

The cook also computes **crown sky occlusion**: how much of the sky the plant's own crown hides from each placement, so that leaves deep in the crown are darker, as they are in the plant's impostor. As in the impostor's bake, the cook's rays go through the holes of a cut-out leaf (and through the back of a one-sided one), so a leaf card hides only what its alpha test keeps. A material whose source holds no opacity, or whose cut-out only its graph makes, counts as its whole triangle.

## Thinning

When pieces become smaller than a pixel or so, simplifying them no longer helps: there are simply too many. Thinning draws only some of them and enlarges the survivors so that the expected covered area stays the same (a published technique called stochastic pruning).

- Each piece has a stable **rank**, a hash of its index in its prototype plus an offset for its placement. At density `d`, the pieces whose rank falls in a share `d` of the range are drawn, so lowering the density removes pieces in a nested order.
- **Leaves** smaller than the thinning size are thinned and enlarged by `1 / sqrt(d)`, up to a growth cap.
- **Twigs** (short bark tubes) thinner than the width limit are thinned, and the survivors are made thicker so that the expected width is kept. Long branches are never thinned.
- **Needles** (a leaf piece at least six times longer than wide) are widened across their axis and keep their length.

The defaults are a pixel error of 0.5 px, leaf thinning below 2 px with growth up to 3 times, twig thinning below 1 px width for twigs shorter than 32 px, and twig widening up to 16 times (`Tuning::DEFAULT`, in internal render pixels). The project settings in [Drawing Clade plants](/docs/engine-dev/geometry/clade-runtime) are given in display pixels and are scaled to these.

The survivors can optionally rotate each frame so that the temporal pass averages all of them. This is off by default, because on a still camera it makes the plant shimmer about twice as much as ordinary geometry. Static survivors are calmer.

## Per-plant tuning

One set of thinning numbers does not suit every plant, so the cook measures each plant and records its choices in the plant word (`helio_clade_build::plant_tuning`). The project settings remain global overrides.

1. **Twig cap:** the smallest of 4, 8 or 16 whose triangles at the hand-over fit the budget, or come within 5% of the largest cap's.
2. **Exponents:** an exponent below 1 reduces the enlargement where pieces overlap within a pixel. The cook searches for the twig exponent, then the leaf exponent, so that the thinned plant covers what the full plant covers, averaged over views at the hand-over and at half and a quarter of that distance. If the views hardly thin anything, the exponent stays 1. Without that guard a young hornbeam once got an exponent of 0.5 and covered only 83% of itself from close up.
3. **Thinning size:** the largest of 2, 1.75, 1.5 or 1.25 px at which every hand-over view passes the gate and the triangles fit the budget.
4. **Twig width:** if a view at a quarter of the hand-over distance fails, a narrower width is tried. This mainly matters for white birch bark, which spreads colour into more pixels when twigs are widened.

A model that enlarged survivors according to the chance that they overlap was tried and rejected. It assumes pieces are placed independently, but plant pieces cluster, so it over-corrected every plant.

## The triangle budget

The near field was budgeted at 8 million triangles for a whole frame. With about 22 canopy plants near the camera, that is **364,000 triangles per plant at its hand-over** (`plant_tuning::BUDGET`). A plant over it gets a `clade-budget` warning and is drawn as cooked.

Measured with the CPU harness at the hand-over distance:

| Plant | Triangles | Result |
|---|---|---|
| Beech | 293,000 to 363,000 | Passes at all distances. |
| Hazel, pine, oak, birch, heather | 52,000 to 364,000 | Pass, with a few single views outside the floor for birch and heather at some settings. |
| Spruce | 699,000 (415,000 with `max_boost` 4) | **A recorded exception.** A needle is one flat blade, so its widened area depends on whether it is seen face-on or edge-on, and no setting passes all views within the budget. |

For spruce, three-sided needles, merged needle shoots and handing it to impostors sooner were all tried. None met the budget: the first two gate worse, and a nearer hand-over changes how many spruces are drawn as Clades at once, not what one costs.

## The fidelity gate

The gate (`helio_clade_build::fidelity`) is a CPU rasterizer with albedo, alpha test and a fixed light. It renders the full plant and the representation from 48 cameras: eight directions, two pitches (0 and -30 degrees) and three distances (100%, 50% and 25% of the hand-over). Sixteen jittered frames are averaged to stand in for the temporal pass.

A camera passes when coverage overlap, mean colour difference and 99th-percentile difference are each **no worse than the full plant against itself moved by a quarter of a pixel**, and the covered area is within 1.5%.

The floor rule replaced fixed thresholds (overlap of at least 0.985 and mean colour difference of at most 2 levels). Those failed the full plant against itself moved by a quarter pixel, so they could not tell a perfect representation from a bad one. A single unaveraged frame of foliage mostly measures aliasing.

The harness can be run on a real plant with the test `m2_budget_study` in `plant/build/tests/plant_fidelity.rs` (set `CLADE_SOURCES`). The measurement of the plant's own levels uses the ignored tests in `plant/build/tests/merged_levels.rs` (set `CLADE_COOKED`).

## Authored sources and their mesh

A plant source that an artist or a tool provides is cooked as it is. Nothing holds it to the mesh it is named after, so a source left over from another export of the plant draws branches and leaves that the mesh does not have. Near the camera the plant source is drawn and elsewhere the mesh, and the two then look different.

For this reason the meshes plugin compares each authored source with the mesh beside it (`check_authored`), once a session for a given source and mesh. It measures the area of the bark and of the leaves in both, and reports a `clade-source-mesh` warning in the Problems panel when either differs by more than 5%. The warning gives both areas. The remedy is to export the mesh and the plant source from the same model, or to delete the source so that one is derived from the mesh.

The check is skipped where the cut-out of a material cannot be read, because bark and leaves cannot then be told apart. A check that cannot be made is written to the log and never holds up the plant.

The check is made again only if the source or the mesh changes, and its warning is withdrawn if the mesh is removed or the check can no longer be made. These two rules have not been compiled or run.

## Plants without a source

A foliage mesh that a Virtual Geometry layer draws, and that has no `.plantsrc`, gets one derived from the mesh (`clade_store::derive`, `helio_clade_build::source::from_mesh`). The job appears as "Derive Clade source: <mesh>" and runs once per mesh content.

1. A mesh with no cut-out or two-sided triangle is not a plant, such as a rock. Only a stamp is written.
2. Connected pieces are fitted onto a small set of prototypes by rotation, uniform scale and translation, or by any affine map within 2% of the part's size. Leaves are matched by shape, not by the order in which a file lists their vertices. A shear that stretches a part more than 10% beyond its longest axis is refused.
3. Only a part that fills a cluster (at least 128 triangles) is placed on its own. Smaller ones become pieces of the plant's own prototype, so they cost no placement.
4. The result is cooked like an authored source.
5. The cooked plant must pass the gate against the flat mesh. If it fails, every derived file of that mesh is removed, the stamp keeps the reason, and a `clade-derive:<mesh>` error is listed. Nothing that could be drawn instead is written.

A failure lasts as long as its cause. The stamp records the derive and cook revisions and the mesh's size, time and hash, so a changed mesh or a new revision tries again. Raise `DERIVE_REVISION` with any change to the grouping, the source builder or the gate.

Limits of derived plants: the gate draws with material colours only, so a cut-out leaf counts as its whole quad on both sides; it checks the `.clade`, not the composed clusters; and a packaged game cannot derive, so such plants have no Clade there.

## Importing plants from USD

The import option "Plant" (USD only, off by default) writes the whole file as one `.mesh` and, beside it, a `.plantsrc` with each instanced mesh of the file as a one-piece prototype placed where the file draws it. The file's own nested grouping (a twig as one prototype) is not kept, because the loader places meshes and not instancers. A file over the loader's triangle limit cannot be imported this way.

Some scanned plant files cannot be read by the engine's USD loader at all: it lacks the chunked LZ4 compression and the integer and float array encodings they use, and it does not compose references, payloads or point instancers. The test assets were converted with a separate bench tool.

## Cards, occlusion and merging: measured dead ends

- **Billboard cards** lost about 9% of the covered area at every distance, because one card holds only one layer of leaves.
- **Occlusion culling inside a crown** removed 1 to 3% of a beech's triangles and none of a hazel's. A crown is full of holes at pixel scale.
- **Merging a whole branch before simplifying it**, at the hand-over error, needed 3,200 to 8,300 triangles a branch against about 410 with thinned pieces. Merging pays only far away, which is what the merged levels above are for.

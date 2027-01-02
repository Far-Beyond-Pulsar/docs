---
title: "Camera lens"
description: "How the physically based camera lens works in Pulsar, from its components and render pass to field of view and overscan."
order: 5
lastUpdated: "2026-12-31"
---

Pulsar has a physically based camera lens that works in screen space. It simulates the things a real lens does to an image: the focus field and thin-lens defocus, the shape of the pupil, a ray map (projection, distortion and lateral colour), transmission effects such as vignetting and filters, aberrations in the in-focus image, diffusion filters and contaminants on the glass, and real lens designs (prescriptions) that are baked in advance.

This page is a map of how the pieces fit together in Pulsar-Native. It begins with what the lens looks like from the outside, so that the parts below have something to hang on.

## What a lens changes, in one example

Suppose a cutscene shows two people talking, and the background should be soft. With a real camera you would take a 50 mm lens and open its aperture. You do the same here.

1. Add a **CameraLensComponent** to an object in the level and turn it on. Its `view_id` stays 0, which is the main view.
2. Set the focal length to 50 mm. The view becomes narrower, because a longer lens sees less of the scene. The lens now decides the field of view, not the camera.
3. Set the focus distance to the person who speaks. What is nearer or farther becomes blurred, and more so the wider the aperture is.
4. For a special look, choose a preset such as **anamorphic** or **Black Pro-Mist** instead of setting each value.

Each step uses one part of the lens. The table connects what a photographer would say with the group of [elements](#element-kinds) that does it.

| What you see | What does it | Group |
|---|---|---|
| Only one distance is sharp | Focus field | Focus |
| Blurred lights have the shape of the aperture, such as a hexagon or a star | Pupil | Pupil |
| Straight lines bend outward, as in a fisheye | Projection and distortion | Ray map |
| The corners are darker | Vignettes | Transmission |
| Bright lights glow or have a coloured rim | Diffusion filters, halation | Sensor image |

## The optical model
 The optical model itself, every parameter and the validation are described in `plugins/vendor/lens/feature/lens/README.md`.

## Components

The value that you author is `CameraLensComponent`, a reflected world component that belongs to the camera whose object it is on, and otherwise to a view identified by `view_id`. The editor viewport is view 0. On every insert, write, removal and replay, the component derives GPU rows through the SceneDB mirror, in the same way the camera post-process does:

- `camera_lens_sources` holds a `CameraLensSourceRow` at the instance entity's row. It is a bit-for-bit copy of the pass's `LensComponent`. The environment join gates it (the instance must be attached and enabled, and its owner current) and publishes it as `camera_lenses`.
- `lens_elements` holds a block of `LENS_ELEMENT_SLOTS` (8) `LensElementComponent` rows per lens, handed out by a compact allocator. The pass addresses a lens's elements as the range from `element_first` for `element_count` rows.

The pass picks the lowest enabled row belonging to the frame's view. Lenses are not blended by volumes.

## Element kinds

A lens is made of a stack of elements. `LensElementProps` is a flat struct, because the inspector can show registered scalars, bools, enums and a single `Vec` of them, but not nested structs. Its `kind` field selects which group of fields is read. The functions `kind_fields` and `reads` decide which fields the inspector shows, and a test (`the_inspector_shows_exactly_the_fields_a_row_reads`) holds them to `to_row`. New kinds are appended to `LensElementKind`, because the saved index is the kind, and to the pass's `element_kind` in the same order.

| Group | Kinds |
|---|---|
| Focus | `Diopter`, `SweetSpot`, `LongitudinalCa` |
| Pupil | `Pupil`, which covers the iris, squeeze, cat's eye, swirl, spherical aberration, onion rings, apodization, obstruction and aperture texture |
| Ray map | `Projection`, `BrownConrady`, `Division`, `AnamorphicDistortion`, `AnamorphicSqueeze`, `Shift`, `Keystone`, `FocusBreathing`, `Prism`, `LateralCa`, `FlatPort`, `DomePort` |
| Transmission | `NaturalVignette`, `OpticalVignette`, `MechanicalVignette`, `NdFilter`, `GraduatedNd`, `ColorFilter`, `TStopLoss` |
| Sensor image | `SphericalGlow`, `Coma`, `Astigmatism`, `CornerSoftness`, `Diffusion`, `ProMist`, `BlackProMist`, `Glimmerglass`, `StarFilter`, `Halation`, `WaterDrops`, `Smear`, `Fog`, `Dirt` |
| Baked and user | `Prescription` (a bundled lens, chosen with `prescription_lens` and `psf_amount`) and `User` (the hooks `user_map`, `user_transmission`, `user_focus`, `user_spectral` and the parameters `user_p0` to `user_p15`) |

Every element also has a region that limits where it applies: `FullFrame`, `HalfPlane`, `Ellipse`, `Polygon`, `RadialBand` or `Mask`. Regions are measured in image-height units about the centre of the frame, and unless a feather is set they are feathered by the aperture.

## Focus modes

`focus_mode` says how the lens finds the distance it is sharp at.

| Mode | What is sharp | While nothing is there |
|---|---|---|
| `Manual` | `focus_distance_m` | Always applies |
| `AutoPoint` | The surface at the point `af_u`, `af_v` of the picture | On the sky, the lens keeps its last focus |
| `Object` | The object named in `focus_target`, by id or name | When the object is gone or behind the camera, the lens keeps its last focus |

For example, a cutscene that follows a runner sets `Object` and the runner's name, and the runner stays sharp even when a post passes in front. The distance is measured along the view, to the object's origin, so everything at that depth is sharp.

`af_speed` applies to both automatic modes. It says how fast the focus moves, in dioptres, and 0 moves it at once. A camera cut always sets the focus at once.

The engine finds the object on the CPU (`camera_lens_focus_target`) and gives the pass its distance (`FOCUS_TARGET`). A name that is not found is looked for again after half a second of frames, so an object may be spawned after the lens. Only the view that the lens was chosen for follows the object.

## Blending between two cameras

Suppose the view moves in one second from a wide camera, in focus from near to far, to a close-up with a soft background. The background gets softer during that whole second.

While a view blends, the lens plugin mixes the lenses of its cameras by their share of the view (`camera_lens_blend`) and gives the pass the result (`LENS_BLEND`):

- The aperture is mixed as its opening, which is one divided by the f-number, and the focus in dioptres. Both then change the blur evenly.
- The focal length follows the mixed field of view, so the blur fits the picture that is drawn.
- Autofocus and object focus take part by their share, each with its own distance.
- A camera without a lens counts as a closed aperture, so the blur fades out towards it.

Elements, the flare, the number of blades and the quality have no value in between. They are those of the nearer camera and change halfway.

## Behind glass

Glass has no depth in the depth buffer. A pixel seen through a pane is therefore blurred by the distance of what stands behind it, exactly like the pixel beside the pane, and a pane that is itself out of focus stays sharp. Motion blur works the same way: it follows what moves behind the glass, and glass that moves smears nothing.

How long a smear is comes from the motion blur of the post-process volume or the camera. An amount of 1 smears each pixel over the distance it moved since the last frame, 0.5 over half of it, and 0 not at all.

## Units and exposure

| Value | Unit | What it changes |
|---|---|---|
| `focal_length_mm` | Millimetres | The field of view and the blur |
| `sensor_width_mm` | Millimetres | The field of view and the blur |
| `f_number` | Focal length divided by the width of the aperture | The blur and the shape of highlights, not the brightness |
| `t_stop` | As `f_number`, for the light that arrives | The brightness, and only through a `TStopLoss` element |
| `focus_distance_m` | Metres along the view | What is sharp |
| `max_coc_px` | Pixels of the output (0 means 32, at most 128) | The widest blur, which is a limit on cost |

A photographer who opens the aperture gets a brighter picture and corrects it with the shutter or the film. The engine leaves that step out: **the aperture never changes the brightness.** Brightness is set in the post-process settings, in stops. `exposure_compensation` of +1 doubles the light, and `exposure_mode` set to `Auto` meters the picture within `exposure_min` and `exposure_max`. The lens has no shutter time and no film sensitivity, and motion blur is switched on in the post-process settings, with a limit in pixels (`motion_blur_max`).

The blur is a share of the width of the picture, so a scene looks the same in a small panel and a large window. The limit `max_coc_px` is in pixels. A very strong blur that fits the limit at 1080p can therefore reach it at 4K and look weaker there. Raise the limit for such a shot.

An orthographic camera keeps its own framing, because a focal length has no meaning for it. Focus, blur and a tilted focal plane work in it with the same distances.

## Presets

`LENS_PRESETS` is data over the same fields as a custom lens (`LensPreset`; the `Custom` preset uses the fields themselves). Choosing any other preset replaces the optics, tilt, curvature, iris and element stack when the lens is resolved. The `bake_preset` method copies a preset into the fields so that you can edit it. New presets are appended to `LensPreset`.

The presets today are standard and portrait lenses, split diopters, tilt-shift, sweet spot, anamorphic, vintage swirl, an 8 mm fisheye, an underwater flat port, Pro-Mist and Black Pro-Mist, a rainy lens, a star filter, film halation, a graduated ND filter, and **Double Gauss 50mm f/2 (traced)**, which is a full-frame `Prescription` of the bundled double Gauss design.

## Where things live

The lens is a **plugin**, and this is a rule of the architecture. The engine backend and the game hosts reach it only through registrations that do not name any particular kind of object (`ViewFieldOfViewRegistration` and `ViewOverscanRegistration` in `render_features.rs`), and they never name a lens type.

| Crate | What it holds |
|---|---|
| `helio-lens-optics` (`plugins/vendor/lens/feature/optics`) | The CPU lens tracer and baker (`Prescription`, `LensBake`), with example lenses in `data/*.json` |
| `helio-pass-lens` (`plugins/vendor/lens/feature/lens`) | `LensPass`, `lens.wgsl`, the row types (`LensComponent`, `LensElementComponent`), `PrescriptionBank`, masks, the CPU twin of the ray map (`ray_map`) and the bundled resources (`bundled`) |
| `lens_component` (`plugins/vendor/lens/component`) | The authored `CameraLensComponent`, `LensElementProps` and presets, and the functions `camera_lens_view_fov` and `camera_lens_view_overscan` |
| `lens_plugin` (`plugins/vendor/lens/src/runtime.rs`) | Registers the component, rows, features, `ViewFieldOfViewRegistration` and `ViewOverscanRegistration` |
| `helio-pass-flare` (`plugins/vendor/lens/feature/flare`) | The lens flare pass |
| `helio` (`camera.rs`) | `Camera::with_overscan` |
| `engine_backend` (`helio_renderer/scene_renderer.rs`) | `SceneRenderer::prepare_frame` applies the registered field of view, then the overscan, to the frame camera |

## Placement in the render graph

The lens pass sits after anti-aliasing and before post-processing:

```mermaid
flowchart LR
  a["MediaComposite"] --> b["Transparent"] --> c["TSR / FXAA"] --> d["LensPass"] --> e["LensFlarePass"] --> f["PostProcess"]
```

The lens works on scene-linear radiance (multiplied by the frame's [pre-exposure](/docs/engine-dev/rendering/render-graph)), which means it runs before anything is metered, bloomed or tone mapped. The lens plugin places the pass in the frame. The pass reads the anti-aliasing output (the frame's scene colour) and the scene depth, writes `lens_color`, and publishes `lens_resolved` (a `ResolvedLens` of 88 bytes) for the flare pass. There is no separate depth of field pass.

## What it costs

The cost of a lens follows how much of the picture it blurs.

- **A sharp part of the picture** costs little. The pass divides the picture into tiles, and a tile where no point spreads wider than one pixel skips the blur and keeps its pixels as they are.
- **A blurred tile** works out the shape of the aperture once for all its pixels, or once at each corner when the shape changes across the picture. When an element is limited to a region, each pixel works it out for itself.
- **Without a lens**, the pass hands its input on without a copy and gives its textures back after some frames.

The profiler times the parts as `Lens: focus`, `Lens: defocus`, `Lens: composite` and `Lens: filters`.

## Prescription bank

A prescription is the description of a real lens design. `PrescriptionBank::new(&device, &[&LensBake])` uploads baked lenses as one storage buffer under the registry key `lens_prescriptions`, and an element names a layer in that buffer with `params[0]`.

The default render graphs call `LensPass::with_bundled_resources()`. It traces the three example lenses on a background thread and uploads the bank when they are done. Until then, a `Prescription` element covers nothing. The bundled lenses (`BundledLens`) are, in order: a thin lens 50 mm f/2 (index 0), a Cooke triplet 50 mm f/5 (index 1) and a double Gauss 50 mm f/2 (index 2). This list is append only, and `LensPrescriptionChoice` in the component is the same list in the same order. Baking takes about 0.8 s when optimized and 2.1 s when not (the root workspace builds `helio-lens-optics` optimized in development builds), and it happens off the render thread.

## Masks and iris shapes

The texture array `lens_masks` (`MASKS`) is a `D2Array` in RGBA8 format. Its layer 0 (`WATER_DROP_MASK_LAYER`) is a procedurally generated water-drop layer, with normals in the red and green channels and the footprint in alpha, and the Rainy lens preset reads it. The array `lens_aperture_shapes` (`APERTURE_SHAPES`) holds the `BundledAperture` layers (star, heart and triangle) that `Pupil` elements select through `aperture_texture_layer`.

Both arrays come from `with_bundled_resources()` and are published before the passes run. A project that has its own masks registers them under the same keys instead.

## Which view a frame renders as

Every host builds its frame through `SceneRenderer::prepare_frame`. It takes the default `helio::Camera`, whose `view_id` is 0, and asks the registrations for the field of view and overscan of that view (its `view_id` and the object of the camera it looks through). As a result, the editor viewport, play-in-editor and the standalone game window all render as **view 0**, while the two XR eyes are views 1 and 2. This has two consequences for play:

- When a view looks through a camera in the level, a `CameraLensComponent` or `CameraPostProcessComponent` on that camera's object is the view's, whatever its `view_id` says. The selected camera's identity travels with the frame (`RenderCamera::identity`, `FrameView::identity`), and switching the view target switches both.
- Where the camera's object has none, or the view's camera is not a level object (the editor camera, the free camera), the component with the view's `view_id` applies wherever it is attached: the lowest enabled row of view 0, for example on a level settings object.
- A change of camera is a camera cut. `helio::Renderer` raises the view's cut count, which every temporal pass reads from the camera (autofocus, auto exposure, flare and cloud history, TSR and the denoisers), so none of them blends the previous camera's frames into the new one. A jump of the same camera is told: a host calls `Renderer::cut()`, and game code calls `cx.cut_camera()` or `game::camera_cut`. A view that blends from one camera to the next is not cut (`FrameView::blend`; see "The view target" on the [gameplay page](/docs/engine-dev/gameplay/gameplay)). Its field of view is mixed from what the optics of each camera set, and so is the lens (see "Blending between two cameras"). The post-process baseline is that of the nearer camera, so it changes halfway.
- The host picks on the CPU and hands the pass the chosen row (`SELECTED_LENS`, and `SELECTED_CAMERA_POSTPROCESS` for the post-process baseline, published by each plugin's `ViewSelectionRegistration`), so the field of view, the overscan and the drawn lens are one component's.

`CameraComponent` (projection, clip planes and priority, from `helio-component`) is the authored viewpoint of the game's frame; see "Camera and view target" in [Traits](/docs/engine-dev/gameplay/traits). It has no GPU row and none of the lens fields.

## Field of view

An enabled lens sets the field of view of its view in the way a physical camera does. The sensor width spans the image width at the focal length, so the vertical field of view is `2 atan(sensor_width / (2 focal aspect))`. For example, a 50 mm lens on a 36 x 24 mm sensor gives 39.6 degrees across, 27.0 degrees up at a 3:2 aspect and 22.9 degrees up at 16:9. The lens's ray map, focus field and flare are all computed for this same field of view, so the image and the optics agree.

It is applied in these steps:

1. `camera_lens_view_fov(&world, view_id, object, aspect) -> Option<f32>` in `lens_component` finds the view's lens in the same way the overscan does (the one on the view camera's object, else the lowest enabled row of the view). It returns the vertical field of view in radians from `helio_pass_lens::ray_map::field_of_view_y`. The focal length used is the one resolved from the preset, or, for a full-frame `Prescription` element, the element's effective focal length from the bundled ray maps (`bundled_rays`), with the ray map's clamps. On a world that has a GPU mirror the result is cached with the overscan for each lens row and aspect, and is derived again when the lens is edited. Without a mirror it is computed from the component.
2. The function returns `None` when the view has no enabled lens (the instance or the lens is switched off), or when the lens's `drive_field_of_view` is off. This setting is on by default, and levels saved before it existed load with it on. The camera then keeps its own field of view.
3. For perspective frames, `SceneRenderer::prepare_frame` asks `render_features::view_field_of_view` (the plugin's `ViewFieldOfViewRegistration`), rebuilds the projection with the answer, and only then widens it by the overscan. `PreparedFrame::fov_y` reports the field of view that was drawn, before overscan.
4. The editor viewport records that value (`HelioRenderer::drawn_fov_y`, taken from `PreparedFrame::fov_y`, or otherwise `rendering.camera_fov_y_degrees`). Selection picking, the gizmo, ground placement (`GpuRenderer::editor_fov_y`) and tool modes (`CameraFrame::fov`, which the spline tool projects with) all use it.

The editor shows when a lens is in control of the view. The viewport stats show the field of view and what set it, Project Settings notes the overriding object under "Viewport Field of View", and a lens with a focal length under 8 mm shows a warning on its component card. The core and editor crates learn all of this only through `ViewFieldOfViewRegistration` (`source` and `overrides`) and `ComponentWarningRegistration`. The renderer publishes the override to `pulsar_settings::overrides` together with its other details, about four times a second, and reads the scene only when optics set the view.

### What is not connected

Play-in-editor (`pulsar_game/src/embed.rs`) and the standalone game (`pulsar_game/src/windowed_app.rs`) render through the same `prepare_frame`, so their frames get the lens's field of view. However, the camera state kept by `pulsar_game` itself (`RenderCamera::fov_y` in `window.rs`, `FreeCamera::fov_y`, and the `CameraComponent::fov_y_deg` that scripts read) still reports the camera's own field of view and not the one drawn, because nothing there reads `PreparedFrame::fov_y` yet.

In addition, the CPU field of view cannot see a project `PrescriptionBank` other than the bundled lenses (the overscan has the same limit), and orthographic and XR eye frames ignore the lens's field of view.

## Overscan

A lens whose ray map looks beyond the edge of the frame, such as a fisheye or barrel distortion, needs the camera to render a wider view. Without that extra margin, the corners of the image would clamp to the edge pixels. The extra width is called **overscan**, and it works as follows:

1. `camera_lens_view_overscan(&world, view_id, object, aspect)` in `lens_component` finds the view's lens, derives the pass rows and computes `ray_map::applied_overscan`. This is the CPU twin of the GPU's reach, and it includes `Prescription` elements through the bundled ray maps. The factor is capped at 2, and it is 1 when the lens stays inside the frame, is switched off, or the world has no GPU mirror. The function writes the factor into the lens's GPU row (`LensComponent::overscan`) and returns it. Because a lens's reach depends on the aspect ratio, the row is rewritten when the aspect changes.
2. The host widens the frame camera with `camera.with_overscan(factor)`, which scales the `x` and `y` rows of the projection by `1 / factor`. `SceneRenderer::prepare_frame` (in `engine_backend`, `helio_renderer/scene_renderer.rs`) performs both steps once per frame, before the mirror is flushed, for every host that renders through it: the editor viewport, play-in-editor (`pulsar_game/src/embed.rs`) and the standalone game (`pulsar_game/src/windowed_app.rs`). The voxel chunk pass draws with the widened frame camera.
3. The lens pass treats its input as the frame widened by the factor in the row (`frame_uv` and `image_uv` in `lens.wgsl`). The composite samples the ray map's result at `s / R`, and every quantity in scene space (regions, focus field, pupil, circle of confusion size and autofocus point) uses the frame's coordinates.

The render keeps the same number of pixels, so the centre of the image loses `1 / R` of its sharpness, where `R` is the overscan factor. Scaling the render target by `R` instead would cost `R^2` and would reallocate on every lens edit.

### Clicks and handles through a lens

A lens that bends the picture shows a thing away from where a straight camera would. If the editor ignored that, a click on an object near the edge of a fisheye picture would miss it. `camera_lens_view_ray_map` in `lens_component` therefore gives the engine the lens's ray map, through the plugin's `ViewRayMapRegistration`. `SceneRenderer::prepare_frame` returns it with the overscan as `PreparedFrame::lens`, and the editor viewport keeps it for the frame it drew (`DrawnLens`).

- **Picking**: `DrawnLens::seen_at` turns a place in the picture into the place of the straight picture that is shown there. Every pointer ray goes through it: selection, dropping an object, tools and the gizmo.
- **Projecting**: `DrawnLens::shown_at` is the inverse. `HelioRenderer::project_world_point`, box selection and tool labels use it.
- **Drawing over the picture**: the gizmo and a tool's lines on top are drawn after the lens. The renderer moves their vertices to where the lens shows the scene under them, so a handle sits on its object. Only the ends of a line move, so a long line stays straight while the picture under it curves.

The map has these limits:

- It is for the middle of the spectrum and ignores prisms, which show several copies of one thing.
- The map of a `User` element, the breathing of a lens that focuses by itself and a project's own `PrescriptionBank` exist only on the GPU, so clicks do not follow them.
- `DrawnView`, which game code uses to place a marker over a thing in the world, still projects straight. So do the editor tools that project with `CameraFrame::fov`, such as the spline tool.

The known limits of overscan are these:

- The reach of a `User` ray map is not included in the CPU value.
- Two renderers that share a world and a view id but not an aspect ratio (the editor viewport and play-in-editor) take turns rewriting the row. This is correct only when each calls the function right before its own frame.

## User WGSL hook

`User` elements run WGSL that you supply and that is compiled into the lens shader, either through `LensPass::new_with_user` or, from outside the plugin, through the `helio_pass_lens::LensUser` setting. The snippet may define `user_ray_map(uv, params, t)`, `user_transmission(uv, params)` and `user_focus(uv, params, s)`. A hook that the snippet leaves out does nothing (it is the identity).

The element's hook bits (`flags`) choose which hooks run, its 16 `params` are passed through unchanged, and its region weights the result. Without a snippet, `User` elements do nothing and set no stage flags. The reach of a user ray map is not part of the overscan.

## Verifying changes

The following commands test the lens. The lens tests run the production WGSL on a real GPU, and they fail instead of being skipped.

```text
cargo test -p helio-pass-lens -p helio-lens-optics -p helio-pass-flare
cargo test -p helio camera::tests
cargo test -p lens_component -p lens_plugin
cargo test -p ui_level_editor --test render_acceptance -- --test-threads=1
```

### The reference scene

`lens_reference` photographs one small scene with ten lens and exposure settings, always in the same way. The scene holds what a photographer uses to check a camera: eight grey patches that are one stop apart, a colour row, line targets at 3, 6 and 13 metres, small lamps and a grid.

```text
cargo run --release -p lens-examples --bin lens_reference -- --output-dir <folder>
```

It writes one picture for each case and prints numbers that need no eye:

| Number | What it should say |
|---|---|
| `<case>_wedge_error` | How far the patches are from where the exposure puts them, in steps of 255. With one stop more light, every patch must look like its brighter neighbour did. A wider aperture must move none, because exposure does not depend on it. Expect about 1 or less. |
| `<case>_lines_near`, `_mid`, `_far` | How much contrast each line target keeps. It is highest where the lens is focused. |

Use `--only focus-near,barrel` for some of the cases. The [regression case](/docs/engine-dev/rendering/render-regression) `lens_reference` runs all of them.

## Related pages

- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)
- [Render runtimes](/docs/engine-dev/rendering/render-runtimes)

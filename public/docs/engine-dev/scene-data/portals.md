---
title: "Portals as coordinate spaces"
description: "How portals draw their destination into the main frame, how the camera crosses them and what they cost."
order: 51
lastUpdated: "2026-12-31"
---

A portal is a **rigid map between two coordinate spaces**. It is never a second camera view. Whatever a chain of portals shows is drawn into the main frame's G-buffer at its true depth. Portals share the coordinate-space table with rigid frames and sublevels; see [Object groups, rigid frames and sublevels](/docs/engine-dev/scene-data/frames).

Portals author only a `PortalComponent`. Both ends of a link must be present in the scene.

## A door in Rome that opens into a cellar

You place one portal on a wall in the street, and one in a cellar that stands 300 m away in the same level. You give both the same Link ID. Through the wall you now see the cellar, and you can look around the corner of the opening as with a real door.

The usual way to draw this is with a second camera. Put it in the cellar at the right place, draw what it sees into a picture and stick the picture onto the wall. It works, and it is expensive: the scene is drawn, lit and filtered twice. A portal seen through a portal needs a third picture. Fog, reflections and shadows end at the edge of the picture.

Pulsar moves the cellar instead. The two openings define a movement: "turn by 90 degrees, then shift by 300 m". The renderer draws the objects of the cellar once more, moved in this way, straight into the picture of the main camera, and only inside the opening. For the renderer the cellar now stands behind the wall. It has real depth there, and everything that works on the main picture works on it without knowing about portals.

Three words appear all the time below.

- An **opening** is the visible area of one portal.
- A **route** is a way through one or more openings, such as street, cellar, and through a second portal in the cellar on to the beach.
- A **chain** is a route that the camera can see in this frame, together with the movement that belongs to it.

## Where portals work

The editor viewport, the standalone game window and Play in Editor all build their renderer as a `SceneRenderer` with the same space synchronisation and pipeline, so linked portals show their destination in a running game without any toggle. A portal shows nothing when any of these is true:

- its own `enabled` property is off (then its partner shows nothing either),
- its object is hidden,
- its Link ID has no single partner,
- the project setting `project.portals.enabled` is off, or
- the plugin is disabled.

The checkerboard drawn over openings is an editor overlay and appears only in editor mode. The test `portals_show_their_destination_in_every_runtime_until_disabled` in `plugins/installed/tests/runtime_render_parity.rs` covers this.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `project.portals.max_chain_depth` | 3 | How many portals deep a route may go. The viewport camera toolbar has a **Portal depth** stepper for the same setting. |
| `project.portals.max_chains` | 300 | The most routes uploaded in one frame, kept shallowest first. |
| `project.foliage.portal_eyes` | | Controls where foliage keeps tiles resident around places that chains show. |

## When a portal shows nothing or repeats

The [Problems panel](/docs/engine-dev/foundations/problems) names portals that do not do what they look like they should. The check runs about once a second while a level is drawn (`portals_component::findings`).

| Finding | What it means | What to do |
|---|---|---|
| Only one portal has a Link ID | The portal leads nowhere, so it shows nothing | Give a second portal the same Link ID, or check that the second one is enabled and visible |
| More than two portals share a Link ID | The engine cannot know which belong together, so none shows anything | Give each pair its own Link ID |
| The view through a Link ID repeats | From where the portal comes out, the portal can be seen again, like two mirrors that face each other | Nothing, if you want the repeat. Otherwise turn one of the openings away, or lower **Portal depth** |

A repeat is information and not an error, because an endless corridor is made in exactly this way. The recursion depth always ends it. The check looks at where the openings are and which way they face, and it does not notice a wall that stands between them.

## Clicking through a portal

A click on an opening selects what the opening shows, not the object that happens to stand behind it. The pointer ray goes in at the near portal, comes out of the far one and carries on, through up to eight openings (`pulsar_solids::legs`). Icons of lights and sounds are drawn over the picture and not through an opening, so they cannot be clicked there.

Two things still take the ray as straight: dropping an asset or a placement, and selecting with a box. The gizmo of an object that was clicked through a portal stands at the object's own place, on the far side.

## Ray casts of a game

Suppose a player aims at a target that they see through a portal. The **Raycast** node follows a straight line, so it hits the wall behind the portal. The **Raycast Through Openings** node (`physics::raycast_through_openings`) goes in at the opening and comes out of the other one, just like the picture does.

It has the same inputs and outputs as Raycast. The line is as long as from `start` to `end`, counted along its whole way. `point` and `normal` are those of the hit object where it stands, on the far side. The node looks for the portals of the level on every call, so use Raycast where portals do not matter.

In Rust, `pulsar_solids::legs` cuts a ray into its straight pieces, and each piece is an ordinary ray for `Physics::raycast`.

## Camera traversal

The **Follow portals** toggle in the floating perspective camera toolbar sweeps each movement segment through the linked apertures in the camera's current space. It uses the same `f64` maps that draw the portal contents. At a crossing, the inverse of the draw map transports the remaining movement, rotates the flight frame and sets the destination space, which the camera carries so that draws, lights and routes can match it. A camera that arrives in a space of its own, such as a room that is a rigid frame, sees only the content of that space. Its sky, its global fog and its fog volumes belong to that content too, so a room without an atmosphere of its own shows no sky, and the fog of the world does not fill the room. One that arrives in the world sees everything, including the [rigid frames](/docs/engine-dev/scene-data/frames) in it, and can go through the portals of those frames. In this editor mode the W and S keys follow the view direction, including pitch.

The standalone game window's free camera crosses through `SceneRenderer::traverse_camera`. The Play in Editor free camera only looks. The camera of a pawn or of any other object is never restricted to a space. A character with a character controller that walks into an opening comes out of the other end, because the physics plugin moves it. Nothing in a physics grid goes through. The `portal_walk` sample in `assets/examples` shows the walk.

## A frame with portals

1. The host publishes every opening and every route to the configured depth. Each route's maps are composed on the CPU into one `content_to_drawn` matrix, projected with the frame's own camera.
2. The chains pass keeps the routes whose every opening faces the camera and is on screen, and uploads the chains, their stages (each stage's opening and each chain's holes), the view remaps and, for CPU consumers, the list of live chains.
3. A mask pass stamps the outermost openings into a portal mask and clears the depth behind them. The stamp stays correct when the eye is within one near plane of the opening.
4. Each drawer draws its content through the chains. The mesh occurrence cull emits (instance, chain) pairs for one multi-draw, and the G-buffer program clips the outer stage by the mask and the inner stages by exact ray tests.

There are no per-portal passes. The cost is one cull and one draw per drawer, whatever the number of chains. Foliage culls its tiles per chain into its own occurrence draw. Virtual geometry runs its cluster pipeline a second time over virtual instances, walking the instance hierarchy against each chain's volume and culling against its own depth pyramid. Classic mesh occurrences skip instances that virtual geometry is drawing. Voxel terrain is traced rather than rasterized, so it costs a trace for each chain, within that chain's openings on screen. The chain's map is rigid, so the camera carried back by it sees the content pixel for pixel: the drawer traces that camera from the deepest opening on and writes the hits where the mask, the stages and the holes let the chain show them. All chains share one set of trace targets.

## Lighting, materials and effects through a portal

A pixel drawn through a chain carries its remap in the surface tag. Mesh materials evaluate world-space inputs in content space, the G-buffer stores normals in drawn space, and lighting, transmission and decals use the view remaps to recover content-space positions and normals. Deferred lighting matches each light's authored space to the chain destination. Billboards draw matching occurrences through the same aperture and hole tests.

## Glass, water and particles

Glass, water and particles are drawn over the lit picture and light themselves. They cannot leave that to the G-buffer, so each chain gives them a camera of its own instead. That camera stands in the world the chain shows and projects exactly as the frame's camera does: what it sees there lies at the pixel and at the depth where the frame draws it. The chains pass publishes these cameras as `PORTAL_VIEWS`. Row 0 is the frame's own camera, and row `i + 1` belongs to chain `i`.

A drawer of this kind binds `PORTAL_VIEWS` in place of the frame's camera and sets `helio_view` in its shader to the row it draws for. Everything the shader reads from the camera is then right for that world, and the program stays the same. Two functions of the `portal_shows` snippet complete it:

- `portal_view_shows` says whether a fragment is kept. For a chain it makes the same tests as the other drawers. For the frame's own view it drops what stands behind an opening, which would otherwise appear in front of the picture inside it.
- `portal_media_depth` says how far fog and air reach along the line of sight. Through a portal they end at the opening.

| Drawer | What it draws for a chain |
|---|---|
| Glass and other see-through meshes | The occurrences that the mesh cull found for the chain, with their back faces and refraction |
| Water | Every surface once more, for each chain in whose view water may lie, up to 32 chains |
| Particles | One more sprite for each chain whose opening holds the particle, sorted into the same list as the rest. A chain shows only the particles of the space that it leads to |

Lights reach such a surface from the list of lights that belong to the chain. The sun reaches it without shadows, because the shadow maps lie around the frame's camera. On a device without room for the extra bindings these drawers show nothing through a portal.

## Water reflections are not portals

Water's reflection is a mirrored **capture view** (`ViewKind::Capture`). Every render feature that draws in capture slots appears in it, voxel terrain included. Captures run no temporal history and no exposure of their own. The capture renders only while a placed water volume is in the view frustum, at `project.water.reflection_scale` (0.25 to 1.0, default 0.5) of the internal size, within `rendering.capture_depth` and `rendering.max_captures`.

## Limits

- A camera that went into a space sees only what is directly in it. A rigid frame inside that space is hidden.
- Voxel terrain is streamed for the camera alone. Ground that only a portal shows is as fine as the camera's distance to it asks, so it looks coarse when the destination is far from the camera.
- Directional shadow coverage and screen-space visibility still depend on the primary camera. Resident local-light shadows can be sampled for unpartitioned portal content, but light does not travel across an opening.
- The volumes of the neural fluids plugin do not know their space. A camera in one space also sees those of the others.
- Content that a portal shows gets no indirect light from global illumination at its pixels, except content in the unpartitioned world, which is lit from the place where it stands. Light that bounces between the two sides of an opening is not computed.
- Glass, water and particles seen through a portal get no sun shadows from shadow maps, and water there mirrors the sky and what is on screen but not the planar capture.
- The spray of breaking waves is not drawn through a portal, and neither is the murk of water that a portal's opening stands in.
- Fog and media are integrated only up to the portal's plane. Destination fog and scattering beyond the plane would need a separate ray segment.
- Portal chain composition and rigid frame composition are two separate code paths.
- What goes through an opening keeps its speed, turned to the way out. The speed of the openings themselves is not counted. Send bodies and characters only through openings that rest: one that comes out on a flying ship does not get the speed of the ship.

## Testing portals

A test scene must face the near portal at the camera (for example `rotate_y(.., 180.0)`) and keep the far portal thousands of metres away. A report that "content shifts with portal distance" turned out to be a scene where the far content was large enough to be seen directly while the near portal faced away from the camera.

To see the hard cases at once, start the showcase:

```text
cargo run --release -p portals-examples --bin portal_showcase
```

A doorway slides across a court and turns. It leads to an amber room, and a second doorway in there leads to a blue one. The second doorway stands still while its other end circles a column in the blue room. Both rooms have the same coordinates, each in a space of its own, so anything that appears in the wrong room is a fault. With `--output-dir <folder>` it writes eight pictures of the loop instead of opening a window, and the [regression case](/docs/engine-dev/rendering/render-regression) `portal_showcase` compares them.

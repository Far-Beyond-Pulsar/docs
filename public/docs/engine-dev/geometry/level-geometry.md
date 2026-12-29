---
title: "Level geometry"
description: "How the level geometry plugin saves a shape, builds its mesh and collider, and edits it in the level editor."
order: 40
lastUpdated: "2026-12-29"
---

**Level geometry** is a solid shape that you model in the level itself: a block, a room, a stair or a wall with a door in it. The plugin `pulsar.geometry` provides it as one component, `GeometryComponent`, and one tool mode of the level editor. This page says where the parts live, how a shape becomes something you can see and walk on, and what is not built yet.

You use it before any artist has made a model. To find out whether a corridor is wide enough to be fun, you draw a block, pull out a room, cut a door and press Play, all within a minute. When the level works, the shapes can stay, or modelled meshes can take their place.

Unlike an imported mesh, such a shape is not a fixed list of triangles. The level keeps the shape as you made it: its corners, edges and faces. The mesh that you see and the collider that you walk on are made from it again after each edit.

## The parts

The plugin is in `plugins/vendor/geometry`.

| Crate | What it holds |
|---|---|
| `geometry_kernel` | The shape and every operation on it. It has no engine dependency. |
| `geometry_api` | Material slots, the nine blockout colours and the hotspot sheet file. |
| `geometry_component` | The component, and the mesh and collider it builds. |
| `geometry_editor` | The tool mode, its panel, the hotspot editor and the assistant tools. |

The kernel treats every edit as a value. An operation takes a shape and returns a new shape or a reason for refusing. A refused edit therefore leaves the shape as it was.

## What is saved

The component saves the whole shape as one text value in `geometry`. A shared session merges changes field by field, so two people can never merge half a shape each. The cost is that the last edit to one object wins. A shape holds at most 2,000 faces and 200 KB of saved text.

## The generated part

The component does not draw or collide by itself. When it is built, it makes a child object, the **generated part**, which carries a `StaticMeshComponent` and, unless collision is **None**, a triangle mesh collider. The part has an `InternalPart` marker. Objects with the marker are not saved, not listed in the Hierarchy, and a click on one selects the owner. The part is replaced when the shape changes, so physics and navigation see a new collider without a special signal.

Because the meshes plugin draws the part like any other mesh, the plugin adds no render pass, buffer or shader.

## Extension points it uses

The level editor knows nothing about geometry. The plugin registers a tool mode, the keys of that mode as `ModeShortcut` entries, a `SelectionModeKey` so that the keys 1, 2 and 3 enter the mode from a selected shape, a `TransformBake` that moves a gizmo's scale into the shape, a `ToolHandleMoved` that hears where the gizmo left the tool's handle, two Create menu entries, a selection follow-up, the hotspot editor and the assistant tools.

The player guides read the character controller of the level through `physics_api`. Without a controller, or without the physics plugin, they use a capsule of 1.8 m by 0.35 m.

## Keys

Each key of the mode is an action with a default binding, so the **Keyboard Shortcuts** window lists it and can change it. The level editor binds these keys in a context of their own, which is present only while the mode is selected. Three inputs are not actions, because the mode reads them during a drag: **V** held to snap to corners, typed numbers and **Escape**.

## The gizmo on corners, edges and faces

The editor draws one gizmo, and it acts on the selected objects. To move part of a shape, the geometry mode places a tool handle (`engine_backend::scene::tool_handle`) at the middle of the selected corners, edges or faces, turned as their object is. A tool handle is an unlisted entity that is never saved, and while its object is selected the gizmo holds it in place of the object. The shapes follow the handle during a drag, and the release is one undo step. A press on the gizmo goes to the gizmo before anything is picked behind it. W, E and R choose moving, turning and scaling, and dragging the handle with Shift held extrudes the faces or edges.

## The panel

The tools and the four kinds of selection are icon grids. Only the numbers that the current tool and selection use are shown. The operations that fit the selection come first. The others follow the search field, dimmed with the reason why they cannot run. Materials, texture alignment and hotspot operations are in the **Surface** section, which starts closed.

## Openings by name

The project keeps a list of door and window sizes in `assets/geometry/openings.json`. Until that file exists, the list holds a door, a double door and a window. Choose a size in the panel and click a wall to cut it whole. **Keep last size** adds the size you last cut to the file.

## Hotspot sheets

A face that a sheet was laid on remembers which version of the sheet it used. While **Keep fitted** is on, such a face is laid again when its size changes, and a change to its texture by hand ends this. Saving a sheet changes no level. The **Problems** panel lists the objects of the open level whose faces use an older version, and **Refit** lays them again as one undo step. Other levels of the project are not checked until you open them.

## Shared sessions

A shape that another person has selected shows an outline in their colour with their name. The first attempt to edit it says who has it, and a second attempt goes ahead, so nothing is locked. Undo asks once before it would also take back a change that another person made to the same object after your edit.

## Scripts

A game can read a shape through the component's methods: its face count, its size, whether it is closed and its volume. Changing a shape while the game runs is not offered.

## Scale and moving bodies

Under a scaled parent a metre of a shape is not a metre in the level. The panel says so and offers **Apply scale**, which moves the shown size into the corners. A parent that is scaled unevenly above a turned object cannot be taken out this way. A body with free physics cannot collide with a triangle mesh, so the panel and the **Problems** panel offer **Convex collision**. A convex hull fills the hollows of a shape.

## The cut-away view

**Cut away** stops drawing each shape above a set height over its floor, so you can work inside a closed room from above. It uses the cut-away box of the static mesh component on the generated part, so nothing is saved. It also leaves out the walls that stand between the camera and the middle of each shape, unless the camera is above the shape. Both rules apply to each shape on its own. A click ignores what is not drawn. The cut mesh still casts shadows.

## Merged and saved meshes

**Merge into meshes** and **Save as mesh** write ordinary mesh files. Each face gets its own place in the second set of texture coordinates, which a lightmap is baked into. Faces are packed in rows without joining neighbours, so a large merge uses the lightmap less well than a hand-made one.

## Timing

The example `timings` in `geometry_kernel` measures the kernel's share of the work. It does not measure drawing, the scene or physics cooking. These figures come from a desktop computer that was building other code at the same time.

| Faces | Picking pass | One drag frame | Release | Load of one shape |
|---|---|---|---|---|
| 96 | 0.2 ms | 0.4 ms | 0.8 ms | 0.1 ms |
| 498 | 1.1 ms | 3.1 ms | 5.8 ms | 0.8 ms |
| 996 | 2.1 ms | 6.6 ms | 12.9 ms | 1.8 ms |
| 1,998 | 4.8 ms | 14.5 ms | 25.5 ms | 3.1 ms |

The target for a release of a 2,000 face shape is 16 ms, and the kernel alone takes longer than that. The target for a drag frame of a 500 face shape is 4 ms, which leaves little for the rest of the frame.

## Not built yet

- Virtual geometry and impostors on generated parts.
- Script functions that change a shape.
- The timed tests with people.

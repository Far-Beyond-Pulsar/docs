---
title: "Loose ground"
description: "Snow, mud and sand that keep footprints and tracks: how to add them, what they do to characters and vehicles, and how they work."
order: 12
---

**Loose ground** is snow, mud or sand that lies on the solid ground of a level and gives way. Feet and wheels press it, it slides where it stands too steep, and it keeps the marks. This page explains how to add it, what it does to whoever moves through it, how a plugin can use it, and what its limits are. The plugin is `pulsar.loose_ground`.

Without it, a snowy level is a white texture: nobody leaves a track, and deep snow is as easy to walk on as a road.

## Add it to a level

To cover the ground, add a `LooseGroundComponent` to an object. The object decides what the layer covers:

| Object | What the layer covers |
|---|---|
| A planet | That planet, all the way round |
| Any other object | The ground of the level |

The component has these settings:

| Setting | What it does |
|---|---|
| `substance` | What lies there: `Snow`, `Mud` or `Sand` |
| `depth` | How deep it lies where nobody has walked, up to 1 m |
| `firmness` | How packed it is: 0 is loose, 1 is as firm as it gets |
| `wetness` | How wet it is: 0 is dry, 1 is soaked |
| `look` | `Smooth` draws one surface. `Cubes` draws small cubes of 2.5 cm, for a world of blocks. |
| `bounded` and `size` | With `bounded` on, the layer lies only in a box of this size around the object. |
| `follows_weather` | With this on, the weather of the level decides how much lies and how wet it is. See [Weather](#weather). |

The layer lies on the highest solid thing at each place. It lies on a roof and not under it, on terrain, meshes and voxels alike. It fills hollows that are lower than it is deep, and less of it stays on steep ground.

Characters with a character controller and vehicles leave marks without more settings.

## Weather

If the sky of the level has a weather, the layer follows it. `depth` is then the most that can lie, and `firmness` the least firm it can be. The weather does this:

| Substance | What the weather does to it |
|---|---|
| Snow | It lies where it is cold and gets deeper as it falls. It melts in warm weather. High mountains stay white all year. |
| Mud | Rain makes it wet and soft. Sun and wind dry it until it carries a person. Frost makes it hard. |
| Sand | It is wet while it rains. |

Marks fill up by as much as falls or blows into them, so a storm covers tracks in dry sand and in cold snow. Wet sand does not blow.

Strong wind drives dry sand and dry, loose snow along just over the ground. It starts at 6 m/s and is thickest at 18 m/s. You see it as soft streaks that go with the gusts, so they are thick where a gust passes and thin between two of them. They need the [wind of the level](/docs/engine-dev/rendering/wind). They are only drawn: the wind does not move the ground itself yet, apart from the marks that it fills.

The weather counts in its own time. If the weather runs a thousand times faster than the game, tracks fill a thousand times faster too. In the editor the weather does not run, and the ground is as the weather of that land leaves it. To keep the layer as the component says, turn `follows_weather` off.

## What it does to characters and vehicles

A character walks on the solid ground under the layer, and the engine asks how deep its feet sink. The deeper they sink, the slower it goes, as a person does for the same effort. In fresh snow where the feet sink 20 cm, about two thirds of the speed is left. Where somebody has walked before, the snow is firm, so a trodden path is faster. To change how much a character feels this, set `slowed_by_soft_ground` on its `CharacterControllerComponent`: 1 is as a person, and 0 is not at all.

A wheel feels two things. It has less grip than on a road, and it must press down what lies ahead of it. The second force grows with the depth, and in a rut that another vehicle left there is almost none. A small car with driven front wheels gets stuck in 15 cm of fresh snow. A tire can be made for the winter: give its wheel file a surface named `snow`, `mud` or `sand`, and the grip in that entry is used.

The footsteps of a character sound like the layer that it walks on. On a frozen puddle they sound like ice.

## Saved games

A saved game contains the marks, and so does a server that keeps its world. Only the places where something changed since the last save are written again. If a later version of the level has another substance or depth there, the old marks are left out.

## Limits in memory

Marks take 32 KB for each 1.6 m by 1.6 m that something touched. The project setting **Loose Ground** sets how much memory one layer may use. When the limit is reached, the oldest marks fill up again.

## How it works

The ground is kept in cells of 2.5 cm, and only where something touched it. Elsewhere, it is what the component says. A cell holds how much lies there, how firm it is and how wet. All of these are whole numbers, so nothing is lost when it moves from one cell to another, and two machines get the same ground from the same steps.

A foot or a wheel presses the cells under it until they are firm enough to carry the load. Part of the material becomes firmer, which is most of it in snow. The rest goes to the side, which is most of it in mud. Afterwards, whatever stands steeper than its own angle slides until it rests. The work runs beside the game, and a layer that lies still costs almost nothing.

Close to the camera, up to about 35 m, the layer is drawn as a surface of its own, and light rays meet it. Further away, one pass over the screen colours everything that faces the sky.

## Use it from a plugin

The plugin shares two contracts with others, both in the crate `pulsar_treads`. No plugin has to name another.

- **Treads.** A **tread** is one thing that presses the ground: a foot, a wheel or a body, with its place, its size and its load. To leave marks, call `pulsar_treads::press` with your treads. To hear of them, for footstep sounds for example, read them with `pulsar_treads::of`.
- **Soft ground.** To learn how deep something sinks, ask `pulsar_treads::soft::SoftGrounds`. You give a `Foot`, which is a place, the direction the ground faces and a pressure in pascals, and a function that says whether the sky is open above it. You get the depth, the sinking, the wetness, the grip and the name of the surface. The answer is `None` where nothing is known yet, so keep what you were told last. Wet ground, puddles and ice answer in the same way, with a sinking of 0. The function for the sky is only called where the ground is wet, so it can cast a ray. If your own plugin has soft ground, register it with a `SoftGroundRegistration`.

## Limits

- The wind does not build dunes or ripples.
- One place has one substance. Snow on mud is not possible yet.
- Snow melts as fast on a sunny slope as on a shady one.
- A character does not stand higher on firm snow. It always stands on the solid ground.
- Light rays meet the surface close to the camera, but not the coloured cover further away.
- What was still sliding when the game was saved stays where it was, until something touches it.

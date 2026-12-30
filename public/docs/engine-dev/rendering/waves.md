---
title: "Waves and the wind"
description: "How the wind raises waves on an ocean, a lake or a pond, how they calm down in shallow water and break on a shore, how gusts and whitecaps show, and which settings change them."
order: 5
lastUpdated: "2026-12-30"
---

The wind makes the waves on a water. Where a sky has [simulated weather](/docs/engine-dev/rendering/weather), each water volume has the waves that this wind would raise on it: a storm needs hours to build up its sea, a pond never has the waves of an ocean, and a swell rolls on after the storm. This page explains how the waves grow, how they calm down and break near a shore, what a gust does to the water and which settings you can change.

## Terms

The page uses these words from oceanography:

- The **significant height** of waves is the mean height, from trough to crest, of the highest third of them. It is close to what a sailor would call the height of the waves.
- The **wind sea** is the waves of the wind that blows now.
- The **swell** is the waves of winds that blew before. They are longer and smoother than the wind sea.
- A **whitecap** is the white foam on a wave that breaks because the wind made it too steep.

## How waves grow

Waves grow for as long as the wind blows and for as far as it blows over water. They stop when they travel as fast as the wind does. The table shows the significant height, the time between two waves and how long the wind needs to raise them:

| Wind | Pond, 100 m wide | Lake, 10 km wide | Ocean |
|---|---|---|---|
| 5 m/s | 3 cm | 0.3 m every 2.3 s, after 3 hours | 0.6 m every 4 s, after 9 hours |
| 10 m/s | 5 cm | 0.5 m every 3 s, after 2 hours | 2.5 m every 8 s, after 18 hours |
| 20 m/s | 10 cm | 1 m every 4 s, after 2 hours | 7 m every 13 s, after a day |

The width is that of the water along the wind. A long lake therefore has higher waves when the wind blows along it than when it blows across. An ocean counts as 500 km wide at most, because no storm is wider than that. On a small planet it is a quarter of the way around.

When the wind drops or turns, the waves that it can no longer keep become the swell. The swell leaves more slowly the longer its waves are and the wider the water is. An ocean stays rough for hours after a storm, and a pond is calm at once.

The numbers come from measurements at sea: the growth over distance from the JONSWAP experiment (Hasselmann and others, 1973), and the growth over time from the Coastal Engineering Manual of the United States Army Corps of Engineers. The tests compare both.

Time here is the time of the weather. In a level whose weather goes 100 times as fast, a storm raises its sea 100 times as fast.

## Waves in shallow water

A wave moves the water under it to a depth of about two thirds of its own length. Where the ground is nearer than that, the wave loses height to it. A long swell therefore feels the ground far from the shore, and short waves feel it only at the beach. No sea is higher than about six tenths of the depth, because higher waves break. At the edge of the water there are no waves at all.

The table shows how much of their height the waves keep over each depth, before the limit of six tenths:

| Depth | Swell, a wave every 12 s | Wind sea, a wave every 4 s |
|---|---|---|
| 100 m | 97 % | 100 % |
| 20 m | 53 % | 100 % |
| 10 m | 37 % | 96 % |
| 5 m | 26 % | 78 % |
| 1 m | 12 % | 35 % |

This works for the sea of a planet and for flat water, and there is nothing to set. The ground is whatever is solid there: a voxel terrain, dunes or a mesh. When somebody digs a harbour, the waves in it become higher within a few seconds.

The loss of height follows Kitaigorodskii (1975), as the TMA spectrum uses it (Bouws and others, 1985), and the limit follows Thornton and Guza (1983).

A game can ask how deep a water is at a place with `water_component::depths::depth_at`, and what waves keep over that depth with `helio_water_api::shallow::kept`. Neither needs a graphics card.

## Waves that break on a shore

On a shore, the waves also roll over. This is the same on a planet and on flat ground. A **breaker** is a wave that has become too high for the water under it. It rises towards the beach, turns white at its crest, and leaves a trail of foam behind it.

The breakers belong to the sea that the wind has raised. They are as high as its waves are, they come as often, and a shore that faces away from the wind gets a quarter of their height. A calm sea has none that you can see. There is nothing to set, and they follow the ground: a few seconds after somebody digs at the beach, the waves break where it is shallow now.

A wave runs slower the shallower the water is. For each place near a shore, the engine therefore works out how many seconds a wave still needs to reach the beach, and which way it goes. All places with the same number of seconds are on one crest, so the crests bend along the coast.

The engine works this out from the same maps of the ground that calm the waves down. The narrowest map tells of the coast near the camera. Between 190 m and 290 m from the camera, a wider and coarser map takes over. The two maps differ by about a second in when a wave arrives. The engine therefore takes the mean of both where they meet, so that a crest continues from one map into the other. The breakers are whole up to about 1 km from the camera and gone at 1.5 km. Beyond that, the sea only calms down towards its shores.

From far away one pixel can be wider than a wave. Single crests would then flicker as the camera moves. There the engine draws no crests. It makes the sea as rough and as white as the crests would make it on the whole.

The level's code can give flat water a map of its shore with `set_shore_map`. That water then has the breakers of that map instead. The page `feature/SHORELINE.md` in the water plugin describes that map, and the breakers that the engine makes itself.

### Crests that curl

Near the camera a high crest curls over. Its top is thrown forward as a **lip**, which arches over the hollow front of the wave and falls into the water before it. The curl begins where the water is three to five times as deep as the crest is high. Waves lower than about 40 cm from the rest to the crest do not curl fully, and those below 20 cm do not curl at all.

Only the picture has the lip. Under it there is water over water, so "how high is the water here" would have two answers. The camera, the sand and everything else that asks for the height get the wave without its lip.

### Spray and wet ground

A crest that breaks throws **spray**: droplets that leave the lip about as fast as the wave runs, slow down in the air and fall back. The engine draws spray up to 350 m from the camera, which code can change in `WaterSpraySettings`. The engine draws it after the fog, so that a droplet is seen through the fog at its own distance.

A wave that has broken runs up the beach. It leaves a film of water with foam at its front, which drains until the next wave comes. The ground it leaves is dark, and it loses its shine within some seconds. Higher and longer waves run up farther. How high they can get follows the formula of Stockdon and others (2006) for a beach that rises 1 in 20. On a flat beach the water turns sooner, because it has only a part of the wave's time to run up. Not every wave comes as far as the one before it. The engine wets whatever stands there, such as sand, rocks and objects, because it changes the surface after all of them are drawn and before they are lit.

## What a gust does

A gust crosses the water as it crosses a field of grass, and the same gust does both. Where it is, the small ripples stand steeper. They scatter the light, so the water looks darker and its reflections are blurred. Sailors call this a cat's paw.

The wind also decides how much of the water is white. There are no whitecaps below about 4 m/s. At 9 m/s about 1 % of the sea is white, at 16 m/s about 5 % and at 25 m/s about a quarter. These shares follow the measurements of Monahan and Muircheartaigh (1980), and stay the same however far away you look at the sea.

## Settings

The settings are on the `WaterVolumeComponent`:

| Setting | What it does |
|---|---|
| `follows_weather` | Whether the waves are those of the weather. This is on by default, and has no effect in a level without simulated weather. |
| `wave_amplitude` | How much of the waves the water has. The default, 0.5, is all of them, 0.25 is half and 0 is none. |
| `use_global_wind` | Whether the water has the level's wind for its ripples, gusts and whitecaps. When it is off, or when the level has no wind, the water uses `wind_strength`, in metres per second. |

To give one water calm waves in a stormy level, lower its `wave_amplitude`. A harbour behind a wall is an example.

The weather raises waves only while a game runs. While you edit a level, a water has the ripples of the level's wind, and the waves that a level without simulated weather has. Press Play to see the sea that the weather raises.

## Where it is computed

Each water keeps its own sea. The system `pulsar.water.sea` in `water_component::sea` moves them on each frame, and it asks the weather once a second. Nothing here needs a graphics card, so a dedicated server knows the height of the waves as well.

The renderer has one field of waves for the whole level. It takes the waves of the water where they are highest, and each water shows its own share of that height. The field is made of two parts with a direction and a period each, one for the wind sea and one for the swell.

While hills hide a water, its waves rest. The graphics card reports whether any pixel of the surface was in front, and while the answer is no, the field moves in one frame of eight. On a planet the sea lies under all of the land, so this saves about half a millisecond a frame inland. The waves never rest while the camera is under water, or beside a tank whose side is made of glass.

The renderer needs the depth of all of the water that it shows. It keeps three square maps of the ground around the camera, which are 1 km, 4 km and 8 km wide. A background task makes them, and from the two narrower ones also how the waves run to the shore. When the camera moves on, only the new part is asked for, and where the ground changes, only that part is made again. Beyond the wider map all water counts as deep. A wave of 5 m is about a pixel high from there. A map is dropped while the camera is higher above the water than the map is wide. At most four waters have maps at a time.

From far away one pixel covers more of a beach than the waves run up. The ground is then drawn as it is, until the water over it is deeper than the waves are high. Without this rule, low land behind a distant coast is covered in white specks.

| Part | Where it is |
|---|---|
| How waves grow and leave | `water_component::sea` |
| The field of waves | `helio_pass_water_sim::ocean_fft` |
| What shallow ground leaves of the waves | `helio_water_api::shallow`, and `water_waves_kept` in `water_surface_shared.wgsl` |
| How deep the water is | `water_component::depths` |
| How waves run to a shore, and break there | `helio_pass_water_sim::surf`, and `shore_wave` in `water_surface_shared.wgsl` |
| The curl of a crest | `shore_curl` in `water_surface_shared.wgsl` |
| Spray | `helio_pass_water_sim::spray` and `WaterSprayPass` |
| Wet ground | `WetShorePass`, in `wet.rs` |
| Gusts, ripples and whitecaps | `water_blow` and `water_breaking` in `surface.wgsl` |
| Whether anybody sees the water | `helio_pass_water_sim::surface_seen` |
| The shore from far away | `water_shown` in `surface.wgsl` |

## Limits

- All waters of a level share one field of waves, so a pond beside an ocean has low waves that are as long as the ocean's.
- A water whose `follows_weather` is off has the shape of those waves too while another water follows the weather. Only its height is its own.
- In a dead calm the ripples of rivers disappear as well.
- The wind is that of the place that the game is seen from. No swell arrives from a storm beyond the horizon.
- Things that float feel the level of the water and not its waves.
- Only breakers become shorter, turn towards the beach and rise before they roll over. Farther from a shore than about 180 m, waves only become lower.
- The water does not splash up again where a lip lands. The spray stands for that.
- Breakers end at 370 m from the camera where the ground is not loaded farther. On a planet with a radius below about 20 km the maps are narrower, and the breakers end nearer to the camera.
- The wider map has a point every 32 m, so an islet or a gap that is narrower than that has no breakers of its own far away.
- A water whose surface is a mesh, such as a river, does not feel its ground.
- The narrowest map has a point every 8 m, so the waves do not feel a rock or a pier that is narrower than that.
- Waves behave as they do under the gravity of the Earth, on every planet.

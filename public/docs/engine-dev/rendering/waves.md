---
title: "Waves and the wind"
description: "How the wind raises waves on an ocean, a lake or a pond, how gusts and whitecaps show on the water, and which settings change them."
order: 5
lastUpdated: "2026-12-29"
---

The wind makes the waves on a water. Where a sky has [simulated weather](/docs/engine-dev/rendering/weather), each water volume has the waves that this wind would raise on it: a storm needs hours to build up its sea, a pond never has the waves of an ocean, and a swell rolls on after the storm. This page explains how the waves grow, what a gust does to the water and which settings you can change.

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

From far away one pixel covers more of a beach than the waves run up. The ground is then drawn as it is, until the water over it is deeper than the waves are high. Without this rule, low land behind a distant coast is covered in white specks.

| Part | Where it is |
|---|---|
| How waves grow and leave | `water_component::sea` |
| The field of waves | `helio_pass_water_sim::ocean_fft` |
| Gusts, ripples and whitecaps | `water_blow` and `water_breaking` in `surface.wgsl` |
| Whether anybody sees the water | `helio_pass_water_sim::surface_seen` |
| The shore from far away | `water_shown` in `surface.wgsl` |

## Limits

- All waters of a level share one field of waves, so a pond beside an ocean has low waves that are as long as the ocean's.
- A water whose `follows_weather` is off has the shape of those waves too while another water follows the weather. Only its height is its own.
- In a dead calm the ripples of rivers disappear as well.
- The wind is that of the place that the game is seen from. No swell arrives from a storm beyond the horizon.
- Things that float feel the level of the water and not its waves.
- The waves do not become shorter or break as the water becomes shallow.
- Waves behave as they do under the gravity of the Earth, on every planet.

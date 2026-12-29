---
title: "Simulated weather"
description: "How the sky computes the weather of a whole planet, how the clouds and the rain follow it, and how it is saved and shared between players."
order: 5
---

The clouds of a sky can follow weather that the engine computes. Winds carry water from the sea, storms are born, move and die, and it rains where the air rises. This page explains what is computed, how the clouds and the game read it, and what the limits are. The clouds themselves are described in [Sky texture layer](/docs/engine-dev/rendering/sky).

Without this simulation, the settings in the **Weather** category of the `AtmosphereComponent` lay out the clouds with a formula. A formula can place storms, but it cannot let one storm cause the next, and its rain has no reason. The simulation gives both.

## Turn it on

The simulation is off by default, so existing levels look the same. To turn it on, set `weather_speed` on the `AtmosphereComponent` (**Simulated Weather Speed** in the editor) above 0. The value says how much faster than real time the weather goes. At 1, a storm takes days to pass, as on Earth. At 100, it passes in about half an hour.

The simulation reads these settings of the same category:

| Setting | What it does to the simulated weather |
|---|---|
| `cloud_pole` | The axis that the planet turns about. The latitudes are measured from it. |
| `cloud_circulation` | How much colder the poles are than the equator. At 0 there are no jet streams. |
| `cloud_synoptic_km` | The size of the storms |
| `cloud_storminess` | How many storms begin, and how strong they are |
| `cloud_seed` | Which weather it is. The same seed gives the same beginning. |

`cloud_coverage` still says how much of the sky is cloudy on average. The weather decides where those clouds are. `cloud_mesoscale_km` and `cloud_cirrus` work as they do without the simulation. `cloud_circulation_cells` and `cloud_evolution` belong to the formula, so they do nothing while the weather is simulated.

Storms need room. When the radius of the planet is less than four times `cloud_synoptic_km`, the differences from place to place become weaker. When it is not larger than `cloud_synoptic_km`, the weather is not simulated.

## What is computed

The crate `weather_sim` (`plugins/vendor/sky/weather`) computes the weather. It depends on nothing, and names no engine type. The planet is the surface of a cube blown up to a sphere, with 48 by 48 cells on each of its six faces. On Earth, a cell is about 209 km wide. Each cell has two layers of air with their own wind, and the lower layer holds vapour and cloud.

A step moves air and water between neighbouring cells, so both are conserved up to rounding. The sun warms the equator, water evaporates from the sea, and what the air cannot hold becomes cloud. The heat of that cloud lifts the air, which draws more moist air in. The file `MODEL.md` in the crate gives the equations, the measurements and what they were compared with.

A planet smaller than Earth has the weather of an Earth made smaller. Its storms are smaller and pass more quickly, at most 300 times as fast.

## How the clouds follow it

One background thread, `Pulsar-Weather`, steps the weather. A step covers about eight minutes of weather and takes about 25 ms on one core of a cloud server, so in real time the thread is nearly always idle. The thread stays one step ahead of the game. The picture is always blended between two moments that are already known, and no frame waits for the thread.

The way from the simulation to the picture has these stages:

1. For each cell, the simulation gives a share of the sky that is hidden, the kind of cloud, the high cirrus and how broken the clouds are (`weather_sim::Sky`).
2. `helio_pass_sky::weather_map::WeatherMap` packs these for the two moments in 16 bytes for each cell, about 230 KB for the planet.
3. The component `WeatherMapSource` on the sky's instance carries the map to the GPU. It is uploaded once for each step.
4. The cloud pass bakes the planet's weather map from it (`cloud_planet_weather.wgsl`), in place of the formula.

The clouds that players see have shapes far smaller than a cell. Those shapes still come from noise in the cloud shader, and the wind of the level still carries them.

A game that asks about the clouds reads the same map, through `helio_pass_sky::weather::over`. What `cloud_cover` answers is therefore what is drawn.

## Rain

While the weather is simulated, `rain_at` and `pulsar_air::clouds::rain` answer with the rain of the simulation, in proportion to the cloud over the place. The settings `rain_mm_per_hour` and `rain_cloud_cover` are not read. Clouds that a game thinned rain less, as before.

## In the editor, in saved games and with several players

- **In the editor**, the weather does not advance. The clouds are those that a game begins with, and they change when you change a setting. The first weather of a planet appears after about three seconds, because it settles for 20 days in large cells first. Until then you see the clouds of the formula.
- **A saved game** keeps the weather (`weather_kept` on the component), which adds about 300 KB to the file. A loaded game goes on with the same storms. See [Save games](/docs/engine-dev/gameplay/save-games).
- **With several players**, every machine computes the weather from the same seed. The server tells its time every 10 seconds, and all of the weather once in each day of the weather, about 220 KB in parts. A player who joins late receives all of it at once. A server without a GPU computes the weather too, because rain and cloud cover are part of the game.

## Known limits

- The whole planet is sea in a game for now. The simulation knows land and mountains, but the levels do not tell it where they are.
- It rains about 1 mm a day on average, against 2.7 mm on Earth, and the high wind at the equator blows from the east more strongly than on Earth.
- There are no seasons, and day and night do not change the weather.
- The wind of the level (`WindComponent`) does not follow the weather. A storm does not bring wind to the plants.
- Water that a game takes from the clouds or gives to them changes the clouds, and not the simulation.
- The sky does not draw raindrops.

## Related pages

- [Sky texture layer](/docs/engine-dev/rendering/sky)
- [Fluids](/docs/engine-dev/gameplay/fluids)
- [Make a multiplayer game](/docs/engine-dev/multiplayer/multiplayer-game)

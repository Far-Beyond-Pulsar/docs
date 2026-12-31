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

A sky whose clouds are off (`clouds_enabled`) has weather too: that of a planet on which nothing evaporates. The wind blows, some places are warmer than others, and loose dust rises, but there is no rain, snow, lightning or mist. The weather of a planet without vapour is another weather, so it begins anew when you turn the clouds on or off.

## Another planet

Without more settings, the weather is that of Earth. A `ClimateComponent` (**Climate** in the editor) on the same object as the sky says which planet it is instead. Its setting `kind` has these choices:

| Kind | Like | What comes of it |
|---|---|---|
| `Earth` | Earth | Seas, storms that travel, and rain |
| `Desert` | Mars | Thin and cold air. Strong wind lifts dust, which hides a quarter to two thirds of the sky. |
| `Methane` | Titan | Very cold and thick air with slow winds. Methane makes clouds and rain near the equator. |
| `Acid` | Venus | All the air goes round the planet in the same direction, under clouds that hide most of the sky. |
| `GasGiant` | Jupiter | No ground. Streams in belts below, a jet at the equator, and three layers of cloud, each of its own substance. |
| `OneFace` | A planet that always shows its sun the same side | Air rises under the sun and clouds gather there. The night side is clear. |
| `Custom` | Your own | The numbers of the component |

When you choose a kind in the editor, its numbers appear in the other settings, and when you change one of them the kind becomes `Custom`. A script does the same with the method `begin_from`.

The component describes the planet (radius, length of a day, gravity, where the sun is, how different night and day are), its air (amount, warmth, streams and storms), its ground (how much of it is wet, and how much is loose dust) and a list of up to three **substances**. A substance is what the air carries and what makes clouds, such as water, methane or dust. It either rises as vapour, or the wind blows it up from loose ground. Its settings say when it becomes cloud, how soon it rains out, how much of it hides the sky, and how high and how thick its clouds are.

With a climate, the sky's own settings `cloud_circulation`, `cloud_storminess` and `cloud_synoptic_km` are not read, because the climate has these numbers itself. `cloud_pole` and `cloud_seed` still apply.

The setting `air_loses_w_m2` (**Air Loses W M2**) says how much heat the air loses to space. Only clouds give that heat back as they form, so it keeps the rain going. With more of it, it rains more and the winds towards the equator are stronger. Of the kinds, only `Earth` and `OneFace` use it.

How wet and how loose the ground is, the planet of the level says itself, as [The land below](#the-land-below) describes. The two numbers of the component count where there is no such planet, and for ground of an unknown material. Turn `ground_of_level` (**Ground Of Level**) off to use the two numbers all over. The kinds `Acid` and `GasGiant` have it off, because their clouds do not come from the ground.

Any numbers give weather. The function `World::sound` of the simulation changes a number that it cannot compute, such as wind faster than sound, to the nearest that it can.

The radius of the sky (`planet_radius_km`) can be smaller than that of the climate. The planet then has the weather of the larger one, made smaller, as [What is computed](#what-is-computed) describes.

### Small planets

Storms need room. When the radius of the planet is less than four times `cloud_synoptic_km`, the differences from place to place become weaker. When it is not larger than `cloud_synoptic_km`, the weather is not simulated. With a climate, half of its storm size counts instead.

## The land below

When the level has a planet in the middle of the sky, the simulation knows its land. You do not have to set anything. The heights of the ground, the materials on it and the sea change the weather in these ways:

- Water evaporates from the sea and from wet ground. Air that has crossed a desert is dry.
- Mountains stand in the way of the lower air. Where the wind comes up to them it rains, and behind them it rains less.
- The wind lifts dust from dry sand, and none from the sea, from grass or from wet ground.
- Rain wets the ground and snow lies on it, as [Wet ground and snow](#wet-ground-and-snow) describes.
- The air is colder over high ground.

The table shows what each material of the ground does. *Takes* is the rain that the soil can hold before more of it runs off, in kilograms over a square metre, which is the same as millimetres of rain. *Full at first* is how much of that it holds before any weather. *Loose* is how much dust the wind can lift from it when it is dry.

| Material | Takes | Full at first | Loose |
|---|---|---|---|
| `mud` | 200 | 0.9 | 0 |
| `grass` | 150 | 0.5 | 0 |
| `snow`, `ice` | 150 | 0.5 | 0 |
| `dirt` | 120 | 0.4 | 0.1 |
| `sand` | 60 | 0.05 | 1 |
| `gravel` | 30 | 0.1 | 0.1 |
| `stone` | 5 | 0.2 | 0 |
| Any other | 100 | 0.3 at most, or less when the climate says so | As the climate says |

### Wet ground and snow

The ground remembers the weather that was (`weather_sim::Soil`). Each cell keeps three amounts of water for its soil:

- **The top of the soil** takes 5 mm. A shower wets it and a dry day dries it. While it is wet, the wind lifts no dust from it.
- **The soil below** fills from the top within days and gives its water back over weeks. When it is less than three quarters full, less evaporates from it than from the sea. Rain that finds it full runs off, and the simulation does not follow that water.
- **Snow** lies on the soil when it falls under freezing. It hides the soil, it keeps dust down, and it melts by 4 mm a day for each degree over freezing. The water from it goes into the soil.

A dry land therefore stays dry, because little rises from it, and a wet one feeds its own rain. The planet begins with the snow of a winter where the sun leaves it under freezing, because the weather settles in less time than a winter takes.

The sea is always as wet as it was. A level without a planet keeps the two numbers of the climate, which rain does not change.

The simulation knows neither voxel terrain nor water volumes. It asks the two contracts that other systems use as well: `pulsar_solids` for the ground and `pulsar_liquids` for the sea. A source of solid ground takes part when it is a ball (`SolidSource::ball`) whose middle is the middle of the sky. A sea is a liquid that goes all the way round the same middle and has no basin. A lake is too small to count.

A whole planet is a lot of ground, so the simulation does not ask for its columns. It asks for a map (`SolidSource::round_map`), which gives the height and the material of the natural ground, smoothed over the width of a place on the map. The simulation reads 221,184 places, 16 for each cell, on its own thread. For an Earth of voxels this took 0.7 seconds in a development build. It happens once for each planet, and again when all of the planet is replaced.

What happens during a game:

- **The planet is still being made when the level starts.** The weather waits for it.
- **The sea rises or sinks, or the planet turns.** The weather goes on over the new land.
- **Players dig or build.** The weather does not notice it, because a cell is far larger than what players change.

## Day and night

When the level has a sun, the weather knows the hour at every place on the planet. The ground gets warm by day and cold by night, and the air over it follows:

- **It is warmest at about a quarter past two** in the afternoon and coldest around sunrise. Dry ground under a clear sky changes most. Wet ground, clouds and a low sun make the change smaller, and the sea has none.
- **Storms over land come in the afternoon.** The warm ground stirs the air, and the stirred air gets deeper for hours, until towers of cloud grow in it. In the simulation it rains most over land between 15:00 and 17:00, which is when it does on Earth. At sea the hour hardly matters.
- **Little evaporates at night**, because the sun does not shine on the ground.
- **The wind lifts more dust in the afternoon**, because the rising air brings gusts down to the ground.
- **A calm night brings mist** to low land where the air is damp and the clouds have gaps. In the simulation, about a sixth of the land has mist at dawn through which one sees less than a kilometre. It is gone by eight o'clock.

The hour comes from the direction of the level's sun and not from a clock. Turn the light, and the time of day changes everywhere at once: the warmth, the dampness and the mist follow in the same frame, also in the editor. Storms need some hours of weather to grow. A game that turns its light in a circle therefore has days without any other setting. If the light goes round the planet the other way, morning and evening change places.

Two planets can have different hours. Write the name or id of an object into **Star** on the climate of a planet, and that planet's weather has noon on the side that faces the object, seen from the middle of the planet. Two planets on opposite sides of the object then have opposite hours, on the server and on every player's machine. With **Star** empty, or with no object of that name, the hour is the one of the level's sun. The star sets only the hours of the weather: the light that you see on the planet still comes from the level's directional lights.

A sun that never moves is allowed. The warmth and the mist stay those of that hour, and the ground keeps giving water as in the mean of a day, so that no side of the planet dries out.

On the `ClimateComponent`, `day_and_night_c` (**Day And Night C**) says how many degrees dry ground gets from the coldest to the warmest hour. The kinds use about 18 for `Earth`, 66 for `Desert`, 1 for `Methane` and 0 for `Acid` and `GasGiant`. A planet of the kind `OneFace`, or one with `day_hours` at 0, has no hours at all.

### Which light is the sun

The weather names no light. It asks the contract `pulsar_air::sun`, which the lights plugin answers, and your code can ask it as well:

```rust
if let Some(toward) = pulsar_air::sun::toward(world) {
    // Up is away from the planet's middle. Below 0 it is night here.
    let height = toward.dot(up);
}
```

The sun is the first directional light of the level that shines and does not show the disc of a moon. If no such light shines, the first one that is turned off counts. You can therefore turn the sun's light off for the night, and the weather still knows the hour.

The lights plugin's `TimeOfDayComponent` moves that light to its place at an hour (`plugins/vendor/lights/component/src/time_of_day.rs`). A plugin that keeps the level's clock registers a `pulsar_air::clock::ClockRegistration`, as the NPCs plugin does for its day clock, and the component then shows the clock's hour. A write of either one reaches the other. `pulsar_air::clock::hour` and `set_hour` read and write that clock.

## What is computed

The crate `weather_sim` (`plugins/vendor/sky/weather`) computes the weather. It depends on nothing, and names no engine type. The planet is the surface of a cube blown up to a sphere, with 48 by 48 cells on each of its six faces. On Earth, a cell is about 209 km wide. Each cell has two layers of air with their own wind, and the lower layer holds the vapour and the cloud of each substance.

A step moves air and water between neighbouring cells, so both are conserved up to rounding. On Earth, the sun warms the equator, water evaporates from the sea, and what the air cannot hold becomes cloud. The heat of that cloud lifts the air, which draws more moist air in. The file `MODEL.md` in the crate gives the equations, the measurements and what they were compared with.

A planet smaller than Earth has the weather of an Earth made smaller. Its storms are smaller and pass more quickly, at most 300 times as fast.

## How the clouds follow it

One background thread, `Pulsar-Weather`, steps the weather. A step covers about eight minutes of weather and takes about 25 ms on one core of a cloud server, so in real time the thread is nearly always idle. The thread stays one step ahead of the game. The picture is always blended between two moments that are already known, and no frame waits for the thread.

The way from the simulation to the picture has these stages:

1. For each cell, the simulation gives the share of the sky that each substance hides, how tall its clouds grow and how high they stand, the high cirrus and how broken the clouds are (`weather_sim::Sky`).
2. `helio_pass_sky::weather_map::WeatherMap` packs these for the two moments, with the finer patterns that the next section describes, in 32 bytes for each cell, about 520 KB for the planet.
3. The component `WeatherMapSource` on the sky's instance carries the map to the GPU. It is uploaded once for each step.
4. The cloud pass bakes the planet's weather maps from it (`cloud_planet_weather.wgsl`), in place of the formula.

The weather maps are two cube maps with 512 by 512 points on each face:

| Map | What each point holds |
|---|---|
| Amounts | How much more or less of the sky than on average is cloudy, for the cloud layer, for the first of **More Cloud Decks** and for the other decks. Also the share that cirrus hides. |
| Shapes | How far the clouds are from flat sheets to towers, how open the cells between them are, and how high the base of the cloud layer stands in its band. |

The clouds over dry air stand higher than those over damp air, because air has to rise further before its vapour becomes cloud. They also stand higher over mountains. The base of the cloud layer therefore rises by up to 60% of the band between **Cloud Bottom** and **Cloud Top**. Clouds that are towers keep their tops, and flat clouds rise with their base.

### Several substances

The air of a planet can hold up to three substances, and each makes clouds at its own height. A sky with as many decks shows each substance in a deck of its own: the cloud layer shows the first substance of the climate, and **More Cloud Decks** show the ones that follow. Where one deck is clear, the colour of the next one shows through. A sky with fewer decks leaves nothing out, because its last deck shows all the substances that are left. A climate has at most three substances, so a fourth deck shows the same one as the third.

On a planet of the kind `GasGiant`, the high clouds and the deep ones lie in different places. The deep gas streams in belts. Ammonia comes up between the belts, in the zones, and makes high, bright clouds there. Water comes up in the belts, where the air above has little ammonia, so you look down on the deeper clouds. The measurements of the space probe Juno point to this pattern on Jupiter. The setting `in_belts` (**In Belts**) of each substance says where it comes up: with 1 it rises in the belts and sinks between them, with -1 it does the opposite, and with 0 it rises everywhere. It does nothing on a planet without streams below.

`cloud_coverage` and the `coverage` of each deck say how cloudy that deck is on average. The heights and the colours of the decks are also yours to give, because the simulation does not know which look a game wants.

### Patterns finer than a cell

A cell is wide, and the clouds in it are not the same all over. From space, a real storm shows arms that wind into a spiral, and a front is torn into streaks. The simulation gives these shapes without computing smaller cells.

A pattern of patches and bands is laid on the air, and the air carries it. Each cell knows where its air was when the pattern was laid (`weather_sim::Pattern`), and the shader reads the noise at that place instead of at the cell. A storm therefore winds the pattern up, and a jet stretches it. On Earth the pattern goes from about 1,500 km down to about 50 km.

The pattern is as strong as real clouds are at these sizes. Satellites and aircraft find that clouds and winds have no favourite size: the larger the area, the more it differs from the next one, by the same law from a few kilometres to more than a thousand. The variance falls with the wave number as `k^(-5/3)`. The renderer takes the strength of the pattern from that law, from the size of the mesoscale (`cloud_mesoscale_km`) up to the size of a storm. Areas a few hundred kilometres wide are therefore nearly clear or nearly closed, with broken clouds between them. The pattern takes from one place what it gives to another, so a cell keeps the amount of cloud that the simulation gave it.

A sky without the simulation uses the same pattern, wound up by the storms of its formula. A sky with `cloud_storminess` and `cloud_circulation` of 0 has none.

After some days the wind would stir any pattern into nothing. For this reason there are two, and each is laid again when it is old, at a moment when only the other one is visible. Each keeps the size it was laid with, so a game can change its climate without a jump in the clouds. A pattern lasts as long as a storm of the planet does, from 1 to 15 days.

The clouds that players see from the ground have shapes smaller than that. Those shapes still come from noise in the cloud shader, and the wind of the level still carries them.

A cell that the simulation fills with cloud keeps some gaps in the picture, and a cell without cloud can have a few, because no area of that size is ever fully closed or fully clear. The mean over the planet stays what `cloud_coverage` asks for. Only a deck whose own coverage is above 0.93 has fewer gaps than that, and at 1.0 it has none, as on Venus.

### The game sees the same clouds

A game that asks about the clouds reads the same map, through `helio_pass_sky::weather::over`. What `cloud_cover` answers is therefore what is drawn.

## Rain

While the weather is simulated, `rain_at` and `pulsar_air::clouds::rain` answer with the rain of the simulation, in proportion to the cloud over the place. The settings `rain_mm_per_hour` and `rain_cloud_cover` are not read. Clouds that a game thinned rain less, as before.

A script can also ask which substance rains. `rain_of(entity, point, substance)` gives the rain of one substance in mm per hour, and `falling(entity, point)` names the substance that rains most there, or gives an empty text where nothing does. Each substance of the climate has a name (**Name**), such as `water` on Earth or `methane` and `acid` in the other kinds. A substance without a name answers to `substance` and its place in the list, such as `substance 2`. A sky without the simulation rains `water`.

The drops that you see look as their substance says. Each substance has **Drop Colour**, **Drop Size** and **Fall Speed**: the colour of its drops, how many times as large as water's they are, and how many times as fast they fall in the same gravity. Methane falls slowly in large drops, acid is yellow, and the gas giant's ammonia is pale. Where two substances rain at once, the drops are in between, by how much of each falls. What a coloured rain wets also takes its colour, where the drop colour is not a grey: acid leaves yellow ground, and water leaves no colour. The colour stays until another rain falls. The clouds and the haze look as they do for water.

### Showers and storms

A cell of the simulation is some 200 km wide on Earth, and a shower is not. While a game is played, the sky plugin therefore divides the rain of a wide country in two:

- **Rain from sheets of cloud** falls under all the clouds of the country, more where they are thick. Fronts far from the equator bring almost only this.
- **Showers** fall from storms. A storm is a tower of cloud 24 km wide with a shower of 18 km under it. It brings 20 mm an hour in its middle on average, and twice as much in the middle of its life. In the tropics 57 % of the rain comes from storms, where radar in orbit sees 60 %.

A storm lives for 40 minutes, and the wind carries it along with the clouds. It grows with the rain of its country, rains and thins out again, so a player sees it come over the plain, stands in it for a quarter of an hour and has the sun back. The country as a whole gets as much rain as the simulation has for it: most places are dry, and a few get a lot. Where a storm lifts enough warm and damp air it also has [lightning](#thunderstorms).

You do not place storms, and there is no list of them. Which there are follows from the weather, its seed, its clock and how far the wind has carried the clouds, so every player of a game has the same ones. A game that takes the cloud of a storm also ends its shower. In the editor, before you press Play or [run time](#running-the-weather-in-the-editor), no time goes by and all of the rain falls under all the clouds.

The camera sees the towers of storms up to 120 km away. A tower ends at the top of the cloud layer, so raise **Cloud Top** if you want storms that stand high over the other clouds.

## The weather at a place

Game code and plugins ask `pulsar_air::weather` for the weather near the ground of any place. It works on a server too, and it does not depend on what the camera sees.

```rust
// One place.
if let Some(weather) = pulsar_air::weather::at(world, place) {
    if weather.snow > 0.0 {
        // The weather can go faster than the game.
        whiten(place, weather.snow * weather.runs * seconds);
    }
}

// Many places. Keep the list and use it again in the next frame.
pulsar_air::weather::at_all(world, &places, &mut answers);
```

The answer is `None` where no weather is simulated, so keep a setting of your own for that case. It has these values:

| Value | What it is |
|---|---|
| `warmth` | How warm the air is at this hour, in kelvins. It is colder higher up. |
| `day_warmth` | The same as the mean of the whole day. Whether snow stays on a mountain depends on this value and not on the hour. |
| `damp` | How close the air at the ground is to dew, from 0 to 1. This is its relative humidity. Air without any vapour has 0. It is higher at night, because cold air holds less. |
| `mist` | How much water hangs as mist in the low land around, in kilograms in a cubic metre. 0.0001 leaves about 200 m to see. |
| `wind` | The mean wind in metres per second, in the axes of the world. [Wind and gusts](/docs/engine-dev/rendering/wind) explains the gusts in it. |
| `rain`, `snow` | What falls, in metres of water a second. Snow counts as the water that it melts to. |
| `dust` | How much dust the air over the place holds, in kilograms over a square metre |
| `dims` | How much of the light from straight above that dust takes, as an optical depth. A depth of 1 leaves about a third of the light. |
| `dust_reaches` | How far up from the ground most of that dust reaches, in metres |
| `lifts` | How much dust the wind lifts from the ground, in kilograms a square metre each second |
| `settles` | How much of that dust settles, in kilograms a square metre each second |
| `cover` | How much of the sky the clouds hide, from 0 to 1 |
| `soaked` | How wet the weather has left the top of the soil in the country around, from 0 to 1. It is 0 over the sea. |
| `lies` | Snow that lies in the country around, in kilograms over a square metre |
| `runs` | How many seconds of the weather go by in one second of the game. It is 1 in real time and 0 while the weather stands still. |

The values go smoothly from one cell of the simulation to the next. The clouds decide where exactly it rains, so rain begins and ends with the cloud that a player sees. Above the clouds nothing falls. Dust is where the clouds are as well: `dust`, `dims`, `lifts` and `settles` are higher under thick cover and close to 0 in a gap, and their mean over the country stays what the simulation has.

`rain`, `snow`, `lifts` and `settles` count for each second of the weather. When you add them up over the frames of a game, multiply the seconds of the frame by `runs`. Otherwise a level whose weather goes 100 times as fast gets a hundredth of its rain.

`soaked` and `lies` are the mean of a wide land, about 200 km on Earth. Use them for how a place is when players first come there. From then on, add what falls on that place yourself, from `rain` and `snow`, because a single cloud wets one valley and not the next. [Loose ground](/docs/engine-dev/gameplay/loose-ground) works this way: its snow lies where it is cold, its mud dries, and its tracks fill up.

The level's wind follows the weather as well, unless the `WindComponent` says otherwise. The sea follows that wind: a storm builds up its waves over hours, and a swell stays when it has passed. [Waves and the wind](/docs/engine-dev/rendering/waves) explains how.

## Rain and snow that you see

While it rains or snows where the camera is, the particles plugin draws what falls. You do not place anything. The rain begins when the cloud that brings it is overhead, and it is as heavy as `pulsar_air::weather` says for that place. Without the simulation, the rain that `rain_mm_per_hour` gives to the clouds of the sky falls in the same way. It is always rain and never snow, and it has no haze.

- **Drops and flakes have their real sizes and speeds.** Heavy rain has larger drops, and larger drops fall faster, up to about 9 m/s on Earth. A flake sinks at about 1 m/s and sways. On a planet with less gravity everything falls more slowly.
- **The wind carries them**, with its gusts, so rain comes in at a slant and in sheets.
- **They take the light of the place** like any other particle: the sky, the sun and the lamps. You see rain best round a street lamp.
- **They end where something is in the way.** No rain falls under a roof, a bridge or a tree, and none below the surface of the sea. Where a drop lands, on the ground, on a roof or on water, there is a small splash.

A real cubic metre of heavy rain holds more than a thousand drops, which is more than anyone can draw. Each drop on the screen therefore stands for several. Near the camera they together hide as much of what is behind them as the real rain does, and light rain has fewer and fainter ones. Drops are drawn up to 31 m from the camera. Farther away the rain is the haze that [The fog follows the weather](#the-fog-follows-the-weather) describes.

The project setting **Rain and Snow** of the particles says how many drops, and how many flakes, there are at most. With fewer, each stands for more of the rain. **Off** draws none, and leaves the haze. Nothing is computed for the rain in dry weather.

### What lies open to the sky

To know where rain can fall, the renderer keeps a map of the 64 by 64 metres round the camera. For each square of 25 cm the map has the height of the first thing that something falling straight down meets. The renderer finds it with rays through the scene, so everything that rays meet counts: meshes, terrain and trees, whatever plugin draws them. Each frame asks for a sixteenth of the map, so a door that opens in a roof lets the rain in about a third of a second later. When rain begins, and when the camera is put somewhere else, there is no map of the place yet. For that first quarter of a second nothing falls round the camera, so it never rains in a house.

The haze of the rain and of the snow reads the same map, so a house is clear inside while it pours outside.

Wet ground is seen from farther away than drops are, so there is a second, coarser map. It covers 512 by 512 metres with squares of 2 m, and it costs as many rays as the first one. Each map is only made while something reads it.

Your own pass can read them as well. Call `shelter::Level::Near.request` (from `helio_frame_api`) while the graph is built, declare the inputs that `Level::frame` and `Level::map` give, and call `shelter_open` or `shelter_over` in the shader. For both maps, ask for `Level::Far` as well and call `shelter_open_far`, which reads the fine map where there is one. `request_while` does the same for a pass that needs a map only in some frames.

Reflections and other rays that cross the fog do not read the map, so a mirror under a roof can show some haze.

## Wet surfaces and puddles

Rain wets what it reaches: rock, roads, roofs, terrain and meshes. You do not add a component for it. The plugin `pulsar.loose_ground` does it in every level that has a weather, and also under clouds that rain by the setting `rain_mm_per_hour`.

- **A film of water covers the surface within minutes.** Rough material such as stone or earth gets darker, because the water in its pores keeps light in. All of it gets smoother, so it mirrors the sky and the lamps. A wall gets less of it than the ground, and the underside of a bridge gets none.
- **Puddles fill the hollows of level ground.** What the film cannot hold runs into them, and after about an hour of ordinary rain they are full. While it rains, the drops make rings in them near the camera.
- **It dries again.** Film and puddles dry as open water does in the same warmth, wind and damp air. On a mild day the film is gone within an hour or two, and the puddles last for half a day.
- **Puddles freeze.** Below 0 °C a layer of ice grows on them from the top. With 6 degrees of frost and a light wind it grows by about 1 mm an hour, so a full puddle is solid after about seven hours. The ice is white where it holds air, has straight cracks and shows no rings. Above 0 °C it melts at the same speed.
- **Melting snow fills puddles too**, where the weather has snow on the ground. Such puddles freeze again at night. When you arrive in frost, the puddles that yesterday's thaw left are already ice.
- **What is under a roof stays dry**, up to 256 m from the camera. Farther away, everything counts as open.

Characters and vehicles notice the water too, in the same puddles that you see. The table shows how much grip a tire keeps there, compared with the same road when it is dry.

| Ground | Grip that is left |
|---|---|
| Wet | 70% |
| In a puddle | 60% |
| On ice | 12% |

A character walks as usual on wet ground, but it slides on ice. It can only speed up, turn and stop slowly there, so it needs about 8 m to stop from a speed of 4 m/s. To change how much a character slides, set `slides_on_ice` (**Slides On Ice**) of its `CharacterControllerComponent`. With 0 it walks on ice as on any other ground. For a tire with its own values, add surfaces with the names `water` and `ice` to the wheel file.

Snow, mud and sand that lie on the ground are drawn over it and get wet in their own way, as [Loose ground](/docs/engine-dev/gameplay/loose-ground) describes.

The engine does not simulate each puddle. It keeps three amounts for the country round the camera: the film, up to 0.4 mm, the water in the hollows, up to 8 mm, and how much of that water is ice. Where the hollows are comes from a pattern that depends only on the place, so a puddle is in the same place for every player and after a saved game is loaded. When the camera goes to a place more than 5 km away, the amounts begin again with what an hour of the weather there would leave.

Two passes draw it (`Geometry: Wet Ground Mask` and `Geometry: Wet Ground`). They change the colour, the roughness and the direction of the surfaces before the light is computed, so every light and every reflection takes part. In dry weather neither pass runs.

## Thunderstorms

Where the simulated weather lifts much warm and damp air, there is lightning. You do not place anything, and there is no setting for it. A planet like Earth has some 27 flashes a second, most of them over land in the afternoon. Satellites count about 46 on the real Earth.

A flash belongs to a storm, and [Showers and storms](#showers-and-storms) explains where those are. A storm has three flashes a minute on average, more in the middle of its life. A country with little lightning has few storms that thunder, and not many weak ones.

A flash shows in four ways:

- **It lights the clouds from inside.** The glow flickers, because a flash is several strokes along one path.
- **One flash in four strikes the ground**, and you see its bolt under the clouds. The others stay in the clouds.
- **It lights the ground**, with shadows, as a point light does. Two flashes at most do so at the same time. Up to eight show in the clouds, from as far as 120 km away.
- **It thunders**, if the audio plugin is on. The thunder arrives three seconds later for each kilometre, from the side where the lightning was. A bolt near you cracks, and one far away rumbles. Beyond 22 km you see lightning and hear nothing. The project setting **Thunder** of the audio says how loud it is.

The engine keeps no list of flashes. Which there are follows from the weather, its seed and its clock, so every player of a game sees the same ones, and a server knows them too.

### React to a strike

The sky's `AtmosphereComponent` raises the event `AtmosphereComponent.lightning_struck` when lightning strikes less than 5 km from a player. Use it to set a tree on fire, to hurt who stands there or to put out the lights of a town. These are its values:

| Value | What it says |
|---|---|
| `x`, `y`, `z` | Where it struck, in metres in the world. A house or a hill in the way of the bolt is what it strikes. |
| `strength` | How strong the flash is, where 1 is a usual one |

In a game with several players every machine raises the event, each for its own copy of the world. Let the server alone decide what a strike does, such as how much it hurts.

[Component events](/docs/engine-dev/scene-data/component-events) explains how a script or Rust code listens to an event.

### Ask for the flashes from Rust

Rust code can ask for all flashes, and not only for those that strike the ground. `pulsar_air::lightning::around` gives those round a place that began within a range of seconds before now. The audio plugin finds its thunder in this way: that of a flash arrives after its distance divided by `Flash::THUNDER`, which is 340 m/s. A plugin with a weather of its own offers its flashes with a `LightningRegistration`. Only one plugin of a project can do so at a time, so turn the sky's weather off or replace it.

## The fog follows the weather

A sandstorm seen from space is a brown cloud. From inside, it is a wall that ends the view after some hundred metres. The clouds show the first, and the level's global fog (`GlobalFogComponent`) shows the second.

The values that you give the fog are those of a usual day, and the weather changes the picture in two ways:

- **Damp air makes the haze thicker.** The grains of haze take water from damp air and grow, so they scatter more light. The fog of a usual day has a relative humidity of 70%. At 90% it is 1.6 times as thick, and in dry air about 0.6 times.
- **Dust, rain, snow and mist add a haze of their own.** This haze is separate from yours, so it also appears where your own fog is thin. It differs from place to place: you see a dust storm or a shower come over the plain, with clear air beside it.

The weather says how much of each thing is in the air, and the fog plugin turns the amount into the light that it takes. It uses what others have measured, so the view ends where it does outdoors:

| In the air | How far you see | Where the numbers come from |
|---|---|---|
| Rain, 25 mm an hour | About 2 km | Atlas (1953) |
| Snow, 1 mm of water an hour | About 1.6 km | Warner and Gunn (1969) |
| Mist, 0.1 g in a cubic metre | About 200 m | Kunkel (1984) |
| Dust, in the middle of a strong storm on a planet like Mars | About 800 m | The amount of dust in the simulation and how much of it hides the sky |

The dust is in two layers. Most of it is mixed through the air, up to a height of 1.5 to 3 km. The dust that the wind lifts at that moment lies thickest along the ground, and a third of it is left 160 m higher. When you climb a hill in a storm, you therefore see farther. Both layers together hold exactly the dust that the weather has over the place.

Mist lies in the low land, and each valley has its own. For every place of its map of the ground, the fog looks in eight directions, 800 m away, and puts the mist at a height that a quarter of those places are under. A third of the mist is left 40 m higher. From a hill you therefore look down on two valleys that are filled with it, also when one of them is much higher than the other.

These settings of the `GlobalFogComponent` control the behaviour, in the category **Weather**:

| Setting | What it does |
|---|---|
| `follows_weather` | Whether the fog follows the weather. It is on at first, and does nothing in a level without simulated weather. |
| `weather_haze` | How much of the weather's dust, rain, snow and mist is in the fog. 1 is as much as there is, 3 is three times as much, and 0 leaves your fog as it is. |
| `dust_color` | The share of red, green and blue light that the dust scatters |

The engine never saves what the weather does to the fog. The values in the level stay the ones that you gave.

### Two maps round the player

The fog has to know the weather at every point that a ray of light crosses, and the weather is computed on the CPU. The system `pulsar.fog.weather` therefore keeps two maps round the place that the game is seen from, and the shaders read them (`fog_weather.wgsl`). Both have 64 by 64 points:

| Map | From one point to the next | What each point holds | When it is made again |
|---|---|---|---|
| The amounts | 1 km | How much dust, rain or snow, freshly lifted dust and mist there is | Every second |
| The ground | 250 m | The height of the ground, and of the low land around | When the player has gone 2 km. On flat land also every 4 seconds, because players can change it. |

The points stay where they are in the world. When the player moves on, new points appear at one edge, so nothing swims. On a planet with a radius under 320 km the points are closer together, because a flat map cannot cover more of a small ball.

A map of the amounts asks for the weather of 4,096 places. The system spreads them over a second, about 70 in a frame at 60 frames a second, and the fog blends from the last map to the next. When there is no map yet, the first one is made from 64 places, so that no frame has to wait. The map of the ground is made in a background job (`helio_tasks::submit`). A voxel terrain computes the shape of its land when it is first asked for it, and in our measurements that took up to 0.7 seconds, which no frame can wait for.

The haze itself is up to four `GlobalFogComponent`s on objects that no list shows, one for each amount. The fog pass draws them like any other. The row of such a fog names its amount (`GlobalFogRow::map`), and its extinction is the highest anywhere on the map, so a pass that does not read the maps still knows an upper limit. The light of the sun loses the same dust and rain on its way: under a storm the air is darker, and a clear gap lets the light in.

The ground under the haze gets darker as well. Most of the light that dust or mist takes from the sun's beam is only turned aside, and much of it still reaches the ground. The fog pass therefore computes the share of the sunlight that comes down in any way, and not only the share that comes straight. It does so for each colour, so the light under red dust is red. With dust of the default colour and an optical depth of 2, about 80% of the red light and 35% of the blue light reach the ground under a high sun.

The pass stores these shares for 64 by 64 places, 1 km apart, and for 16 heights above the land of each place. The top of a mountain therefore gets more light than the valley in the same storm. Whatever the sun lights reads them (`sun_transmittance_at` and `sun_transmittance_towards` in the shaders). The fog itself does not, because it already counts the same dust on the way of its light. Only the haze of the weather dims the ground. Fog that you author does not, whatever its density.

The maps end 32 km from the player. The froxel grid of the fog, which divides the view into small blocks, reaches that far while the weather has something to show.

The fog pass usually drops its history when a fog changes, so that an edit shows at once. For the weather's changes it keeps the history and blends, because the row of the fog says that its values drift (`GlobalFogRow::drifts`). Without that, a coming storm would flicker.

From high above, the weather of one place says nothing about the rest of the planet. The weather's part of the fog therefore fades out between 6 km and 25 km over the ground, and from there on the clouds alone show the storm.

## Changing the climate during play

A planet can warm or cool while its weather runs, for seasons, an oval orbit or a machine that warms a world. Change `warmest_c`, `upper_air_warmer_by_c` or `air_km` on the `ClimateComponent`, and the weather goes there at the pace at which its air warms (`warming_days`): after that many days of weather it has gone about two thirds of the way. Winds, clouds and storms stay. `sun_latitude_deg` and the other numbers of the climate take effect at once.

`warmest_c` moves the temperature, and with it where rain falls as snow. It does not change how much vapour the air can hold, which each substance says for itself.

These values make another weather, which begins anew: the radius, `day_hours`, `gravity_m_s2`, `air_density_kg_m3`, `air_heat_j_kg`, `cloud_pole`, `cloud_seed`, and the number of substances, which also changes when you turn the clouds off or on. In the editor, unless you [run time](#running-the-weather-in-the-editor), every change begins it anew.

A saved game and a player who joins late get the value that the planet has reached, and go on from there.

## Running the weather in the editor

To see how a climate behaves without pressing Play, open the viewport's **Overlays** menu and choose **Run time**, **Run time 60 times as fast** or **Run time 600 times as fast**. Clouds, rain and wind then move as they do in a game, and a change of `warmest_c` [drifts in](#changing-the-climate-during-play). Lightning is not shown.

Choose the same entry again to stop. The weather goes back to the clouds that a game begins with. The switch is yours and lasts for the session: it is not saved, and it does not change the level. Choosing it also turns **Realtime** on, because the weather only runs while the level's main viewport draws.

## In the editor, in saved games and with several players

- **In the editor**, the weather does not advance unless you run time. The clouds are those that a game begins with, and they change when you change a setting. The first weather of a planet appears some seconds after its ground is there, because it settles for 20 days in large cells first. Until then you see the clouds of the formula. When you press Play, the game starts under the clouds that the editor showed, and goes on from there once its own weather is ready.
- **A saved game** keeps the weather (`weather_kept` on the component), which adds about 440 KB to the file, or 550 KB over a planet with soil. A loaded game goes on with the same storms. See [Save games](/docs/engine-dev/gameplay/save-games).
- **With several players**, every machine computes the weather from the same seed. The server tells its time every 10 seconds, and all of the weather once in each day of the weather, about 330 KB in parts, or 410 KB over a planet with soil. A player who joins late receives all of it at once. A server without a GPU computes the weather too, because rain and cloud cover are part of the game.

## Known limits

- The clouds of every substance are lit as clouds of water droplets, in the colour that the sky's settings give.
- Where the deep gas of a gas giant rises and sinks is a number that you give (`in_belts`), like the belts themselves.
- The decks under **More Cloud Decks** have the towers and the open cells of the cloud layer, and their base stays at the height that you give. Only their amounts are their own.
- `rain_at` and `pulsar_air::clouds::rain` answer with everything that rains together. To tell the substances apart, use `rain_of` or `falling`. Dust that settles is not rain.
- Every substance wets the ground as water does. Only its colour differs.
- The belts of a gas giant are numbers that you give, as streams in the deep gas. The simulation carries them up to the clouds and lets storms disturb them, but it does not find them, because what makes them is finer than its cells.
- Only a planet has land for the weather. Over a flat level the ground is the same everywhere, because the level is smaller than one cell.
- Rain that runs off the ground is gone. It makes no rivers, and it fills no lakes.
- What digging, building or growing changes on the ground does not change how much rain it takes.
- The climate's **Star** moves the hours of the weather and not the light on screen, which is the same directional light on every planet.
- A sky does not turn with its planet. When the planet turns in the level, its land goes round under the weather.
- The high wind at the equator blows from the east more strongly than on Earth.
- There are no seasons. The latitude where the sun is overhead is a setting of the climate, and the level's sun does not change it.
- The level has one wind at a time, that of the weather where the game is seen from. The plants on the other side of a planet move in it too.
- On a graphics card without ray queries only voxel terrain answers the rays that look for roofs. A house of blocks stays dry inside, but under a roof of meshes it rains and the floor gets wet.
- Rays go through glass, so rain does too. A glass roof keeps nothing out.
- Whether rain reaches a place is judged straight up from it. Rain that comes in at a slant does not enter through an open door.
- The haze of the rain shows also under a roof that is more than 32 m from the camera, and your own fog and mist show under every roof.
- Farther than 32 km from the player, only the clouds show a storm.
- The sunlight that dust and mist scatter still comes from the direction of the sun, so shadows in a storm are as sharp as on a clear day. The light of the sky on the ground does not get darker.
- The smoke of the Neural Fluids plugin is not dimmed by the weather's haze.
- The damp air's haze and the wind are those of the place that the game is seen from.
- Mist comes only from cold nights. Warm air over a cold sea makes none.
- The weather knows only land that is as large as its cells. A valley is as windy as the ridge above it, and a small island hardly counts.
- Every water has its waves from the wind where the game is seen from. No swell arrives from a storm beyond the horizon.
- Water that a game takes from the clouds or gives to them changes the clouds, and not the simulation.
- Lightning comes only from the simulated weather. The rain that you set with `rain_mm_per_hour` has none.
- The view of a second player on the same machine shows the lightning that is near the first one's camera.
- Every substance that rains makes lightning in the same way as water, and all of it has the same colour. Ash and dust make none.
- A storm is round and does not split, and none grows out of another. Cold air that flows out from under it does not reach the wind.
- Falling dust and hail are not drawn, and drops run down no window.
- Mirrors and the light that bounces between surfaces still see wet ground as dry. Decals stay dry on a wet wall.
- Feet and wheels make no splash in a puddle, and its ice does not break under them.
- A tire that drives fast through a puddle does not float on the water. It only has less grip, at every speed.

## Related pages

- [Sky texture layer](/docs/engine-dev/rendering/sky)
- [Fluids](/docs/engine-dev/gameplay/fluids)
- [Make a multiplayer game](/docs/engine-dev/multiplayer/multiplayer-game)

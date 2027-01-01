---
title: "Sky texture layer"
description: "How the atmosphere component draws the sky, including picture backgrounds, night clouds, stars, shooting stars and multiple planets."
order: 4
lastUpdated: "2026-12-31"
---

The sky in Pulsar is drawn by the `AtmosphereComponent`, which lives in `plugins/vendor/sky`. It draws the atmosphere, clouds, procedural stars, shooting stars and the disks of directional lights that have them, such as the moon. The **sky texture** is one more layer in this stack: an equirectangular panorama (a picture that wraps all the way around the viewer) drawn *behind* all of the other layers.

This page explains how the layers combine, how to control them, and what the sky does at night, over distance and with several planets. To add a sky to a level for the first time, read the guide [Lighting and sky](/docs/guides/game-dev/lighting-and-sky).

## Give a night sky a Milky Way

One task shows how the layers work together. You have a level with a sky and want the Milky Way in it at night.

1. Import a panorama of the night sky, for example an `.exr` file.
2. In the sky's settings, set `sky_texture_file` to it and turn on `sky_texture_enabled`.
3. Turn the sun below the horizon. The Milky Way appears as the light fades. At noon it is still there, but the bright air in front of it hides it, as in reality.
4. Turn on `night_sky_enabled` if you also want the engine's own stars. They are added to the picture and do not replace it. If the picture has stars already, leave them off, or you see two sets.
5. Turn `sky_yaw_deg` to move the whole night sky to where you want it.

You did not have to tell the sky when it is night. Each layer adds its light, and the air decides what gets through. That is the idea behind the next section.

## How the layers combine

```mermaid
flowchart TB
  pano["panorama<br/>(additive, × air transmittance × darkness)"]
  lut["atmosphere sky-view LUT<br/>(already in the radiance)"]
  disks["directional-light disks / emitter disks (moon)"]
  stars["procedural stars + shooting stars<br/>(only when night_sky_enabled)"]
  sum(("+"))
  clouds["clouds composite over the result"]
  pano --> sum
  lut --> sum
  disks --> sum
  stars --> sum
  sum --> clouds
```

Each layer has its own switch on the component (`sky_texture_enabled`, `night_sky_enabled`, `shooting_stars_enabled`, `clouds_enabled`). Turning on the texture never turns off a procedural layer, and the reverse is also true. The panorama affects appearance only. Scene lighting, including moonlight, comes from `LightComponent`s.

## Controls

The following properties are in the **Sky Texture** category, except for the sky rotation angles, which are in the **Night Sky** category.

![The World panel showing the settings of the Sky atmosphere component next to a sky in the viewport](/docs/assets/lighting-and-sky/02-create-sky-button.png)

*The sky settings in the World panel.*

| Property | Meaning |
|---|---|
| `sky_texture_enabled` | Off by default, so saved levels load unchanged |
| `sky_texture_file` | A project texture asset (`TextureSrc`, chosen with the asset picker and stored as its asset id), in `.hdr`, `.exr`, `.png` or `.jpg` format. Levels saved with a path relative to the project still load. With no file chosen, only the procedural sky is drawn. |
| `sky_texture_intensity` | Radiance multiplier. The default is 10, because the CC0 layers are physically faint. |
| `sky_texture_opacity` | The share from 0 to 1 that is added over the atmosphere |
| `sky_texture_{yaw,pitch,roll}_deg` | The orientation of the panorama in the sky: yaw about Y, then pitch about X, then roll about Z |
| `sky_{yaw,pitch,roll}_deg` (Night Sky) | Turns the whole sky, in the same order: stars, shooting stars and panorama together. The sun and the moon are lights and stay where they are. Turning the sky rebuilds nothing, so it can be animated. |

## Day and night

The panorama, stars and shooting stars fade according to the brightness of the directional lights, not according to a test against the horizon. Once per frame, the sky's resolve kernel (`resolve` in `atmosphere_luts.wgsl`) adds up the luminance of each light, weighted by its elevation (`daylight`), and maps the sum to a darkness value from 0 to 1 (`sky_darkness_of`). The sky is fully dark below about 0.05 and fully day above about 0.6. For comparison, the default sun is about 2 and the default moon is 0.025. The result is stored in `SkyLayersFrame::night.x`, and both the composite and the clouds read that one value. This means that a dim moon being in the sky does not end the night. The panorama is not a daytime backdrop. The module `helio_pass_sky::night` is the CPU twin of these constants and formulas, and `tests/night.rs` holds it to the WGSL.

On a planet (`PlanetAtOwner`), a light's elevation is measured from the camera's own horizon, where "up" is away from the planet's centre, so a round planet has a night side and sunrises. A flat ground level (`GroundAtOrigin`) has world +Y as up wherever the camera is. Above the air, the stars and panorama appear regardless of the sun, fading in from 15% to 45% of the way up.

## The sky from high up

The composite does not work out the light of the air for every pixel. The atmosphere pass keeps it in a table for all directions around the camera (`SKY_VIEW`, 256 by 216), and each pixel reads it between the nearest entries. If the rows of that table are too far apart for how fast the light changes, they show as lines along the horizon.

On the ground, the light changes fastest at the horizon. From high up, nearly all of it fades between the horizon and the level of the camera, which is a band of only 6 degrees at 40 km. The rows therefore follow the height of the camera (`sky_zenith_v` in `frame_sky.wgsl`): the higher it is, the more of them lie in that band. `deep_air_gpu` compares the table with the exact light in every direction near the horizon. The largest difference is 0.1% on the ground, 0.25% at 40 km and 0.8% at the top of the air, 99 km up. Above the air there is no table, and each pixel works out its own light.

Rays that meet nothing, such as those of reflections, read the sky from a second table with maps for 16 heights (`SKY_RADIANCE`). Its rows follow the height of each map in the same way, and a point between two of them reads both where they look at the same part of the sky.

## The sky from below the ground

The air stands on a perfect sphere, but land does not. On flat ground, the sphere touches the world at height 0, so a camera in a valley at -300 m or in a cave is under the sphere. A ray from there never meets the ground from outside. Without a rule for this case, the lower half of the sky would show the stars and the setting sun through the planet.

The rule is that a camera under the sphere sees the sky as from the ground straight above it (`sky_eye` in `sky_layers.wgsl`). Every direction below level then ends at the ground (`sky_meets_ground`), for the sky, the sun, the stars and the clouds. A test in `night_sky_gpu.rs` compares the sky from 20 m, 400 m, 4 km and 11 km below with the sky on the ground.

## Clouds from the ground to orbit

One density function in `clouds_common.wgsl` says where cloud is. The march, the light grid, the shadow maps and the rays all read it, so they agree on every cloud. It asks for the cover of the sky at four scales: the weather of the planet, cells of tens of kilometres, groups of clouds, and the billows of one cloud. Below the scale of the planet, each is a noise volume that repeats.

A pixel seen from far away holds many clouds. If the density in it were an average, the same water would be spread evenly over the pixel and would hide too much or too little of the ground. The function therefore works out two things from the noise that the pixel is too wide to show: what share of the pixel is cloudy (`cloud_cloudy_part`), and how dense the cloud is there. It then returns the density that hides as much as those clouds do with clear sky between them (`cloud_gathered`). `cloud_far_gpu.rs` compares pixels of 3, 12 and 50 km with the same clouds seen close, for six kinds of cloud and five covers. The largest difference is 9% of the sky.

A noise volume that repeats would show the same clouds again and again on flat ground, and rings on a planet, because a sphere cuts the repeats in circles. Two things prevent this, and neither needs another texture read. The volumes are turned, so that no repeat lies along the ground. The surface along which they are read also rises and falls in long waves (`cloud_wave`), so that a place one repeat away reads another height of the volume. `cloud_copies_gpu.rs` measures both on a map from above. `helio_pass_sky::weather::over` computes the same cover on the CPU for the game, and `cloud_weather_gpu.rs` holds the two together, so change them together.

## Several decks of clouds

The air of a planet can hold several substances that condense at different heights. Earth often has thin sheets high above its cumulus. A gas giant has ammonia over ammonium hydrosulphide over water. The sky component therefore has its cloud layer and, under **More Cloud Decks**, up to three more decks. Each deck has its own bottom and top, cover, form, density, size of billows and colour. All of them follow the wind of the layer. When the weather is simulated, each deck is cloudy where its own substance is ([Several substances](/docs/engine-dev/rendering/weather#several-substances)).

Every shader that reads clouds treats a deck as a layer of its own (`cloud_deck_params`), and goes through the decks one after the other. Each deck adds a march of its own in the pixels that see it.

Decks shade each other. The light grid shares its 32 levels among the decks, and the way from a cell to a light goes through every deck in between. A deck is also lit from below by the decks under it, which return more light than the ground they hide. `cloud_trace_gpu.rs` compares six skies of one to three decks with path traced ones, from the ground and from above. They are 10% to 22% off. The furthest is a pair of decks that overlap: the light of the nearer one is counted in full before that of the other, although what gets through both is exact.

The rain, the water that a game takes from the clouds and what `cloud_cover` answers are those of the cloud layer alone. The `cover` in the simulated weather of a place (`pulsar_air::weather`) counts the clouds of every deck over it.

## Light inside the clouds

A cloud is bright because light turns many times inside it before it reaches the eye. This is called **multiple scattering**, and most of the brightness of a thick cloud comes from it. Following every turn is too slow for a frame, so the cloud march (`cloud_trace.wgsl`) asks three small networks for that light: one for the sun, one for the light of the sky and one for the light of the ground. They were fitted to clouds that a path tracer lit through the plugin's own cloud density.

The next table shows how far a picture of the clouds is from the path traced one, as a share of its light. The clouds are seen from the ground and lit by the sun alone, in skies that the networks were not fitted to.

| Sun above the horizon | Droplets keep | Difference |
|---|---|---|
| 55 degrees | 0.9999 (water) | 14% |
| 25 degrees | 0.9999 (water) | 14% |
| 9 degrees | 0.9999 (water) | 19% |
| 25 degrees | 0.96 (brown) | 13% |

Each row of water is the mean of six skies, from a tenth to nine tenths of the view covered, and the brown row is one sky. The furthest from the path tracer is a nearly clear sky under a sun 9 degrees up, where the networks are 32% off.

A network can only answer from what it is told about the cloud. That comes from the **light grid**: four squares of cells around the camera, each wider than the one before, from the clouds overhead out to the horizon. Each cell holds how dense its clouds are, how open the way is from them to the two brightest lights and how open the sky is above them. 1/32 of the grid is made again in each frame, so its cost does not depend on how many clouds the view shows. The squares lie on the sphere of the planet, so the grid also works on a small planet and from orbit.

Each network answers for four kinds of droplet at once, from soot to water. The `albedo` of a cloud layer is the share of light that its droplets keep at each turn, for red, green and blue. The colour of the cloud is read between those four answers, so a brown cloud costs the same as a white one. The deepest shade under a brown cloud comes out greyer than the path traced one. The default is 0.99, which is darker than real water droplets (about 0.9999).

The networks are generated shader functions, `cloud_sun_network.wgsl`, `cloud_sky_network.wgsl` and `cloud_ground_network.wgsl`. What they are asked is computed in `cloud_light.wgsl`, which the march and the training share. If you change the density of the clouds, their phase function (which says how light turns at a droplet), the light grid or `cloud_light.wgsl`, the networks no longer match and you must fit them again. The README of the sky plugin gives the command. [Small networks in shaders](/docs/engine-dev/rendering/small-networks) explains the method.

## Clouds in the wind, and the water in them

The clouds drift with the wind of the level, which is a `WindComponent` of the foliage plugin. They move at four times the speed that the wind has near the ground. To give the clouds a wind of their own, turn off `cloud_use_global_wind` and set `cloud_wind`. A level without a wind uses `cloud_wind` as well.

The clouds of a planet that is an object of the level turn with that object, and so do their holes, their storms and `cloud_pole`. The level's wind keeps its direction in the world. `cloud_wind` is a direction over the planet, and turns with it.

Clouds hold water that a game can take, add to and rain out. The settings below are in the Clouds category of the `AtmosphereComponent`.

| Setting | Meaning |
|---|---|
| `cloud_water_g_per_m3` | Grams of water in a cubic metre of cloud. It decides what a cloud gives when it is collected and what it takes to make one. Default 0.3, as in a real cloud. |
| `changed_clouds_minutes` | Minutes until the clouds are again as if the game had not changed them. A value of 0 leaves them changed. Default 20. |
| `rain_mm_per_hour` | Rain under clouds without gaps, in millimetres an hour. A shower has 10 and a downpour 50. Default 0, which means that it never rains. |
| `rain_cloud_cover` | How much of the sky the clouds over a place must hide before it rains there. 0 is none of it and 1 is all of it. Default 0.7. |

The two rain settings describe rain that depends only on the cover. When the weather is simulated, the rain comes from the simulation instead. See [Simulated weather](/docs/engine-dev/rendering/weather).

Scripts call `cloud_cover`, `cloud_litres`, `rain_at`, `thin_clouds` and `seed_clouds`. Another plugin calls `pulsar_air::clouds`, which does not name the sky. A change reaches at least 200 m around its place, because the weather has no finer detail. Rain is an amount of water that falls. The particles plugin draws the drops, as [Rain and snow that you see](/docs/engine-dev/rendering/weather#rain-and-snow-that-you-see) describes. See [fluids](/docs/engine-dev/gameplay/fluids) for how a pond collects it.

A change is a column, so it clears the cloud at every height of the layer. A hole is for the look alone, for example where a ship flies through a cloud. A `Hole` is round, sits at its own height, and holes that go on to each other make a tube. A game passes all the holes of a frame to `CloudsInPlay::cut`, which replaces the ones before. Holes take no water, leave `cloud_cover` and the rain as they are, and are neither saved nor sent to other players. The wind carries them. Changes and storms come first in a sky's rows, so the last holes past the limit are not drawn.

## Clouds at night

The moon is not part of the sky component. It is a directional `LightComponent` with an emitter disk. The clouds add up every directional light, each with its own direction and radiance (`cloud_directional_radiance`), and use the air's irradiance (`sky_table_eval`, also per light) as their ambient light.

At the engine's exposure, the authored moon (0.025, against 2 for the sun) scatters only about 0.002 towards the eye. The airglow and starlight that light a real night are not part of any light, so without help the clouds would render as black blobs. Two settings in the Night Sky category of the `AtmosphereComponent` (visible in World Settings and the inspector) add what the sum lacks. Both are multiplied by the darkness value, so a lit day is bit-identical.

| Property | Meaning |
|---|---|
| `night_cloud_light` | Linear radiance of the airglow and starlight that fills the clouds, in the sky table's unit (irradiance over pi), with a cool tint (`CLOUD_NIGHT_TINT`). It is an ambient light that reaches what the moon does not: thin parts, sides turned away and cores. Default 0.02. |
| `cloud_moon_boost` | Stops (EV) by which a celestial body (a light whose emitter disk is enabled, `sky_is_celestial`) lights the clouds more brightly in the dark than it is authored, imitating an eye adapted to the night. A value of 0 leaves it as authored. Default 5. |

The moon's phase is expressed by the authored intensity of its light (the disk is already shaded according to the direction of the other lights). Its elevation and the air in front of it are accounted for through the transmittance table, in the same way as for the sun, so a low moon is dimmer and warmer. Stars behind thin cloud show through according to the cloud's transmittance, because the composite multiplies the sky by `1 - opacity`. Zeroed rows, from a host that sets neither setting, leave the clouds as they were before.

## Light in deep air

The sky is blue because the air scatters sunlight, and most of that light is scattered more than once before it reaches the eye. On Earth the second and later times are a small part of the sky at noon. In the evening they are most of the light on the ground. On Venus, or inside Jupiter, no sunlight reaches the bottom of the air without being scattered, so all of the light there is of this kind.

The engine works out this light once for each atmosphere and keeps it in a small table, by height and by the height of the sun (`ATMOSPHERE_MULTI_SCATTERING`). Three steps build it, only when the air of an atmosphere changes:

1. **`deep_light_kernel`** treats each column of air as a chain of resistances. Light that has been scattered many times flows from bright air to dim air, as heat flows through a wall, and one pass up the column and one down solve that exactly. This is right where the air is thick.
2. **`multi_scattering_kernel`** then looks around from every height in 64 directions and gathers the light of the sun and of the table so far. This corrects the places where the air is thin or ends.
3. The same kernel runs a second time on its own result.

The last row of the table is the light that the air throws on the planet's ground. The ground below the horizon, its light on the clouds, and the ground of planets seen from space all use it, through `sky_ground_light` in `frame_sky.wgsl`.

Haze needs one more idea, because it scatters light mostly forwards. A share of `mie_anisotropy` of what haze scatters counts as if it had met nothing and gone straight on (`sky_sun_onwards_lut`). When that light is scattered towards the eye, it makes the wide glow round the sun in thick haze.

A test compares the sky with one that follows single rays of light (`deep_air_gpu` in the sky plugin). The table gives the share of the traced light that the sky shows, over the sky and over the ground.

| Air | Sky | Ground |
|---|---|---|
| Earth, sun at 50 degrees | 0.98 to 1.00 | 0.99 to 1.00 |
| Earth, sun at 4 degrees | 0.96 to 0.97 | 1.00 to 1.03 |
| Mars | 1.01 to 1.08 | 1.00 |
| Titan's haze | 0.92 to 0.99 | 0.98 to 1.00 |
| Saturn's haze, 100 km above its lowest air | 0.90 to 0.92 | 1.04 to 1.16 |
| Air 4 to 11 mean free paths deep | 0.94 to 1.03 | 0.96 to 1.04 |
| Air 7 to 40 mean free paths deep | 0.97 to 1.15 | 0.96 to 1.07 |

A **mean free path** is how far light travels in air, on average, before it is scattered. Air that is several of them deep lets almost no light through unscattered.

## Light under clouds

A closed deck of clouds does not turn off the light under it. It lets a part through, and that part comes out from every direction and not only from the sun. An overcast day on Earth is grey for this reason, and the ground of Venus is lit although nobody there ever sees the sun.

The renderer works this out for each step of air (`air_under_clouds` in `sky_layers.wgsl`). The volume of aerial perspective does it for the picture, and the pass that measures the light of the clouds does it for reflections and for the light that the sky gives. The function asks the shadow map of the clouds how deep the clouds are on the way to the sun, and then treats three kinds of light apart:

- Sunlight that crosses the clouds without being turned is dimmed as the shadow map says.
- Sunlight that the clouds turned on its way reaches the air from above (`cloud_lets_sun_through`).
- Light that the air itself scattered many times comes through as light that is even over the sky does (`cloud_lets_through`).

The last two functions are also in `sky_layers.wgsl`. They solve the diffusion of light through a slab, and they know how much light the droplets keep. A brown cloud therefore lets less through than a white one, and tints the light. `closed_clouds_gpu` compares them with single rays of light that are followed through clouds 2, 8 and 25 mean free paths deep. The share of the light that comes out is within 0.1 of the traced one in all 27 cases.

Under a thin cloud and a high sun, the air is about as bright as under a clear sky. This is correct: light that comes from every direction passes through more air than light that comes straight down.

## The skies of the planets

The property **Sky of** (`kind`) of the atmosphere component writes the numbers of a whole planet's sky into the component. The choices are Earth, Mars, Venus, Titan, Jupiter, Saturn, Neptune and Custom. The numbers then stand in the inspector, where you can change them. When you change one, the property returns to Custom. A script does the same with the method `begin_from`.

| Sky | What it looks like |
|---|---|
| Earth | The defaults in the next section |
| Mars | Thin air with red dust, which is blue round the low sun |
| Venus | A closed deck of acid 48 to 68 km up, over air so deep that the ground is orange |
| Titan | Orange haze over a few heaps of methane cloud |
| Jupiter | Three decks: ammonia, brown hydrosulphide and water, drawn out into belts |
| Saturn | The decks of Jupiter, deeper down under a golden haze |
| Neptune | Blue air over a closed deck, with white clouds high in it |

The air of each planet comes from its gas, at the pressure and temperature of the lowest level that is drawn. Jupiter, Saturn and Neptune have no ground. The lowest level of their sky is a depth below the deepest clouds, where it is dark.

Choosing a sky keeps the night sky, the rain, the way the weather runs and the place of the planet. It also keeps the radius of a planet that is an object of the level (`PlanetAtOwner`), and whether an Earth has clouds. `planets.rs` in the feature crate of the sky plugin holds the numbers.

## Atmosphere defaults

A new `AtmosphereComponent` uses `AtmosphereRow::earth()`, the reference values from Hillaire 2020, on flat ground. Coefficients are per kilometre and heights are in kilometres.

| Value | Default |
|---|---|
| Planet radius and air thickness | 6360 km and 100 km |
| Rayleigh scattering and scale height | (5.802, 13.558, 33.1) e-3, 8 km |
| Mie scattering, absorption, scale height and g | 3.996e-3, 0.404e-3 (extinction 4.4e-3), 1.2 km, 0.8 |
| Ozone absorption, peak height and width | (0.65, 1.881, 0.085) e-3, 25 km, 30 km |
| Ground albedo and sun angular radius | 0.3, 0.004675 rad |
| Aerial perspective density and start distance | 1 and 100 m |
| Clouds | Off (they have a cumulus shape when turned on) |

A level may author hazier air. The foliage benchmark level, for example, uses a `mie_scattering` of 0.004 and a `mie_scale_height_km` of 6. That is a choice made by that level and not the default.

## Aerial perspective

Aerial perspective is the effect of the air between the eye and a distant surface or cloud. The engine computes it in a volume of 32 by 32 by 32 froxels (cells of the view frustum), built by `aerial_kernel`, whose slices are spaced quadratically with distance out to the horizon and the shell past it. From space, it marches the ray per pixel instead. The air takes its own share of red, green and blue from what is behind it, clouds included, so the clouds of a low sun redden with distance. The authored coefficients for Earth describe clear air (a few percent over kilometres), so distant land keeps its contrast.

The property `aerial_perspective_density` (Atmosphere category, default 1) scales the scattering and absorption of this near air only (`sky_aerial_air`). The sky, the sun's colour and the ambient light keep the authored air, and there is no added cost. Large values make distant land differ from the sky at the horizon. The row stores the value minus one, so a zeroed row is unchanged.

The property `aerial_haze_start_m` (default 100 m, `AERIAL_START_KM`) sets where the haze begins. The volume holds sunlit air and knows no shadow except that of the clouds, so without a start distance the air in a room or a shaded street would glow with a sun that does not reach it. Levels saved while the setting was called `aerial_perspective_start_m`, which defaulted to 0, take the new default.

## Stars and shooting stars

Stars and shooting stars are both drawn in `atmosphere_composite.wgsl` (`night_radiance`) and share one look: `point_light` (a core with a faint halo, never drawn thinner than about a pixel, with its light spread to match so that sources smaller than a pixel do not blink), `star_color` (a palette from blue-white to orange) and `star_brightness`.

A shooting star (`meteor_radiance`) is a head that crosses a short great-circle path (5 to 25 degrees, lasting 0.35 to 1.1 s at speed 1), starting 8 to 80 degrees above the horizon and heading mostly downward. The property `shooting_star_style` chooses how it is drawn. The schedule and paths are the same for both styles.

- **Meteor**, the default: its brightness follows a light curve that peaks late and burns out quickly. Most are as bright as a bright star, and a few, following a power law, are far brighter. The train behind the head glows as the head did when it passed and decays (to e^-2.5 at `shooting_star_length` behind the head), so it briefly outlives the head.
- **Star**: the head is one of the night's stars, with the same size, colour and brightness rules, plus four extras that are each off at 0: `shooting_star_flare` (3), `shooting_star_trail` (0.6), `shooting_star_afterglow` (0.4 s) and `shooting_star_heat` (0.5, a white tint). The extras have no effect in the Meteor style.

Shooting stars arrive as a Poisson process at `shooting_star_rate` per minute. Time is divided into slots of fixed candidates, each present by chance, so several can share the sky at irregular times while each pixel tests only a bounded few.

## Constellation lines

The setting `constellation_lines` (Night Sky, off by default) joins every pair of procedural stars with a hairline. The light of a line is the product of the two stars' brightnesses, raised to `constellation_selectivity` (1.5), times a Gaussian of their separation (`constellation_reach`, 1 star spacing). `constellation_brightness` (0.06) is relative to `star_brightness`. The lines turn with the night sky.

When the setting is off, it costs one branch. When it is on, every visible night-sky pixel gathers the stars in a bounded window (at most 11 by 21 cells and 28 stars) and tests their pairs (at most 378). This is a large cost per pixel that has not been timed on a GPU, so it is intended for skies where the figures are wanted.

## Several planets

A level has one sky over its ground (`AtmospherePlacement::GroundAtOrigin`, enforced by the level rule `ONE_GROUND_SKY`) and any number of planets with air (`PlanetAtOwner`). Each frame, `resolve` chooses the frame's sky: the atmosphere the camera is inside, or, from space, the one that looks largest. The tables, clouds and aerial volume, and everything that fog, global illumination, water and materials read, come from that sky. A camera that is in a coordinate space sees only the atmospheres whose owners are in the same space (see [Portals as coordinate spaces](/docs/engine-dev/scene-data/portals)). If there is none, that camera has no sky.

The next four largest atmospheres are drawn as shells (`SkyAir` in `sky_layers.wgsl`). The composite marches each one over the pixels it covers (`vs_shell`, `fs_shell`), farthest first, with its own transmittance and multiple scattering tables, behind or in front of the frame's sky as the ray meets them. From space, the frame's sky is marched the same way, so nothing visibly changes when two of them swap places. The clouds of the frame's sky fade out as another atmosphere comes to look as large, because a shell has no clouds. A level with a single atmosphere draws no extra pixels. The stars and panorama belong to the level, and the first row that has either one brings them. Tables are rebuilt when a medium changes, not when its planet moves. The clouds of a planet turn with it: its turn is in its atmosphere row (`planet_turn`), and `cloud_planet_frame` in `clouds_common.wgsl` turns every place the clouds are asked about into the planet's axes.

## Data flow

This section describes how the component's settings reach the GPU.

- The row carries `sky_texture_source` (`helio_pass_sky::sky_texture::source`: either none, or `FILE | index` into a table of resolved paths), `intensity`, `opacity`, and `yaw`, `pitch` and `roll`. It also carries the sky's own three angles (in the last words of the row, left out of the hash that rebuilds the tables) and `sun_light` (a `u32`, where `0` means fall back to the brightest directional light and `row + 1` is a row id in the light list; this replaces the older assumption of `lights[0]` in `atmosphere_luts.wgsl`). Together this makes a 384-byte (96-word) `AtmosphereRow`. `AtmosphereRow`, `host_rows` and the sky's own layers (`SkyLayers` in the sky plugin's `sky_layers.wgsl`) name these fields identically.
- The row is the frame's medium (`SkyMedium`, in `frame_sky.wgsl` of `helio-frame-api`) followed by the sky's own layers (clouds, weather, night sky and panorama). The resolve kernel writes two things: the frame's `sky_frame`, which other kinds read (the medium, the suns and the irradiance), and the sky's `sky_layers` (`helio_pass_sky::SKY_LAYERS`), which only the sky's passes read.
- The CPU needs the source in order to keep the correct texture resident, but the row is resolved on the GPU. The component's SceneDB dispatch therefore publishes it with `sky_texture::set_requested`, by row. `sky_texture::requested()`, which the composite pass reads, returns the source of the first row that brings a night sky, which is the row `resolve` takes it from.
- Lightning takes a way of its own. In each frame of a game `sky_component::lightning::step` writes the flashes that the camera can see to a `FlashSource` on the sky. The sky's row join packs those that shine into the buffer `sky_flashes` (`helio_pass_sky::flashes::FlashRow`). The composite pass draws the glow in the clouds and the bolts from it, and it draws nothing for them while no flash shines. [Thunderstorms](/docs/engine-dev/rendering/weather#thunderstorms) describes what you see.
- The component resolves `sky_texture_file` to a path (`sky_texture_path`): an asset id goes through the project file index (`path_for_asset_id_kind("texture", id)`, as every texture reference does), and an older path is resolved under the project folder. If the index does not know the id, a warning is logged and the procedural sky is drawn.
- `SkyTextureCache` decodes the file, caps it at 4096 pixels wide and builds its mips on a worker thread, and then uploads one `Rgba16Float` texture (bindings 11 and 12 of the composite). While it loads, a 1×1 black texture is bound, and because the layer is additive nothing flashes. Turning the layer off frees the texture. Files are reloaded when they are modified.
- `.hdr` and `.exr` files are treated as scene-linear. The 8-bit and 16-bit formats are treated as sRGB and are converted to linear on load.
- The centre of the image looks along -Z, its top is +Y, and the u coordinate wraps around the horizon. `direction_to_uv` is the CPU twin of the WGSL and is tested against it by comparing the text.

## CC0 panorama presets

No panorama is embedded in the engine and no build downloads anything. The sky feature has no `build.rs`, so a binary that links the sky carries none of the roughly 25 MB that the presets once added, and builds work offline.

The presets are **Deep-Space Skybox by Toolbench**, released under CC0 1.0 (https://toolbenchdev.com/gamedev/cc0-game-assets/deep-space-skybox/). They consist of galaxy and nebula layers without stars. The editor offers them as **starter content** (`ui_level_editor::extend::StarterContent`, registered by the `editor.rs` of `sky_plugin`): choose "Starter Content" and then "Sky Panoramas (CC0 Deep-Space)" in the Tools menu. The menu shows the licence, checksum and destination before installing. The shell downloads the pinned archive on a worker thread, with progress and cancellation, and checks its SHA-256 against the registration. Then `install` in `plugins/vendor/sky/editor/src/panoramas.rs` writes the following into the project's `assets/sky/deep-space/` folder through `engine_fs::virtual_fs`:

- the two layers, unchanged;
- `deep_space_galaxy_nebula_4k.hdr` (the galaxy plus six times the nebula, which was the former default look);
- `CREDITS.md` and `LICENSE-CC0-1.0.txt`.

The file index lists these as texture assets, so you can pick one in the Sky Texture property. A game carries only the file it uses. The outcome of an installation (done, failed with the reason, or cancelled) appears as a notification and in the menu's line for the last attempt. See "Starter content" in [Plugin system](/docs/engine-dev/foundations/plugin-system).

## Known limits

- Seen from space, water takes its air from the coarse aerial volume, and the land beside it takes it from a march for each pixel. The two differ: by up to 21% of the light at a height of 200 km, 32% at 400 km and 45% at 2000 km (measured on Earth's air). Inside the air they agree within 0.2% (`one_air_gpu`).
- The sky, the atmosphere and volumetric fog are not split by coordinate space (see [Portals as coordinate spaces](/docs/engine-dev/scene-data/portals)): a camera in a space sees those of the world. Only ray fog and its lights are kept to their space.
- The installer needs the network and a local project. Its menu, notifications and picker have not yet been exercised in a real editor session; the flow beneath them is covered headlessly by `plugins/vendor/sky/tests/starter_content.rs`.
- The sky pass keeps its own single resident panorama. It is not part of the SceneDB texture asset and streaming system.
- The panorama does not rotate with the sun, so you must orient it by hand.
- The panorama contributes no image-based lighting or ambient light.

## Related pages

- [Render pipelines and render graphs](/docs/engine-dev/rendering/render-graph)
- [Simulated weather](/docs/engine-dev/rendering/weather)
- [Camera lens](/docs/engine-dev/rendering/lens)

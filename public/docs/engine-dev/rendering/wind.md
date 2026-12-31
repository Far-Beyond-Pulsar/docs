---
title: "Wind and gusts"
description: "The one wind of a level, how its gusts travel, and how a shader or a game asks for the wind at a place."
order: 5
lastUpdated: "2026-12-31"
---

A level has one wind. The plants, the waves, the cables, the smoke, the fog and the particles all move in it. This page explains how its gusts work and how to read them, in a shader and in game code.

## What a gust is

A gust is a place in the air where the wind is stronger. It is tens of metres wide, and it travels. When a gust crosses a field, it bends the grass at one end first and at the other end some seconds later. Everything that stands in the same gust feels it at the same moment, so a flag and the grass below it move together.

A gust arrives faster than it fades, because fast air runs into the slower air in front of it. Gusts also come in patches about four times as wide as one gust, with calmer air between them. About half of a field has no gust at a given moment.

The author sets the wind with the `WindComponent` of the foliage plugin:

| Setting | What it does |
|---|---|
| `follows_weather` | Whether the wind is that of the sky's weather, where the weather is simulated. This is on by default. |
| `direction`, `speed` | Where the wind blows and how fast it is between the gusts, in metres per second |
| `gust_amplitude` | How much the strongest gust adds, as a multiple of the speed |
| `gust_frequency` | How many gusts pass one place in a second |
| `turbulence_scale` | How close the gusts are, in gusts per metre. At 0.05 there is one every 20 metres. At 0 they are so wide that everything in view gusts together. |

For example, take a `speed` of 4 and a `gust_amplitude` of 0.5. Between the gusts the wind blows at 4 metres per second, which moves leaves. The strongest gust adds half of that, so its peak is about 6 metres per second, which moves small branches.

The last two settings also decide how fast the gusts travel. With one gust every 20 metres and one passing every four seconds, they travel at 5 metres per second.

## Wind from the weather

When a sky has [simulated weather](/docs/engine-dev/rendering/weather) and `follows_weather` is on, the wind blows as the weather says at the place that the game is seen from. A storm that comes over a player then bends the trees around them. The settings `direction` and `speed` are what the wind is without weather.

The gusts keep their strength and their size, and they travel with the air. If the weather's wind is twice as fast as `speed`, twice as many gusts pass a place in a second.

The wind asks the weather once a second, and everything that reads the level's wind gets the same answer. In a game with several players, each machine asks for the place of its own player.

While you edit a level, the weather does not advance. A wind that follows the weather then has the direction and speed of the weather that the game begins with. Any other wind is the one that you set. The grass, the ripples and everything else that the renderer moves show each change at once.

## Read the wind in a shader

The frame's wind is one small buffer, `helio_frame_api::wind::FRAME`. The gusts are computed from it and not read from a texture, so any shader stage can use them, and the pattern never repeats.

1. While your graph builds, call `helio_frame_api::wind::request(build)` before you add your pass. The first pass that asks adds the pass that prepares the wind.
2. Declare `wind::FRAME` as an optional port, and bind the buffer as a uniform or a storage buffer.
3. Add `//!use frame_wind` to the shader, and pass `wind::SNIPPET` where you compile it.
4. Call `wind_at` with a place, in metres from the frame's origin.

```wgsl
//!use frame_wind
@group(0) @binding(0) var<uniform> wind: FrameWind;

let metres_per_second = wind_at(wind, place);
```

In a level without a wind the buffer holds zeros and the air is still, so you need no special case. If something has a wind of its own to use then, read `wind.present`. It is 1 where the level has a wind, however calm, and 0 where it has none. The clouds use it.

Something that sways needs the wind of the previous frame as well, for its motion vectors. `wind_air` returns both, with the strength of the gust from 0 to 1:

```wgsl
let air = wind_air(wind, root);
let now = air.velocity;
let before = air.velocity_before;
```

Give the place of the plant's root for every vertex of it, so that the whole plant is in one gust. The two noises cost about twelve hashes of integers for each call.

### Move something with the air

Fog, smoke and falling leaves go where the air goes. The obvious way to place them is the wind multiplied by a clock. That way fails when the wind changes: after an hour at 5 metres per second, a change to 6 metres per second would throw them 3.6 kilometres in one frame.

For this reason the buffer also holds how far the wind has taken the air so far, in metres. Subtract it from the place at which you read your pattern:

```wgsl
let density = pattern((place - wind.blown) / size);
```

When the wind turns, the pattern turns with it from where it is.

Something with a velocity of its own is different. The air slows it to the air's own speed, so use the wind at its place:

```wgsl
let air = wind_at(wind, place);
velocity = air + (velocity - air) * exp(-drag * seconds);
```

## Read the wind in game code

`pulsar_air` gives the same air on the CPU:

```rust
// One place.
let velocity = pulsar_air::wind_at(world, place);

// Many places.
if let Some(air) = pulsar_air::air(world) {
    for leaf in &mut leaves {
        leaf.push(air.at(leaf.place));
    }
}
```

`pulsar_air::wind` still gives the wind between the gusts, for things that need one value for the whole level.

## How the game and the picture agree

The game keeps how far the gusts have travelled, and how far the air has. It tells the renderer when the wind changes, and every ten seconds. Between those moments the renderer moves the gusts itself, using the frame's clock. A change of the wind therefore never makes the gusts or the fog jump.

Both sides compute the same formula, once in `pulsar_air` and once in WGSL (`shaders/wind.wgsl` in `helio-frame-api`). The test `the_frames_wind_is_the_games` in the foliage plugin compares them at two thousand places, half of them on the surface of a planet the size of the Earth. If you change one, change the other.

The whole metres of the frame's origin are kept as integers, so the gusts are as smooth far from the world's origin as they are at it.

## What moves in it

The table shows what each thing takes from the wind.

| What | How it moves | How to change that |
|---|---|---|
| Plants | They bend in the gust that is at their root | **Use Global Wind** of the plant type |
| Water | The wind raises waves on it, and gusts darken it and whip it white | [Waves and the wind](/docs/engine-dev/rendering/waves) |
| Cables | Each part swings in the gust where it is | |
| Simulated smoke and gas | Gas in the open goes with the wind at its place, its gusts included. On a planet it goes with the part of the wind that blows along the ground there. Gas in a room stays, and gas that lay still wakes when a wind gets up. | |
| Particles | The air that slows them moves, so `drag` decides how soon they go with it | `wind` of the emitter: 1 in the open, 0 indoors |
| Billowing fog (`FogMode::Smoke`) | It rises at 1 metre per second and goes along with the air | |
| Ray fog volumes | Their wisps go along with the air | `wind_follow` of the volume |
| Clouds | They go along with the wind between the gusts | [Simulated weather](/docs/engine-dev/rendering/weather) |

## Who provides it

| Part | Where it is |
|---|---|
| The contract and the shader functions | `helio_frame_api::wind` |
| The pass that moves the gusts each frame | `helio-pass-wind` |
| The level's wind, its settings and how far the gusts are | `WindComponent` and `foliage_component::step`, in the foliage plugin |
| The wind for game code | `pulsar_air` |

A plugin that has a wind of its own can replace the foliage plugin's. It writes one `WindRow` to `wind::LEVEL` and registers a `pulsar_air::WindRegistration`.

## Limits

- Fog and clouds go with the wind between the gusts, as one pattern. A gust does not push a piece of them ahead of the rest.
- The wind knows nothing of shelter. It blows through walls, except for simulated gas. Set `wind` to 0 on particles that are indoors.
- The wind has one direction and one speed for the whole level at a time. It does not go around hills or buildings, and on a planet it does not follow the ground. For the mean wind at another place of a planet, ask `pulsar_air::weather::at`.
- A plant type with **Use Global Wind** switched off has gusts of its own, which the game cannot ask for.

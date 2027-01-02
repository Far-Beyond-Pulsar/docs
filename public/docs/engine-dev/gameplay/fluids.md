---
title: "Fluids: water, gas and fire as one world"
description: "How the fluids plugin keeps exact amounts of every liquid and gas, runs beside the game and hands its picture to other plugins."
order: 11
icon: "Droplets"
lastUpdated: "2026-12-31"
---

A game that lets a player dig a canal, fill a bucket, flood a mine and smoke out a room needs all of these to agree on how much water and smoke there is. Pulsar keeps every liquid and gas of a level in one **fluid world**, in which a litre is never made or lost by accident. This page explains how that world is built, how it runs beside the game, how it meets the rest of the engine and what it costs. To use fluids in a game, read the [fluids guide](/docs/guides/game-dev/fluids).

![Oil that burns at night and lights a wall, with the shadow of a pillar on it](/docs/assets/fluids/02-fire-at-night.webp)

*Oil that burns at night. The fluid world gives the flames and the light, and the fog and lights plugins draw them.*

## The parts

The plugin is `pulsar.fluids` in `plugins/vendor/fluids`. It has three crates below its root.

| Crate | What it does |
|---|---|
| `fluids_sim` | The fluid world: amounts, flow, gas, fire and rest. It has no dependency and uses no engine type and no GPU. |
| `fluids_component` | The components, the session and its thread, the ground, the events, saving, multiplayer and what is handed on to be drawn |
| `fluids_editor` | The editor of `.fluid` files |

The simulation has no engine type in it so that it can be tested and measured alone. Its own page, `sim/KERNEL.md` in the plugin, explains every formula and its limits.

## Amounts are exact

Amounts are integers, and an operation only moves them. A step works out in floating point how much should flow, rounds that to an integer, subtracts it from one column and adds the same integer to the next. Rounding can therefore change where fluid goes, but never how much there is.

`World::balance` adds up everything in the world and everything that entered or left it. It is zero after every operation, and the tests check it throughout. Every operation that you add must keep it at zero, and its test must say so.

Motion is not exact in the same way. It uses `f32`, and two machines may differ in the last bit. Nothing may depend on them agreeing. The server decides, as described under "Saving and multiplayer".

## Cost follows what moves

A level can hold a sea, a hundred lakes and a town with chimneys, so work must not grow with what exists.

- A **body** is fluid at rest: a level, an amount and the shape of the ground below it. It costs nothing in a step. A sea does not even read its ground until something comes to it.
- A **tile** is a square of 32 × 32 columns in which fluid moves. The world makes tiles where a body is disturbed and folds them back into a body when they are still.
- A **brick** is a cube of 8 m in which there is gas or fire. A brick whose air has been slow for 3 seconds sleeps.

Nothing in a step may walk over every body or tile that exists.

Liquids follow the shallow-water equations. Each column has one depth and each side between two columns has one speed. A column with a cave or a bridge has several floors, and each holds fluid of its own. Gases move through the open parts of a grid of 1 m cells, driven by their warmth, their weight and the wind.

## Which caves hold the sea

A sea is a level and an area, and it knows nothing of the ground below it. A planet's sea therefore reaches caves far inland. Filling every space below its level would drown caves that no water can get into.

A cave below the level is part of the sea only if water could have run into it. There must be a way through open space, all of it below the level, that leads to ground on which the sea lies under the open sky. Every other cave is dry. A cave whose only mouth is on land above the level is dry too, and so is the part of a cave behind a sill that rises above the level.

The fluid world finds this out in `sim/src/world/hollow.rs`, and nothing else decides it. Swimming, floating, the drawn surface, the fog under water and the methods of a water volume all get their answer from there.

- **It is found when it is needed.** A search starts when moving water, a floating body or the camera comes near a cave, or when something asks about a place in it. It goes along the cave from one square of 32 × 32 columns to the next, and ends where it meets the sea or where the cave ends. Solid ground and the size of the planet cost nothing.
- **It is found once.** The answer is kept for every square on the way. Until it is known, the place counts as sea for everyone.
- **A step does not wait for it.** To read the ground of one square of a deep cave can take 40 ms. The fluid thread therefore reads ground for caves between steps, while others can use the fluid world. It stops after 8 ms and goes on before the next step.
- **Digging does not change the answer, it lets water in.** The fluid world keeps what each dug square was before. A cave that is opened is therefore still dry behind the opening, and the sea runs in through it as any water flows. When the cave is full it costs nothing more. A flooded cave that is walled off keeps its water.
- **Only edits are saved and sent.** Each machine finds the caves that nobody changed from the same ground.

## Beside the game

One thread for each play session steps the fluid world, 30 times a second unless the rules of the level say otherwise. The game thread hands over what changed and does not wait for a step. A script that moves fluid is the exception. It waits for the step under way, because the method must return how much really moved. The physics thread waits in the same way for a body that is in fluid or right over it.

Each component says what it puts into the world, as a `Thing`. Once a frame the session compares these with what they were and sends only the differences. The component itself keeps no other state. Only `fluids_component::simulation` touches the `World`, under one lock that is released between steps.

## How it meets the rest of the engine

The plugin names no other object kind. It asks neutral crates what is there and hands neutral components on.

| Question or result | Where it goes |
|---|---|
| What is solid | `pulsar_solids`, which voxel terrain and physics colliders answer |
| Which way is down, and where the planets are | `pulsar_gravity` |
| What floats and swims | `pulsar_liquids`: the plugin answers for its own fluid, and is told what stands in it |
| Wind, clouds and rain | `pulsar_air` |
| The surface of a liquid | `helio_water_api::LiveSurface`, drawn by the water plugin |
| Smoke, steam and flames | `helio_fog_api::LiveMedium`, drawn by the fog plugin |
| The light of flames and of lava | `helio_light_api::LiveLight`, for which the lights plugin keeps a lamp |

Each of the last three is optional. Without the plugin that draws it, the fluid is still there and still counts, but nobody sees it. A dedicated server works in this way.

You can use the same three components from a plugin of your own. Put a `LiveSurface`, a `LiveMedium` or a `LiveLight` on an object, change it when it changes, and it is drawn like the fluids are. A `LiveLight` with `is_surface` set is a disc that shines up, as a pool of lava does. Without it, the light comes from a ball.

### The shared air

`pulsar_air` holds what a level has only one of: its wind and its clouds. The plugin that owns the wind registers a `WindRegistration`, and the plugin that owns the clouds registers a `CloudsRegistration`. In the shipped set, these are the foliage plugin with its `WindComponent` and the sky plugin with its `AtmosphereComponent`.

Anything on the CPU that the wind moves asks for it in this way:

```rust
let velocity = pulsar_air::wind(world).map_or(Vec3::ZERO, |wind| wind.velocity);
```

This is the wind between its gusts. `pulsar_air::wind_at(world, place)` gives the wind at one place with the gust that is there, and [Wind and gusts](/docs/engine-dev/rendering/wind) explains how gusts travel.

The answer of `wind` is `None` in a level without a wind, so decide what your object does then. `pulsar_air::watch` returns a cursor over the changes that can alter the answer, so that you do not have to compare it each frame.

Clouds are an account of water, as a pond is. `pulsar_air::clouds::over` tells how much water they hold over a place and how much more they can take. `take` and `give` move cubic metres and return what really moved. `rain` tells how much falls on a place. The clouds thin or grow where they are changed, and drift on with the wind.

## The level editor's tools

`fluids_editor` adds the Fluid tool mode (`mode.rs`) and the Create entries (`level_editor.rs`). The handles are the level editor's shared drag handles, `ui_level_editor::extend::handles`.

No fluid world runs while a level is edited, so the preview of where a liquid comes to rest does not step one. `settle.rs` works on one height per column, which `mode.rs` reads from `pulsar_solids`. A body is wet where the ground in its box is under its surface and no deeper than the box. A spring follows the ground downhill and then fills the hollow up to its lowest rim. The preview is made again when the selection changes, and once a second for ground that changed.

## Fluids of a game

A `.fluid` file describes one fluid, and `fluids_component::fluids` holds all of them: the built-in ones and the files of the project. Components, scripts, saved games and servers name a fluid by its built-in name or its file, never by a number. A saved game therefore still means the same fluid after the game has added others.

A saved file takes effect in a level that is playing. The one change that needs a restart is turning a liquid into a gas or a gas into a liquid.

The rules of a level are fields of World Settings, read by `fluids_component::rules`. A new column width makes the fluid world again: containers keep what they hold, and fluid that had flowed goes back to where the level places it.

Each component states the range of each of its numbers in `InFluid::limits`. A component outside its ranges does not enter the fluid world, and `findings.rs` names it in the [Problems panel](/docs/engine-dev/foundations/problems). If you add a number to a component, add its range there too.

## Saving and multiplayer

Before a save, the session writes what is not as the level made it into objects named "Fluid state". Each has a `FluidStateComponent` for a group of squares and the air over them. Only groups that changed are written again. A pond that nobody touched is not in a save.

In a multiplayer game every machine simulates all of the fluid, so it moves smoothly for each player. The server tells how its own fluid stands, one square or one brick at a time, and a player's machine corrects itself to that. The server sends at most 64 KB a second to each player for liquids and 32 KB a second for gas and fire.

## Drawing smoke and lava

Smoke reaches the fog plugin as values at points half a metre apart, which is too coarse to look like smoke. The fog plugin steps through it along each pixel's ray at half the size of the picture. It adds **wisps**, a pattern that is finer than the points and moves with the gas. The wisps tear the smoke apart without changing how much there is of it. The light on the smoke comes from the frame's fog, so every lamp and every shadow of the scene acts on it.

Smoke also shades the ground from the sun, up to 256 m from the camera.

Flames and glowing liquids become at most 32 lamps each. Where there would be more, lamps near each other become one that has the light of both.

## Measured cost

These figures are from 28 December 2026. The GPU times are from an RTX 4090 at 1920 × 1080, as a mean of three runs of a release build.

| What | Vulkan | DirectX 12 |
|---|---|---|
| A room full of smoke, seen from outside | 0.45 ms | 0.48 ms |
| The same room, seen from inside, where every pixel sees smoke | 0.64 ms | 0.78 ms |
| The wake of a boat on a sea | about 0.03 ms | 0.06 ms |

On one thread of a cloud server's processor, a step of the air costs 0.3 to 0.8 ms for a house of a few rooms. It costs 8.5 ms for 36 m² of burning oil with its smoke in the open. These steps run on the fluid thread, ten times a second.

The ignored tests `what_smoke_costs` and `what_a_wake_costs` in `plugins/installed/tests/gpu_local/fluids_render.rs` print the GPU figures for your own machine.

## Tests

The rules of the plugin are held by tests that check behaviour or an exact solution. Run these from the root of Pulsar-Native.

| Command | What it checks |
|---|---|
| `cargo test --release -p fluids_sim` | The fluid world alone, with exact solutions such as a wave thrown back by a wall and a stream over a sill (`sim/tests/obstacles.rs`) |
| `cargo test -p installed_plugins --test fluids` | Fluids with physics and a Blueprint |
| `cargo test -p installed_plugins --test fluids_gas` | Smoke in a building with a door and a window |
| `cargo test -p installed_plugins --test fluids_saved` | Saved games and levels that a player leaves |
| `cargo test -p installed_plugins --test fluids_online` | A server and its players |
| `cargo test -p installed_plugins --test fluids_own` | A fluid of the game, from its file to its package |
| `cargo test -p installed_plugins --test fluids_render` | The picture, on a GPU |

## Known limits

- At most 2048 squares move at once (`Settings::most_tiles`), so that a flood cannot take all memory. At that number the fluid stands at the edge, the log says so once, and it spreads on when some squares come to rest or dry up. No fluid is lost.
- A cave of more than 4096 squares, which is about one square kilometre, counts as open to the sea without proof.
- The first question about a cave that nothing came near is answered as if it were sea. The next steps search it, and later answers are right.
- No fluid world runs while a level is edited and not played, so caves below the level of a sea look flooded in the editor's viewport.
- Where a wet and a dry cave lie above each other in one column, the picture shows water in both.
- Waves on water deeper than 5.7 m move as if it were that deep, at the default column width and step rate. Its level and amount stay right.
- Flow is limited to 7.5 m/s at the defaults.
- Liquids mix evenly. A lighter one does not rise to the top.
- A door that moves holds gas, but not liquid.
- Water that fills a room does not push the gas out. The gas without room is lost and counted as `buried`.
- One brick of gas has one wind, so a gust that is narrower than 8 m moves the whole brick.
- At most 96 bricks hold gas at the same time.
- A thin wall that leans more than 20 degrees may leak gas.
- Only colliders that do not move hold fluid (`physics_plugin/src/solids.rs`). A wall on a planet that moves goes along with the planet, so it holds none.
- A server that has one zone of a larger world does not tell its players about fluid.
- The graph of a frame combines at most four layers of clouds, fog and smoke.

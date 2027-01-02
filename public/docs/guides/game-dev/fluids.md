---
title: "Fluids"
description: "Fill a pond, move water with springs, pumps and buckets, light a fire, and make a fluid of your own"
category: "game-dev"
position: 31
icon: "Droplets"
lastUpdated: "2026-12-31"
---

# Fluids

A **fluid** in Pulsar is a liquid that flows over the ground, such as water, oil or lava, or a gas that fills the air, such as smoke or steam. This guide fills a pond, moves its water, lights a fire and makes a fluid that belongs to your game.

Every litre is counted. What a bucket takes out of a pond is gone from the pond, and what you pour out lies on the ground until it flows away, dries up or soaks in. You can therefore build a game on collecting, trading or spilling fluids.

Fluids use five components. A **component** is a part that you add to an object to give it a behaviour.

| Component | What it does |
|---|---|
| **FluidBodyComponent** | Places fluid in the level: a pond, a lake of lava or a bank of fog |
| **FluidPortComponent** | Moves fluid at a steady rate: a spring, a drain, a pump or collected rain |
| **FluidContainerComponent** | Holds fluid: a bucket, a tank or a bottle |
| **FluidSensorComponent** | Tells the scripts of its object when it is under a surface and which gas is around it |
| **FluidFireComponent** | Sets fire to what burns near it |

## Before you start

You need ground that can hold fluid. Fluid lies on voxel terrain and on objects that have a **ColliderComponent** and do not move. A mesh without a collider holds nothing, and the fluid falls through it. [Physics and collisions](./physics-and-collisions) shows how to add a collider.

For this guide, make a basin. Place a floor and four walls around it, all with colliders. The inside of the basin is 10 m wide, and its walls are 2 m high.

## Place and shape fluids in the viewport

The **Create** menu has four fluid entries. **Pond** adds a FluidBodyComponent 1 m above the place you choose, **Fluid Spring** and **Fluid Drain** add a port, and **Fluid Fire** adds a fire.

Pick **Fluid** in the tool mode picker to see them in the level. Bodies show as boxes, ports and fires as rings, and a pump has a line to its target. Select one to get orange dots:

- On a body, drag a side dot to change its **size**, and the bottom dot to change its **depth**. To raise or lower the surface, move the object.
- On a port or a fire, drag the dot to change its **radius**.

One drag is one undo step, and Escape cancels it.

The mode also shows where the liquid will come to rest, before you play:

- For a body, a light blue line marks the shore. A red line marks where the liquid gets out, for example through a gap in a wall.
- For a spring, a blue tint marks the hollow that it fills, and the red line is the edge that it spills over.

The preview reads the height of the ground in columns. It can miss a wall that is thinner than a column, and it does not show how long the liquid takes to get there. It has no preview for gases, for planets or for seas.

## 1. Fill a pond

1. Choose **Create > Empty** and set the **Name** of the object to `Pond`.
2. Move it to the middle of the basin, 1 m above the floor. The fluid stands at the height of this object.
3. Press **+** beside **Components** and add **FluidBodyComponent**.
4. Set **size** to 11 and 11. The ground decides where the shore is, so the size only has to reach into the walls.

The editor shows the water at rest. Nothing moves while you edit a level.

Press **Play in Editor**. The water fills the basin and stays still. A pond that nobody has touched costs no time to simulate, however large it is.

Take a wall away while the level plays, or dig into voxel terrain beside the pond. The water runs out through the gap.

## 2. Add a spring, a drain and a pump

A **port** moves fluid at a steady rate. To let water into the basin, follow these steps.

1. Create an empty object inside the basin and name it `Spring`.
2. Add **FluidPortComponent**. Its **kind** is **Spring** and its **fluid** is water.
3. Set **litres_per_second** to 100. A cubic metre of water is 1000 litres.

Press **Play in Editor**, and the level of the pond rises.

The table lists the kinds of port.

| Kind | What it does |
|---|---|
| Spring | Makes fluid here |
| Drain | Takes fluid away here |
| Pump | Takes fluid here and gives it to the object that **target** names |
| Rain | Brings the rain that falls on **catchment_m2** square metres, while it rains from the clouds there |

A port on an object with a FluidContainerComponent uses the container instead of the ground. A pump whose target has a container fills that container.

## 3. Carry water in a bucket

A **container** holds fluid and keeps it wherever its object goes. Add **FluidContainerComponent** to an object and set **capacity_litres** to 10.

A script moves the fluid. Every one of these methods returns the litres that really moved, which can be fewer than you asked for.

| Method | What it does |
|---|---|
| `fill_from` | Fills from the fluid at a point |
| `fill_from_air` | Fills with a gas from the air around a point |
| `pour_at` | Pours out over the ground at a point |
| `pour_into` | Pours into the container of another object |
| `litres`, `room`, `contents` | Say how much it holds, how much still fits and which fluid it holds most of |

To let a container take only some fluids, write their names in **takes**, with commas between them. An empty **takes** accepts everything. What a container does not take stays where it was.

The container also raises events on its object, so that a script can react without asking every frame. They are `filled`, `poured`, `full` and `empty`. The first two carry the name of the fluid and the litres. A game that takes a tax on collected water can listen to `filled` and move its share on.

## 4. Know what an object is in

Add **FluidSensorComponent** to an object that should react to fluid. It raises `submerged` when the fluid rises over it and `surfaced` when it is out again. The setting **offset** moves the point that is tested, for example to the head of a character.

The sensor also feels gas. It raises `gas_came` with the name of the gas when that gas is at least **gas_from** of the air, and `gas_left` when less than half of that is left. The default of 0.02 means two parts in a hundred.

A script can ask the sensor at any time with `is_submerged`, `metres_under`, `fluid`, `flow`, `gas`, `gas_share` and `warmth`.

Objects with a RigidBodyComponent float or sink by themselves and need no sensor.

## 5. Light a fire

Oil and methane burn. A fire makes smoke and warms the air, and its smoke rises.

1. Create an empty object 0.05 m above flat ground and add **FluidBodyComponent**. Set its **fluid** to `oil` and its **size** to 3 and 3.
2. Create an object named `Torch` beside it and add **FluidFireComponent**.
3. Press **Play in Editor**.

The oil burns until it is used up. The flames light the walls and the ground around them, and the smoke shades the ground from the sun.

![A fire at night that lights a wall, with the shadow of a pillar on it](/docs/assets/fluids/02-fire-at-night.webp)

Smoke fills a room, goes under the lintel of an open door into the next one and leaves through a window. A closed door that is a solid object stops it. A fire in a closed room puts itself out, because its own smoke leaves it no air.

A script lights and puts out fires with `ignite_at` and `put_out_at`. Clear **burning** if only the script should do so.

Lava gives light without a fire. A dark crust covers it and breaks up where it flows.

![A pool of lava at night with a dark crust and a red glow on the wall](/docs/assets/fluids/05-lava-at-night.webp)

## 6. Use the sea, the clouds and the rain

You do not need a FluidBodyComponent for a sea or a lake that is a **WaterVolumeComponent**. It takes part by itself when the level plays. A canal that you dig to it fills, a boat makes waves in it, and a bucket can take water from it.

Boats, crates and swimming characters ride the waves of the sea. If they move too much, lower **wave_amplitude** on the WaterVolumeComponent. At 0 the sea is flat.

A cave below the level of the sea is dry unless it is open to the sea. If you dig from the sea into a dry cave, the cave fills through the hole. This needs the Fluids plugin: without it, every cave and basement under the water is full of it, and the Problems panel says so.

The clouds of the sky hold water too. The container methods `fill_from_clouds` and `pour_into_clouds` take water from the clouds over a place and give water back to them. The clouds thin or grow where you do this.

It does not rain until you set **rain_mm_per_hour** on the **AtmosphereComponent**. A shower has about 10 and a downpour about 50. Clouds that were thinned rain less. If you set **Simulated Weather Speed** instead, it rains where the weather of the planet brings rain. See [Lighting and sky](./lighting-and-sky#let-the-weather-change).

**Create > Wind** adds the wind of the level. The same wind moves the plants, the clouds, the cables, the waves of water volumes and the smoke that is outside.

## 7. Choose the rules of the level

Open **World Settings > Fluids**. The rules say how fluids behave in this level.

![The Fluids section of World Settings](/docs/assets/fluids/03-world-settings.webp)

Start from one of the four presets, then change single rules if you need to.

| Preset | What it is for |
|---|---|
| Survival | Fluid runs out and flows. A level uses this preset until you choose another. |
| Blocky | Fluid is drawn as blocks 1 m wide, and puddles stay |
| Realistic | Finer flow, more steps a second, and puddles dry up by 5 mm a day |
| Scenery | Nothing flows and nothing runs out. Buckets and boats still work. |

**Column Width** is the size of the smallest piece of fluid that moves by itself. A smaller width shows finer flow and costs more time. A wall that is thinner than the column width still holds the fluid.

The other rules are the following. The defaults are those of the Survival preset.

| Rule | Default | What it does |
|---|---|---|
| Show Fluids As Blocks | Off | Draws fluid as blocks |
| Fluids Flow | On | When off, all fluid lies still and lakes never run out |
| Lakes Never Run Out | Off | Taking water from a lake does not lower it |
| Steps A Second | 30 | How often the flow is worked out, from 5 to 120. More is smoother and costs more time |
| Dries Up | 0 | Millimetres that dry up in an hour of play |
| Soaks Into The Ground | 12 | Millimetres of a puddle that soak away in a minute. This is why spilled water disappears. Set it to 0 to keep puddles |
| Rain (The Clouds' Is 1) | 1 | How many times as much it rains as the clouds say |
| Saved Games Keep Fluids | On | Whether a saved game keeps where the fluid went |

If a fluid component does nothing in the game, open the **Problems** panel. A setting with a number that makes no sense, such as a pond with a depth of zero, is listed there under **Project**, with the values that it can have.

## 8. Make a fluid of your own

A `.fluid` file describes one fluid. Right-click in the Files drawer and choose **New > Fluid**. The name of the file becomes the name of the fluid.

![The editor of a fluid file](/docs/assets/fluids/04-fluid-file.webp)

Opening the file shows its values in four groups. **Flow** says how heavy and how thick the fluid is, and whether it is a gas. **Look** sets its colour, with a preview for five depths. **Fire** says whether it burns and into which gas. **Game** holds what only your game knows.

**Look** also has settings for special fluids:

- **Glow Color** and **Glow Brightness** make the fluid give light by itself, as lava does.
- **Crust**, for liquids, covers the glow with dark plates that break up where the liquid flows. It says how much of its glow the crust keeps, from 0 to 1.
- **Foam** and **Ripples**, for liquids, go from 0 to 1.
- **Wisps**, for gases, says how torn the gas looks. 0 is as even as fog, and 1 is the most torn.

Two settings under **Game** connect the fluid to your scripts:

- A **tag** is a word such as `drinkable` or `toxic`. You can use a tag wherever a method or **takes** asks for a fluid, so one rule covers several fluids.
- A **value** is a number or a text with a name, for example `heals` with 5. A script reads it from a container or a sensor with `fluid_number` or `fluid_text`.

Choose the file in the **fluid** setting of any fluid component. A change that you save shows at once, also in a level that is playing.

## Saving and multiplayer

A saved game keeps where the fluid went, what containers hold, the smoke in the rooms and the fires. To leave the flowed fluid out of saves, turn off **Saved Games Keep Fluids** in the rules.

In a multiplayer game the server decides where the fluid is. Call the methods that move fluid on the server. On the machine of a player they fail.

## Known limits

- A closed door holds gas back, but not water. Use a collider that does not move to hold water.
- Water that fills a room does not push the gas out of it.
- At most 96 blocks of 8 × 8 × 8 m can hold gas at the same time. Gas beyond them goes with the wind.
- Different liquids mix evenly. Oil does not rise to the top of water.
- A lake that is a WaterVolumeComponent must reach into the shore on every side. One that ends over open ground stays as you placed it, without waves.
- Caves below the level of the sea look flooded in the viewport while you edit a level. They are right when the level plays.
- A script that names a `.fluid` file does not make the build include that file. The file must also be named by a component in the level.
- The steps of this guide were not followed in the released editor for this page. They describe the components and settings as the source defines them.

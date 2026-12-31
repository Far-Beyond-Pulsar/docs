---
title: "Lighting and Sky"
description: "Light a level with a directional light and add a sky"
category: "game-dev"
position: 5
icon: "Sun"
lastUpdated: "2026-12-31"
---

# Lighting and sky

A level needs light before you can see what is in it. A level with no light and no sky renders black. This guide adds a light that acts as a sun, and then a sky.

There are two ways to get a sun, and you need only one of them:

| You want | Use |
|---|---|
| An indoor level, or full control over one light | A **Directional Light** of your own |
| An outdoor level with a sky, clouds and a horizon | A **Sky**, which brings its own sun and moon |

Read both parts once, then keep the one that fits your level.

The **Create** menu offers **Point Light**, **Spot Light**, **Directional Light** and **Rect Light**. A **directional light** is a sun: it lights the whole level from one direction. A **sky** adds an atmosphere around the level, and you create it with **Sky**.

This page uses the floor and box from [Your first level](./first-level).

## Add a directional light

Choose **Create > Directional Light**.

![The Create menu](/docs/assets/first-level/04-create-menu.png)

The default intensity, or brightness, is so high that the view looks washed out.

![The default light is far too bright](/docs/assets/first-level/06-light-default.png)

To fix it, set two values in Properties. Set the light's **Rotation** to X `-45`, Y `30`, Z `0`, which decides the direction the light comes from. Then set **Intensity** to `3`. To find a setting by name, type it in the search box in Properties.

![Intensity set to 3](/docs/assets/lighting-and-sky/03-light-intensity.png)

The light's component also has the following settings:

| Setting | Meaning |
|---|---|
| Enabled | Whether the light is on |
| Light Type | Directional, point and so on |
| Movability | Whether it can change while the game runs. Lights that never move can be [baked](./baked-lighting) |
| Intensity Units | The unit of Intensity (Lumens by default) |
| Editor Icon | Whether the editor draws an icon where the light is. Without its icon, you cannot select the light by clicking it in the viewport. It still lights the level |
| Exposure Compensation | Makes the light brighter or darker in steps. Each step up doubles its brightness, and each step down halves it |
| Indirect Intensity | How much of the light bounces on from the surfaces it lights. `1` is what happens in the real world, and `0` gives no bounced light. The surfaces that the light shines on stay as bright as before |
| Use Temperature | Colours the light by its temperature, on top of its **Color** |

### Make a light warmer or colder

A lamp's colour is often easier to describe by its temperature than by picking it. Open the light's **Color** settings, turn on **Use Temperature** and set **Temperature Kelvin**:

| Light | Kelvin |
|---|---|
| Candle | 1900 |
| Warm light bulb | 2700 |
| Sun at noon | 5500 |
| Blue sky | 10000 and more |

A low value gives a red light and a high value gives a blue one. The brightness stays the same. **Temperature Tint** then moves the colour towards green, below `0`, or towards magenta, above `0`. Keep **Color** white if you want only the colour of the temperature.

## Add a sky

A sky belongs to the level as a whole, so you find it with the level's settings. Open the **World** tab next to Properties and expand **Sky**. With no sky, the panel says that the level renders black.

![World Settings with no sky](/docs/assets/lighting-and-sky/01-world-settings.png)

Click **Create Sky**. The settings for the atmosphere appear.

![The sky's settings](/docs/assets/lighting-and-sky/02-create-sky-button.png)

The new Sky object has its own sun light (intensity 2) and moon light. If you also keep your own directional light, both lights light the level. The scene is then too bright and every object has two shadows. Delete your own light, or turn off its **Enabled**.

The sky settings include these:

- **Enabled** and **Placement**
- **Planet Radius Km** and **Thickness Km**
- **Ground Albedo**, which is how much light the ground reflects
- **Below the Horizon**
- **Sun Angular Radius Deg**
- The density and start of aerial perspective, the haze that fades distant things
- The **Rayleigh** and **Mie** scattering values, which decide the colours of the air

Rayleigh and Mie are the two ways in which air scatters light. Rayleigh scattering comes from the gas itself. It scatters blue more than red, which makes the sky blue at noon and red at sunset. Mie scattering comes from larger particles such as dust and mist. It makes the white glow around the sun. For a hazy day, raise the Mie value. For an Earth-like sky, leave both as they are.

## Set the time of day

A **Time of Day** component puts the sun where it belongs at an hour that you choose, so you do not have to turn the light by hand.

1. Select any object, such as the one that has your sky, and add a **Time of Day** component to it.
2. Drag the **Hour** slider. The sun moves in the viewport, and the sky and the shadows follow it. The sun rises at 6, is highest at 12 and sets at 18.

The other settings are these:

- **Minutes Per Day** is how long a whole day takes while the game plays. At 0 the hour stands still.
- **Noon Height** is how high the sun stands at 12, in degrees above the horizon.
- **Heading** turns the whole path of the sun. At 0 it rises towards +X.

The component turns the level's sun, so the level needs one: a sky's own sun or a directional light. A level needs a sky for its night to be dark, because it is the air that takes the sun's light below the horizon. A level uses one Time of Day component, the first that is on.

From a script, call **Set Time** and **Get Time** on the component, as [World component actions](./world-actions) describes.

A level can also have a **Day Clock**, which the routines of its [NPCs](./npcs) follow. The two then show the same hour: a write of either one reaches the other, the Day Clock moves the time, and **Minutes Per Day** of the Time of Day component is not used. When a level loads, the hour of the Time of Day component wins.

The exposure does not follow the hour. To make a night that the eye can read, use automatic exposure in the level's post-process settings.

## Let the weather change

The clouds of a new sky follow a pattern that drifts with the wind. No storm passes through it, and no rain empties the clouds. If your game needs weather that changes, the engine can compute the weather of the whole planet, and the clouds follow it.

1. In the sky's settings, open **Clouds** and turn on **Clouds Enabled**.
2. Open **Weather** and set **Simulated Weather Speed** to `100`. This makes the weather 100 times as fast as on Earth, so a storm passes in about half an hour. A value of `1` is real time, where a storm takes days.
3. Wait about three seconds. The clouds in the viewport change to those that the game begins with.
4. Play the level. The clouds now move, grow and thin out.

To change how the weather looks, use the other settings of **Weather**. **Cloud Storminess** decides how many storms there are, and **Cloud Synoptic Km** decides how large they are. In **Clouds**, **Cloud Coverage** decides how cloudy the sky is on average.

If your world is not Earth, tell the weather which planet it is:

1. Select the object that has the sky and add a **Climate** component to it.
2. Set **Kind** to the planet that is most like yours, such as **Desert** for a planet like Mars or **GasGiant** for one like Jupiter. The other settings fill with the numbers of that planet.
3. Change any number. **Kind** becomes **Custom**, and the weather begins again with your planet.

The clouds keep the height and the colour that you set in **Clouds**, so choose those to match.

It also rains and snows where the simulation says. Drops and flakes fall around the camera by themselves. The project setting **Rain and Snow** says how many are drawn at most, and can turn them off. The water is real too: a container can collect it. See [Fluids](./fluids).

If the level has a wind (**Create > Wind**), it follows the weather too, so a storm also moves the plants.

The weather knows the time of day from the level's sun. When your game turns the sun's light in a circle, or moves the hour of a **Time of Day** component, the afternoons bring storms over land, and calm and clear nights leave mist in the valleys until the sun has warmed them. To see it in the editor, turn the light until the sun is just under the horizon. You can turn the light off at night, and the weather still knows the hour.

If the level has a global fog, it follows the weather as well. To add one, open the **World** tab, find the environment settings and click **+ Global Fog**. A dust storm, snow or heavy rain then takes away the view, and the haze is thicker where the air is damp. To make a storm harder to see through than a real one, raise **Weather Haze** in the fog's **Weather** settings. To give the dust another colour, change **Dust Color** there.

A saved game keeps its weather, and all players of a multiplayer game see the same clouds.

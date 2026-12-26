---
title: "Lighting and Sky"
description: "Light a level with a directional light and add a sky"
category: "game-dev"
position: 5
icon: "Sun"
---

# Lighting and sky

A level with no light and no sky renders black. **Create** offers **Point Light**, **Spot Light**, **Directional Light** (a sun) and **Rect Light**; **Sky** adds an atmosphere.

This page uses the floor and box from [Your first level](./first-level).

## Add a directional light

Choose **Create > Directional Light**.

![The Create menu](/docs/assets/first-level/04-create-menu.png)

The default intensity washes the view out.

![The default light is far too bright](/docs/assets/first-level/06-light-default.png)

Set its **Rotation** to X `-45`, Y `30`, Z `0` to aim it, and **Intensity** to `3`. The properties search box finds settings by name.

![Intensity set to 3](/docs/assets/lighting-and-sky/03-light-intensity.png)

The light's component also has:

| Setting | Meaning |
|---|---|
| Enabled, Affects World | Whether the light is on |
| Light Type | Directional, point and so on |
| Movability | Whether it can change while the game runs |
| Light Channels | Which objects it lights |
| Intensity Units | The unit of Intensity (Lumens by default) |
| Exposure Compensation | Adjusts its brightness relative to the camera exposure |

## Add a sky

Open the **World** tab next to Properties and expand **Sky**. With no sky it says the level renders black.

![World Settings with no sky](/docs/assets/lighting-and-sky/01-world-settings.png)

Click **Create Sky**. The atmosphere settings appear.

![The sky's settings](/docs/assets/lighting-and-sky/02-create-sky-button.png)

The new Sky object has its own sun (intensity 2) and moon lights. If you also keep your own directional light, both light the level.

Sky settings include **Enabled**, **Placement**, **Planet Radius Km**, **Thickness Km**, **Ground Albedo**, **Below the Horizon**, **Sun Angular Radius Deg**, aerial perspective density and start, and the Rayleigh and Mie scattering values.

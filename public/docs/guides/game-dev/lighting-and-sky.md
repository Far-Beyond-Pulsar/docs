---
title: "Lighting and Sky"
description: "Light a level with a directional light and add a sky"
category: "game-dev"
position: 5
icon: "Sun"
---

# Lighting and sky

A level needs light before you can see what is in it. A level with no light and no sky renders black. This guide adds a light that acts as a sun, and then a sky.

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
| Enabled, Affects World | Whether the light is on |
| Light Type | Directional, point and so on |
| Movability | Whether it can change while the game runs |
| Light Channels | Which objects it lights |
| Intensity Units | The unit of Intensity (Lumens by default) |
| Editor Icon | Whether the editor draws an icon where the light is. Without its icon, you cannot select the light by clicking it in the viewport. It still lights the level |
| Exposure Compensation | Adjusts its brightness relative to the camera exposure |

## Add a sky

A sky belongs to the level as a whole, so you find it with the level's settings. Open the **World** tab next to Properties and expand **Sky**. With no sky, the panel says that the level renders black.

![World Settings with no sky](/docs/assets/lighting-and-sky/01-world-settings.png)

Click **Create Sky**. The settings for the atmosphere appear.

![The sky's settings](/docs/assets/lighting-and-sky/02-create-sky-button.png)

The new Sky object has its own sun light (intensity 2) and moon light. If you also keep your own directional light, both lights light the level, so the scene can become brighter than you expect.

The sky settings include these:

- **Enabled** and **Placement**
- **Planet Radius Km** and **Thickness Km**
- **Ground Albedo**, which is how much light the ground reflects
- **Below the Horizon**
- **Sun Angular Radius Deg**
- The density and start of aerial perspective, the haze that fades distant things
- The Rayleigh and Mie scattering values, which describe how the air and the particles in it scatter light

## Make thick clouds brighter

Real clouds are bright because light bounces many times inside them. By default the engine only approximates those bounces, so thick clouds can look too dark, above all when the sun is low. The setting **Cloud Lighting** offers a closer match, for some extra work on the graphics card.

1. Open the **Project** menu and choose **Project Settings**.
2. In the search box, type `Cloud Lighting`.
3. Change the setting from **Approximate** to **Path Traced Fit**.

The clouds in every level of the project become brighter. This setting affects only clouds, so turn them on in the sky's settings first.

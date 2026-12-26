---
title: "Importing Models"
description: "Bring a glTF model into a project and place it in a level"
category: "game-dev"
position: 3
icon: "Download"
---

# Importing models

Importing turns a model file into engine assets: a `.mesh`, and materials for its surfaces. This example uses a textured crate in glTF format.

## 1. Add the files to the project

Copy the model, with its `.bin` and textures, into your project, for example into `assets/models`. The editor notices the new file and offers to import it.

![The import notification](/docs/assets/importing-models/01-import-toast.png)

Click **Import...** to choose settings, or **Import with last settings** to skip the window.

## 2. Choose settings

![The import window](/docs/assets/importing-models/02-import-window.png)

The settings you are most likely to change:

| Setting | What it does |
|---|---|
| Scale | Multiplies the size. Use `0.01` for a file made in centimetres. |
| Up axis | Which way is up in the file. A model that arrives lying down is Z up. |
| Combine meshes | One mesh asset for the whole file, instead of one per mesh. |
| Normal maps | Which way green points. If dents look like bumps, choose the other. |
| Flip textures vertically | For textures that appear upside down. |
| Import animations | Turn off to leave animations out. |
| Generate materials | Creates a material for each surface and assigns it to the mesh. |
| Keep the source files / Convert once | Keep the originals so you can import again after changing them, or convert them one time. |

Click **Import 1 file**.

## 3. Check the result

The window lists the assets it made.

![The import result](/docs/assets/importing-models/03-import-done.png)

Open **Files** and go to the folder. You will see the `.mesh` and `.material` next to the source files.

![The imported assets](/docs/assets/importing-models/04-files-models.png)

The screenshot also shows a second copy of the model, `crate_small`, imported separately.

## 4. Place it in the level

Drag the `.mesh` from Files into the viewport and release where you want it. A new object appears with a **StaticMeshComponent**. Set its Position in Properties; here the crate is at X `1.5`, Y `0.5`, Z `0`.

![The crate in the level](/docs/assets/importing-models/05-crate-placed.png)

The component shows the **Mesh Asset** and one **Material Slots** entry per surface.

## Next

Change how the crate looks in [Materials](./materials).

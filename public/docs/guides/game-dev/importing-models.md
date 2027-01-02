---
title: "Importing Models"
description: "Bring a glTF model into a project and place it in a level"
category: "game-dev"
position: 3
icon: "Download"
---

# Importing models

A model file from a 3D tool has to be turned into engine assets before you can use it in a level. **Importing** does that. It makes a `.mesh`, which holds the shape, and **materials**, which say how its surfaces look. This guide imports a textured crate in glTF format and places it in a level.

## 1. Add the files to the project

A glTF model can keep its data in separate files. Copy the model, with its `.bin` and textures, into your project, for example into `assets/models`. The editor notices the file and offers to import it. Keep the `.bin` files in the folder of the model or in a folder inside it, because the editor does not read them from anywhere else.

![The import notification](/docs/assets/importing-models/01-import-toast.webp)

To choose settings, click **Import...**. To skip the import window, click **Import with last settings**.

## 2. Choose settings

The import window holds the settings.

![The import window](/docs/assets/importing-models/02-import-window.webp)

3D tools do not all use the same units and directions, so a model can arrive at the wrong size or lying down. The table lists the settings you are most likely to change.

| Setting | What it does |
|---|---|
| File units | FBX and USD only. Whether the unit the file states (for example centimetres) applies. See [Units](#units). |
| Scale | Multiplies the size, after the file unit. Use `0.01` for a glTF or OBJ made in centimetres. |
| Up axis | Which way is up in the file. A model that arrives lying down is Z up. |
| Combine meshes | One mesh asset for the whole file, instead of one per mesh. |
| Normal maps | Which way green points. A normal map is a texture that fakes small bumps and dents. If dents look like bumps, choose the other. |
| Flip textures vertically | For textures that appear upside down. |
| Vertex colours | What the colours painted on the model are for. See [Models with painted colours](#models-with-painted-colours). |
| Import animations | Turn off to leave animations out. |
| Generate materials | Creates a material for each surface and assigns it to the mesh. |
| Create lights | Creates a light for each lamp in the file. See [Models with lamps](#models-with-lamps). |
| Keep the source files / Convert once | Keep the originals so you can import again after changing them, or convert them one time. |

### Units

Pulsar measures in metres. An FBX or USD file usually says which unit it was made in, and **File units** decides what happens with that.

| Choice | What it does |
|---|---|
| Automatic | A new import uses the unit in the file, so a model made in centimetres arrives at its real size. A model imported before keeps the size it had. |
| As the file says | Uses the unit in the file. |
| Ignore | Reads the numbers in the file as metres. |

**Scale** applies on top of the unit. A file that states no unit is read as metres. If you had set **Scale** to `0.01` for a model imported earlier and you now choose **As the file says**, set **Scale** back to `1`, or the model shrinks twice.

To check the settings before you import, click **Show what these settings make** below them. The window then shows how many mesh assets, triangles, vertices and materials the first checked file gives, and how large the model is in metres. Nothing is written. Change a setting and click the button again to compare.

Click **Import 1 file**.

## 3. Check the result

The window lists the assets it made.

![The import result](/docs/assets/importing-models/03-import-done.webp)

Open **Files** and go to the folder. You see the `.mesh` and `.material` files next to the source files.

![The imported assets](/docs/assets/importing-models/04-files-models.webp)

The screenshot also shows a second copy of the model, `crate_small`, which was imported separately.

### If something is missing

A model can name a texture that is not there, or use a kind of surface that the engine does not have. The import then still finishes, and the result shows a warning sign with a list of what is missing. Rest the pointer on the line to read the whole list.

Put the missing texture beside the model, or in a folder named `textures` there, and import the model again.

A texture packed inside a `.usdz` file is written to a folder named after the model, such as `crate_images`, so that the materials can use it.

A rigged character in a glTF, FBX or USD file comes in with its skeleton, skinned mesh and animations. In USD, blend shapes (shapes that move single points, often used for faces) are not read, and the list says so. Export a character that needs them as `.glb` or `.fbx`.

### If the import fails

The message of a failed import names the file, says what is wrong with it and says what you can do, for example to export the meshes of a model that holds only cameras and lights. Change what the message names and import the file again.

## Change the model and import it again

When you save a new version of the source file, right-click it in Files and reimport it. The materials that you assigned stay on their parts. The engine finds each one by the **name** of the material in the modelling program, so you can add materials there or change their order. If you rename a material, the engine takes it for a new one, and you assign its material asset again.

## 4. Place it in the level

Drag the `.mesh` from Files into the viewport and release it where you want it. An object appears with a **StaticMeshComponent**, the part that shows a mesh which does not bend. Set its Position in Properties. Here the crate is at X `1.5`, Y `0.5`, Z `0`.

![The crate in the level](/docs/assets/importing-models/05-crate-placed.webp)

The component shows the **Mesh Asset** and one **Material Slots** entry per surface.

## Models with painted colours

Some 3D tools can paint a colour on each corner of a model, without a texture. These are **vertex colours**. Some models use them as their real colour. Others use them as a mask, for example to say where moss grows. The file does not always say which one it is, so the **Vertex colours** setting has three choices.

| Choice | What it does |
|---|---|
| Automatic | Follows the file format. A glTF model is tinted by its colours. An OBJ model is tinted where it has no texture. A USD model is tinted where it has no material. In other formats, the colours do not change the look. |
| Tint the material | Multiplies the colour of the material by the painted colours. |
| Only for material graphs | Leaves the look alone. |

With every choice, the mesh keeps its colours. To use them in a material of your own, add the **vertex_color** node to its graph. See [Use the painted colours of a model](/docs/guides/game-dev/materials#use-the-painted-colours-of-a-model).

A model with a skeleton loses its vertex colours when you import it.

## Models with lamps

A model file can hold lamps as well as shapes, for example a room with a ceiling light. A `.mesh` holds only the shape. For a file with lamps, the import therefore also makes a **class**, which is an asset that places several parts together. A file named `room.gltf` gives `room.mesh` and `room.class`.

Drag `room.class` into the viewport instead of the `.mesh`. The model appears with a light where each lamp stands in the file, with its direction, colour and strength.

To change a lamp, open `room.class` and edit it there. When you change the source file and import it again, your changes stay and the rest follows the file. A lamp that you removed does not come back.

An FBX file does not say in which unit its lamps are measured. If a light from an FBX file is too dark or too bright, change its **Intensity** in the class.

## Next

To change how the crate looks, continue with [Materials](./materials).

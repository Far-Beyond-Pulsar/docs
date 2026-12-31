---
title: "Theme system"
description: "How the editor's colours, syntax highlighting and window backgrounds are defined in theme files."
order: 3
lastUpdated: "2026-12-31"
---

A **theme** defines how the editor looks: its colours, the highlighting of code and the background of its windows. Themes are JSON files in the `themes/` folder, and the engine loads them at startup by calling `ui::themes::init(cx)`. There are 26 theme files, including adventure, ayu, catppuccin, default, everforest, fahrenheit, flexoki, gruvbox, harper, hybrid, jellybeans, kibble, macos-classic, matrix, molokai, solarized, tokyonight and twilight.

This page describes the format of a theme file, the colours a theme must and may define, and how plugins get access to the theme.

To make a theme of your own, copy the file that is nearest to what you want, change the name and then one colour at a time. Begin with the required colours in the list below. You can leave the optional ones out until you want to change them.

## Theme file format

Each file holds one `ThemeSet`. It contains a `name`, an optional `author` and `url`, and a list of `ThemeConfig` entries, one per theme:

```json
{
  "name": "My Theme Set",
  "author": "Me",
  "themes": [
    {
      "name": "My Dark Theme",
      "mode": "dark",
      "window.background": "opaque",
      "colors": { ... },
      "highlight": { ... }
    }
  ]
}
```

## Names that the editor does not know

The editor skips a name that it does not know and shows its own colour there. It writes a warning in the log that lists the skipped names, for example `themes.0.colors.link.foreground`, where the right name is `link`. The `highlight` part is not checked, because it accepts the style of a theme for the Zed editor, which has more names.

The file `.theme-schema.json` at the root of the repository describes the format for text editors. Name it in the `$schema` field, as the themes in `themes/` do, and a text editor that supports JSON schemas marks a wrong name while you type. The file is generated from the theme types in `ui`. After a change to those types, run the test `the_schema_file_describes_the_theme_types` of `pulsar_engine` with the environment variable `UPDATE_THEME_SCHEMA=1` to write it again.

## Required colours

A theme must define about 18 colours:

```
accent.background, accent.foreground
background, border
danger.background
foreground
muted.background, muted.foreground
primary.background, primary.foreground
secondary.background, secondary.foreground
base.blue, base.cyan, base.green, base.magenta, base.red, base.yellow
```

## Optional colours

About 54 further colours are optional. They cover the accordion, caret, five chart colours, danger variants, description list, drag border, drop target, group box, info variants, input border, link variants, list variants, overlay, popover, progress bar, ring, scrollbar variants, secondary variants, selection, sidebar variants, skeleton, slider variants, switch, tab variants, table variants, tiles, title bar and window border.

## Syntax highlighting

The `highlight` part of a `ThemeConfig` controls how code looks in the editor. It contains:

- `editor.background` and `editor.foreground`.
- `editor.active_line.background`, `editor.line_number` and `editor.active_line_number`.
- Colours for errors, warnings, information, success and hints, each with a background and border.
- `syntax`, which maps about 40 tree-sitter token types each to a `ThemeStyle`. Tree-sitter is the parser that splits code into tokens. A style has the form `{ color, font_style: normal|italic|underline, font_weight: 100-900 }`.

The token types are: attribute, boolean, comment (with `.doc`), constant, constructor, embedded, emphasis, emphasis.strong, enum, function, hint, keyword, label, link_text, link_uri, number, operator, predictive, preproc, primary, property, punctuation (with `.bracket`, `.delimiter`, `.list_marker` and `.special`), string (with `.escape`, `.regex`, `.special` and `.special.symbol`), tag (with `.doctype`), text.literal, title, type, variable (with `.special`) and variant.

## Window backgrounds

A theme chooses the background of the window:

```json
"window.background": "opaque"
```

The options are `opaque`, `transparent`, `blurred`, `mica_backdrop` and `mica_alt_backdrop`.

## Theme access from plugins

A plugin compiled as a DLL needs the same theme as the editor. The theme pointer is passed to the plugin during `_plugin_create()` as a raw `*const c_void` and stored in a `OnceLock` inside the DLL. The `ui` crate provides `register_plugin_accessor()` to set up a thread-safe accessor for it.

## A note on the colour picker's images

The shared colour picker, in `crates/ui/wgpui-component/crates/ui/src/color_picker/`, caches its colour wheel, saturation and value triangle, checkerboard and palette as images. While building them, it computes coverage using premultiplied colour. The function `put_rgba` in `helpers/paint.rs` then converts the samples to straight RGBA bytes for WGPUI's `Rgba8Unorm` sprite atlas, and the sprite shader handles transparency when blending. Tests and preview exports read the same RGBA channel order without swapping any channels.

---
title: "Translated games"
description: "This page explains how a game's texts exist in several languages, how the language is chosen, and how text in other scripts is drawn."
order: 6
lastUpdated: "2026-12-30"
---

A game can show its texts in several languages. This page explains where the translations live, how the engine picks a language, how a script asks for a text, and how letters outside the Latin, Greek and Cyrillic scripts reach the screen. Read it if you are changing the code that does this. To translate a game, read the [guide](/docs/guides/game-dev/translate-your-game) instead.

## Terms

A **language code** names a language, and optionally a script or a region: `de`, `pt-BR`, `zh-Hans`. A **translation file** holds a game's texts in one language. The **source language** is the one the game's texts are written in. A **script** is a set of letters, such as Arabic or Devanagari.

## The parts

| Location | Contents |
|---|---|
| `crates/core/pulsar_localization` | Reading translation files, matching language codes, plural forms, and the `Localization` of a world |
| `pulsar_game`, `localization` | Choosing the first language, remembering the player's choice, and the `language::` functions of scripts |
| `pulsar_settings`, `project::localization` | The project settings |
| `pulsar_package` | Shipping the translation files and the fonts they need |
| The UI plugin | Showing a widget's texts in the language, and drawing them |

`pulsar_localization` is a neutral crate in `crates/core`. A plugin that shows text asks it and does not need to know the game's scripts or the UI plugin.

## Translation files

A project keeps one file for each language in its `localization/` folder, named by the language code: `localization/de.json`. This is part of one:

```json
{
  "$name": "Deutsch",
  "Play": "Spielen",
  "menu": { "quit": "Beenden" },
  "%{count} coins": { "one": "%{count} Münze", "other": "%{count} Münzen" }
}
```

- **A key is the text as the game has it, or a name you make up.** A game that already has the text "Play" becomes translatable by adding a file, and nothing in its levels or widgets changes. A made-up name such as `menu.quit` tells apart two texts that are the same in the source language. The source language then needs a file too, to say what the name stands for.
- **Groups are joined with a dot.** `quit` inside `menu` has the key `menu.quit`.
- **`$name` is what the language calls itself**, for the list in an options menu.
- **An object with an `other` text and nothing but plural forms is one text with a number.** The forms are `zero`, `one`, `two`, `few`, `many` and `other`, as the Unicode plural rules define them. Each language uses the ones it needs: Japanese has one form and Arabic has six.
- **`%{count}` is a placeholder.** It is the convention that the editor's own translations use.

JSON was chosen because common translation tools read it, and because the engine already parses it everywhere.

## Finding a text

A lookup goes through these steps and stops at the first that has the text:

1. The chosen language.
2. The same language without its last part: `pt-BR`, then `pt`.
3. The source language.
4. The text as it was given.

Because of step 4, a missing translation shows the source text and never an empty label. A game without translation files does no lookup at all.

## Choosing the language

When a game starts, it takes the first of these that the game has a file for:

1. The language that the player chose earlier. It is kept in `language.txt` beside the saved games.
2. The language of the operating system, unless the project setting **Follow System Language** is off. A dedicated server skips this step.
3. The source language, which is the project setting **Source Language**.

A code matches a file when they are equal, or when they share the language and script. `es-MX` therefore finds `es.json` or `es-ES.json`. For Chinese the region decides the script: `zh-TW` finds `zh-Hant.json` before `zh-Hans.json`.

The language belongs to the world (`pulsar_localization::of(world)`), not to the process, so a game that plays inside the editor never changes what the editor shows. It stays across level loads. Each change moves a revision that readers compare, so a frame in which the language did not change costs one comparison.

In multiplayer each player has a language of their own. A server that sends a finished text sends it in its own language, so send the key or the values and let each player's copy translate them.

## From a script

The functions are in the Blueprint category **Language**. Rust code calls the same operations on `pulsar_localization::of(world)`.

| Node | Native function | What it does |
|---|---|---|
| Set Language | `language::set(language)` | Changes the language and remembers it |
| Get Language | `language::current()` | The code of the language being shown |
| Get Languages | `language::available()` | The codes the game has texts for, the source language included |
| Get Language Name | `language::name_of(language)` | What a language calls itself |
| Translate | `language::translate(text)` | A text in the current language |
| Translate Count | `language::translate_count(text, count)` | A text in the form its number needs, with `%{count}` filled in |
| Fill In Text | `language::fill(text, name, value)` | Replaces `%{name}` in a text |

The event `LanguageChanged { language }` follows a change. A script that built a text from several parts builds it again there. A text that a widget shows as it is needs nothing.

## Widgets

The UI plugin looks up the text of each text node, check box label, input hint and combo box option when it shows a widget. A widget's file and a component's saved parameters keep the source text, so a changed language never alters a level. A text node has a **Translate** setting for texts that are not words of the game, such as a player's name.

## Drawing other scripts

`cosmic-text`, which the UI plugin uses for all text, already joins Arabic letters, reorders Devanagari vowel signs and lays right-to-left text out in reading order. What was missing is fonts. The two embedded families have Latin, Greek and Cyrillic letters only, and every other letter was drawn as an empty box.

The fonts come from the same family as the embedded one, IBM Plex Sans, under the SIL Open Font License 1.1. The licence allows a game to ship them, if the licence text goes with them. A game ships only the fonts of the languages it has a file for, because the large scripts are large:

| Languages | Added to a game |
|---|---|
| Arabic, Persian, Urdu | 0.5 MB |
| Hindi, Marathi, Nepali | 0.7 MB |
| Korean | 2.5 MB |
| Traditional Chinese | 5.5 MB |
| Japanese | 5.7 MB |
| Simplified Chinese | 8.5 MB |

Chinese and Japanese share characters that each language draws differently. The font of the chosen language is therefore asked first.

A project can bring its own fonts for any script in `localization/fonts/`. They are asked before the engine's.

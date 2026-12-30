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
| `crates/core/pulsar_localization` | Reading translation files, matching language codes, plural forms, the fonts of a game's languages, and the `Localization` of a world |
| `pulsar_game`, `localization` | Choosing the first language, remembering the player's choice, and the `language::` functions of scripts |
| `pulsar_settings`, `project::localization` | The project settings |
| `pulsar_package` | Shipping the translation files and the fonts they need |
| The UI plugin (`plugins/vendor/ui_editor`) | Showing the texts of widgets and subtitles in the language (`component/src/language.rs`), drawing them (`text/`), and the fonts (`fonts/`) |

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

Because of step 4, a missing translation shows the source text and never an empty label. A game without translation files looks nothing up.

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

## Widgets and subtitles

The UI plugin looks up the text of each text node, check box label, input hint and combo box option when it resolves a widget, and a parameter's text when a script sets it. Subtitles are looked up too, with the speaker's name. The translated words live only in the retained tree that is drawn. A widget's file, a component's saved parameters and what a script reads back keep the source text, so a changed language never alters a level.

When the language changes, each widget on screen is resolved and laid out again, once. In every other frame the lookup costs one comparison of the revision.

Each of those nodes has a **Translate** setting, which is on. Turn it off for text that is not the game's own words, such as a player's name.

## Drawing other scripts

`cosmic-text`, which the UI plugin uses for all text, joins Arabic letters, puts Devanagari vowel signs in place and lays out right-to-left text in reading order. The two font families in the engine have Latin, Greek and Cyrillic letters. The letters of other scripts come from separate fonts, because the large scripts are large.

A game has only the fonts of its languages. Each is a file in `localization/fonts/`, named by the code of the language it is for, such as `ja.ttf` or `ar.bold.ttf`. They come from two places:

- **The project.** A font in the project's `localization/fonts/` is used for its language, whatever the script.
- **The UI plugin.** For a language the project has no font for, the plugin registers one (`pulsar_localization::LanguageFont`). It is used from the plugin while you play in the editor, and packaging copies it to `localization/fonts/` in the game. The game itself does not link the registered fonts, so a game in English and German is no larger than before.

The registered fonts are IBM Plex Sans, the family the engine already uses for Latin text. They are under the SIL Open Font License 1.1, which allows a game to ship them unchanged. Each file carries the notice of its licence.

| Languages | Added to a game | In the compressed package |
|---|---|---|
| Hebrew, Yiddish | 0.2 MB | 0.1 MB |
| Thai | 0.2 MB | 0.1 MB |
| Arabic, Persian, Urdu, Pashto, Uyghur, Sindhi, Sorani | 0.5 MB | 0.2 MB |
| Hindi, Marathi, Nepali, Sanskrit, Bhojpuri, Konkani, Maithili | 0.7 MB | 0.3 MB |
| Korean | 2.5 MB | 0.9 MB |
| Traditional Chinese | 5.5 MB | 3.6 MB |
| Japanese | 5.7 MB | 3.4 MB |
| Simplified Chinese | 8.5 MB | 5.3 MB |

Chinese and Japanese share characters that each language draws differently, such as 直. The font of the language being shown is therefore asked first, and the others after it. The others still matter, because an options menu lists each language in its own letters.

`TextSystem::use_fonts` loads the fonts when a world gets its language. Loading all twelve takes about 8 ms, and it happens once in a process.

## Known limits

- **Chinese, Japanese and Korean have one weight.** Bold text in them looks like regular text. A project that needs bold adds its own file, such as `localization/fonts/ja.bold.ttf`.
- **The interface is not mirrored** for right-to-left languages. Lines read from right to left, but a widget's layout and its **Left** and **Right** alignment stay as they are.
- **Numbers and dates are not formatted.** A number keeps the digits 0 to 9 and has no separators.
- **A game has only the letters of its own languages.** If players can write in a language that the game does not have, add a font for it to `localization/fonts/`.
- **Languages are not tested against a text's room.** A long translation can be wider than its box, so check each language in the running game.
- **Bengali, Tamil and other scripts not in the table have no font in the engine.** A project can add one.
- **Worlds in one process share the order of the fonts.** If two games play side by side in the editor, one in Chinese and one in Japanese, the last one to choose its language decides how shared characters are drawn in new text.

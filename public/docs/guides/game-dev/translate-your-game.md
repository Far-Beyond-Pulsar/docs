---
title: "Translate your game"
description: "Show your game in several languages, let the player choose one, and draw Japanese, Arabic and other letters"
category: "game-dev"
position: 25
icon: "Languages"
lastUpdated: "2026-12-30"
---

# Translate your game

In this guide you give a game a second language, and an options menu in which the player can choose it. You do not have to change your levels or widgets. The engine looks up each text that a widget shows, and draws the translation if there is one.

Read [Game UI and HUD widgets](./game-ui) first if your game has no texts yet.

## 1. Write a translation file

1. In your project folder, next to `assets`, make a folder named `localization`.
2. In it, make a text file named by the code of the language, for example `de.json` for German. Other codes are `fr` for French, `ja` for Japanese, `pt-BR` for Brazilian Portuguese, and `zh-Hans` and `zh-Hant` for simplified and traditional Chinese.
3. Write one line for each text. On the left is the text exactly as your widget has it. On the right is its translation.

```json
{
  "$name": "Deutsch",
  "Play": "Spielen",
  "Options": "Optionen",
  "Quit": "Beenden"
}
```

`$name` is what the language calls itself. You use it for the options menu later. Save the file as UTF-8, which is what most text editors do.

A text that the file does not have is shown as you wrote it, so you can translate a little at a time.

## 2. Look at it

A game starts in the language of the player's computer, if it has that language. To see another one while you work, choose it from a Blueprint:

1. Open a class that is in your level and add the event **On BeginPlay**. The class must be compiled in **VM** mode, as [Blueprint basics](./blueprint-basics) explains.
2. Connect it to the node **Set Language**, which is in the category **Language**.
3. Type `de` in **Language**.
4. Start the game. The widgets now show the German texts.

The game remembers the choice for the next start, as it does for a player. To go back, run it once with your own language's code, for example `en`.

## 3. Let the player choose

| Node | What it gives you |
|---|---|
| **Get Languages** | The codes of all languages that your game has |
| **Get Language Name** | What a language calls itself, from `$name` |
| **Get Language** | The language being shown |
| **Set Language** | Changes the language and remembers it |

For a short list, make a button for each language in your options widget, and connect each button to **Set Language** with its code. Widgets and subtitles that are on screen change at once.

If your own language is not in a file, its name in the list is its code. Add a file for it that has only `$name`:

```json
{ "$name": "English" }
```

## 4. Texts with numbers and names

A text that a Blueprint puts together needs a little more. Do not join pieces such as "You have " and "3" and " coins", because other languages put the words in another order. Write the whole sentence with a placeholder instead.

**A number.** Use **Translate Count** with the text `%{count} coins` and the number. The file gives each form that the language needs:

```json
{
  "%{count} coins": { "one": "%{count} Münze", "other": "%{count} Münzen" }
}
```

German has two forms. Russian also needs `few` and `many`, and Japanese needs only `other`.

**A name or another value.** Use **Translate** with the text `Hello, %{name}!`, and then **Fill In Text** with `name` and the value.

A text that you built this way does not change by itself when the player changes the language. Build it again when the event **On LanguageChanged** arrives.

## 5. Names that are not to be translated

A widget that shows the name of a player should not look it up. A player who is called "Play" would otherwise be renamed. Select the text in the widget editor and turn off **Translate**.

## Letters of other languages

The engine has fonts for Arabic, Persian, Urdu, Hebrew, Hindi, Marathi, Nepali, Thai, Korean, Japanese and Chinese. You do not have to do anything to use them. When you package your game, it gets the fonts for the languages in your `localization` folder. Arabic adds about 0.5 MB, Japanese 5.7 MB and simplified Chinese 8.5 MB. A game that has none of these languages does not get bigger.

To use a font of your own for a language, or to add a script that the engine has no font for, put the font in `localization/fonts` and name it by the language's code, such as `ja.ttf` or `ta.ttf`. For bold text, add a second file, such as `ja.bold.ttf`. Make sure that the font's licence allows you to ship it with a game.

## Settings

Open **Project Settings** and choose **Languages**.

- **Source Language** is the language you write your texts in. It is `en` unless you change it.
- **Follow System Language** starts the game in the language of the player's computer. Turn it off to always start in the source language.

## Known limits

- The widget editor shows your own texts. To see a translation, play the game.
- The engine does not check whether a translation fits in its box. Look at each language, because German texts are often longer than English ones.
- Bold text in Chinese, Japanese and Korean looks like regular text, unless you add a bold font.
- Menus are not mirrored for Arabic, Persian and Hebrew. The text itself reads from right to left.
- A translation file that has a mistake in it is not used, and the log says where the mistake is. Packaging the game stops and shows the same message.

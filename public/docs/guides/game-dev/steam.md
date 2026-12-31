---
title: "Steam"
description: "Give your game Steam achievements, stats, the overlay, cloud saves and online games"
category: "game-dev"
position: 36
icon: "Trophy"
lastUpdated: "2026-12-30"
---

# Steam

A game sold on Steam can give its players achievements, count what they do, keep their saves for all their computers, and let friends play together online. This guide connects a game to Steam, unlocks an achievement from a Blueprint and pauses the game when the player opens the overlay. The **overlay** is the window that Steam draws over a running game, usually with Shift+Tab.

Your game also runs for players without Steam. The Steam nodes then do nothing, so one build works everywhere.

## Before you start

You need three things from Valve, the company behind Steam:

- **A Steamworks partner account.** You get one by joining the Steamworks partner programme.
- **An app ID**, which is the number of your game on Steam. The partner site shows it.
- **The Steamworks SDK**, version 1.61 or newer. The SDK (software development kit) is a set of files that you download from the partner site and unpack. Pulsar does not include it, because Valve only lets its partners have it.

## 1. Fill in the settings

Open **Project Settings > Plugins > Steam**. If the page is missing, enable the Steam plugin for your project first.

1. Enter the number of your app in **App ID**. Without it, the game does not connect to Steam.
2. In **Steamworks SDK**, choose the folder of the unpacked SDK. When you package the game, the engine copies Steam's library from there and puts it beside your game's program. A **library** is a file with code that the game loads. If other people build your game too, they can leave this setting empty and set the `STEAMWORKS_SDK` environment variable on their computer.

The other settings decide what the game does with Steam.

| Setting | Default | What it does |
|---|---|---|
| Use Steam In The Game | On | Connects the game to Steam. Turn it off to only upload builds to Steam |
| Cloud Saves | On | Keeps a copy of a packaged game's saves in Steam Cloud |
| Always Start Through Steam | Off | A packaged game that was started from its file closes, and starts again from Steam. Players without Steam then cannot play it |

## 2. Unlock an achievement

First make the achievement on the partner site, in the settings of your app, and publish the change there. Each achievement has an **API name**, which is the name that your game uses for it. This guide uses `WIN`.

Then open the graph of the class that knows when the player has earned it. Right-click and search for `steam` to find the nodes.

1. Add **Unlock Steam Achievement**.
2. Type `WIN` into its **achievement** box.
3. Connect the event that means success to its **exec** pin.

Steam shows the achievement in a corner of the screen and remembers it, also while the player is offline. You can call the node again for an achievement that the player has already. It does nothing then.

In a multiplayer game, call the node in the game of the player who earned the achievement. A server has no Steam player of its own.

While you test, **Clear Steam Achievement** takes the achievement away again.

## 3. Count with stats

A **stat** is a number that Steam keeps for each player, such as the number of coins they have found. You make stats on the partner site, like achievements, and choose whether each is a whole number (integer) or a decimal number (float).

To count a coin, read the stat with **Get Steam Stat (Integer)**, add 1 and write it with **Set Steam Stat (Integer)**. You can change a stat often. The game sends the changes to Steam about once a minute, when an achievement is unlocked and when the game ends.

On the partner site you can tie an achievement to a stat, for example to 100 coins. Steam then unlocks it on its own. To show a player how far they are, use **Show Steam Achievement Progress** with 25 and 100. That node only shows the progress and does not keep it.

## 4. Pause while the overlay is open

The overlay covers the game, so a game for one player should pause while it is open. The event **On SteamOverlayChanged** runs when the overlay opens or closes, and its **open** value says which. Connect it to the node that pauses your game, and pass **open** on to it.

**Open Steam Overlay** opens the overlay from your game, for example on the page `Achievements`. **Open Web Page In Steam Overlay** opens a web address.

## 5. Keep saves in Steam Cloud

You do not need a node for cloud saves. Every [saved game](./save-games) of a packaged game is copied to Steam Cloud when it is written, and comes back on the player's other computers. Steam needs to know how much space your game may use, so set the **cloud quota** of the app on the partner site (bytes and number of files) and publish the change. Without a quota, Steam keeps nothing.

Do not also set up Auto-Cloud for the saves folder on the partner site. The two would copy the same files.

These rules decide which save the player gets:

- When a save changed on one computer only, the other computer takes it.
- When a save changed on both, for example because one computer was offline, the newer one keeps the slot. The older one gets a slot of its own with a number in its name, so nothing is lost.
- A save that the game deletes is deleted on the other computers too.
- Each Steam account has its own saves, also when two players share a computer.

## 6. Play online with friends

A multiplayer game can use Steam to bring its players together. Your game then hosts in a Steam **lobby**, which is a list that Steam keeps of who is in the game. Friends join from an invitation or from a list, without typing an address. The game's traffic goes over Steam's network, so players do not have to change anything on their router.

1. Open **Project Settings > Multiplayer / Session** and type `steam` in **Session Service**.
2. In **Who May Join**, choose who can come in through Steam: everybody, friends, or only those who are invited.
3. Host with the **Host Game** node, as you would without Steam.
4. Call **Invite Friends** from a button in your menu. Steam opens its list of friends over the game.
5. Handle the event **InvitationAccepted**. It fires for the friend who accepts, and also when Steam had to start the game for them first. Give its `address` to **Join Game**.

To show a list of games instead, call **Find Games** and read the result when the event **GamesFound** fires. Steam only lists games whose **Who May Join** is **Everybody**, and the list only has games with the same app and the same version as the player's own. It does not show a ping, because Steam does not measure one before a player joins.

A password that you give to **Host Game** still counts. Players who know the computer's address can also join without Steam, as in any hosted game. For them the game listens on the network, so Windows may ask the host about network access the first time. Friends who join through Steam do not need that.

A dedicated server has no Steam player, so it cannot open a lobby. Its players join by address.

## Test it

Play in the editor has no Steam, and neither does a dedicated server. There, **Is Steam Available** gives false, and a node that would unlock an achievement writes a line in the log instead.

1. Start Steam and sign in with an account that owns your app. The accounts of your partner group do.
2. Use **Build & Run**, or package the game and start it.
3. Trigger the achievement. Steam shows it.

If nothing happens, look in the game's log. It says whether the game is connected to Steam, and why not. These are the usual causes:

- Steam is not running, or the account does not own the app.
- The **App ID** is empty or wrong.
- Steam's library is not beside the program, because the **Steamworks SDK** setting was wrong when the game was packaged. The packaging log has a warning about it.
- The achievement was made on the partner site and the change was not published there.

To test online play you need two computers and two Steam accounts that both own the app, because one account cannot join itself.

Cloud saves only work in a packaged game. A game that you run from the editor keeps its saves in the project.

## Upload your game

The same plugin uploads builds to Steam from the publish button in the title bar. Its [README](https://github.com/Far-Beyond-Pulsar/Plugin_Steam) explains the settings for it.

## Known limits

- Leaderboards, Workshop, friend lists, matchmaking by skill and Steam Input are not covered.
- A server cannot check a player's Steam account. **Get Steam Player Id** is what the player's own game says, so do not trust it for anything that matters.
- Steam runs on 64-bit Windows, Linux and macOS computers. On phones and on the web the nodes do nothing.

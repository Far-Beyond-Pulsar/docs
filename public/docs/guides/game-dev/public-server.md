---
title: "Before you run a public server"
description: "The minimum setup of a server that strangers can reach, what it trusts and what you must not expose."
category: "game-dev"
lastUpdated: "2026-12-30"
---

A **public server** is a server of your game that people you do not know can reach over the internet. This page says what such a server needs, what it trusts and what you must keep private. Read it before you give anyone the address.

## Set up the minimum

A **dedicated server** is the game without a window or a local player. Build it with `pulsar package --project DIR --out DIR --server`. [Multiplayer in a game](/docs/engine-dev/multiplayer/multiplayer-game#the-dedicated-server) lists its options.

1. Set a password, unless anyone may join. Put it in a file and pass `--password-file FILE`, or set the `PULSAR_NET_PASSWORD` variable. Use a long, random one.
2. Open one UDP port to the server, the one that `--port` or your project settings name. The server listens on every IPv4 address of its machine.
3. If the server must keep its world, pass `--world`. When the address of a database holds a password, set `PULSAR_WORLD` instead.
4. Run the server as a user that can reach only what it needs. Its plugins, native libraries and game code run with that user's rights. See [Native code and trust](/docs/engine-dev/foundations/native-code-trust).

## What the server decides

The server does not believe a player's machine about where its character is. The machine sends what the player presses, and the server moves the character. The server accepts a call to an event that runs on the server only under these conditions:

- The event runs on the server and the class has it.
- The player owns the object.
- The arguments match the event and are at most 4096 bytes long.
- The player sends at most 60 calls a second.

These checks do not judge what your event does. An event that gives a player money whenever it is called gives it to every player who calls it. Check in the event itself that the player may do what they ask.

With **lag compensation**, the server judges a shot by what the shooter saw. A player's machine can lie about that moment, but it cannot reach further back than the setting **Lag Compensation (ms)**.

## Who a player is

Pulsar has no accounts. A player's identity is a key on the player's machine. One person can make many identities, so a ban by identity stops only someone who does not try to get around it. Whoever copies the key file becomes that player. By default, 8 players can join from one internet address.

## What is encrypted

Traffic between players and the server is encrypted, also without a password. Without a password, anyone may join. A short password can be guessed by someone who records a connection being set up, or who poses as the server.

## What not to expose

- Do not open the `--metrics` address of a director to the internet. It answers anyone who asks and has no password.
- Do not open the database of `--world` to the internet.
- Servers that share one world connect to each other with a secret of at least 16 characters. Keep that secret out of your project and out of version control. Keep their `--zone-listen` addresses on a private network.

## Known limits

- There are no accounts, no tickets from a store that prove who a player is and no built-in list of banned players.
- How the server holds up against a deliberate attack was not tested.
- Passing through routers was tried on simulated networks, not on real home routers or mobile networks.

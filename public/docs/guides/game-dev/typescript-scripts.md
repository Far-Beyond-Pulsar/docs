---
title: "Scripts in TypeScript"
description: "Write a class in TypeScript, with arrays, maps and code shared between files"
category: "game-dev"
icon: "Code"
lastUpdated: "2026-12-31"
---

You can write a class in TypeScript instead of drawing it as a Blueprint. The engine compiles the code to the same kind of module as a Blueprint, so there is no JavaScript runtime in your game. For that reason Pulsar understands a part of TypeScript and not all of it. This page builds a chest that counts what you put in it, and then lists what is supported.

A **class** is a kind of object that you can place in a level. A TypeScript class is a folder `src/classes/<Name>/` in your project with a file `class.ts`. The class in the file has the same name as the folder.

## Share code between classes

Several classes often need the same function or the same numbers. Put them in a file of their own, so that you change them in one place. Make the file `src/classes/Shared/loot.ts`:

```ts
// src/classes/Shared/loot.ts
export type Stock = Map<string, int>;

export const PRICES: Map<string, int> = new Map([["wood", 2], ["iron", 5]]);

export function worth(stock: Stock): int {
    let total = 0;
    for (const [name, count] of stock) {
        total += (PRICES.get(name) ?? 1) * count;
    }
    return total;
}
```

The word `export` makes a name available to other files. Such a file can hold functions, constants (`const`) and type names (`type`). It cannot hold a class, and a variable outside a class must be a `const`, because a value that changes belongs in a field.

## Write the class

Make the file `src/classes/Chest/class.ts`. The `import` line names what the class takes from the other file, with a path that starts with `./` or `../`.

```ts
// src/classes/Chest/class.ts
import { Stock, worth } from "../Shared/loot";

export default class Chest extends ScriptClass {
    stock: Stock = new Map();
    history: string[] = [];

    put(name: string): void {
        this.stock.set(name, (this.stock.get(name) ?? 0) + 1);
        this.history.push(name);
        if (this.history.length > 10) {
            this.history.shift();
        }
    }

    begin_play(): void {
        this.put("wood");
        this.put("iron");
        this.put("wood");
        log.info("The chest is worth " + (worth(this.stock) as string));
    }
}
```

Place the class in a level and press **Play**. The log shows `The chest is worth 9`.

## Catch up after being away

An object can leave the world for a while and come back with its fields as they were. Its code does not run while it is away, so something such as a growing plant would fall behind. To catch up, give the class the method `on_return`:

```ts
on_return(awaySeconds: number): void {
    this.growth += awaySeconds;
}
```

The engine calls `on_return` when the object is back, in place of `begin_play`, which does not run again. `awaySeconds` is how many seconds of game time the object was away. The method is optional. Events that are sent while an object is away do not reach it, and `end_play` does not run when the object leaves.

This happens only in a level that streams, and only to objects of a class that has a Level Streaming component on its root with `leaves_when_far` turned on. All other scripted objects stay in the world.

## Arrays and maps

An **array** is a list of values of one type, written `int[]` or `Array<int>`. A **map** finds a value by a key, and is written `Map<string, int>`. A key is a `string`, an `int` or a `boolean`.

The following table lists what you can do with them.

| Kind | What works |
|---|---|
| Array | `[1, 2]`, `a[i]`, `a.length`, `push`, `pop`, `shift`, `unshift`, `includes`, `indexOf`, `splice(i, 1)`, `splice(i, 0, x)`, `splice(i, 1, x)`, `for (const x of a)` |
| Map | `new Map()`, `get`, `set`, `has`, `delete`, `clear`, `size`, `for (const [key, value] of m)`, and `keys()` or `values()` in a `for` loop, in `[...]` or in `Array.from` |

A key that is not in the map stops the method with an error when you use `get`. To give a value instead, write `m.get(key) ?? 0`. An index past the end of an array is also an error.

Arrays and maps are **copied** when you assign them or pass them to a method. This differs from JavaScript, where both names would share one list. A change that JavaScript would show in two places is therefore a compile error, so that your script does not behave in a way you do not expect. The following method is one example.

```ts
const mine = this.history;
mine.push("stone"); // error: `this.history` would not change
```

Change `this.history` itself, or make a copy on purpose with `[...this.history]` or `new Map(this.stock)`. A `for` loop goes over the array or map as it was when the loop started.

## Find mistakes

The editor underlines a mistake while you type, and names the line and column. Where a name is close to one that exists, the message suggests it, for example "the class has no field `scroe` (did you mean `score`?)". A mistake in an imported file is reported in that file.

## Known limits

- Imports from packages, default imports and `import * as` are not supported.
- Arrow functions, so also `map`, `filter` and `sort`, are not supported.
- Object literals, template literals, `switch`, `try` and generics are not supported.
- An imported file is read again when the project is compiled. The live check of an open class reads the saved text of the files that it imports.

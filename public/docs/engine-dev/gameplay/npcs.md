---
title: "NPCs (pulsar.npcs)"
description: "This page explains how computer-controlled characters are built from behavior trees, a navigation mesh and senses, and what they cost to run."
order: 6
lastUpdated: "2026-12-31"
---

A **non-player character** (NPC) is a character that the computer plays. To behave convincingly it must decide what to do, find a way to where it wants to go, and notice what is around it. This page explains how the `pulsar.npcs` plugin provides these things: behavior trees and tasks for decisions, a navigation mesh for movement, and senses for perception. It covers the components an author uses, how the runtime works, the file formats, the editors, performance at large scale and what is still missing.

To try it, place *NPC guard* from the Create menu and press Play.

## What a guard does, second by second

Place *NPC guard* and watch it for a minute. Its behavior is the file `Guard.behavior`, a short list of things to do. The more important ones stand higher.

| Branch | Runs when | What it does |
|---|---|---|
| **Fight** | `Target` holds somebody | Raises the alarm, runs to the target and sends the event `caught` |
| **Look into it** | `Noise` holds a place | Walks to the place and looks around for some seconds |
| **Patrol** | There is a route | Walks the route |
| **Stroll** | Always | Walks to a random place near home and rests |

At first `Target` and `Noise` are empty, so the first two branches cannot run and the guard patrols. Then this happens:

1. **You drop a crate behind a wall.** The guard's hearing notices the noise and writes the place into `Noise`. The tree sees that a value changed. *Look into it* stands above *Patrol*, so it takes over, and the guard walks to the wall.
2. **You step into its view.** Its sight writes you into `Target`. *Fight* is higher still. The guard drops what it was doing and runs at you.
3. **You get away.** After five seconds without seeing you (the default) the guard forgets you, `Target` is empty again and *Fight* stops. The next branch that can run takes its place.

These few steps show the three parts of the system. **Senses** fill the memory, the **tree** picks a branch from what the memory holds, and **navigation** finds a way to the place that the branch names. No part calls another one. The memory is all they share, and for this reason you can test a tree by typing a value into its memory, without anybody in front of the guard.

## The questions an author asks

The design follows from five questions that an author asks. A panel, file or setting that answers none of them is left out.

| The author asks | What answers it |
|---|---|
| What should it do, and what matters more? | One tree, read from top to bottom, where higher branches win |
| What does it know? | Memory: named, typed values next to the tree, each saying where it comes from |
| Can it get there? | The navmesh drawn on the level, and a test path you can drag |
| Can it see me? | The sight cone and hearing range drawn on the selected NPC, cut off by walls |
| **Why is it doing that?** | Watching a run: the live branch, live memory and a timeline of decisions written as sentences |

The last question is where authors spend their time, so the runtime records its decisions from the start, instead of adding a debug view later.

## The plugin

The plugin lives in the `Plugin_NPCs` repository, as the submodule `plugins/vendor/npcs`, with the id `pulsar.npcs`. Because `plugins/vendor/ai` is the chat providers' plugin, nothing here is called plain "AI". It has these crates.

| Folder | Crate | Contents |
|---|---|---|
| `nav/` | `npcs_nav` | Navmesh building, tiles, path queries and avoidance. Plain data and math with no engine dependency, tested headless |
| `behavior/` | `npcs_behavior` | The `.behavior` and `.navtypes` formats, validation, the compiled tree, and the interpreter with its recorder. No engine dependency |
| `component/` | `npcs_component` | Components, systems, senses and the built-in tasks |
| `api/` | `npcs_api` | The contract of a plugin that moves NPCs by a body of its own, such as a vehicle |
| `editor/` | `npcs_editor` | The behavior editor, Navigation mode and gizmos |
| Root | `npcs_plugin` | Registrations only |

The plugin descriptor provides the class contract `pulsar.npcs.classes`. It requires `pulsar.blueprints.api` and `pulsar.physics.api`, and optionally uses `pulsar.character.classes`, `pulsar.animation.classes` and `pulsar.audio.classes`. The `npcs` words are added to `[kinds]` in `architecture/layers.toml`, so that the engine kernel stays free of them.

## Components

An NPC is assembled from components. `AiControllerComponent` runs a behavior on its object: it names the behavior, says whether it starts by itself and holds this NPC's own memory values. It acts as a single front for the agent, senses and noticeable components, so it appears as one card and one entry in the tree.

| Component | What it is | Main properties |
|---|---|---|
| `NavmeshComponent` | A box of the level that is walkable | Size, the bodies it is built for, detail and its file |
| `NavAreaComponent` | Blocks an area, or gives it a ground type | Shape and ground type. It follows its object, so a door or crate blocks as it moves |
| `NavLinkComponent` | A way across a gap: a jump, ladder or door | Two ends, one or both ways, cost, a montage to play and the seconds that crossing takes, and whether it is shut until a script opens it |
| `NavAgentComponent` | Moves an object to where it is sent: along the navmesh, or through the air or water | Body, movement (walking, flying or swimming), walking, running and swimming speed, and whether it avoids others |
| `AiControllerComponent` | Runs a behavior on its object | Behavior, automatic start and this NPC's memory values |
| `SensesComponent` | Sight, hearing and damage | Range, angle and time to forget |
| `NoticeableComponent` | Lets the object be seen and heard, and says whose side it is on | Team, and eye and body points. NPCs and players carry it |
| `PatrolRouteComponent` | An ordered list of points | Points with a wait at each, looping or back and forth |
| `ActivitySpotComponent` | A spot NPCs take and hold, such as a bench or a post | The *Use Spot* card takes one. It is freed when the card ends or is stopped, the behavior ends or the NPC is gone |
| `SpawnerComponent` | Keeps NPCs alive, copied from a sleeping template | How many, a delay or waves, and removal far from every player. It keeps its count in saved games, and only the authority spawns. A frame makes at most 8, so a larger wave takes a few frames |
| `AttitudesComponent` | How teams take each other: friendly, neutral or hostile | Added to a project setting of the same kind. Senses and hearing follow it, and scripts change it while the game runs |
| `SquadComponent` | NPCs that share memory | The values its members share. A value one has fills the same name in those without one. *Take Role* and *Take Target* claim what no other member holds. When a member is destroyed or leaves the squad, the others lose what only it knew, and its role and target are free |
| `ScheduleComponent` | What an NPC does at what hour, and where | It writes the hour's activity and place into memory |
| `DayClockComponent` | The time of day, for schedules | The hour, the day (the first is 0) and how many minutes of play a day takes. Kept in saved games, and the same on every server of a world |
| `SpotSearchComponent` | A search the author makes | Weighs distance, sight, height and friends. *Find Spot* walks to the best point, and the selected object's points and scores are drawn on the level |

A `NavAgentComponent` can also be used without any behavior, for a pet or for click-to-move. It drives a `CharacterComponent` by class name when the object has one, and otherwise moves the transform itself. **Create > NPC** places a character, an AI controller and the starter behavior, with no player input mapping.

Scripts can call Move To, Stop Moving, Get and Set Memory, Run Behavior, Make Noise and Report Damage, and they receive events when something is sensed or lost, when the NPC arrives and when it could not reach its goal.

## Behavior trees

A **behavior tree** describes what an NPC should do as a hierarchy of cards. The tree is read from top to bottom and left to right, and higher branches win over lower ones. The kinds of node are:

![The behavior tree editor showing a selector with Fight, Look into it, Patrol and Stroll branches](/docs/assets/npcs/07-behavior-editor.webp)

*The behavior tree editor. The memory the tree reads is listed on the left.*

| Node | What it does |
|---|---|
| **Selector** | Tries branches from the top and runs the first one that can run |
| **Sequence** | Runs steps in order and stops when one fails |
| **Together** | Runs branches at the same time, and ends when the first ends or when all do |
| **Pick One** | Chooses at random, with weights |
| **Best Score** | Runs the branch with the highest score, a memory value or a number read through a curve. Another takes over only when it is worth more by the card's margin |
| **Run Behavior** | Runs another `.behavior`, passing values into it |

Conditions, limits and "meanwhile" graphs are rows on a card and not nodes of their own. They have no order or children, and making them nodes would double the size of the tree. The rows are:

- **Runs only if** compares a memory value, or uses a condition graph.
- **When it changes** says what happens: nothing, stop this branch, take over from lower branches, or both of the last two.
- **Limits** include a cooldown, a time limit, repeat, invert and ignore failure.
- **Meanwhile** is a task graph run a few times a second while the branch runs.

The built-in tasks are Move To, Follow Route, Look At, Wait, Play Montage, Set Value, Clear Value and Send Event. *Use Spot* and *Find Spot* go to the spots described under "Components"; *Take Role* and *Take Target* are for squads.

### How a tree runs

A behavior compiles to flat arrays that every NPC running it shares, while each NPC holds only its memory and the path it is running. The tree is **event driven**: it runs only when a task ends, a watched value changes or a timer is due, so a guard walking a route costs nothing in the tree until then.

In each frame the order is: senses, then trees, then agents, then `pulsar.character.move`, then `pulsar.physics.step`, then scripts. A Blueprint task started by a tree starts in that frame's script phase, and its result reaches the tree in the next frame. A tree gets a fixed number of node steps per frame. A tree that loops without waiting stops at the limit and is reported by name in the Problems panel, instead of hanging the game. The recorder writes what changed and why (a value, sense or task result) into a fixed-size ring for each watched NPC, in memory only, and is off when nobody is watching.

The code is divided as follows. `npcs_behavior` holds the file (`document.rs`), the kinds of card (`kinds.rs`), the flattened tree (`tree.rs`) and the decisions (`runner.rs`), and none of it knows about the engine. `npcs_component` runs it (`controller.rs` and `tasks.rs`) and reads files on a worker thread (`behaviors.rs`), and the editor is in `editor/src/behavior/`. Only the authority (the server, or the single-player game) runs behaviors.

### Plan cards

A **Plan** card decides the order of its children itself. Each child is a task card (an *action*) with a cost and a list of effects, and its conditions are what the action needs. The card has **goals**: each has a priority, comparisons that say when it applies and comparisons it wants to hold. The planner searches forward for the cheapest order of actions whose effects bring about what the most important goal wants, and runs them one after another like a Sequence.

An effect sets, clears or fills one memory value, and says how sure it is. A **written** effect is written into memory when the task succeeds, either for good or only while the plan lasts. An **expected** effect has to come true within a time (0.5 s unless the card says otherwise), usually because a sense reports it. A **hoped** effect is what the action is for but may miss, such as an attack that does not kill; the last step is then run again for as long as its conditions hold. An action can get dearer with the distance to an object or position in memory (`cost + metres * per_metre`, rounded up).

The card plans again when what it reads changes and the rest of the plan no longer reaches the goal, when a more important goal becomes possible, or when a step fails, is refused or does not bring about what was expected. A failed action is planned without for 5 s. One NPC searches at most four times a second for a card; over that the card fails and rests for 5 s. With no goal that applies and is unmet, the card fails, so a Selector goes on to its next branch; with **Takes over** (the default) it takes over from that branch as soon as a goal can be planned. The plan is not saved: a loaded NPC plans again.

The limits are 16 goals, 32 actions, 64 different comparisons, 8 steps in a plan and 350 states in a search. Values are facts that hold or do not; the planner does no arithmetic on amounts. The search is in `behavior/src/plan.rs`, the compiled card in `behavior/src/tree/spec.rs` and the running of it in `behavior/src/runner/planning.rs`.

### Task Networks

A **Task Network** card also decides what to do in advance, but it follows ways that you wrote down instead of finding an order by itself. Use a Plan card when you know the goal and want the NPC to find the steps. Use a Task Network when you know how things are done and want the NPC to choose between those ways. This kind of planning is called a hierarchical task network.

| Card | What it is |
|---|---|
| **Task Network** | The card in the tree. Its children are Tasks, and planning starts with the first |
| **Task** | Something to get done. Its children are methods, tried from the top |
| **Method** | One way to do its Task. Its children are steps, in order, and its conditions say when the way fits |
| **Do** | A step that stands for another Task of the network |

The other steps of a method are ordinary task cards. The planner takes the first Task apart with the first method that fits. It does the same with every Task it meets, until only task cards are left. When a later step cannot be taken, it goes back and tries the next method. It then runs the steps one after another.

Conditions belong on methods and steps. Steps have effects, as the actions of a Plan card do, and one more kind that only a Task Network knows: **add** changes a whole number in memory by an amount. The planner can therefore reason about how many of something the NPC has.

A Task can have parameters, and each Do card fills them in. A Do card can also use a Task of another behavior (`file.behavior#id`). Such a Task reads and writes only its own parameters, because it cannot know the memory of the behavior that uses it.

The card plans again in these cases:

- A step fails, is refused or does not bring about what was expected.
- Something else changes memory so that the rest of the plan no longer works, or a condition of the running step stops being true.
- A method higher up becomes possible.

What the NPC changes by its own steps starts no search. As on a Plan card, a failed step is left out for 5 seconds, one NPC searches at most four times a second for a card, and **Takes over** (the default) takes over from lower branches as soon as there is a plan.

The steps take no repeat, invert or ignore failure, and *Run Behavior* cannot be a step. The Task Network, Task and Do cards take no limits and no "meanwhile" graph. The conditions inside the network leave **When it changes** at nothing, because the planner watches them itself.

The limits are 64 Tasks, 64 methods, 64 step cards, 64 comparisons, 8 counted values, 32 steps in a plan, Tasks 16 deep and 256 methods entered in one search. A Task counts once for each set of parameters it is used with. A network keeps the last 256 plans that it found.

The editor lists these cards under **Add node** and shows what each one can hold when you select it. A Task has a list of parameters. A Do card has **Stands for**, which offers the Tasks of this behavior and those of other behaviors, and then one row for each parameter of that Task. A step has a list of effects. The conditions, effects and settings of a card below a Task offer the parameters of that Task beside the memory of the NPC.

To see what a network would do without playing, select the Task Network card and set the values under **Try it**. The editor shows the steps of the plan. Under **Passed over** it lists each method that the planner tried first, with the reason it did not fit, such as "Attack, Shoot: needs armed is yes". While you watch an NPC, the Tasks and methods that led to its current step light up with it. Below the tree you see the steps of its plan, with the current one in brackets, and the same reasons. The assistant reads both with `npc_plan_try` and `npc_why`. A recording does not hold the reasons.

A crowd that has to plan at once does so over several frames, within the time for NPCs. `npcs_plugin`'s `tests/networks.rs` tells 2,000 guards of one intruder in the same frame, at 30 frames a second. On a Mac mini (M4) in a release build, the last guard has a plan after 0.2 s, and after 0.1 s with a tree of the same steps. A frame takes at most 0.2 ms more with the network, at the median of the first second. These numbers are for frames that keep the processor busy, as the rest of a game does. A processor that sleeps between frames wakes up slow: there the last guard needs 1.3 to 1.7 s, and 0.8 to 0.9 s with the tree.

The Problems panel lists these mistakes in a network, among others:

- **A Task that nothing uses.** Neither the network nor a Do card leads to it.
- **A Task that leads back to itself with nothing changed.** The planner never takes such a way, because it would not end.
- **A compared value that nothing changes.** A method that waits for such a value never fits, or always does. If the level or a script changes the value, turn on **Set from outside** on that memory value, which is `from_outside` in the file. A value that is filled by a sense or set on each NPC is not reported.

The example project `examples/locked_armoury` of the plugin shows all of these cards. A guard unlocks an armoury, fetches the weapon, fires until its magazines are empty, raises the alarm and takes cover.

The search is in `behavior/src/htn.rs`, the compiled card in `behavior/src/tree/network.rs` and the running of it in `behavior/src/runner/network.rs`.

### Trying, testing and examining a behavior

- **Cases.** A `.behavior` can hold memory values with the choice expected from them. The editor adds them from values set by hand, runs them on every change and lists failures with the problems. They run without a window (`npcs_behavior::cases`, and the `behavior_cases` example for CI).
- **Breakpoints.** A breakpoint on a card holds the watched NPC before the card starts and pauses play. *Step* starts it and holds before the next card, *Continue* goes on, and memory can be written while it is held. An NPC nobody watches for a minute lets go.
- **Recording.** *Record* hears every NPC of the open levels and running games that runs the behavior, 32 of each at most, so that one can be stepped through after Stop. It keeps at most 16 MiB in the editor's memory and writes nothing to disk.
- **Cost.** While an NPC is watched, the list ends with what the last second cost: that NPC, then each behavior's share of the time to decide and how long NPCs waited for their turn.

## Custom tasks and conditions

A custom task is part of the behavior and not a class. It is a Blueprint graph stored inside the `.behavior` file, listed under "Yours" in the node list, and any number of cards in that tree can use it.

A task graph has one fixed node, **Task Input**, which starts the graph. The task's **parameters** (name, type and default) are declared there, each as an output pin next to `NPC`, the object running the tree. Task Input has two execution outputs: *Start* and *Stopped Early*, which is used when another branch takes over so you can put things back. **Finish Task (succeeded)** ends the task; until then it counts as running, so waits and Montages work as they do in any graph.

On a card, every parameter is a field that holds either a fixed value or a memory value. A memory value is read when the task starts. The graph never names a memory value it was not given, which means it works on any card. **Condition graphs** work the same way, with **Condition Input** and **Result (yes or no)**, but they may not wait. Variables made inside a task graph are private to one run and fresh each time. Changing a parameter updates every card. Cards keep values by parameter id, and a value whose parameter is gone or has changed type is reported in Problems.

A task belongs to one behavior. To use it in another, copy it across, or put it in a small behavior and use Run Behavior, which shares it. A project-wide task library is not planned until copying proves to be a nuisance.

### Compiling task graphs

Each graph becomes one script module, named after the behavior's and task's ids. Task Input is turned into two event handlers and one variable for each parameter before the existing Blueprint compiler runs, so the compiler needs no change. The editor compiles through `pulsar.blueprints.api` (`BlueprintGraphs`, provided by the Blueprint editor) when it reads the file. Modules are built when the behavior is saved and during packaging. A game never compiles; it reads the modules that packaging wrote, and there is no store of compiled modules on disk in a project.

Two pieces are outside this plugin. `ScriptPhaseRegistration`, in `engine_backend::scene::game_hooks`, names no kind of object; a plugin uses it to ask the driver to run a module on an entity with JSON parameters, to stop it, and to be told how it ended. Its `look` function runs first and only reads the scene, so that the frame being drawn can read the scene at the same time. `ScriptRuntime::despawn` is linear in the number of running instances, so many short tasks across hundreds of NPCs may need an index there; this has not been checked. The `pulsar.blueprints.api` contract, from the Blueprint plugin, exposes its canvas profile (node appearance, catalogue and type rules) and its compiler in a crate that other plugins may depend on. This plugin puts them on a `GraphCanvas` of its own and adds Task Input and Finish Task. The Blueprint plugin is editor-only, so only this plugin's editor crate needs it, while a game carries the compiled modules. How a plugin descriptor can require a contract for the editor alone still needs to be checked.

A card, condition or side task can also name a graph of another behavior (`file.behavior#id`). It runs as that file has it, so a change reaches every behavior that uses it, and a running game reloads them.

## Senses

`SensesComponent` and `NoticeableComponent` (`component/src/senses.rs`) provide sight, hearing, reported damage and teams. A memory value can be **filled by a sense**, such as "nearest enemy it sees", "last sound it heard" or "last attacker". This replaces the Blueprint wiring between senses and memory that every NPC would otherwise repeat.

The `nearest` sense fills an object or position value with the nearest object that has a component of a given class, within a range (30 m by default), which the NPC can walk to on the navmesh (`component/src/senses/nearest.rs`). It keeps what it found until something else is clearly nearer, and looks twice a second. A plan uses it to know which weapon or bench it means.

![A patrolling guard in Play with its name, current task, sight cone and path drawn over the level](/docs/assets/npcs/06-debug-draw.webp)

*Debug drawing during Play: the guard is labelled with the task it is running, and its senses and path are drawn.*

Sight tests distance, angle and team first, and casts rays only for what is left, within a budget per frame, with the nearest and most recently seen targets first. Rays go through `physics_api::world` (`Physics::raycast`), which answers immediately from a snapshot.

## Navigation

A **navmesh** (navigation mesh) is a description of where characters can walk. It is built per tile from the colliders marked for navigation, on editor tasks, and moving something solid rebuilds only the tiles it touches. The builder is [`rerecast`](https://docs.rs/rerecast), a Rust port of Recast (licensed MIT or Apache-2.0), kept behind one module. Path queries are written in the plugin: A* over tile polygons with ground costs, followed by the shortest line through them. They are written here because they must work with streamed tiles, large coordinates and a frame budget, with long searches spread over several frames. A failed path is never silent: the agent goes to the nearest reachable point, or reports why it could not (the start or end is off the navmesh, the body is wrong, or the points are not connected), in the same words that the test path uses.

`npcs_nav` holds tiles, paths, crossings and the file format. `npcs_component` holds the three navigation components, `.navtypes`, `navigation::follow` (run each frame by a game and by the editor), the `NavmeshBuilder` and `save`. `npcs_editor` holds Navigation mode, its panel and the overlay. The test over real colliders is `plugins/installed/tests/projects/npcs.rs`.

Several choices differ from the original plan:

- A navmesh component names its own file. A sublevel therefore brings its tiles along, and two people editing two parts of a world do not write one file. The property is an asset path, which is how a packaged game gets the file.
- Areas are not built into tiles. They are cut into the built tiles, both in the editor and in a game, so there is one way of applying them and moving one never rebuilds. "Changes while playing" is therefore not a setting.
- Colliders are read by class name and property (`pulsar.physics.classes`), and the plugin links no physics crate. Only what stands still counts as ground: not triggers, and not what a dynamic or kinematic body or a character carries.
- The surface is drawn by a triangle layer next to Helio's editor line layers (`EditorLines::poll_triangles`), not by a render pass of its own.

### How tiles join

Tiles built separately must connect at their edges. In a test with 20 generated scenes (rolling ground, boxes, stairs and platforms above ground) and 720 tiles of 9.6 m, `rerecast` 1.0.0 joined 99.6% of the 67,122 seam cells that are walkable on both sides, and joined none where there is no ground. The rest are dead-end slivers against an obstacle, all but one of them a single cell (15 cm) deep. A tile costs 1 ms on average and 2 ms at worst in release on the author's machine, and `rerecast` pulls in no C++ (it is pure Rust, with seven direct and indirect runtime crates).

One trap matters if you work on the tile code: a polygon edge lying on a tile's border is not always a way into the next tile, because an obstacle's edge can lie exactly there. Join two tiles only where both have an edge, at heights within one step.

### Moving along a path

`NavAgentComponent` (`component/src/agent.rs`) plans a path, follows it and steers around other agents. It moves a `CharacterComponent` when its object has one. Move To, Follow and Stop are script methods, so a Blueprint can use an agent without a behavior. A card's pace and stopping distance apply to that trip only (`agent::Trip`), and the component's own settings are never written. An agent that is blocked gives up after 8 seconds, or after a minute when it is among others who are also on their way, so that a queue at a door does not close it. An agent that follows an object stops and fails with "what it follows is gone" as soon as that object no longer exists, whether it walks, flies or swims.

An agent reaches its speed, stops and turns at `acceleration` (20 m/s², or the character's own), and brakes in time for the end of its path. Whatever placed a `pulsar_scene_model::motion::Course` on the object (its animation does, for motion matching) is told the next four seconds of the path every frame, including corners and the end (`agent.rs`, `say_courses`). An agent gives up after 8 seconds of getting nowhere, and time spent among others on their way counts for less, so a queue may stand for a minute. In tests where crowds cross at a door and in a corridor, an acceleration of 10 m/s² made them take a tenth longer and come closer to each other (24 crossings each); at 20 m/s² they took 4 percent longer than with no limit.

## Walking into water

An NPC on foot finds one way over land and through water. It walks in until the water is as deep as its chest, swims across, and walks out where it can stand again. Nobody has to place links on the shore or change **Movement**. This works for whatever answers `pulsar_liquids`: the water plugin's lakes and oceans, simulated fluids, and seas around planets.

### The navmesh holds the water

Where water is too deep to stand in, the navmesh of a body that swims lies under the surface, as deep as the feet of a swimmer hang (`nav/src/water.rs`). That depth is 0.7 of the body's height (`FLOATS`), the same share at which a character's controller begins to swim. On a shore the bed reaches exactly that height, so walked and swum ground join without a gap, and paths, crowds, planets and streaming need no second system.

Swum polygons have a kind of ground of their own (`tile::SWUM`), whose cost is **Deep water** in the `.navtypes` file. The default is 3, so NPCs walk up to three times as far to stay dry. The following rules decide what is swum:

- A place under water with no air above it is closed, such as a flooded tunnel. A cave with air over the water is swum.
- Water with nothing solid under it is swum too, so an ocean needs no floor.
- A painted kind of ground does not dry the water. An area that blocks does close it.
- A quay higher than the body's step is not climbed. Put a Nav Link there.

Each body type says what it does **In deep water**: it *Swims* (the default), *Stays out*, or *Walks* along the bed as if there were no water. Give the body type of a vehicle *Stays out*, because a vehicle does not swim.

### Follow the water

A tile holds the water that it was built with, and its stamp includes that water, so a saved level loads as it is. The builder looks at still liquids five times a second (`component/src/waters.rs`). When the surface of a pool rises or sinks by about 0.1 m, or the pool moves, the tiles in it are built again. Where a liquid is simulated, the tiles around each NPC are looked at every 4 seconds, and are built again when the surface there has changed by about 0.25 m.

Between two builds a swimmer follows the real surface, up to 1 m from where the navmesh has it. Whoever has to go lower than the navmesh says stops at the bed, which it looks for in the ground and among the colliders below (`component/src/agent/bed.rs`). When the water runs out from under a swimmer, it sinks with the surface and goes on walking on the bed.

### Swim

`NavAgentComponent` swims at its **Swim Speed**, 1 m/s by default. A current carries a swimmer, which *Swim against a current* below describes. `Is Swimming` tells a script whether it swims, and the events `Started Swimming` and `Stopped Swimming` say when that changes, which is where a Blueprint changes the animation. An object with a `CharacterComponent` swims by itself, and the agent gives it the way and the speed.

*Find Spot*, *Wander*, hiding places, spot searches and spawners leave deep water out, unless the NPC is swimming already. An NPC therefore enters water only when it is on its way somewhere.

With 10,000 NPCs on their way, a frame takes 9.5 ms on land and 10.5 ms when all of them swim, in a release build on four cores (`npcs_plugin`'s `tests/wade.rs`, `ten_thousand_in_the_water`). The navmesh of 320 m by 320 m takes 1.1 s without water and 1.4 s with it.

### Limits

- Swimmers on a navmesh stay at the surface. An NPC that dives needs the **Movement** *Swimming*, which the next section describes.
- A character follows the current through physics, which does not hold it on its way. Its agent steers it back to the way.
- The cost of a way does not include the current, so an NPC may choose to swim up a fast river.
- An object that is not a character floats up to 0.1 m too high or too low, because that is how exact a navmesh is where it stood on land.

## Flying and swimming

An agent whose **Movement** is *Flying* or *Swimming* goes through **open space**: every place where its body touches nothing solid, and for a swimmer, every place where its whole body is under a liquid's surface. It needs no navmesh. A behaviour written for an NPC on foot runs unchanged on one that flies, because Move To, Follow and Patrol only say where to go.

### Describe open space

Open space is kept in tiles, like a navmesh (`nav/src/open/tile.rs`). A tile is divided into columns as wide as the radius of the body, and each column lists the heights between which the middle of the body can be. The lists come from the same colliders and columns of ground as a navmesh, widened by the size of the body. Columns side by side with the same heights are then merged into boxes, so open sky is a few very large boxes and only the space near walls has small ones. A tile takes about 2 ms to build and 9 to 44 KB of memory.

Nothing is saved. A game builds the tiles within 24 m of each agent and along the next 256 m of its way, nearest first, on threads that no frame waits for (`component/src/open/tiles.rs`). It lets go of a tile after nobody was near it for 10 seconds. A tile is built again when the ground or a collider in it changes. For swimmers it is also built again when a still pool changes, and every 4 seconds where a liquid is simulated.

A collider that appears or goes while a level is played is followed for open space, but not for the navmesh.

### Follow doors and lifts

Open space also follows a collider that a script moves, such as a door or a lift (`component/src/build/moving.rs`). The collider can be on an object without a body or on a *Kinematic* one. The builder looks five times a second at which objects moved, and builds the tiles around those colliders again. A closed door therefore blocks the way, and an open one frees it. An NPC that is already on its way round keeps that way when a door opens, because its way is still free.

A tile is a moment old when it is ready, so a moving collider also stands where it will be at the next look. That keeps an NPC out of the place that a door is about to take. If a collider still reaches an NPC, the NPC moves out of it at its own speed, or at 1 m/s if that is faster.

A collider on an NPC, or on an object under one, is not part of open space. NPCs keep clear of each other through avoidance instead.

### Find a way

`OpenSpace::flight` (`nav/src/open/search.rs`) searches from box to box with A* and then pulls the way tight, so that it touches only the corners that it goes round. When the goal lies in a closed space, a short search outwards from the goal finds that out before the long search starts. The agent then goes to the nearest place that it can reach and fails with a reason, as on foot. On a planet the same search works on the maps of the ball, and ways are arcs round it.

The following times are from `cargo bench -p npcs_nav --bench open`, on one core, for ways of 200 to 400 m. In woods, a low way takes 0.7 ms at the median and 1.5 ms at the 95th percentile, and is 2.3% longer than a straight line. In a town, a low way takes 0.4 ms at the median and 0.9 ms at the 95th percentile. A way high above either takes 0.01 to 0.09 ms.

### Move through it

Agents that fly or swim are moved together after those that walk (`component/src/agent/afloat.rs`).

- **Avoidance** (`nav/src/open/flock.rs`) is reciprocal velocity avoidance in three dimensions. Each agent looks at its twelve nearest neighbours up to two seconds ahead, and at less time where it is crowded. It also reads how far it is from solid things in six directions, so that it does not give way into a wall. Agents that walk and players near it count too, but they do not give way to it.
- **Turning.** The object faces along its way, and its nose goes up and down with it by at most **Leans** degrees.
- **Liquids.** Where a simulated surface sinks below the top of a swimmer, the swimmer goes down with it.
- **Currents.** The next section describes how a swimmer moves in a liquid that flows.
- **Checks.** An agent looks at its way again only when a tile that the way goes through has changed.

In a release build on four cores at 2.1 GHz, 1,000 agents that fly between and over 400 blocks take 3.0 ms a frame at the median and 4.4 ms at the 95th percentile (`npcs_plugin`'s `tests/fly.rs`, `a_thousand`). Each of them is sent to a new place as soon as it arrives.

### Swim against a current

A liquid tells how it flows at each point (`pulsar_liquids::Wet::flow`), and that current carries whoever swims in it. A simulated fluid flows, and the water plugin's lakes and oceans report no flow. The swimmer turns part of its speed against the current to stay on its way (`nav/src/current.rs`). It is therefore faster down a river than up it, and a swimmer that has arrived holds its place.

A current that is faster than the swimmer takes it along. After about 10 seconds without progress its trip fails with the reason "the current is too strong". The same rules hold for an NPC on foot that swims at the surface, unless it has a `CharacterComponent`.

### Limits

- An object with a `CharacterComponent` cannot fly or swim, because a character walks by itself. Its trip fails and says so.
- An agent does not change its **Movement** by itself. A script can set it at any time. An NPC on foot swims at the surface without that (see *Walking into water*).
- *Find Spot*, hiding places and the `nearest` sense look for places on a navmesh, so they do not find any in the air.
- The cost of a way does not include the current.
- Open space leaves out a body that physics moves, such as a crate that falls or a door that swings on a joint. It also does not notice when a script changes the **Body Type** of a body that is already in the level.
- The ground is read once for each column, so a sharp edge of the ground can be off by half a column, about 20 cm for a person.

## Driving a vehicle

An NPC whose object is a vehicle drives it instead of walking. Its behavior stays the same, because Move To, Follow Route and the other tasks only say where to go. The agent reports the same states and events as on foot.

The two plugins meet in the contract `pulsar.npcs.movement` (the crate `npcs_api`). The owner of the body, here `pulsar.vehicles`, puts a `Mover` in the world. The `Mover` says which objects it moves, steers each one that is on its way once a frame, and reports whether it is there, moving or stuck. The vehicle is steered through the same throttle, brake and steering that a player or a script uses. Another plugin can move its own kind of body in the same way.

The NPC plugin still finds the way. **Mover Path** on the Nav Agent says how.

| Value | The way |
|---|---|
| **Navmesh** (the default) | Along the navmesh of the agent's body type, round what is in the way. Give a vehicle a body type that is wide enough for it and that stays out of deep water |
| **Straight** | A straight line to the goal, which needs no navmesh |
| **Open** | Through open space, for a body that flies. It needs no navmesh |

The walking and running speeds of the agent are the speeds that the vehicle is asked for.

There are limits. A way over a nav link is not driven, and the agent says that it cannot get there. NPCs that drive and NPCs that walk do not keep clear of each other. Roads are not known to the search, so lay a patrol route along a road that a driver should follow.

## Living ground

Ground that can be dug or built on is walked on as it is right now, both in the editor and while playing. The contract crate `pulsar_solids` has one extra question for this, `SolidSource::footing`: where something could stand, including trees and rocks. The answer is columns (`Footing::Known`), not known yet (`Loading`), or "read it through its components" (`Components`, the default; physics colliders are read that way, so they are not counted twice). `component/src/ground.rs` asks the question, and `npcs_nav::Columns` fills the heightfield before the triangles of the colliders do, so ground, floors and props meet in one tile. Slope is taken from neighboring columns, and a tile's stamp mixes in its columns only where there is such ground, so older `.navmesh` files stay valid.

In a game, a saved tile that is not loaded is not built from the colliders. It is checked when it loads. Only a tile whose ground changed is built while its saved tile is out, and it then stays in memory.

One `NavmeshBuilder` does the building: a scene subsystem running on editor tasks in the editor, and the plugin's tick in a game (`build::play`), because a server has no scene renderer to install subsystems into. A game builds on threads that no frame waits for (`editor_task_queue::pools::spawn_background`), since building on the tick threads made each tick wait for the tiles before it. A game reads colliders once and then follows only the ground, except in a level that streams (below). A packaged level without such ground builds nothing either, unless one of its navmeshes has no saved tiles (a level made by a tool and never saved in the editor), in which case the game builds them as it starts.

In a level that streams, a game also follows the colliders that come in, a few in each tick. Tiles that the game built itself are built again with them. Saved tiles have them already, so they stay as they are, also while the meshes of a collider are still loading. A collider that is made of what its object shows is taken once all of that is loaded (`engine_backend::scene::content`), so nobody walks through half a house. When a collider leaves the world, no tile changes, and a tile that is built while a collider is streamed out lacks it until it returns. A collider that leaves with a [rigid frame](/docs/engine-dev/scene-data/level-streaming#cells-that-move) that has moved on is taken out of its tiles, because it will come back elsewhere.

The world may have only part of the level: the editor leaves closed regions in their files, and a level that streams has what is near. `pulsar_solids::absent` says where that is. The builder leaves a saved tile there as it is, since building it from the colliders that happen to be in the world would lose the others. A game still builds a tile that nobody saved, and one whose ground play changed, from what is there.

Tiles that have been dug are their own job, done before the rest, and the old tile stays until the new one is ready. Agents look again when their way changes, and those that lost their way look first. In the editor, Test Path and the other tools point at the navmesh as well as at colliders (`Navmesh::hit`), so they work on terrain.

In a release build on four cores (`npcs_voxel.rs`), an NPC has another way 84 ms after its way is dug away, the longest frame of navigation and movement is 0.6 to 1.8 ms while digging goes on (0.4 ms otherwise), and 36 tiles of woodland are built in 4.6 s off the frame. Worlds larger than their navmesh box are not supported, although planets can be walked all the way round, as described next.

## Saved tiles come and go by distance

A large level has more navmesh than a game needs at one time. A game that plays a level therefore loads the saved tiles that are near somebody, and drops them when nobody is near any more. This happens in every level with a large navmesh, whether or not it uses [level streaming](/docs/engine-dev/scene-data/level-streaming). The editor keeps every tile, because it writes them back. The code is `component/src/saved.rs`.

At the start, the game reads only the header and the tile table of each `.navmesh` file, and it keeps the table. It then reads tiles one by one on a background thread, the nearest first. A source of the file layer that cannot read parts of a file keeps the packed bytes of the whole file in memory instead. SceneDB's `StreamGrid` decides which tiles are in memory. A tile is wanted:

- within the range of a [streaming source](/docs/engine-dev/scene-data/level-streaming#asking-for-a-place), such as the camera or a player. The range is the setting `project.npcs.navmesh_range` (**Navmesh range** in Project Settings > Plugins > NPCs, 256 m by default);
- within 96 m of every NPC, because an NPC stays in the world when the viewer leaves;
- around every spawner, as far as its radius and 96 m more;
- within 32 m of the straight way of each NPC that is going somewhere.

A tile is dropped once it is 1.15 times its range away. Distances ignore height, so a source high in the air keeps the ground under it. A tile that the game built again, for example over a hole, stays in memory and the file never replaces it. A damaged tile is left out with an error in the log, and the other tiles work.

The straight way of an NPC can end at a wall whose door is far to one side. When a way ends short and tiles are still out, the NPC walks as far as it can while more are loaded: first 128 m beside its way, then 512 m, then every tile of the level. It stays `Moving` meanwhile, so a behaviour does not take the short way for no way. It fails only when nothing more can be loaded. The table does not say which tiles connect, so an NPC can walk into a dead end before it finds the door.

The tiles take at most 256 MiB, a limit fixed in the code. When it is reached, the furthest tiles are left out, and the log says so. A way that needs them then fails. The last step above also needs the whole file to fit: it is skipped when eight times the packed size of the file is over the limit. A teleport can wait for the tiles where it goes, because the plugin registers an `AreaReadyRegistration`.

A level whose navmesh is small has all of it in memory, wherever its viewers are: that is when eight times the packed size of its files is at most 32 MiB. In a larger level, only walking NPCs make tiles stay along a way. A script or a spot search that asks there for a path to a place far from every source and NPC finds no tiles.

## Planets

Whatever pulls toward its middle (`pulsar_gravity::Well`) can be walked on all the way round by the navmeshes that fit their level. Nobody has to set anything.

A ball is divided into six flat maps, the faces of a cube, which are cut into tiles like a level (`npcs_nav::ball`). A tile is built, stored and searched as in a level, and where a map ends, tiles join those of the next one. There are two kinds of points: a point on a **map** (`Place::point`) and a point in **space** (ends and corners of paths, relative to the planet's middle). Paths are measured in space. On a flat grid the two are the same and nothing is computed.

Navmeshes, agents and crowds of a planet are kept in its frame of reference (`component/src/planets.rs`). When the planet moves or turns, nothing is rebuilt and whoever stands on it moves with it. `Ground` converts between the frames, for the level too.

Tiles are built as needed (`component/src/build.rs`, `Cover`): ground within 64 m of an agent and 32 m of its path, up to 1024 m ahead, nearest first, and released 64 m farther away. An agent whose path ends where ground is still to come waits there. These tiles are not saved in the `.navmesh`. A goal that is farther, or whose ground is not yet built, is reached in stages of up to 512 m along the straight way, each to the farthest place with ground to go on (`component/src/agent/search.rs`, `stage`).

Senses, hiding places, groups, the Look At task and what the editor draws all ask which way is up. Characters are steered in the frame in which they stand. One crowd may be partly in the level and partly on planets, and people avoid each other across the edge of a map. The tests are `nav/tests/ball.rs` (whole small planets) and `plugins/installed/tests/integration/npcs_planets.rs` (a voxel planet in a level).

There are limits. A goal is a point in the world when it is given and is converted to the planet's frame on the agent's next turn. An NPC that is not sent anywhere should be a child of a planet that moves. Sight on a planet asks physics only, so hills that are not colliders hide nobody. A stage does not see what is beyond it, so an obstacle wider than the ground built along the way (about 60 m to each side) ends the way.

## Long routes and many agents

### Finding long paths

An NPC can be sent across a whole level, and thousands can be sent to one place.

- **Search** (`nav/src/path.rs`): A* over polygons that leans toward the goal by up to 10% when the way is long (from 50 to 200 m). It continues while the ground changes and fails only when its own way did.
- **Islands** (`nav/src/islands.rs`): each tile keeps its parts and which parts of other tiles they lead to, and `Navmesh::settle` joins them after a change. A goal on another island is replaced by the closest point on the walker's own island before the search starts. Crossings count in both directions here, so behind a one-way crossing the search itself finds out.
- **Shared ways** (`nav/src/ways.rs`): of the agents heading to the same polygon, the first looks for a path, and the others join it where they meet it and add their own. Shared ways are kept for 3 seconds.
- **Per frame** (`component/src/agent.rs`, `search`): on all cores, 1 ms to begin searches and 1 ms to continue them, with agents that lost their way first. An agent looks again when its own way was built over (`Route::is_stale`) or its goal moved, and 3 seconds after a change elsewhere in case that made a shorter way.

A coarse graph of the gates between tiles was tried and dropped, because it took 9 ms where searching the polygons took 4 ms.

Measured with `cargo bench -p npcs_nav --bench routes` (1 km² of hills, woods and houses, 134,113 polygons, four cores): a 0.7 km path takes 0.34 ms at the median, 1 km takes 0.58 ms (1.84 ms at the 95th percentile), and a goal out of reach takes 0.9 to 1.8 ms. A path is 0.7% longer than the shortest on average and at most 2.5%. Sharing adds 0.2% for a crowd that sets off together and 1% for agents from all over the level (at most 9%). Planning for 1,000 agents from one crowd over 1 km takes 42 ms in all (1.6 s for each alone), and updating islands after one tile changes takes 0.56 ms.

### Crowds

Ten thousand agents move in one frame, and a corridor or door full of them clears.

- **Neighbors** (`nav/src/crowd.rs`): a hashed grid of 2 m squares, with a row's squares side by side, and each agent looks at its eight nearest on its floor.
- **Steering**: agents steer around each other by reciprocal velocity avoidance. In the open this is the formula in `nav/src/avoid.rs`. Where three others are within 1.3 m, or someone among others gets nowhere for half a second, a small neural network of 2,626 numbers takes over (`nav/src/steer.rs`, `nav/steer.net`), processing eight agents at a time. It is not used beside whoever does not give way, such as a player. Other sizes and speeds are scaled to the body the network learned with. Its answer is limited to 8 m/s², and the navmesh still keeps everyone on the ground.
- **Touching**: agents that touch are pushed apart, and that push moves them without becoming speed of their own (`Steered::shove`). When it did become speed, everyone in a doorway bounced off everyone else, and a door took half as long again to clear.
- **Bodies**: an agent with a `CharacterComponent` has a capsule in physics, and capsules that stop each other hold two groups in a doorway for good. An agent that avoids others therefore sets `in_crowd` on its `CharacterControllerComponent`, and controllers that both have it set do not stop each other: the steering alone keeps them apart. Players, walls, doors and moving bodies still stop them, and they still stop players.
- **Training** (`nav/training/steer.py`, a quarter of an hour on four cores): the trainer walks made-up crowds and traces back through time what went wrong. There are no recordings of real people. A test holds the Rust side to the answers of the Python one.
- **Per frame** (`component/src/agent.rs`): an agent decides 20 times a second, not all in the same frame, and moves every frame, or less often where that cannot be seen (see "Many NPCs on a server"). A frame reads the world, steps the agents in groups of 256 on every core, and writes their transforms in batches. An agent's state is borrowed where it lies (`OnItsWay`) rather than moved out and back.

Using the network everywhere was tried and dropped (no better in the open, and three times the cost of the formula), as was sorting the agents by place each frame (it cost more than the memory it saved).

In a release build on four cores at 2.1 GHz (`npcs_plugin`'s `tests/crowd.rs`, `ten_thousand`), 10,000 agents over 300 × 300 m, all on their way, take 3.2 to 3.9 ms a frame at the median and up to 6 ms (compared with 168 ms before). This is for plain objects. A `CharacterComponent` walks by itself in physics, which is not included in this number and has not been measured with thousands.

The following results are from `cargo bench -p npcs_nav --bench crowds`. "Time" is relative to walking alone, and "Overlap" is in seconds for each agent.

| Scene | Time with network | Overlap with network | Time, formula alone | Overlap, formula alone |
|---|---|---|---|---|
| 160 going both ways in a 5 m corridor | 1.18x | 2.6 | 1.74x | 19 |
| 50 going both ways through a 2.4 m door | 1.6x | 3.7 | 3.3x | 14 |
| 200 out of one 2.4 m door | 1.5x | 9.7 | 1.7x | 12 |
| 80 in a circle swapping sides | 1.18x | 0.1 | 1.5x | 4.4 |
| 400 going every way in the open | 1.11x | 0.9 | 1.1x | 0.0 |

Before the push stopped becoming speed, the door took 2.2x with 1.5 seconds of overlap. Overlap is the price of the faster door: in a doorway, someone is about 5 cm inside the space of those around them at any time, out of a body 90 cm across.

## Senses at scale

Everyone with senses looks and listens on all cores (`component/src/senses/look.rs`). Looking only reads the scene, so a frame that is being drawn does not wait for it. What an NPC found is written afterwards, in a short stretch of its own (`senses::notice`).

- **Turns.** An NPC looks and listens every 0.15 s, not all in the same frame. A frame spends 1.5 ms on this, and when that is not enough for everyone, those who waited longest go first, so a battle of thousands makes NPCs slower to notice instead of making the frame longer.
- **Who.** A hashed grid of 8 m squares (`nav/src/squares.rs`, the one crowds use too) gives who is within sight, and side, distance and angle are checked before any ray is cast. An NPC minds the 24 nearest enemies in front of it: the four nearest at every look, and four of the others in turns. With more than 24 in front, those farther off go unnoticed.
- **Through what.** Two things are asked: the ground (`nav/src/sight.rs`) and the colliders (`Physics::raycast`). Physics keeps terrain only around bodies, so the ground answers from a small record of its own for each navmesh tile, read from the columns the tile is built from. Where someone digs, a view opens just as a path does. This record exists where there is a navmesh; elsewhere only colliders hide anything. Cells are 30 cm wide, and whatever is in the same cell as an eye does not hide.
- **Hearing.** A noise is kept for a second, until everyone has had a turn, and an NPC reports the loudest since it last listened, one per turn. The audio plugin says how it spreads (`audio_api`): when the first NPC close enough to hear a noise asks, one search off the frame serves all of them, and they hear it on their next turn, 0.1 to 0.3 s after it was made. The sound goes around corners, through open doors and through walls according to what they are made of, and one that comes out of a portal is looked for at the portal. Where nothing answers (no audio plugin, more than 64 noises asked about at once, or half a second gone by), the noise goes straight, and half as far through something solid. The audio plugin also reports which noises the level itself makes (`Noises::take_made`): steps, hits and Audio Sources that carry. Steps and hits count as those of the character they belong to, and a character on no team makes none that are minded, so passers-by do not go and look for each other.

Asking the voxel world for each ray was tried and dropped (15 to 23 microseconds where bricks are loaded, and it loads those that are not), as was a physics question that ends at any hit (a tenth faster than `raycast` on four cores).

In a release build on four cores at 2.1 GHz, 10,000 checks through ground take 3.5 to 7.8 ms on one core for looks of up to 10 to 200 m over 1 km² of hills, woods and houses (`cargo bench -p npcs_nav --bench sight`). That ground data is 34 MB and is read at 43 microseconds per tile. 10,000 rays among 5,000 colliders take 8.1 ms on one core and 2.0 ms on four. Both together take about 3.3 ms on four cores. 10,000 NPCs of two teams mixed over 300 × 300 m, all with enemies in sight, take 2.6 to 2.9 ms a frame at the median and up to 4.5 ms, with each looking three to four times a second (`npcs_plugin`'s `tests/senses.rs`, `ten_thousand`). A view through a ridge opens 135 ms after it is dug away.

## Multiplayer and scale

Trees, senses and paths run only where `NetRole::has_authority()` is true; clients see replicated movement. The targets, which have not been measured, are 200 active NPCs within 1 ms of game thread time per frame, no measurable time for an idle tree and tile updates within half a second of editing one object. Much larger numbers have since been measured, as described below.

### NPCs in a multiplayer game

Every NPC that has a controller, or that was sent somewhere, is automatically replicated to nearby players (`pulsar_class::replication::Replicated`, which the plugin puts on it; a Replication component on the object can say otherwise). Players' machines do no AI work. The copies that a group makes are not in the level file, so each one says which object it copies (`CopyOf`), and a player's machine makes it from its own level file together with everything on it and in it (see [the multiplayer page](/docs/engine-dev/multiplayer/multiplayer-game), "Kinds that replicate by themselves, and copies"). Players on other machines are noticed like the local one, and NPCs near any of them move most often.

The test `plugins/installed/tests/integration/npcs_multiplayer.rs` runs a server and two players with 50 ms delay each way and one datagram in twenty lost. A patrolling guard and a group of six stay within 0.27 m of where the server has them, and a player who joins after the group's first member is gone still receives the other five whole. The test `plugins/installed/tests/integration/npcs_zones.rs` covers a level shared by two servers: a guard whose round crosses the edge goes back and forth between them, is never on both, keeps its round and what it was told, and a group is made only once.

### Many NPCs on a server

A server has every NPC in the level and no screen. With 250 players and 10,000 NPCs that patrol, wander and chase, it keeps 30 ticks a second on four cores that the players' side of the test also uses: a tick takes 23 ms at the median and at most 32.5 ms in 99 of 100, out of 33.3 ms (see [MULTIPLAYER_LOAD_TEST](/docs/engine-dev/multiplayer/load-testing), `just net-bots --npcs`). Before the following four measures, it took 54 and 72 ms.

- **An NPC decides when something has happened to it** (`component/src/controller.rs`). `Brain::is_due` asks, on every core and without changing anything, whether a task ended, a time has come, what the NPC senses changed or a script wants something. Only those NPCs are run, for at most 1.5 ms a frame, longest waiting first. With more than 1,000 NPCs, each is checked every third frame. A tree is told how long it has been since it last ran, so its timing stays right.
- **An agent moves when it can be seen to** (`component/src/agent/turns.rs`). With more than 500 agents, one waits until its step would be visible from the nearest player: 2 mm for each meter between them (4 mm on a server), and at most a quarter of a second. It takes the same path at the same speed in longer steps. Between turns it is a small slot in one array, moved along its velocity so that others keep clear of it, and nothing else about it is read. Characters move every frame, and so does everyone when nobody is known to be looking, which is the case on a server without `SensesComponent`s.
- **Who counts as a player**: whoever has a `PlayerInputComponent` or belongs to the team "Player", together with the camera of the local screen. The server's network session knows better where each player looks from and does not tell the world yet.
- **Nobody looks through their own team** (`component/src/senses/look.rs`): each team has its own grid, for up to 16 teams.

### The frame budget

The setting `project.npcs.frame_ms` (Project Settings > NPCs; 8 ms by default, shipped with the game) is the most time per frame that NPCs may use. `npcs_component::budget` divides it: walking gets half, finding paths a quarter, looking and deciding three sixteenths each, and cutting the navmesh an eighth. Looking, deciding, path finding and cutting stop when their time is up and continue next frame with whoever waited longest. Walking cannot stop, so when a frame of walking takes longer than its half, NPCs more than 15 m from every player look around less often (`agent/turns.rs`), at most a quarter of a second apart, until it fits, and more often again when a quarter of the time is left. Between those turns they keep moving along the navmesh in steps as small as before, so nobody is seen to jump. Up to 500 walkers all move every frame. Measured on four cores with 10,000 on their way and a player among them, the cost was 1.8 ms with a budget of 4 ms or 16 ms, and 1.3 ms with 1 ms, which is the least it can take.

## Files

| File | Contents | Format |
|---|---|---|
| `.behavior` | A tree and its memory | JSON, authored |
| `.navtypes` | The project's bodies, ground types and teams | JSON, authored, one per project |
| `navmeshes/<id>.navmesh` | The built tiles of one `NavmeshComponent`, which names the file | Binary, derived, hidden in the file drawer |

Custom tasks are graphs inside the `.behavior`, not separate files. There is no NPC file, because a Blueprint class with these components already is one.

### `.behavior`

```json
{
  "version": 1,
  "id": "7c1e…",
  "memory": [
    { "id": "m1", "name": "Target", "type": "object", "filled_by": { "sense": "nearest_enemy_seen" } },
    { "id": "m2", "name": "Route", "type": "object", "class": "PatrolRouteComponent", "per_npc": true }
  ],
  "tasks": [
    {
      "id": "t1", "name": "Swing Baton", "kind": "task",
      "params": [
        { "id": "p1", "name": "Target", "type": "object" },
        { "id": "p2", "name": "Damage", "type": "number", "default": 10 }
      ],
      "graph": { "nodes": {}, "connections": [] }
    }
  ],
  "root": "n1",
  "nodes": {
    "n1": { "kind": "selector", "name": "Guard", "children": ["n2", "n5"] },
    "n2": {
      "kind": "sequence", "name": "Fight", "children": ["n3", "n4"],
      "conditions": [{ "value": "m1", "is": "set", "on_change": "take_over" }]
    },
    "n3": { "kind": "move_to", "settings": { "to": { "memory": "m1" }, "within": 1.8, "speed": "run" } },
    "n4": { "kind": "graph", "task": "t1", "params": { "p1": { "memory": "m1" }, "p2": 15 }, "limits": { "cooldown": 1.5 } },
    "n5": { "kind": "follow_route", "settings": { "route": { "memory": "m2" } } }
  }
}
```

The tree stores no positions; its layout is computed from its structure, so a file changes only when behavior does. Task graphs are ordinary Blueprint graphs and keep their positions in the format Blueprints already use. Memory, tasks and parameters are referenced by id, so renaming breaks nothing. Unknown node kinds and fields are kept and saved back (from a disabled plugin or a newer version), as with animation files. Keys are written sorted, and a file with a newer version than the build knows is refused and never overwritten. References feed `asset_deps`, so "Used By" and packaging find them.

### `.navmesh`

The file has a header (`PNAV`, version and body ids), a tile directory and independently compressed tiles, in tile-local 32-bit coordinates with a 64-bit origin. Each tile stores a hash of its input, so opening a level rebuilds only stale tiles, and tiles belong to their sublevel. A game loads them [by distance](#saved-tiles-come-and-go-by-distance). The file is written by the editor and by packaging, and what a game builds again is not saved. It has not yet been checked whether asset preparers are asked about what a level's components need, as opposed to individual assets (see [asset preparation](/docs/engine-dev/rendering/asset-preparation), "Open").

### Packaging

The packager follows a property only if its name ends in `_asset` (or its type is one the kernel knows), so the properties are named `behavior_asset` and `tiles_asset`. A `.behavior` file ships with the files that its cards name rewritten to where the package puts them, and its graphs beside it in `<file>.graphs/<task id>.pvm`. A `.navmesh` brings `Navigation.navtypes` with it. This is held by `plugins/installed/tests/integration/npcs_package.rs`.

## The editors

The editors follow house rules: only the theme's tokens, three columns, one selection shared by every panel, plain words, and no panel that repeats another.

### The behavior editor

The behavior editor opens `.behavior` files. Its layout looks like this.

```mermaid
flowchart TB
  subgraph window["Behavior editor"]
    direction TB
    bar["Save · Undo · Redo | Add node · Find | Watching: Guard 2 | [Edit | Watch a run]"]
    subgraph body[" "]
      direction LR
      left["<b>Memory</b><br/>Target: seen<br/>Route: per NPC<br/><br/><b>Nodes</b><br/>search, yours"]
      subgraph center[" "]
        direction TB
        tree["<b>Outline</b><br/>Guard<br/>Fight (if Target set):<br/>Move To, Swing Baton<br/>Investigate: ...<br/>Patrol: ..."]
        log["Decisions: a timeline,<br/>and the reason in a sentence"]
        tree ~~~ log
      end
      props["<b>Properties of the selection</b><br/>Runs only if<br/>Settings / Limits<br/>Meanwhile / Order"]
      left ~~~ center ~~~ props
    end
    bar ~~~ body
  end
```

The tree arranges itself. Because order is behavior, a card's place always equals its order: dragging a card past its neighbor reorders them, and dragging it onto another card moves it there. Nothing can be laid out in a misleading way. The tree reads left to right: cards are wide and short, so a column of siblings reads as a priority list from the top, and it matches the direction of every other graph in the engine. Every card says what it does in one line with its real values, so reading the tree takes no clicking. Pressing `Tab`, or dragging from a card, opens the shared node picker, filtered to what fits. **New task** adds a graph to the behavior with Task Input and Finish Task already placed, opens it and puts its card in the tree. Double-clicking a task card opens its graph in the same tab, and the path `Guard > Swing Baton` above the canvas leads back; there is no second file and no second save.

A task's graph uses the Blueprint canvas inside the behavior's tab, with the same nodes, breakpoints and stepping. The left panel shows the task's parameters and private variables, and selecting Task Input edits the parameters in Properties. Problems such as a missing value, a branch that can never run or a parameter that is gone appear in the shared Problems panel.

On `GraphCanvas`, the wires are derived from the structure, and the profile turns node moves into reorder edits. This works without changes to Graphy (the node graph library), since a drag reaches the host as an edit of `MoveNode` commands that it can answer with a new order and positions. This was concluded by reading the code and had not been run at the time of that assessment.

#### Watching a run

While the game is playing, *Watch* lists the NPCs in the open levels, and in the games started by Build & Run, that run the file. You can choose one in the list or by selecting it in the viewport. The chosen NPC is examined ten times a second while the level is played: its cards light up, its memory shows its current values, and under the tree you see what it is doing, why it is not doing something that comes first (such as "Fight needs Target is set") and its latest decisions. A Plan card that runs is shown as its goal and steps, with the current step in brackets. The timeline can be scrubbed back. The tree stays editable, and saving restarts it on running NPCs. An NPC is identified by its id, so it is watched again after Stop and Play.

A brain keeps at most 512 decisions, for a minute of game time after it was last looked at. A look only sets a flag, because the game that Play runs is another library in the same world. Watching waits for no lock, so if the game is in the middle of a step, the next one sees it. A game running in its own process is asked over its connection (`engine_backend::services::game_line`, `watch::Question`): who runs the file (once a second), and what the chosen NPC thinks. It answers between two ticks, paused or not. The code is in `component/src/watch.rs`, `behavior/src/why.rs` and `editor/src/behavior/watch.rs`.

A selected Plan card lists its goals, and a selected action has its cost and effects. Under a Plan card, **Try it** takes values set by hand and shows for each goal the plan and its cost, or why there is none. It runs the same search the game does, but takes condition graphs to allow their actions, since only a game can ask them.

### Navigation mode in the level editor

Navigation mode is a tool mode next to Level Edit, with five tools: **Test path**, **Block area**, **Paint ground**, **Add link** and **Adjust** (drag a route point or the edge of the selected NPC's sight or hearing range, as one undoable edit). The tools are chosen in the mode's panel rather than in the toolbar, because the level editor does not route a mode's toolbar widgets back to it. The navmesh is drawn on the level for one body at a time. Test path is the default: you drag points A and B and it shows the route and its length, or the reason there is no route and how long walking and running it takes. The left panel lists what the level has, and properties are edited in the ordinary way. The outline and path use `EditorLinesRegistration`, and the filled surface uses a triangle layer. The mode and its overlay have not been looked at in the running editor, although the behavior editor has been, in its standalone example.

### A selected NPC

The normal Properties panel shows the AI Controller card: the behavior (with Open), team, the memory values that the behavior marks "per NPC", senses and movement. The viewport draws the sight cone cut by walls, the hearing range and the route. While playing, the current task is written above the NPC. To change them on the level, choose **Adjust** in Navigation mode and drag a point of the route, or the edge of how far the NPC sees or hears. The panel of that mode also lists the memory values that the behavior sets on each NPC, with the values of the selected one, and you can edit them there.

### Navigation types

The `.navtypes` editor (`editor/src/types.rs`, opened from the Navigation panel) shows bodies drawn to one scale between the steepest slope and the highest step they take, and ground types with their color and what a meter costs. Each body says what it does in deep water, and *Deep water* comes last in the list of grounds with its cost. Open levels follow the saved file (`navigation::file_changed`): costs change at once, and a body that changed has its tiles rebuilt.

### Assistant tools

The chat panel and MCP (the protocol for AI assistant tools) offer (`editor/src/ai_tools.rs`): `behavior_format` (cards, settings and the file layout), `behavior_read`, `behavior_write` (refused with reasons if the behavior could not run, and one undo step if the file is open), `npc_list`, `npc_why` (the recorder's sentences and the running plans), `npc_plan_try` (what each goal comes to from values you give) and `nav_test_path`.

## Ready to use

A newcomer can get an NPC that does something without learning the plugin first.

- **Create menu** (`component/src/presets.rs`, `editor/src/create.rs`). *NPC* strolls about, and *NPC guard* walks a square of 4 m and chases the player. Each has senses, a team ("NPCs"), the animation plugin's example person as a body and, when the level has none, a navmesh object beside it. Creating it is one undo step. The person's animation graph fills its `Speed` from how the NPC moves (see [animation](/docs/engine-dev/gameplay/animation), "Parameters that follow the character"), so nothing connects the two. Without the animation plugin, the body is two of the engine's own meshes.
- **A navmesh that fits** (`NavmeshComponent::fits_level`, `component/src/build.rs`). Its box follows the level's colliders and, over ground that is not colliders, extends 96 m around its NPCs, up to 1,024 m from the object in each direction. It grows in steps of 32 m on the tiles' own grid, so existing tiles are kept. The editor writes the box into the component, and a game reads it.
- **Behaviors** (`assets/behaviors/`, served read-only as `plugins/NPCs/behaviors/`): `Wander`, `Patrol`, `Guard`, `Chase` and `Flee`. A *Follow Route* card without a route walks the NPC's own `PatrolRouteComponent`, placed where the NPC began.
- **Good spots** (`component/src/spots.rs`). *Wander*, *Take Cover*, *Get Away* and *Get A View* draw 32 places on the NPC's own island, rank them and look for a path to the best six at most. A path three times longer than the straight line, or one passing within 2 m of the threat, does not count. A choice takes 10 to 16 microseconds (`npcs_plugin`'s `tests/spots.rs`).
- **The day** (`component/src/schedule.rs`). A clock goes on by itself, and `DayClockComponent` holds what it shows. A level with schedules and no clock is given one at 8 o'clock. In a world that several servers share, each server has its own clock, and they tell one another the time twice a second as a [shared state](/docs/engine-dev/multiplayer/multiplayer-game#shared-states-what-is-the-same-in-every-zone). Of two clocks, the one that was set more often is right, and of two that were set equally often, the one that is further on. A script that sets the hour, the day or their speed on one server therefore sets it on all of them, a server that starts or was away takes the time of the others, and a server that falls behind catches up. How often a clock was set is saved with it.
- **Groups** (`component/src/group.rs`). `NpcGroupComponent` copies its object with its children, 16 per frame, and counts itself down to one, so a saved game does not copy again.
- **Players** (`component/src/senses/player.rs`). An object with a `PlayerInputComponent` and no `NoticeableComponent` is given one, on the team "Player".
- **Watching in game** (`component/src/show.rs`, `src/watch.rs`). In Play and in Build & Run (when `pulsar_content::is_shipped` is false), F9 draws, over the 40 nearest NPCs within 80 m, the way each goes, how far and wide it sees and hears, whom it sees and the running branch of its tree ("Fight > Chase"). The engine has no text for debug lines, so the letters are drawn as strokes (`show/letters.rs`). The editor draws the same for a selected NPC.

What an NPC remembers is stored in its component (`AiControllerComponent::remembers`): the behavior a script gave it and every memory value that is neither filled by a sense nor unchanged from the start, with objects stored by id. It is written when it changes, so a saved game and the next server of a shared world have it, and it is applied when the behavior begins there. A server that hands an NPC on takes its word again when it comes back. What the NPC was in the middle of is not kept, so it decides again.

## Testing

The tests in `plugins/installed/tests` run in release (see [build lessons](/docs/engine-dev/building/build-lessons) for how to build them).

| Test | What it covers |
|---|---|
| `npcs.rs` | A navmesh over real colliders, saved and read back; a cart, a character and a link; 50 agents through one 2.4 m door both ways; a bird and a door that a script opens; senses |
| `npcs_behaviors.rs` | A guard patrols, chases, sets and clears memory, goes back and reloads a saved file |
| `npcs_level.rs` | Spawners, squads, schedules with the day clock, spot searches, and 50 people through one door with and without bodies, each in a whole level that the game's own loop plays |
| `npcs_package.rs` | Packaging |
| `npcs_presets.rs` | A new guard patrols and catches the player, and one NPC becomes twenty |
| `npcs_planets.rs` | A planet that moves and turns: walking and flying round it, and round what is put on it; swimming a river on it |
| `npcs_swim.rs` | An NPC and a character walk into the water plugin's water, swim across and walk out |
| `npcs_voxel.rs` | Voxel ground: dug in the editor, saved and read back; dug while playing; woods |
| `npcs_zones.rs` | A world that two servers share: a guard walks from one to the other and keeps its round, and a spawner runs on one server only. It is the same hour on both, whichever sets it, and after one or both of them restart |

The task graph test `tests/task_graph.rs` in `npcs_behavior` (4 tests) shows that a task graph runs beside the NPC's own Blueprint on one object until the task finishes, that stopping it early tidies up and the next run starts fresh, that a breakpoint names the author's node, and that a wire to a deleted parameter is reported at its node. In `npcs_plugin`, `tests/ground.rs` covers dug ground without a terrain plugin, as a game; `tests/crowd.rs` covers crowds in a corridor and door; `tests/fly.rs` and `tests/swim.rs` cover flying and swimming, also in a current; `tests/doors.rs` covers doors and lifts that a script moves in front of NPCs that fly; `tests/wade.rs` covers walking into water that lies still, moves, rises and runs dry; `tests/pace.rs` covers getting going, braking and reporting the way; and `tests/senses.rs` covers hills and walls that hide and muffle. The tree alone is tested in `npcs_behavior`, and paths and avoidance alone in `npcs_nav`.

## Design decisions

The following decisions were made on 2026-12-22.

- **The tree runs left to right and is arranged by the editor.** There is no free placement, and people used to top-down trees must adjust. A top-down layout would have needed vertical pins in Graphy, which every graph editor would then carry.
- **Memory lives inside the `.behavior`.** Two trees cannot share one memory definition, but Run Behavior passes values instead.
- **The navmesh builder is `rerecast`**, with queries written in the plugin. This adds an outside dependency in a core path, which is kept behind one module.
- **Navigation is part of this plugin**, as its own crate. A game that wants only pathfinding must also enable NPCs, and splitting them later would change ids in saved levels.
- **Three additions were made outside the plugin**: `ScriptPhaseRegistration` in the kernel, `pulsar.blueprints.api`, and rays in physics (which already existed). These are public contracts that must be kept.
- **A custom task is a graph inside the behavior**, with a Task Input node and parameters. A task is shared between behaviors by naming the graph of another behavior, or through Run Behavior.

## Not built

- A task graph's live wires are not shown while its task runs. Watching a game on another device is not possible, since the connection works only on this machine.
- Class macros are not offered inside task graphs.
- A collider whose mesh file cannot be read is not ground; Problems names it.
- The editor's text comes in seven languages, whereas other plugins ship 16.

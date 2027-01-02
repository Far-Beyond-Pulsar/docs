---
title: "Script languages"
description: "This page explains how a text or visual language becomes a scripting language of the engine, including its language server."
order: 1
lastUpdated: "2026-12-31"
---

The engine lets game developers write behavior in more than one language. This page explains how a language, whether textual or visual, becomes a scripting language of the engine. It covers the registration a language plugin makes, the contract its compiler implements, language servers in the editor, what the engine's virtual machine can express, and the builder that helps a compiler produce modules. Read it before adding a language or changing how languages work.

![The settings menu of the Blueprint editor showing the compile mode set to VM](/docs/assets/blueprint-basics/12-compile-mode-vm.webp)

*The compile mode of a Blueprint class, in the menu behind the gear button.*

The plugin mechanism itself is described on the [plugin system page](/docs/engine-dev/foundations/plugin-system), and the step-by-step instructions for adding a language are in [adding a language](/docs/engine-dev/how-to/add-language) (the `/add-language` skill).

## What happens to a script

It helps to follow the `class.ts` of one class, a door written in TypeScript, from the keyboard to the game.

- **While you type**, the editor sends the text to a language server, a program that knows TypeScript. It returns the list of completions and underlines a misspelt name. At the same time, the language's own compiler checks the text, because only it knows which engine functions exist.
- **When you press Play**, the compiler turns the class into a module. This is a list of small instructions, for example "load the variable `open`" or "call the engine function that moves an object", together with the events that the class listens to.
- **In the game**, the virtual machine runs the module. It does not know that the module came from TypeScript. A Blueprint with the same logic gives a module of the same kind.

So the engine asks a language for one thing only: turn source code into a module. The language server is an extra for comfort in the editor, and a language without a compiler (such as Rust here) can have one as well.

## A language is one plugin

The engine knows no language. A language is **one plugin** whose root `build` function registers one `Language`. The language compiles a class's source code into bytecode for `pulsar_script_vm`, the engine's script virtual machine. The compiled result is called a `Module`. A language may also bring a **language server**, a separate program that gives the editor completion and diagnostics.

Two scripting languages are shipped: Blueprints (`pulsar.blueprints`) and TypeScript (`pulsar.typescript`). Rust (`pulsar.rust`) is registered as a language with a server and no compiler. Everything below is what a third language can rely on.

## The `Language` registration

The registration type is `pulsar_language::Language`, in the plugin category `language` (`plugin_editor_api` re-exports it for plugin authors). A plugin defines one `const` of it in its root crate and adds it with `p.add(LANGUAGE)`. Its fields are:

| Field | Meaning |
|---|---|
| `origin` | `pulsar_plugins::origin!()`. The language of a disabled plugin is absent from every registry |
| `id` | The language's identity and the `language` marker in the module store, such as `"typescript"` |
| `display_name` | The name shown in the footer, the class type column and messages, such as `"TypeScript"` |
| `file_extensions`, `language_ids` | Extensions without the dot, and the LSP `languageId` for each extension when it differs from `id` |
| `highlight_id` | A grammar id from the UI highlighter's table (a foundation table that the language names but never owns) |
| `class_markers` | Files whose presence makes a directory a class of this language, such as `class.ts` or `graph_save.json`. If empty, the language has no classes |
| `config_files` | Project files such as `tsconfig.json` that gate eager server startup and trigger a reload when changed under a running server's root |
| `compiler` | `Option<fn() -> Arc<dyn ScriptLanguage>>`. `None` means an editor-only language |
| `server` | `Option<&'static LanguageServerSpec>`. `None` means highlighting only |

The `LanguageRegistry` (in the kernel crate `pulsar_language`, which has no GPUI dependency) is obtained with `LanguageRegistry::current()` and cached against `pulsar_plugins::generation()`. It answers `for_path`, `class_languages(dir)`, `is_class_dir`, `compilers`, `with_servers` and `server_for_path`. The host asks the registry, and nothing outside a language's own plugin names that language. A duplicate id is ignored and logged.

## The `ScriptLanguage` contract

The compiler side of a language is the trait `pulsar_language::ScriptLanguage` (which must be `Send + Sync`). Every method has a default, so a language implements only what it has.

- `compile_project(project_root, natives)` compiles **every class of this language** in the project into modules in the project's module store, without any GPUI or editor state. CI, `pulsar package` and the build before Play call it. The variants `compile_project_with_component_events` and `compile_project_for_cook` default to it. It returns every problem as a `CompileDiagnostic` with `class`, `file`, `location` (as `line:column` or a node id), `message` and severity, and any error means the project does not build. `natives` is the registry of native functions that the game links against, so resolve native calls through it and never through a private list.
- `validate_project(project_root)` performs the same checks without writing anything; an `Err` blocks Play.
- `check_source(ctx, path, text)` produces diagnostics for the **unsaved** text of one file, writing nothing. The host calls it on an editor task, debounced by 400 ms, with one in flight per file and the latest text winning, when a file is opened, edited or saved. It publishes the result under `DiagnosticSource::Compiler(<language id>)` with the source name `Pulsar`, beside the server's diagnostics. A file that is not one of the language's compiled sources yields nothing. The result of a check still running when its file is closed is dropped, and a file that is opened again gets its own check, so two checks can overlap. `live_check_enabled()` lets the language gate this on a setting of its own plugin.
- `compile_target(class_dir)` returns `Some("rust")` when a class also asks to be generated into the game crate. By default a class just runs as a script.

A language's plugin lists classes with `pulsar_class::is_owned_by(dir, id)`, so it is handed only the classes that are its own.

## Where compiled classes are stored

A compiled class lives in the project's module store (`pulsar_class::ModuleStore`, keyed by class id). Calling `store.write(&entry, language_id, source_hash, module_json)` writes the module, a record of the source that it was built from, and a `language` marker file naming the writer. When the source has changed, the old record is emptied first and the new one is written last. If the editor is closed by force in between, the class counts as out of date and is compiled again, so an old module never passes for the new one. `ModuleStore::for_class_dir(dir)` gives the entry and store of a class directory.

`pulsar_class::modules::source_hash(files)` is the key for detecting that a module is out of date, so include every file the module depends on. The TypeScript plugin hashes `class.ts`, `class.schema.json` and every file that the class imports. `source_hash_with(files, inputs)` also includes what else the module was compiled against, such as the events that a Blueprint's components' assets declare. When a class fails to compile, call `store.remove(&entry.id)`, because no module built from an older source may be left to run.

There is **one language per class**, and the host enforces it (`pulsar_class::language`). A class belongs to the one language whose `class_markers` are present in it. Two markers raise `ClassProblem::MultipleLanguages` at scan time, and a module written by a language other than the one the registry resolved is `ModuleFromOtherLanguage`. Both appear in the Problems drawer (source `Classes`), in the validation before Play and in the packager, which fails the build. A language never checks another language's markers and never names another language.

### Class markers

`class_markers` is how the host finds classes without any code specific to a language. It is used by `is_class_dir`, the file manager tree (a class folder of a language with no editor of its own for folders appears as one item and opens its first marker), the `ui_common` file types, the viewport's placement check, the packager's message "has source but no compiled module" and `pulsar_traits::class_name_of_asset`. A language with source files other than the marker (such as `class.schema.json`) keeps them in the class directory.

## Language servers

### The server specification

A `LanguageServerSpec` (in `pulsar_language`) is plain data and function pointers, declared as one `static` in the plugin. Its parts are:

- `id` and `display_name`.
- `find` and `locate`, which find the executable: the `path` setting, a copy local to the project, the `PATH`, then a managed install. `LocateError::missing` is a status that tells the person what to do; it is never a silent no-op.
- `roots`, a `RootStrategy` (`ProjectRoot`, `NearestMarker`, `OutermostMarker` or `Custom`), with one server for each root.
- `initialization_options` and `configuration` (which also answer `workspace/configuration`) and `client_capabilities`.
- `hooks`: `progress`, `notification`, `readiness` (`AllProgressEnded`, `Signal` or `Immediate`) and `quick_fixes`.
- `commands` (`ServerCommandSpec`), shown in the editor's "Language" menu.
- `prepare_workspace`, whatever needs to be written before the server starts.
- `installer` (`ServerInstaller`), a managed install that the person approves and that is never silent.
- `releases` (a `ReleaseSource`), the GitHub releases that Pulsar downloads the server from. It is `None` for a server that has no `[download]` table.
- `eager`.

The server process belongs to the host (`pulsar_lsp::LanguageServers`), which handles transport, ids, documents, status and restarts. A plugin never owns a process.

### Downloading from GitHub releases

A server described by a TOML file can name where it is released, and the host then does the rest: choosing a release, asking the person, downloading, checking, installing and updating. The plugin writes no download code.

```toml
[download]
github = "owner/repo"
asset = "demo-{target}.tar.gz"

[download.asset_for]
windows = "demo-{target}.zip"
```

`github` is the repository and `asset` is the name of the release file. `{target}` is the Rust target triple and `{version}` is the version. `asset_for` gives a different file name for `windows`, `linux` or `macos`. A release counts when its tag is `v1.2.3` or `1.2.3`, unless `tag` gives another form that holds `{version}` once. The file can be a `.tar.gz`, `.gz` or `.zip` archive, or the program itself.

A `[download.pin]` table fixes the one release that is downloaded: `tag` names it, and `[download.pin.sha256]` gives the SHA-256 checksum of each file by name. The host then offers that release only, and checks the file against the checksum written here, not the one GitHub publishes. A system whose file has no checksum gets no download. The Rust servers are pinned this way.

Without a pin, the host offers the highest version that is at least three days old, is neither a draft nor a prerelease, and has a SHA-256 checksum from GitHub. It asks GitHub at most once a day, sooner after a check that failed or when **Check again** is chosen. Nothing is downloaded until the person chooses it in the footer menu of the server. The download is checked against its size and checksum, unpacked, and run once with `--version` before it replaces the current version. A version whose checksum differs from the one seen before is refused.

A server started by name is looked for on the `PATH` and in Cargo's folder first, then among the downloaded versions, and last in the `deps` folder beside the program. [Disk usage](/docs/engine-dev/foundations/disk-usage#downloaded-language-servers) says which versions are kept.

### Settings

The standard settings groups for each language with a server are **derived** automatically, both under the owner path `<plugin id>/<server id>`, and the plugin adds nothing for them. The project's group (`pulsar_settings::plugin::SettingsGroups`) contains `enabled`, `trace`, `start` and `idle_stop_minutes`. The person's group (`pulsar_settings::plugin::EditorSettingsGroups`) contains `path`, `args` and `initialization_options`. These say what is launched, so they are editor settings, and a project cannot set them. A plugin can add settings of its own with a `PluginSettings { origin, id: "", schema }` (the TypeScript plugin's is `compiler_diagnostics`), read through `pulsar_settings::plugin::handle(origin, "")`. Disabling the plugin withdraws the group.

For local projects, the file index watcher observes each running server's `config_files` at its root. The server records their contents after `prepare_workspace`, so a generated file, or a save that changes nothing, does not trigger a restart. When a running server prepares the workspace again for a new file, what that preparation writes is added to the record, while a change made before it still restarts the server. The watches use the watcher of the program image that created `LanguageServers` (the editor), because a plugin library has its own copy of `engine_fs` whose table of watched files no thread serves, and a plugin can be what starts a server.

The service combines changes at the root with notifications of plugin setting changes on a two-second tick. A change at the root restarts that instance. A change to the chosen server's executable, arguments or initialization options restarts its running instances. Trace changes apply immediately. A stopped sibling stays stopped when another root changes.

### Alternative servers

A second server for a language is a `ServerAlternative { origin, name, label, description, spec }`, added from the plugin's `build` next to its `Language`, and any server may have any number of them. The server's project group then gets a `server` dropdown (empty means the language's own server), and its editor group gets `<name>_path`, `<name>_args` and `<name>_initialization_options` for each alternative, while the three unprefixed settings remain those of the language's own server.

A language's server is a slot named by the specification's `id`, which is also the settings group, the `ServerId` and the key of the diagnostics source. The alternative's specification must therefore have the **same `id`**, and one with a different `id` is never offered. Everything else is the alternative's own. `LanguageServers` picks the specification (`ServerSettings::spec_for`), and changing the choice removes the running server and creates the other one with its own `eager`, roots, installer and releases, since a `LanguageServer`'s specification never changes. The Rust plugin's `glancer.rs` (rust-glancer, experimental) is the example to follow.

### What the editor does with a server

- An answer to a completion request is used while the caret is still in the word for which it was requested. One request is in flight at a time, typing narrows the shown list immediately, and a new request is made when the answer arrives.
- Completion starts by itself on `.`, `::` and the server's registered trigger characters except whitespace, never on a number.
- Signature help opens on `(` and `,` and follows the caret.
- A `WorkspaceEdit` is planned before anything is written. Open buffers are each edited as one undo step, files that are not open are written, and open tabs follow a rename or delete.
- A server that reports it cannot do its whole job is shown as "Limited". One that exits after serving is started again after 2 seconds, at most 3 times in 5 minutes.
- The Rust server generates the project's crates before it starts, so a project that was never played still has completion.

Semantic tokens, inlay hints, document highlight, rename preview and Tab stops between snippet placeholders are not built.

## Debugging a running script

A **breakpoint** pauses a game before an instruction runs. A language gets breakpoints and stepping if its compiler records debug information: which source location each instruction came from. The Blueprint compiler records the graph node, and breakpoints are set by class name and node identifier. The virtual machine resolves them to instruction addresses when an object is spawned or its class is reloaded.

The editor and the game talk over the **game line** (`engine_backend::services::game_line`), the connection on which the editor asks a running game questions. The debugger is the question `script.debug` (`engine_backend::services::script_debug`). A game playing in the editor uses the same connection as a game in a window of its own. The editor keeps every breakpoint and sends them in its greeting, before the first script of the game runs.

While a Blueprint is open, the editor also asks which of its nodes run (`ClassNodes::watch`), and highlights them. The virtual machine records the node of each instruction it runs for a watched object, so such an object is interpreted and ticks one at a time, as one with a breakpoint does.

When a script stops, the tick loop pauses the game. The reply carries the call stack, the values that the node outputs hold and the variables of the object. Going on resumes the stopped call and then the game. If the editor disconnects, the game drops the breakpoints and continues.

Only interpreted bytecode stops. A class compiled to native code has no instruction stream to stop in. A game on another device has no game line, so it cannot be debugged.

## Diagnostics sources

`DiagnosticsStore` keeps diagnostics by file and by source: `Server(server id)`, from `publishDiagnostics` (an empty list clears them), and `Compiler(language id)`, from `check_source`. They are shown side by side and never merged. A server may accept constructs that the compiler rejects, so a file can be green in one and red in the other by design. Class problems (`Classes`) and Play problems are sources that go straight to the Problems drawer. Stopping a server or disabling a plugin clears exactly that source's entries and announces the affected files.

## What the virtual machine can express

A language must map its features onto what the virtual machine can do, so this section states its limits.

A module is a set of functions over **typed registers** with explicit jumps. The instructions (`Instr`) are `Const`, `Move`, `Unary`, `Binary`, `Jump`, `Branch`, `Call`, `CallNative`, `LoadVar`, `StoreVar`, `SelfEntity`, `Now`, `Wait`, `Return` and `Collection`. A module also has per-instance **variables**, **events** and **subscriptions**. The crate `pulsar_script_module` defines these (the VM crate re-exports it): `module.rs` is the reference and `verify.rs` holds the rules. A module also declares how it takes part in multiplayer: what is replicated and where each function runs (`Replicated`, `RunsOn` and `Remote`; see [the multiplayer game page](/docs/engine-dev/multiplayer/multiplayer-game)).

### Types

The types (`Type`) are `Unit`, `Bool`, `Int` (`i64`), `Float` (`f64`), `Str`, `Entity`, `Component(name)` (a reference to a component on some entity that is checked to be alive), `Object(name)` (a registered value type such as `Vec3`), `List(T)`, `Map(K, V)` with a `bool`, `int` or `string` key, and `Tuple(..)`, which is what a native function with several results returns. Collections have value semantics.

A registered value type says nothing about what its values contain. One whose values refer to no object can say so with `script_plain_value!(Type, "Name")`, beside its `script_value_type!`. A script that holds such a value can then be put away with its object (see [Component lifecycle](/docs/engine-dev/scene-data/component-lifecycle#scripts-that-are-put-away)). A type without the declaration keeps the object in the world, because a value could hide a reference.

### What is missing by design

The virtual machine has **no closures, no user-defined classes (structs and enums are lowered to tuples and integers, above), no references to functions, no exceptions, no recursion limit beyond its own depth cap, no dynamic dispatch and no strings as indexable sequences.** A function is either a module function (called by index) or a native function (called by import), and state is the class's variables. Engine types are used only through their native functions (`Vec3.new_`, `v.add(w)`). There are no operators on `Object` values except equality, and only when the type registers it (`script_value_ops!`).

### Structs and enums

The structs and enums a game maker defines (`.struct.json` and `.enum.json`, the `StructAsset` and `EnumAsset` types of `ui_types_common`) exist only in the compiler. A language lowers a **struct** to a `Tuple` of its fields and an **enum** to the `Int` number of its variant. The Blueprint compiler does this in `blueprint_compiler::user_types`, and `Collection` instructions (`MakeTuple`, `TupleGet`) build and read the values. A variable default for a struct is `Constant::Tuple`.

Each field has a **slot** and each variant a **number**, which its asset keeps through renames and reordering. The tuple is ordered by slot, so saved values stay with their field. Two struct types with the same field types are the same `Type`, so the compiler is what keeps them apart, by the type names on the pins. A struct that gains or loses a field is a new `Type`, and a hot reload or a saved game starts its variables at the default.

A module takes nothing else from the assets, so a packaged game does not read them. Changing a type makes the modules of the classes that use it stale, and Play compiles them again.

### Waiting, events and reloading

`Wait { seconds }` suspends a call in game time. The host resumes a waiting function on a later frame with every frame and register intact. This is the only latent operation in the instruction set, and the `latent` native functions and events build on it. A handler is a `unit` function whose parameters are a **prefix** of the event's fields. Imports carry the full signature of the native function, and the linker checks them again against the registry. Variables carry a stable `id` and the module a `class_version`, so state carries over a reload by id (through `migrate`), or by name when there is none. A language that supports renames keeps the ids itself, as the TypeScript plugin does in `class.schema.json`.

### The TypeScript mapping as an example

The TypeScript subset (see the crate documentation of `plugins/vendor/typescript/compiler`) is the reference for how a text language maps onto the machine: one class per file, typed fields as variables, methods as functions, `async` with `await wait(s)` as `Wait`, `await this.m()` as a call that may wait, `let` and `const` as registers, `if`, `while`, `for`, `for..of`, `break` and `continue`, arrays and maps as `Instr::Collection` operations on lists and maps (a change is written back to the variable or element that holds the value, because they are values), imported and top-level functions as private functions of the class's own module, non-empty array and map initialisers as `Constant::List` and `Constant::Map`, `x as int|number|string` as unary conversions, `ns.fn(..)` and `v.method(..)` as native calls, and `T.new_(..)` constants as `Constant::Value`. It rejects with a message everything the machine cannot express (closures, generics, imports from packages, object literals, `switch` and `try`) instead of ignoring it.

## Building a module with `ModuleBuilder`

`ModuleBuilder` is in `pulsar_script_vm::module_builder` and re-exported at the crate root. It needs only `Module`, `verify`, `NativeRegistry` and `TypeRegistry`, so any language plugin that depends on `pulsar_script_vm` has it. It contains no syntax, no GPUI and no plugin code.

- **The module.** `ModuleBuilder::new(name, &natives)` offers the constant pool (`constant`, which removes duplicates), imports (`import(name)`, also deduplicated, with the signature from the registry), variables (`add_variable(name, ty, default, id)`, where the id is the field's stable identity), `set_class_version`, events (`declare_event`), subscriptions (`subscribe`) and registry queries (`native`, `natives`, `engine_type`).
- **Functions.** `declare_function(name, params, ret, exported) -> FunctionHandle` reserves the index before any body exists, so calls can name functions defined later. `begin_function(handle)` gives a `FunctionBuilder` whose parameters are registers `0..n`, and `finish_function(handle, f)` checks that every label is bound, every loop is closed and every jump lands on an instruction.
- **Inside a function.** `FunctionBuilder` offers registers and instructions (`new_reg(ty)`, `reg_type`, `emit(instr)`, `here`, `mov`, `ret`, `wait`), operators (`unary` and `binary`, which allocate the result register according to the verifier's rules and return `None` when the operator does not apply), and `unreachable()` (a jump to itself, which gives a function whose every path has returned an end for jumps to land on). It has **labels** (`new_label`, `label_here`, `bind`, `jump`, `branch`; forward references are patched at `bind`), **loops** (`enter_loop(break_to, continue_to)`, `break_jump`, `continue_jump`, `exit_loop`, `in_loop`), **scopes** of named locals (`push_scope`, `pop_scope`, `declare_local`, `bind_local`, `declared_in_scope`, and `lookup` giving a `Local { reg, ty, mutable }`) and **debug information** (`set_loc(SourceLoc)`, after which every emitted instruction is recorded under the current location; `SourceLoc::at(file, line, column)`).
- **Operations over both.** `load_constant`, `call(f, handle, args)` and `call_native(f, name, args)` check the number and types of arguments, allocate the result register from the return type and return `None` for `unit`. `load_var` and `store_var` are type checked. Methods of values and components are native functions whose first parameter is the receiver, so pass it first.
- **Type checking.** `binary_result(op, ty)` and `unary_result(op, ty)` give the result type that the verifier (and, for equality, the linker) accepts, so a front end can check types before emitting.
- **Finishing.** `finish()` returns the **verified** `Module` or a `BuildError`. The builder reports what would make a module wrong. The front end reports its own diagnostics, with positions, for mistakes in the source: it checks first and then calls the builder, as the TypeScript lowering does.

### A worked example

The following, from `pulsar_script_vm/tests/integration/module_builder.rs`, is the whole back half of a front end. It compiles an s-expression language and runs it on the virtual machine.

```rust
let mut module = ModuleBuilder::new("Toy", &natives);
let max = module.declare_function("max", vec![Type::Int, Type::Int], Type::Int, true)?;

let mut f = module.begin_function(max);
let (a, b) = (f.param_reg(0), f.param_reg(1));
f.set_loc(SourceLoc::at("toy.lisp", 1, 1));
let less = f.binary(BinOp::Lt, a, b)?.expect("an int comparison");   // (< a b)
let (then, otherwise, end) = (f.new_label(), f.new_label(), f.new_label());
let result = f.new_reg(Type::Int)?;
f.branch(less, then, otherwise);
f.bind(then);      f.mov(result, b); f.jump(end);
f.bind(otherwise); f.mov(result, a);
f.bind(end);
f.ret(Some(result));
module.finish_function(max, f)?;

let module: Module = module.finish()?;     // verified
```

The TypeScript lowering (`lower.rs`) is a client of exactly this API: it walks the oxc syntax tree, type-checks each expression with the script type system and calls the builder. Its emitted modules are pinned byte for byte (both JSON and binary) by `plugins/vendor/typescript/compiler/tests/golden.rs` against `tests/golden/*.module.txt`. Running with `UPDATE_GOLDEN=1` records them again after an intended change, and the resulting diff is what gets reviewed.

## The layout of a language plugin

```
plugins/vendor/<dir>/                 its own repository (Plugin_<Name>), a submodule
├── pulsar-plugin.toml                id, enabled_by_default, root, editor_only = true
├── Cargo.toml                        the root crate (<name>_plugin): `cdylib` and `rlib`, feature `dll`; the compiler as a path dependency
├── compiler/                         <name> front end -> Module through ModuleBuilder; GPUI-free, no plugin dependency
├── src/lib.rs                        installed!(..), `LANGUAGE`, `build` (p.add(LANGUAGE), PluginSettings), export_library_plugin!() behind `dll`
├── src/language.rs                   the ScriptLanguage impl (compile_project, check_source, validate_project)
├── src/compile.rs                    class dirs, ModuleStore writes, schema/identity files
├── src/server.rs, locate.rs, install.rs   (optional) the LanguageServerSpec, discovery, managed install
└── tests/                            plugin and server tests
```

The root crate is an editor tool (`editor_only = true`): a game runs the compiled modules and never links the language. It depends on `pulsar_language`, `pulsar_plugins`, `pulsar_class`, `pulsar_settings`, `plugin_editor_api` and `pulsar_script_vm`, and it registers only through `build`. The compiler crate depends only on `pulsar_script_vm` and its parser, so that tools can use it without the plugin.

## Testing

- **The front end**: a golden test per language (compile fixtures and compare them with checked-in modules), tests for every diagnostic, and a run on the virtual machine (`Program::link`, `Vm`) to check behavior. A parity test against an existing language's module is the strongest reference (`blueprint_parity.rs`).
- **The plugin**: `compile_project` writes modules, a recompile after an edit that fails removes the stale module, and a class that another language owns is not compiled.
- **The assembly**, in `plugins/installed/tests` (the only place that links plugins and kernel together, in `languages.rs` and `typescript_language.rs`): the language is registered, its markers make class directories, and disabling the plugin removes the language, markers, server, settings group and the diagnostics of both sources. Regenerate the installed block with `UPDATE_INSTALLED_PLUGINS=1 cargo test -p installed_plugins --test plugin_contracts installed_set::`.
- **A packager check**, like `pulsar_package/tests/integration/typescript_compile.rs`: a project with a class of the language builds headless with the language linked.

## The layer gate

`just arch` (configured in `architecture/layers.toml`) enforces that the kernel (`crates/core`, `crates/editor` and `crates/subsystems`) depends on no plugin or tool, including as a development dependency, and names no language. The list `[kinds]` carries language terms (`typescript`, `tsserver`, `tsconfig`, `class ts`, `oxc`, `rust analyzer`, `rustup`, `graph save` and the compile-to-Rust target), and `architecture/kind-names.txt` can only shrink. A language's name, parser, marker files and server therefore live in its plugin, and a test that needs the plugin and the kernel together belongs in `plugins/installed/tests`. The builder adds nothing to these lists, since it names no language. Add a new language's terms to `[kinds]` only after running the scanner against the tree, and never to hide a hit.

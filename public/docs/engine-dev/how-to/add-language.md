---
title: "Add a Language"
description: "How to add a scripting language, and optionally its language server, as a plugin."
order: 3
lastUpdated: "2027-01-02"
---

Pulsar can run classes written in more than one scripting language. Each language is added as a single plugin whose root registers one `Language`. Its *front end* compiles a class's source code into a script `Module` (the bytecode the virtual machine runs) using `ModuleBuilder`. A language may also come with a *language server*, a separate program that gives the editor completions and diagnostics.

![The compile mode setting in the Blueprint editor menu](/docs/assets/blueprint-basics/12-compile-mode-vm.webp)

*Where a user picks how a class is compiled.*

The [Script Languages](/docs/engine-dev/gameplay/script-languages) page describes the contract, the builder and what the virtual machine can express. The mechanics of plugins are on [Add a Plugin](/docs/engine-dev/how-to/add-plugin). The two shipped examples are `plugins/vendor/typescript` (a compiler and a server) and `plugins/vendor/rust` (a server only).

What do you have to write? Suppose the language is called Foo, and somebody writes `door.open = true`. Your compiler reads this text and produces a few instructions for the virtual machine: put `true` into a register, then set the field `open` of the object `door`. The engine does everything after that: it loads the module, calls its functions and packs it into the finished game. The work is in reading the text and in good error messages.

## Step 1: decide what the language is

Answer these questions before writing code.

- Which **marker file** makes a directory a class, such as `class.foo`? No other language may use it.
- Which **virtual machine types** does the language need? The VM has `int`, `float`, `bool`, `string`, `Entity`, components, registered value types, lists, maps and tuples, and it has no closures or structs. Write down the subset you support and what each construct compiles to, and reject everything else with a clear message.
- Does it have a **server**? If so, which executable is it, how is it found and in which root directories does it run?

## Step 2: create the plugin

Copy the layout of `plugins/vendor/typescript`. Its descriptor has `editor_only = true` and no `provides`.

```
plugins/vendor/foo/
├── pulsar-plugin.toml          id = "pulsar.foo", root = "foo_plugin", editor_only = true
├── Cargo.toml                  root crate foo_plugin (`cdylib` + `rlib`, feature `dll`); compiler as a path dependency
├── compiler/                   foo_compiler: front end -> Module (GPUI-free, depends on pulsar_script_vm only)
└── src/{lib,language,compile}.rs
```

In `src/lib.rs`, register the language:

```rust
pulsar_plugins::installed!("pulsar-plugin.toml", build);

pub const LANGUAGE: plugin_editor_api::Language = plugin_editor_api::Language {
    origin: pulsar_plugins::origin!(),
    id: "foo",
    display_name: "Foo",
    file_extensions: &["foo"],
    language_ids: &[],
    highlight_id: "foo",          // a grammar id of the highlighter's table
    class_markers: &["class.foo"],
    config_files: &[],
    compiler: Some(script_language),
    server: None,                 // or Some(&server::SPEC)
};

pub fn build(p: &mut pulsar_plugins::PluginBuilder) {
    p.add(LANGUAGE);
    // p.add(PluginSettings { origin: p.origin(), id: "", schema: settings::schema });   // own settings
}

#[cfg(feature = "dll")]
plugin_editor_api::export_library_plugin!();       // else `plugin_builder` refuses it (/add-plugin)
```

Do not name any other language anywhere in your plugin. The rule that each class has one language belongs to the host (`pulsar_class::language`).

## Step 3: write the front end with `ModuleBuilder`

In the `compiler/` crate, parse the source, type-check it against the script types and the `natives` (functions the engine provides to scripts), and lower it with `pulsar_script_vm::module_builder`. That module offers `ModuleBuilder`, `FunctionBuilder`, labels, loops, `call_native`, `add_variable`, `set_loc` and `finish()`, which also verifies the module. Follow these rules.

1. Check first and build second. Report mistakes in the source with positions, using your own diagnostics. The builder's `BuildError` is for problems with the module as a whole, so turn it into an internal-error diagnostic.
2. Resolve calls to natives only through the registry you are given, and check argument types with `binary_result`, `unary_result` and the native's signature before emitting code.
3. Give every variable a stable id, and keep it across renames in a file next to the source (as `class.schema.json` does), and set `class_version`. Without ids, saved state is migrated by name.
4. Record debug information (`SourceLoc::at(file, line, column)`) for every statement.
5. Never emit anything that the virtual machine cannot run; reject it instead.

## Step 4: implement `ScriptLanguage`

The file `src/language.rs` implements `pulsar_language::ScriptLanguage`, which has these methods:

- `compile_project` compiles every class that belongs only to this language (use `pulsar_class::is_owned_by(dir, "foo")`). Write each result through `ModuleStore::for_class_dir(dir)` and `store.write(&entry, "foo", source_hash, json)`, and call `store.remove(&entry.id)` when a class fails to compile.
- `validate_project` checks the project.
- `check_source` gives live diagnostics for text that has not been saved (with the source `Pulsar` and `line:column` locations). If this check is expensive, gate it behind a plugin setting.

## Step 5: add a server (optional)

Describe the server with a `static` `LanguageServerSpec` (in `server.rs`). It supplies:

- `find` and `locate`, which search a setting, the project's local tools, `PATH` and an approved managed installation. A missing server is reported with `LocateError::missing` and says what to do.
- `roots`.
- `initialization_options` and `configuration`.
- Hooks named `readiness` and `progress`.
- `prepare_workspace`.

The host runs the process. The standard settings groups are derived from your registration: `enabled`, `trace` and `start` for the project, and `path`, `args` and `initialization_options` as editor settings.

## Bring a TextMate grammar (optional)

Syntax colours can come from your plugin as a **TextMate grammar**, a `.tmLanguage.json` file of patterns that VS Code also reads. The plugin registers it as a `Grammar`, which is separate from the `Language`, so a language can have colours and no server. At present the registry only keeps the grammar. The code editor, the diff views and previews still colour text from their built-in lists.

A `[languages]` table in your plugin's TOML file names the grammar and, optionally, a VS Code `language-configuration.json`. Comment markers, brackets and folding rules belong in that second file, because a grammar does not contain them.

```toml
[languages.foo]
label = "Foo"
extensions = ["foo"]
grammar = "grammars/foo.tmLanguage.json"
configuration = "grammars/language-configuration.json"
```

The files are built into the plugin, and Rust cannot build in a path that it reads from a TOML file. You therefore list them again in the root `build`. For a language without a server, `language_file!` registers both the language and its grammar:

```rust
pulsar_language::language_file!(p, "../foo.toml", [
    "../grammars/foo.tmLanguage.json",
    "../grammars/language-configuration.json",
]);
```

For a server's TOML file, keep `language_server_file!` and add `grammar_files!` with the same arguments as above. A file that you name in the TOML file but do not list is logged as an error, and its language stays without colours.

Disabling the plugin removes its grammar. If two plugins bring a grammar for one language, the registry uses the one whose origin sorts first and logs a warning. Include the licence of every grammar that you copy from another project.

## Step 6: wire it up and test it

1. Add the plugin to the workspace (both the `Cargo.toml` members and dependency), then regenerate the block of installed plugins with `UPDATE_INSTALLED_PLUGINS=1 cargo test -p installed_plugins --test plugin_contracts installed_set::`.
2. Test the front end with a golden test (fixture classes compared with checked-in modules, as in `typescript/compiler/tests/golden.rs`), one test for each diagnostic, tests of behaviour on the virtual machine (`Program::link` and `Vm`), and a parity test against another language's module if one exists.
3. Test the plugin: `compile_project` writes modules, a recompile that fails removes the stale module, and a class owned by another language is not compiled.
4. Test the assembly in `plugins/installed/tests`, which is the only place that links plugins with the kernel. Check that the language is registered, that its marker creates class directories, and that disabling the plugin removes the language, its markers, server, settings group and diagnostics (see `languages.rs` and `typescript_language.rs`). Add a packager test like `pulsar_package/tests/integration/typescript_compile.rs`.
5. Run `cargo check --workspace --all-targets`, `cargo clippy --no-deps` on the crates you touched, and `just arch`.

## Checklist

Before you finish, confirm each of the following.

- [ ] The `Language` is registered exactly once, from the root `build`, and the plugin names no other language.
- [ ] The root crate builds as its own library, with `cdylib`, the `dll` feature and `export_library_plugin!()`.
- [ ] The class marker is unique, and classes are found without any host code specific to the language.
- [ ] The front end builds through `ModuleBuilder`, `finish()` verifies, and a golden test exists.
- [ ] Field ids are stable, `class_version` is set, and every statement has debug information.
- [ ] `compile_project`, `validate_project` and `check_source` are implemented, and stale modules are removed.
- [ ] If there is a server, its search order works, a missing server is shown as a status, and a managed installation is only performed with approval, never silently.
- [ ] The installed block has been regenerated, and there are assembly and disable tests in `plugins/installed/tests`.
- [ ] The layer gate passes, language terms are added to `[kinds]` only after scanning, and the table in the [Crates](/docs/engine-dev/foundations/crates) page has a row.
- [ ] The plugin has its own repository, `Plugin_<Name>`, pinned to its `main` branch (see "Submodule pins" on the Crates page).

---
title: "Agent chat tool permissions"
description: "The rules that decide what the agent chat may do without asking you first."
order: 14
lastUpdated: "2027-01-01"
---

The agent chat is the AI assistant built into the editor. It has no general access to your filesystem and no shell. Everything it can do is a tool call, where a tool is one named operation such as listing files or committing to git. Changes to files always end in an inline review, which is described in [Code editor AI integration](/docs/engine-dev/editor/code-editor-ai).

This page covers the permission layer, which decides which tool calls run on their own and which ones wait for your approval. You should understand it before adding a tool, because a tool that nobody classifies will always interrupt the user.

## Risk classes and rules

Every tool belongs to one of two risk classes, defined by the type `agent_chat_tools::policy::ToolRisk`. A **ReadOnly** tool runs automatically. A **Mutating** tool asks for approval unless an allow rule covers it. A tool with no declared class is treated as Mutating, so unknown tools and tools added in the future fail safe by asking.

Your approval decisions are remembered per tool name in the file `.pulsar/agent_permissions.json`, which has the form `{ "allow": [...], "deny": [...] }`. A deny rule wins over everything else. An explicit "always allow" decision replaces an older deny rule for the same tool.

Some tools only forward a call to a plugin tool. These router tools are `call_plugin_tool` and `execute_plugin_tool`. The function `policy::effective_tool` reads the `tool_name` argument and classifies the call by the plugin tool it actually reaches. This means that approving one review-gated edit does not approve every plugin capability. A router call whose target cannot be resolved keeps its own name, and therefore asks.

Running without approval is not the same as changing nothing. Plan mode and subagents (described below) use a separate and stricter mark, `policy::is_read_only`.

Two tools are listed in `policy::always_asks`: `git_commit`, and `packages_apply`, which adds packages to the project or takes them out. These ask on every call and in every mode. An allow rule for such a tool is ignored, even if it was written by hand or saved earlier. A deny rule still wins.

## How built-in tools are classified

The classes for built-in tools are recorded in one table, the function `curated_risk` in `crates/agent-providers/agent_chat_tools/src/policy.rs`. A test named `every_registered_builtin_is_classified` fails when someone registers a new built-in tool without declaring its risk. Each entry in the table follows one of the principles below.

### Reading and navigating is ReadOnly

Reads, queries, bookkeeping and navigation run without asking. Examples are `cd`, `list_files`, `tree`, the task list, subagent queries, editor and plugin discovery, `web_search` and `fetch_url`.

### Changes with their own decision point are ReadOnly

Some changes already stop for you to decide. The code editor proposal tools (`code_editor_propose_edit` and `_replace_file`) open an inline review in Mockaco, the code editor component. That review is the approval, so asking a second time would add friction without adding safety.

### Undoable scene edits are ReadOnly

Level editor operations on objects, components, classes and splines are scoped to the editing session. Undo and redo cover them, and nothing is written to disk until you save explicitly, so they run without asking. The tools that persist (`level_editor_save_scene`, `blueprint_save` and `material_graph_save`), delete (`level_editor_delete_objects` and `_remove_component`), or start a disruptive mode (`level_editor_play_control`) do ask. The graph editors offer no such undo guarantee here, so changes to Blueprint and material graphs ask, while queries about those graphs do not.

### Writing to the repository asks

`git_commit` asks every time, and `git_restore` asks unless an allow rule covers it.

### Everything else asks

Unknown names and router calls with unresolvable targets are Mutating. `cancel_subagent` asks as well, because it destroys work in progress with no undo and no other decision point.

## Git tools

The agent can create checkpoints and rewind its work through five structured git operations in `agent_chat_tools::git_tools`. They use the `git2` library against the workspace repository. They never start a shell or run an arbitrary command.

| Tool | Class | What it does |
|---|---|---|
| `git_status` | ReadOnly | Reports the branch, how far ahead or behind the upstream it is (when an upstream is known), and a short status of the working tree. |
| `git_diff` | ReadOnly | Shows a unified diff against `HEAD` or between two refs, with an optional path filter. Output is capped at 128 KB, with a notice when it is cut. |
| `git_log` | ReadOnly | Lists recent commits (hash, author, date and subject) up to a bounded limit. |
| `git_commit` | Mutating, always asks | Stages and commits with a message written by the agent. The `paths` argument limits the commit to named files or folders. Without it, all current changes are committed. |
| `git_restore` | Mutating | Restores paths, or the whole tree, to a commit or ref. It overwrites files in the working tree and deletes files added since that point, so it asks. |

`git_commit` asks every time because, when no `paths` are given, it would sweep your half-finished work into the commit. Its approval card has no **Always allow** button. Instead of the usual preview of arguments, the card lists the commit message and the files the commit would record. The function `git_tools::commit_preview` produces this list by building the tree with the same code as the real commit, without writing the repository's index. Note that the list is taken when the card is created. If a file changes while the card is waiting, the commit records the file as it is at the moment of committing.

Each request to the model also carries a few lines of guidance about git checkpoints, added in `request_prep.rs`. They tell the agent to commit finished units of work with descriptive names and to undo its own edits through `git_restore`. If the workspace is not inside a git repository, every git tool returns an error that explains what to do, and never crashes.

## Tools from the engine catalogue

Besides its own tools, the chat offers the engine's MCP tool catalogue. MCP is the Model Context Protocol, a standard way of describing tools to AI models. The catalogue (`pulsar_mcp::catalog`) contains every `McpToolRegistration` from the engine and the enabled plugins, plus any providers that the host adds at run time. The module `agent_chat_tools::mcp_bridge` wraps each entry as a `ChatTool`. The tool's definition comes from its `ToolInfo`, and running it calls `catalog::call`.

The catalogue changes while the editor runs, because plugins load and unload. The bridge therefore refreshes once per request. The agent chat worker in `ui_core` calls `refresh_catalog_tools` before it assembles the tool definitions. Tools that appeared after the chat panel was built become available without restarting the editor, and entries that the catalogue no longer lists are dropped. If a catalogue tool has the same name as a chat tool, the chat tool wins. The catalogue entry is skipped and this is logged once, but it is not an error.

Catalogue tools are deliberately left out of `curated_risk`. Their class comes from their MCP annotations at the moment of the decision. A tool annotated `read_only == true` is ReadOnly, and every other tool is Mutating and asks. The function `risk_for` performs this catalogue lookup through `mcp_bridge::catalog_risk`, using the snapshot taken at the last refresh. A name found in neither place still asks. The classification test exempts catalogue tools on purpose, because every dynamic tool still runs under a declared risk.

## Subagents cannot bypass the permission layer

A subagent is a helper that the chat starts to handle part of a task. It runs on a worker thread with no user interface, so it cannot show approval cards. For that reason it is offered only tools marked read-only (`is_read_only`, the same mark that Plan mode uses). It is never offered recursive tools or tools that exist only for the user interface. A call to any tool it was not offered is refused without running. Sending subagent calls through the normal approval step was rejected, because there would be no interface to answer the request.

## What happens when a tool is called

The function `execute_tool_calls`, in `crates/editor/ui_core/src/app/agent_chat_panel/stream_tools.rs`, applies the policy before it runs anything. There are three outcomes.

1. A tool that is ReadOnly, or covered by an allow rule, runs immediately. Such calls run in parallel on the short task pool.
2. A tool that needs approval sends a `StreamEvent::ToolApprovalRequest` to the user interface. The worker then blocks on an `ApprovalWaiter` until you resolve the card. If the chat ends first, the wait resolves as a denial, because a tool that nobody can approve must not run.
3. A denied tool never runs. The model receives an error result saying "denied by the project's permission rules", so that it changes its approach instead of retrying.

The approval card (`DisplayItem::ToolApproval`, drawn in `render_items.rs`) shows the tool name, a shortened preview of the arguments and a risk label, with the buttons **Approve**, **Always allow** and **Deny**. After you decide, the card turns into a badge reading approved, always allowed or denied, so that the transcript remains an honest record. A card restored from a finished chat reads "no longer waiting" instead of showing buttons that do nothing. While a call waits, its entry in the tool group reads "waiting for approval…" rather than "running…". Pressing Stop, or reaching the end of a request, denies all pending approvals so that no worker is left waiting.

## How rules are saved

The rules file `.pulsar/agent_permissions.json` is declared in `engine_fs::disk_budget::locations` as a setting that is rewritten in place, in the same way as `keybindings.json`. Without an open project a rule cannot be saved. The editor logs this and the tool asks again next time, and it is never allowed silently. If the file is missing, corrupt or unreadable, the editor assumes there are no rules, so every Mutating tool asks. It never guesses at the contents.

## Plan mode

The mode menu in the composer offers a **Plan** mode, for investigating a problem without changing anything. In this mode `request_prep` offers the model only the tools for which `policy::is_read_only` is true, and adds a system message telling the model to investigate and write out a plan. `execute_tool_calls` also refuses any call to another tool.

![The mode menu under the chat composer listing Agent, Plan and AFK](/docs/assets/agent-chat-permissions/01-mode-menu.png)

*The mode menu under the composer. **Plan** investigates and proposes without making changes.*

The read-only mark is positive, which means that anything nobody has marked is withheld. A curated built-in tool must appear in the list `CHANGES_NOTHING`. Level editor edits, undo and redo, camera and view changes, and code editor proposals are not on that list, even though they run without asking in Agent mode. A catalogue tool must be the engine's own and be annotated `read_only`. Plugin tools and the plugin router tools are never offered in Plan mode.

## What is not built

A tool declares its effect on `DynamicTool`, and that effect becomes its MCP annotation. For a name that the curated table lists, the table decides first. Router resolution and the catalogue annotations cover the other shipped tools, and unknown tools ask. There is no screen for browsing or editing permission rules outside the approval cards.

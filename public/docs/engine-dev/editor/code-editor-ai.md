---
title: "Code editor AI integration"
description: "How AI works inside the script editor and what the agent chat can see."
order: 12
lastUpdated: "2027-01-01"
---

Pulsar's script editor has AI assistance built in. You can prompt a model in a small box inside the code, review every change it proposes before it takes effect, and let the agent chat panel read and edit the files you have open. This page explains how those parts fit together, which matters if you want to extend the script editor or add a chat tool.

The script editor is the plugin at `plugins/vendor/code_editor`. It is a host for **Mockaco**, a separate code editor component that draws the text and provides the building blocks described here.

For example, you select a function that reads a file and press Ctrl+I. A small box opens under the selection. You type "return an error when the file is missing". The model answers, and the editor shows its version in place. The new lines are tinted, and the lines that they replace stand above them, with an **Accept** and a **Reject** button for each group. You accept the first group. You reject the second, because it renamed a variable whose name you like, and your old lines come back.

## The pieces

The diagram below shows how the agent chat panel, the code editor plugin and Mockaco relate to each other.

```mermaid
flowchart TB
  panel["<b>agent chat panel</b> (ui_core)<br/>provider + model the user picked"]
  llm["<b>plugin_editor_api::llm</b><br/>EditorLlm: complete(request, on_chunk)"]
  subgraph plugin["code_editor plugin"]
    direction TB
    subgraph ai["script_editor/ai/"]
      direction TB
      prompt["prompt.rs<br/>what is asked / how a reply is read"]
      inline["inline.rs<br/>the prompt box (a Mockaco block)"]
      tools["tools.rs<br/>chat tools + UI-thread bridge"]
      prompt ~~~ inline ~~~ tools
    end
    buffer["text_editor/buffer_tools.rs<br/>answers tool requests"]
    ai ~~~ buffer
  end
  subgraph mockaco["Mockaco"]
    direction TB
    blocks["<b>blocks</b><br/>reserved rows with a host view in them"]
    review["<b>review</b><br/>hunk-by-hunk accept / reject of a rewrite"]
    events["<b>events</b><br/>SelectionChanged,<br/>InlineAssistRequested (Ctrl+I),<br/>QuickFixRequested (Ctrl+.),<br/>ReviewUpdated/Finished"]
    crates["mockaco-gpui / -diff / -renderer"]
    crates ~~~ blocks ~~~ review ~~~ events
  end
  panel -->|"sync_editor_llm()"| llm
  llm --> plugin
  plugin ~~~ mockaco
```

## One language model, chosen in the chat panel

Editors never configure AI providers of their own. The chat panel owns that choice. Its method `AgentChatPanel::sync_editor_llm`, in `ui_core/.../agent_chat_panel/editor_llm.rs`, publishes the selected provider and model through `plugin_editor_api::llm::set_editor_llm`. It withdraws them while the provider is not in the `Ready` state, and it runs after anything that changes the selection or a provider's state. An editor asks for the current model with `editor_llm()`. A result of `None` means that the editor should tell the user to set up a model in Agent Chat.

This service is a process-wide static value. That works for the built-in editors, which are linked into the program once, but a plugin loaded as its own DLL cannot see it.

## Inline views: Mockaco blocks

To show a prompt box between two lines of code, the editor needs to reserve space there. Mockaco provides this through **blocks**. The method `DisplayMap::set_blocks` reserves a number of display rows above or below a line of the text buffer. These are ordinary rows belonging to that line's entry in the line index, so scrolling, wrapping, folding, hit testing and the minimap all work without a new coordinate system.

A block row is marked by `DisplayRow::block = Some(..)`. It has an empty byte range at the start of the line (for a block above) or at the end (for a block below), and it has `continuation = true`, so it shows no line number. Carets skip over block rows (`skip_block_rows`), the editor ignores clicks on them, and edits move each block together with its line (`remap_blocks` carries the block's line start through the change map of each edit).

The method `WgpuiEditorView::set_block(id, line, placement, rows, AnyView, cx)` reserves the rows and paints a GPUI view over them. GPUI is the user interface framework the editor is built with. Block ids below `REVIEW_BLOCK_BASE` (which is `1 << 48`) belong to the host. A view inside a block has its own keyboard focus, and the editor ignores key events unless the editor itself is the focused element.

## Inline review

An inline review lets you accept or reject a proposed change piece by piece. Calling `WgpuiEditorView::begin_review(proposed, cx)` applies the proposal to the buffer in a single transaction, makes the editor read-only, tints the added lines, and shows the lines each hunk replaced in a block above it with **Accept** and **Reject** buttons. A hunk is one contiguous group of changed lines.

The underlying model is `mockaco_diff::review::Review`, which works on lines and does not depend on GPUI. Accepting a hunk forgets it. Rejecting a hunk returns the edit that restores the original lines, and shifts the later hunks to match. Ctrl+Enter accepts all hunks, Esc rejects all of them, and Alt+Up and Alt+Down move between them. The host is told about progress through the events `ReviewUpdated { pending }` and `ReviewFinished { accepted, rejected }`.

Every AI edit goes through this review, whether it comes from the inline box or from a chat tool. You always see what changed, and nothing is written until you decide.

## The inline prompt box

Pressing Ctrl+I opens `InlineAssist` as a Mockaco block above the selection, or above the line with the caret if nothing is selected. It offers six kinds of request: Edit, Fix, Ask, Explain, Document and Tests.

The kinds that change code ask the model for a single fenced code block that replaces the selected region of whole lines. The editor splices that block into the file and opens a review. Ask and Explain instead stream their answer as prose into the box. Each request carries the selected region, a trimmed amount of the surrounding code, and the diagnostics (errors and warnings) inside the region. If the file changes while the reply is being written, the reply is discarded.

You can reach the box with Ctrl+I for Edit, with Ctrl+. for Fix, or from the editor's context menu.

## Chat tools

The agent chat panel can work with code through these tools: `code_editor_list_open_files`, `_read`, `_get_selection`, `_get_diagnostics`, `_propose_edit`, `_replace_file`, `_go_to` and `_save`.

The chat runs tools on a worker thread, but open documents are GPUI objects that live on the user interface thread. To bridge the two, each `TextEditor` registers a request channel for each open path (`ai::tools::register`) and answers requests on the UI thread in `buffer_tools.rs`. A tool waits up to 20 seconds for an answer. Reading returns the live buffer, including unsaved edits. Editing tools only make proposals: they open the inline review and return `awaiting_user_review`. A file can have one pending review at a time.

### Which file a tool works on

A tool called with a `path` works on that file, and finds its open tab under any spelling of the path. Called without one, it works on the file the chat is about, even if that file is closed and another one is open. If the chat is not about a file, it works on the open file when there is exactly one.

### Files that are not open

The tools also work on files you have not opened. `_read` falls back to reading from disk, and its result says `"source": "disk"`. A file that cannot be read is not opened.

With a local project open, `_read`, `_propose_edit`, `_replace_file` and `_go_to` all refuse a closed file outside the project. The code editor has its own check for this, which follows links to the real file. A file from outside that you opened yourself stays usable.

For `_propose_edit`, `_replace_file` and `_go_to`, the file has to be opened first. The most recently created `TextEditor` holds a global "open handler" slot, which it claims in its constructor and releases only if the slot is still its own. The tool asks that editor to open the path in a new tab that does not take focus (`open_new_tab`). Every edit therefore still arrives as an inline review, and your focus is never stolen. A bad proposal is rejected before anything is opened. `_get_diagnostics` does not open files, because a closed file has no language server attached, and its answer says so.

### Writing and checkpoints

The agent never edits files directly. There is deliberately no general filesystem or shell tool, and every edit to text is a plugin tool call that ends in a review. The `code_editor_save` tool then writes an open file to disk as the editor shows it. The chat also offers the engine's whole MCP tool catalogue through `agent_chat_tools::mcp_bridge`, refreshed for each request. Those tools are classified by their MCP annotations, as described in [Agent chat tool permissions](/docs/engine-dev/editor/agent-chat-permissions).

When the agent completes a unit of work on files, it records it as a local commit with a name the AI chooses, using the git tools `git_status`, `git_diff`, `git_log`, `git_commit` and `git_restore` from `agent_chat_tools::git_tools`. Rewinding means reverting to a commit, not restoring a snapshot.

## Context sent with each request

Two pieces of context go with every request, so that you do not have to tell the AI what it is looking at. Both can be configured under Editor Settings → AI → Context.

**Project instructions** (the setting `ai.project_instructions`, default `AGENTS.md`) are files listed relative to the project root. They are read while the request is assembled and added as a system message. Paths outside the project are refused, and because the check compares canonical paths, `..` cannot escape the project. Missing files are skipped silently. Each file is capped at 12,000 characters, so that instructions can never crowd the conversation out when the history is compacted.

**Active editor context** (the setting `ai.active_editor_context`, on by default) names the file open in the active editor panel in a system message. This gives phrases such as "this file" or "the selected code" a meaning without you naming the file.

You can also write `@file` in a prompt to include a file's contents as a fenced block. A line range such as `@file.rs:10-40` includes only those lines. A folder expands to a listing of at most 200 entries, not the text of every file. Each file is capped at `ai::FILE_REFERENCE_MAX_CHARS` (12,000), with a truncation notice that points to `code_editor_read`. Reads stay inside the workspace root, and a reference to anything outside it is reported in the expanded text instead of being read silently.

## Keeping the chat panel responsive

The agent chat panel (`ui_core::app::agent_chat_panel`) does all input and output, and all provider work, away from the thread that draws the interface.

Provider calls, `@file` expansion and tool execution run in an editor task named "Process AI chat request". Its events reach the interface through an unbounded channel. A pump started by `spawn_stream_event_pump` drains the channel in batches, merging text chunks, pacing updates at 16 ms and handling at most 64 events per update.

Chats are saved by the "Save AI chats" task, which processes saves in the order they arrive. Loading also happens in the background. The function `bootstrap_chat_storage` scans every `.pulsar/chats/*.json` file and loads the latest chat, and `load_chat_session` loads a chat you choose from history. Both read and parse on the background executor (in the "Load AI chats" and "Open AI chat" tasks) and then apply the parsed `ChatSessionFile` on the UI thread with `apply_loaded_chat`, which does no input or output. A bootstrap load never replaces a chat that you have already started or one that is in progress.

## Working on Mockaco itself

Mockaco is its own repository. It is pinned by `rev` in three places: `plugins/vendor/code_editor`, `crates/editor/ui_git_manager` and `crates/editor/ui_session_sync`. All three must name the same commit, and that commit must be on Mockaco's main branch.

To try out local edits, you can add a `[patch."https://github.com/Far-Beyond-Pulsar/Mockaco"]` section to the root `Cargo.toml`. Never commit that section, because the workspace would then load on only one machine.

## What is not built

- Inline completions (greyed "ghost text") do not exist. Mockaco renders none, although `mockaco-lsp` can already send the `textDocument/inlineCompletion` request.
- There is no code-action lightbulb or menu. `mockaco-lsp` has code actions, but the view cannot show them, so Ctrl+. currently opens the AI Fix prompt.
- There are no chat tools for hover, definition or references. The language server calls use callbacks on the UI thread, so they would need a reply bridge like `buffer_tools`.
- The replaced lines in a review hunk are shown as plain text without syntax highlighting.
- There is no floating "Ask" or "Edit" button on a selection, although the `SelectionChanged` event exists.
- The selection is not passed to the chat panel automatically. Only the active file is.

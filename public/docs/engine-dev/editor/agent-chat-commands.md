---
title: "Agent chat prompt commands"
description: "A project can ship its own reusable chat commands as Markdown files."
order: 13
---

The agent chat is the panel in the editor where you talk to an AI model about your project. Teams often find themselves typing the same long instructions into it again and again. Prompt commands solve this problem. When a message in the composer (the box where you write a chat message) begins with `/name`, the editor expands it into a prompt template that is stored in the project. Because the templates live with the project, a team can ship reusable prompts in the repository instead of pasting them every time.

![The Agent Chat panel docked beside the level viewport, with the message box at the bottom](/docs/assets/agent-chat-commands/01-composer.webp)

*The Agent Chat panel. Prompt commands are typed into the message box at the bottom, the composer.*

## Where commands live

Each command is a single Markdown file at `.pulsar/commands/<name>.md`, relative to the project root. The file name without its extension is the name of the command. The folder is optional, and a project without it simply has no commands.

```text
.pulsar/commands/
  review-level.md      /review-level  →  "Review this level for …"
  fix-diagnostics.md   /fix-diagnostics
```

## How expansion works

The function `expand_slash_command`, in `crates/editor/ui_core/src/app/agent_chat_panel/commands.rs`, runs when you press Send.

Only a `/word` at the very start of a message counts as a command. A message such as `say /fix later` is ordinary text, and so are a bare `/` and `//x`.

Anything you type after the command name is called the arguments. Every occurrence of the placeholder `$ARGUMENTS` in the template is replaced with that text. A template that does not contain the placeholder ignores the arguments.

The command file is read through a check that compares canonical paths, so a command can never resolve to a file outside the project. Putting `..` in a name does not escape the project folder.

If a message looks like a command but no matching file exists, the message expands to an error note. The editor does not silently send `/name` to the model, because you asked for something specific and should hear that it does not exist. If no project is open, there is nothing to resolve the command against, so the text is sent unchanged.

The expanded text is what the model receives. The chat transcript also shows the expansion, so you can see exactly which template ran.

## What is not built

The editor does not yet suggest or list command names while you type `/`. It also has no way to override a shipped command for a single chat or a single project.

For the rules that decide which actions the chat may take on its own, see [Agent chat tool permissions](/docs/engine-dev/editor/agent-chat-permissions).

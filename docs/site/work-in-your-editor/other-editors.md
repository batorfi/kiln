---
type: Reference
title: Other editors
description: What works in VS Code, JetBrains and Neovim, and what nobody has tried.
parent: Work in your editor
nav_order: 7
tags: [engineer]
minutes: 6
before: KILN beside your editor
status: stable
sources:
  - id: vscode-variables
    title: "Visual Studio Code: Variables reference"
    resource: https://code.visualstudio.com/docs/reference/variables-reference
  - id: vscode-tasks
    title: "Visual Studio Code: Tasks"
    resource: https://code.visualstudio.com/docs/debugtest/tasks
  - id: jetbrains
    title: "IntelliJ IDEA: Built-in macros"
    resource: https://www.jetbrains.com/help/idea/built-in-macros.html
  - id: neovim
    title: "Neovim manual: Command-line mode"
    resource: https://neovim.io/doc/user/cmdline/
---

# Other editors

Every editor that can run a command can use KILN. The same commands that stand behind the tasks for Zed work everywhere. Only the button **Open in Zed** has no counterpart: elsewhere you press **Copy** and paste file and line.

> **Careful.** We have tried Zed and the plain terminal. What stands here for the others follows from their documentation and from KILN's commands. Nobody has tried it in these editors yet. If something is wrong, [tell us](https://github.com/batorfi/kiln/issues).

## What works where

| | Zed | Others |
|---|---|---|
| The commands in the terminal of the editor | yes | yes |
| Tasks with a key | copied from KILN | you write them, as below |
| Open a place from KILN | with a click | copy file and line |
| The assistant asks KILN | yes | if it can use MCP servers |
| Knowledge as a folder | yes | yes |

## The five commands

Run them in the folder of your project:

```sh
kiln here needs
kiln here status
kiln here gate
kiln here ask src/hours.ts:41
kiln here known src/hours.ts
```

And for the Feed, with the first and the last line:

```sh
kiln feed capture --code src/hours.ts:41-48
```

## VS Code

Put this into `.vscode/tasks.json`. The names in braces are filled in by VS Code:[^vscode-variables]

```json
{
  "version": "2.0.0",
  "tasks": [
    { "label": "KILN: what waits for me", "type": "process", "command": "kiln", "args": ["here", "needs"] },
    { "label": "KILN: ask about this place", "type": "process", "command": "kiln", "args": ["here", "ask", "${file}:${lineNumber}"] },
    { "label": "Feed KILN", "type": "process", "command": "kiln", "args": ["feed", "capture", "--code", "${file}:${lineNumber}"] }
  ]
}
```

`process` matters: the command then runs without a shell, so a strange file name can't become a command. *Feed KILN* takes the line with the cursor here. Save the file first.

For a key, bind `workbench.action.tasks.runTask` to the label of the task.[^vscode-tasks]

## IntelliJ and the others from JetBrains

Create an entry for each command under **Settings › Tools › External Tools**, with `kiln` as the program. The editor fills in these names:[^jetbrains]

| For | Arguments |
|---|---|
| Ask about this place | `here ask "$FilePath$:$LineNumber$"` |
| What is known | `here known "$FilePath$"` |
| Feed KILN | `feed capture --code "$FilePath$:$SelectionStartLine$-$SelectionEndLine$"` |

The working directory is the folder of the project. You can give each of them a key in the keymap.

## Neovim and Vim

`%` stands for the current file:[^neovim]

```vim
:!kiln here known "%"
```

For a key, this goes into `init.lua`. It hands over a list, so no shell is involved:

```lua
vim.keymap.set("n", "<leader>kq", function()
  vim.system({ "kiln", "here", "ask", vim.fn.expand("%:p") .. ":" .. vim.fn.line(".") })
end)
```

## The assistant in your editor

Most assistants can use tools over the protocol MCP. Allow yours under a name of its own:

```sh
kiln agent allow Cursor --about tea-shop --runs elsewhere
```

With `--yes` KILN shows two texts, one for Zed and one *for most others*. The second begins with `mcpServers`. Where it goes is in the documentation of your assistant. What it may see, and why `--runs` matters, is in [Let Zed's agent ask KILN](./let-zeds-agent-ask-kiln.md).

Claude Code is a case of its own. It has a plugin of KILN, and needs no such text.

[^vscode-variables]: [Visual Studio Code: Variables reference](https://code.visualstudio.com/docs/reference/variables-reference), read on 2027-01-02.

[^vscode-tasks]: [Visual Studio Code: Tasks](https://code.visualstudio.com/docs/debugtest/tasks), read on 2027-01-02.

[^jetbrains]: [IntelliJ IDEA: Built-in macros](https://www.jetbrains.com/help/idea/built-in-macros.html), read on 2027-01-02.

[^neovim]: [Neovim manual: Command-line mode](https://neovim.io/doc/user/cmdline/), read on 2027-01-02.

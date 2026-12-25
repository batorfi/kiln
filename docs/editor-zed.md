# Feed KILN from Zed

Select some lines, press a key, and they are in your Feed with their file, their lines and the commit. Nothing is installed in Zed: it runs one KILN command as a task.

## Set it up

You need a checkout of KILN. Replace `/path/to/kiln` below with its folder, the one that holds `packages`.

**1. The task.** In Zed's command palette run `zed: open tasks`, and add:

```json
[
  {
    "label": "Feed KILN",
    "command": "node",
    "args": [
      "/path/to/kiln/packages/cli/src/main.ts",
      "feed", "capture",
      "--code", "$ZED_FILE:$ZED_ROW",
      "--selected", "$ZED_SELECTED_TEXT"
    ],
    "save": "current",
    "reveal": "no_focus",
    "hide": "on_success"
  }
]
```

If you start KILN with `--host-dir` or `--config-dir`, add the same two to `args`.

**2. A key.** Run `zed: open keymap file`, and add this. Any free key will do.

```json
[
  {
    "context": "Workspace",
    "bindings": {
      "alt-k": ["task::Spawn", { "task_name": "Feed KILN" }]
    }
  }
]
```

Without a key, run `task: spawn` and choose *Feed KILN*.

## What it does

- It feeds whole lines, also when you selected only a part of one.
- It saves the file first. KILN reads the lines from the file, so that the item and the file agree.
- When these lines were changed since the last commit, the item says so.
- The task is offered only while something is selected.
- Zed runs the task in a shell, and puts the selected text in quotes so that the shell runs nothing of it. Keep Zed up to date, and `"command"` and `"args"` apart as above.
- The Feed belongs to you. Nobody else sees the lines until you send them somewhere.

When nothing could be fed, the terminal stays open with the reason:

| It says | Because |
|---|---|
| *save the file first* | the selected text is not in the file as it is saved |
| *this file is in no repository* | there is no commit to name. Feed the whole file with `kiln feed capture --file <path>` |

## Another editor

Any editor that can run a command will do. One that knows the first and last line can say `--code <file>:<first>-<last>` and leave out `--selected`.

The names of Zed's variables and settings are from its documentation of [tasks](https://zed.dev/docs/tasks) and [key bindings](https://zed.dev/docs/key-bindings), read on 2026-12-25.

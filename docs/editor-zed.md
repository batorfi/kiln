# KILN in Zed

Zed can run a command with a key. KILN has one command for each thing you want from it while you read or write code. Nothing is installed in Zed, and KILN changes none of its settings.

| Task | What it does |
|---|---|
| *KILN: what waits for me* | lists what waits for you in the factory of this repository |
| *KILN: state of this repository* | says what each feature does now |
| *KILN: open gate of this branch* | opens the brief of the gate in your browser |
| *KILN: ask about this place* | opens a question in your browser, with the file and line filled in |
| *KILN: what is known about this file* | names its module, what uses it and who works there, and opens the page about it |
| *Feed KILN* | puts the selected lines into your Feed, with their file, lines and commit |

## Set it up

The page **Models & policy › Zed** in KILN, and the command `kiln editor text`, show these texts with the paths of your machine. Copy them from there. Below, `/path/to/kiln` stands for the folder of KILN that holds `packages`.

**1. The tasks.** In Zed's command palette run `zed: open tasks`, and paste:

```json
[
  { "label": "KILN: what waits for me", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "here", "needs"] },
  { "label": "KILN: state of this repository", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "here", "status"] },
  { "label": "KILN: open gate of this branch", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "here", "gate"] },
  { "label": "KILN: ask about this place", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "here", "ask", "$ZED_FILE:$ZED_ROW"], "hide": "on_success" },
  { "label": "KILN: what is known about this file", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "here", "known", "$ZED_FILE"] },
  { "label": "Feed KILN", "command": "node", "args": ["/path/to/kiln/packages/cli/src/main.ts", "feed", "capture", "--code", "$ZED_FILE:$ZED_ROW", "--selected", "$ZED_SELECTED_TEXT"], "save": "current", "reveal": "no_focus", "hide": "on_success" }
]
```

If you start KILN with `--host-dir` or `--config-dir`, each task needs the same two in `args`. The page and the command above add them.

**2. Keys, if you like.** Run `zed: open keymap file`, and add this. Any free keys will do.

```json
[
  {
    "context": "Workspace",
    "bindings": {
      "alt-k": ["task::Spawn", { "task_name": "Feed KILN" }],
      "alt-n": ["task::Spawn", { "task_name": "KILN: what waits for me" }],
      "alt-q": ["task::Spawn", { "task_name": "KILN: ask about this place" }]
    }
  }
]
```

Without a key, run `task: spawn` and choose the task.

**3. Start KILN.** The tasks that open a page need `kiln workshop start` to run. Open the address that it prints once in your browser. After that the browser knows KILN.

## Which factory it is

KILN finds the factory from the folder that is open in Zed. A second working copy of the same repository is recognised.

| It says | What to do |
|---|---|
| *Two factories work on this repository.* | add `"--factory", "<name>"` to `args` of the task |
| *KILN does not know this repository.* | explore it in KILN, or make a factory of it with `kiln init` |
| the same, and you know that KILN has it | this folder is another clone. Name it once under **Models & policy › Zed › Your copies** |
| *KILN is not running, so the page cannot open.* | `kiln workshop start` |

*The open gate of this branch* goes by names: a branch `late-fees`, `anna/late-fees` or `012-late-fees` belongs to the feature *Late fees*. On the factory's own branch, `kiln/<factory>`, KILN looks at all its features.

No task decides anything. Gates are decided in the browser or in the terminal.

## Open a place from KILN

Findings in a gate brief, statements in Explore and pages about code have *Open in Zed*. If the lines have changed since KILN read them, it says so first. Places from knowledge open in your copy, places from a gate in the factory's copy.

## Let Zed's agent ask KILN

Zed's agent can ask KILN who is working on a path, what the knowledge base says, and which module a file belongs to. It can only read. You allow it first, and say what it may ask about and where its model runs:

```sh
node /path/to/kiln/packages/cli/src/main.ts agent allow Zed --about billing --runs elsewhere
```

The page **Models & policy › Other agents** does the same. Both then show the text for Zed's settings.

## Feed KILN

- It feeds whole lines, also when you selected only a part of one.
- It saves the file first. KILN reads the lines from the file, so that the item and the file agree.
- When these lines were changed since the last commit, the item says so.
- The task is offered only while something is selected.
- The Feed belongs to you. Nobody else sees the lines until you send them somewhere.

When nothing could be fed, the terminal stays open with the reason:

| It says | Because |
|---|---|
| *save the file first* | the selected text is not in the file as it is saved |
| *this file is in no repository* | there is no commit to name. Feed the whole file with `kiln feed capture --file <path>` |

## Knowledge in Zed

A knowledge base is a folder of Markdown, so Zed opens it as it is. For links such as `[[Retries]]` it needs an extension.

1. In KILN: *Knowledge*, then *Read these pages in Zed*. Or `kiln wiki for-zed` in a terminal, which shows what it would add, and adds it with `--yes`.
2. KILN adds one file with settings, and only where there is none. It changes no page and commits nothing.
3. In Zed, install *Markdown Oxide* with `zed: extensions`. It is made by Felix Zeller, not by KILN or Zed. KILN has not tried it in Zed yet.

## Another editor

Any editor that can run a command will do. The commands are the ones in `args`, and they work in a plain terminal too. For the Feed, an editor that knows the first and last line can say `--code <file>:<first>-<last>` and leave out `--selected`.

Zed runs a task in a shell, and puts names and selected text in quotes so that the shell runs nothing of them. Keep Zed up to date, and `"command"` and `"args"` apart as above.

The names of Zed's variables and settings are from its documentation of [tasks](https://zed.dev/docs/tasks) and [key bindings](https://zed.dev/docs/key-bindings), read on 2026-12-26.

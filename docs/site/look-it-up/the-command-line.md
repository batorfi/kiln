---
type: Reference
title: The command line
description: All commands of KILN in eleven groups, made from KILN itself, and the words that many of them share.
parent: Look it up
nav_order: 1
tags: [user, commands]
minutes: 3
status: stable
---

# The command line

KILN has 284 commands. You need about ten of them, and they stand in [The terminal](../use-kiln-every-day/the-terminal.md). Everything else you look up here, or in the terminal:

```sh
kiln help
kiln help gate
kiln gate approve --help
```

| Group | What for | Commands |
|---|---|---|
| [Every day](./the-command-line/now.md) | See what happens, what waits for you, and watch a step while it works. | 15 |
| [Gates and features](./the-command-line/gate.md) | Read what waits at a gate, comment on it and decide. Lead a feature on when it stands still. | 32 |
| [The roadmap](./the-command-line/roadmap.md) | Plan what comes next, and keep ideas that could become features. | 25 |
| [Concepts and foundations](./the-command-line/concepts.md) | Write concepts, and approve the brief, the constitution, the charter and the design system. | 47 |
| [Knowledge, notes and the Feed](./the-command-line/knowledge.md) | Ask and extend the knowledge base. Keep notes on your bench, and give KILN something to read. | 34 |
| [Research](./the-command-line/research.md) | Let an agent look into a question, with sources, and approve its plan first. | 25 |
| [Spikes](./the-command-line/spike.md) | Try something out in a copy of the project that is thrown away afterwards. | 22 |
| [Existing code](./the-command-line/explore.md) | Look into code that you don't know, and scan a project before KILN works in it. | 21 |
| [Teams](./the-command-line/team.md) | Found or join a team, share out the work, and ask each other. | 19 |
| [Health, costs and the record](./the-command-line/health.md) | See whether everything is in order, where time and money went, and what was decided. | 17 |
| [Set up and run KILN](./the-command-line/setup.md) | Begin, start and update KILN, and say what other programs may do. | 27 |

## How a line is written

| | |
|---|---|
| `<name>` | You put your own word here, without the brackets |
| `[--note <text>]` | You can leave it out |
| `approve\|reject` | One of them |
| `…` or `...` | More of the same |

## Words that many commands share

| Option | What it does |
|---|---|
| `--in <factory>` | Which factory is meant, by its name. You need it only if you have several |
| `--store <dir>` | The same by its folder, mostly for scripts |
| `--yes` | Doesn't ask once more |
| `--json` | The answer for a program |
| `--by human@<name>` | Who does it. Commands that are made for scripts want to know |
| `--host-dir`, `--config-dir` | Another workshop than the usual one |

## What a command answers to a script

It ends with **0** if it did what you asked, and with another number if it didn't. Then it says why in the terminal. Commands with `--json` write one object that you can read on.

## When an AI assistant types

KILN knows when Claude Code runs a command. What is marked as *yours* it then only **prepares**, and you [confirm it](../connect-other-services/claude-code.md#prepared-is-not-done) in a terminal of your own.

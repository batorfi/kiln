---
type: Guide
title: The terminal
description: The commands for a usual day, how to find the others, and how scripts can read the answers.
parent: Use KILN every day
nav_order: 2
tags: [engineer]
minutes: 6
before: The pages in the browser
status: stable
---

# The terminal

What you can do in the browser you can nearly always do in the terminal as well. Both use the same rules and write into the same record. Use what is nearer.

KILN knows from the folder in which you are which project you mean. So go into your project first.

## For a usual day

```sh
kiln now
kiln needs
kiln watch
```

`now` shows where each feature is and whose turn it is. `needs` shows what waits for you. `watch` shows what a step is doing, and ends with Ctrl and C. The step goes on.

## At a gate

```sh
kiln gate read
kiln gate comment FR-003 "What if it is a holiday?"
kiln gate revise
```

`read` shows the document that waits for you, by its parts. You comment on a part by its name, here on the requirement FR-003, and send it back. Or you approve:

```sh
kiln gate approve
```

Long documents are easier to read in the browser. For a short answer the terminal is quicker.

## Put something down

```sh
kiln feed capture --text "Can guests book the window table?"
kiln note add --text "Saturdays: eleven calls while the shop was full"
```

The first goes into your [Feed](./the-bench-and-the-feed.md), the second into your notebook.

## Find the others

There are many more, and nobody knows them all by heart. [The command line](../look-it-up/the-command-line.md) has all of them. `kiln` with `--help` behind it lists them, and a command that misses something says how it is used.

## Several factories

If two factories work on one project, or you are in another folder, name the one that you mean:

```sh
kiln now --in tea-shop
```

## For scripts

Many commands that only read can answer as JSON:

```sh
kiln now --json
```

> **Careful.** A script can read and report. Don't let it approve gates. KILN writes your name below each decision, and nobody will have made it.

KILN also refuses some commands if an AI agent calls them, above all those that decide. [Gates and decisions](../the-key-concepts/gates-and-decisions.md) says why.

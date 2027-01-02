---
type: Explanation
title: The system at a glance
description: The processes, the packages and the places on disk, and who may use whom.
parent: The architecture
nav_order: 1
tags: [engineer, architecture]
minutes: 6
status: stable
---

# The system at a glance

KILN is a TypeScript program for Node, without a build step. While it works, each factory has **one process that owns it**. The browser, the terminal and other agents only send that process requests.

![Three ways in, the browser, the terminal and another agent, lead to the owner of a factory, which is one process. The owner uses four things: its store, a SQLite file with state and record; the copy of your project, in git; the knowledge base, in git; and models, on this Mac or elsewhere.](../pictures/the-system-at-a-glance.svg)

## One owner for each factory

The owner opens the store, runs the steps and serves the pages. A second one is refused: a small lock in SQLite says who owns the store, and deciding about it is a single transaction. If the owner died, the next one takes over.

Commands reach it through a Unix socket that only your user account may open. The browser reaches it over HTTP on `127.0.0.1`. Commands that only read, such as `kiln record show`, open the store themselves, and work when no owner runs.

With `kiln workshop start`, one process watches over the owners of all factories and gives them one address.

## The packages

The code lies in `kiln/packages`. Each package has a list of the others that it may use, and a check fails the build if one is used that isn't on it.

| Package | What it does | Uses |
|---|---|---|
| `contracts` | Types, the flow, the kinds of events. No input or output | nothing |
| `record` | Reads settings, checks events and files | `contracts` |
| `durable` | The core: store, gates, steps, the way of a feature | `record` |
| `lane` | One model at a time, and what is in memory | `durable` |
| `workers` | The conversation with a model, and its tools | `lane` |
| `director`, `knowledge`, `scan`, `bench`, `explore`, `team` | One subject each: roadmap, knowledge, existing code, notes and research, looking into foreign code, the team space | the ones above |
| `workshop` | The work on branches: copies, commits, pull requests | the ones above |
| `server` | HTTP, views, health, insights | the ones above |
| `cli` | The commands. Here everything is put together | almost all |
| `web` | The pages in the browser. Plain JavaScript | only what `server` sends |

The table is simplified. The exact rules stand in `kiln/checks/boundaries.json`.

Two consequences matter. **The core knows no model**: `durable` can't import `workers`, so the code that guards your decisions doesn't depend on anything a model does. And **each outside library has one door**: only `durable` may use the library for durable tasks, only `workers` the one for models, only `record` the one for YAML.

## Few dependencies

There are four, each with a fixed version: a library for durable tasks, its companion for models, a small one that both need, and one for YAML. They bring more with them, about ninety packages in all. Storage is the SQLite inside Node.

## Where things are

| Place | What is in it |
|---|---|
| The store of a factory | State and record, in one SQLite file |
| The settings | YAML and Markdown that you can read, compare and put into git |
| The knowledge base | Markdown in a git repository of its own |
| The copy of your project | A git worktree for the work, apart from your own folder |

Everything of yours is usually in `~/kiln`, and the program is in `~/.local/share/kiln`. So an update never touches your work.

## What we decided against

- **A server for a team.** It would be simpler to share, and it would hold everybody's code and decisions. Teams share [a git repository](../work-as-a-team/how-teams-work-with-kiln.md) instead.
- **A port for the commands.** Any program can knock at a port. The socket belongs to your user account.
- **A framework for the pages.** They have no build step and load nothing from elsewhere. We write more by hand for that.
- **Many services.** One process can save a decision and its record in one transaction. Several can't, without much more machinery.

> **Careful.** KILN is made for macOS and measured only there. The SQLite inside Node is still marked as experimental in the versions that KILN supports. A test watches the behaviour that KILN relies on.

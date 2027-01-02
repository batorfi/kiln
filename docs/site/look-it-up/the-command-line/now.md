---
type: Reference
title: Commands for every day
description: See what happens, what waits for you, and watch a step while it works.
parent: The command line
nav_order: 1
tags: [user, commands]
minutes: 3
status: stable
---

# Commands for every day

See what happens, what waits for you, and watch a step while it works.

15 commands, made from KILN itself. What they are about: [Needs you, and watching a step](../../use-kiln-every-day/needs-you-and-watching-a-step.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln now

<span class="k-mark reads">reads</span> Where each feature is, whose turn it is, and since when.

```text
kiln now [--in <factory>|--store <dir>] [--json]
```

## kiln needs

<span class="k-mark reads">reads</span> What waits for you, in the order to look at it.

```text
kiln needs [--in <factory>] [--json]
kiln needs --store <dir> [--order default|oldest-first|teammates-first|by-factory]
```

- `kiln needs [--in <factory>] [--json]`: what waits for you, in words, in every factory of your workshop.
- `kiln needs --store <dir> …`: the same of one factory, for scripts.

## kiln status

<span class="k-mark reads">reads</span> How the factory is.

```text
kiln status --store <dir>
```

The same workshop/factory projection the browser's live view shows.

## kiln factories

<span class="k-mark reads">reads</span> What each factory builds, and where features meet.

```text
kiln factories [--meetings] [--json]
kiln factories --no-warning <file or folder> [--undo] --in <factory> it needs no warning in this project any more; --undo takes that back
```

- `kiln factories [--meetings] [--json]`: what each factory builds; with `--meetings`, which files two features change, and who waits for whom.

- With `--no-warning`: <span class="k-mark yours">yours</span> `--no-warning` needs no warning in this project any more.

## kiln watch

<span class="k-mark reads">reads</span> What a step does now, and what it did.

```text
kiln watch [--step <number>] [--lines read|changed|ran] [--all] [--once] [--json]
```

What a step does now, and what it did. `--all`: every word. `--once`: what is there, and no more.

## kiln watch say

<span class="k-mark yours">yours</span> Tells the step that works: `"<words>"`.

```text
kiln watch say "<words>" [--step <number>]
```

It reads them before its next reply.

## kiln watch stop

<span class="k-mark yours">yours</span> Stops the step that works. What is finished stays, and the feature stands still until you say how it goes on.

```text
kiln watch stop [--step <number>] [--yes]
```

Stops it. What is finished stays, and you say how it goes on.

**Costs:** a reply that is under way may still be paid for.

## kiln watch keep

<span class="k-mark yours">yours</span> KILN keeps the text of steps for … days.

```text
kiln watch keep [<days>] [--yes]
```

How long the text of steps is kept, 0 to 90 days.

- Without more words: <span class="k-mark reads">reads</span> How long KILN keeps the text of steps.

**Deletes:** the text of steps that is older than that.

## kiln here needs

<span class="k-mark reads">reads</span> What waits for you in the factory of this folder.

```text
kiln here needs
```

## kiln here status

<span class="k-mark reads">reads</span> What the features of this folder's factory do now.

```text
kiln here status
```

What its features do now.

## kiln here known

<span class="k-mark reads">reads</span> The module of a file, and its page.

```text
kiln here known <file>
```

The module of this file, and its page in the browser.

## kiln here gate

<span class="k-mark">keeps</span> Opens the open gate of this branch in the browser.

```text
kiln here gate
```

The open gate of this branch, opened in the browser.

## kiln here ask

<span class="k-mark">keeps</span> Opens a question about a place in the code in the browser.

```text
kiln here ask <file:line>
```

Opens a question about this place in the browser.

## kiln notify set

<span class="k-mark yours">yours</span> Changes which notices you get.

```text
kiln notify set --store <dir> --person <actor> --gates <key,key,…>
```

Which gate kinds should actively notify this person — information only.

## kiln confirm

<span class="k-mark yours">yours</span> Carries out a step that was prepared.

```text
kiln confirm [--list] [--all]
kiln confirm <number> [--drop]
```

- `kiln confirm [--list] [--all]`: what Claude Code prepared and what waits for you. `--all`: also what ended.
- `kiln confirm <number> [--drop]`: shows it, asks you, and carries it out. `--drop` throws it away.

Every one takes `--host-dir` and `--json`.

- With `--list`: <span class="k-mark reads">reads</span> The prepared steps that wait for you.

## For several of them

- all: [`--factory <name>`] [`--host-dir <dir>`] [`--config-dir <dir>`] a factory or explore space, where there are several
- Exit: 0 done, 1 refused, 2 wrong use, 3 the factory does not run.
- all: [`--host-dir <dir>`] [`--config-dir <dir>`]
- all: [`--in <factory>`|`--store <dir>`] [`--host-dir <dir>`] [`--config-dir <dir>`]

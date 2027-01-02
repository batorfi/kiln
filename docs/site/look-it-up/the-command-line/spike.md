---
type: Reference
title: Commands for spikes
description: Try something out in a copy of the project that is thrown away afterwards.
parent: The command line
nav_order: 7
tags: [user, commands]
minutes: 5
status: stable
---

# Commands for spikes

Try something out in a copy of the project that is thrown away afterwards.

22 commands, made from KILN itself. What they are about: [The bench and the Feed](../../use-kiln-every-day/the-bench-and-the-feed.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln spike list

<span class="k-mark reads">reads</span> The spikes.

```text
kiln spike list [--all] | show <spike or command> | commands <spike>
```

## kiln spike show

<span class="k-mark reads">reads</span> One spike, or one of its commands.

```text
kiln spike list [--all] | show <spike or command> | commands <spike>
```

## kiln spike commands

<span class="k-mark reads">reads</span> What was run in a spike.

```text
kiln spike list [--all] | show <spike or command> | commands <spike>
```

## kiln spike report

<span class="k-mark reads">reads</span> The report of a spike, every number looked up again.

```text
kiln spike report <spike>
```

With every figure looked up again.

## kiln spike branches

<span class="k-mark reads">reads</span> Branches that spikes left.

```text
kiln spike branches | forget <spike> [--yes]
```

## kiln spike measure

<span class="k-mark">keeps</span> Writes down a measurement: `"<name>"`.

```text
kiln spike measure <spike> "<name>" <value> [--unit <unit>] --from <command>
```

`<value>`: as it stands in the output, or time, or exit.

## kiln spike start

<span class="k-mark yours">yours</span> Begins a spike: `"<question>"`. It gets a copy of the project.

```text
kiln spike start "<question>" --judged-by "<how the answer is recognised>" --store <dir> [--minutes 90] [--name <branch>] [--for <candidate>]
```

## kiln spike ask

<span class="k-mark yours">yours</span> An agent works on: `"<task>"`.

```text
kiln spike ask <spike> "<task>" --store <dir> [--yes] [--wait]
```

An agent works on it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln spike steer

<span class="k-mark yours">yours</span> Tells the agent of `<spike>`: `"<text>"`.

```text
kiln spike steer <spike> "<text>"
```

## kiln spike run

<span class="k-mark yours">yours</span> Runs a command in the copy of the spike `<spike>`.

```text
kiln spike run <spike> [--times <n>] [--limit <minutes>] [--env <NAME>]... [--store <dir>] -- <command>
```

## kiln spike allow

<span class="k-mark yours">yours, in a terminal</span> Allows the command `<command>`, after you have read it.

```text
kiln spike allow <command> [--again]
```

`--again`: the same words, for the rest of this spike.

## kiln spike refuse

<span class="k-mark yours">yours</span> Refuses the command `<command>`.

```text
kiln spike refuse <command> [--because "<text>"]
```

## kiln spike clear

<span class="k-mark yours">yours</span> Says that the output of `<command>` holds no secret.

```text
kiln spike clear <command>
```

Its output holds no secret.

## kiln spike extend

<span class="k-mark yours">yours</span> The spike `<spike>` gets `--minutes` more minutes.

```text
kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
```

## kiln spike pause

<span class="k-mark yours">yours</span> Pauses the spike `<spike>`.

```text
kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
```

## kiln spike resume

<span class="k-mark yours">yours</span> The spike `<spike>` goes on.

```text
kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
```

## kiln spike stop

<span class="k-mark yours">yours</span> Stops the spike `<spike>`.

```text
kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
```

## kiln spike conclude

<span class="k-mark yours">yours</span> Ends the spike `<spike>` with the answer `--answer`. The keeper drafts the report.

```text
kiln spike conclude <spike> --answer yes|no|partly --store <dir>
```

The keeper drafts the report; `--no-model`: from the record alone, without `--store`.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln spike abandon

<span class="k-mark yours">yours</span> Gives up the spike `<spike>`.

```text
kiln spike abandon <spike> --because "<text>" [--yes]
```

## kiln spike hand-on

<span class="k-mark yours">yours</span> Hands the spike `<spike>` to `--to`.

```text
kiln spike hand-on <spike> --to <member> [--outputs] [--yes]
```

Pushes its branch to the team's repository; `--outputs`: what its runs printed goes along.

[`--not-secret <finding>`]...                     a line that was taken for a secret and is none.

**Sends:** its branch, to the repository of the team.

## kiln spike take

<span class="k-mark yours">yours</span> Goes on with the spike … of a colleague.

```text
kiln spike take [<spike>] --store <dir> [--minutes 90]
```

Goes on with one that was handed to you; without a name: which there are.

- Without more words: <span class="k-mark reads">reads</span> The spikes that colleagues handed to you.

## kiln spike forget

<span class="k-mark yours">yours</span> Forgets the spike `<spike>`.

```text
kiln spike branches | forget <spike> [--yes]
```

**Deletes:** its folder, its branch and its measurements.

## For several of them

- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]

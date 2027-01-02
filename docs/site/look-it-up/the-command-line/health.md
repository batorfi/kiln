---
type: Reference
title: Commands for health, costs and the record
description: See whether everything is in order, where time and money went, and what was decided.
parent: The command line
nav_order: 10
tags: [user, commands]
minutes: 4
status: stable
---

# Commands for health, costs and the record

See whether everything is in order, where time and money went, and what was decided.

17 commands, made from KILN itself. What they are about: [Insights and health](../../use-kiln-every-day/insights-and-health.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln health

<span class="k-mark reads">reads</span> What is wrong in the workshop.

```text
kiln health [--host-dir <path>] [--json]
```

## kiln health bundle

<span class="k-mark yours">yours</span> Writes what helps to find a mistake in this workshop into a file.

```text
kiln health bundle [--out <path>] [--host-dir <path>] [--config-dir <path>]
```

## kiln health ack

<span class="k-mark yours">yours</span> You know about `<signal-id>`. It stays on the list, and quiet.

```text
kiln health ack <signal-id> [--host-dir <path>] [--by <actor>]
```

## kiln health snooze

<span class="k-mark yours">yours</span> `<signal-id>` is quiet for `--for`.

```text
kiln health snooze <signal-id> --for <duration> [--host-dir <path>] [--by <actor>]
```

## kiln insights

<span class="k-mark reads">reads</span> What the record says in numbers.

```text
kiln insights [gates|time|models|judges] [--in <factory>|--store <dir>] [--days 30|90|365|0] [--cases <name>] [--host-dir <dir>] [--config-dir <dir>]
```

`--cases` lists what is behind a number, as `--cases` "Code review". `--days` 0 counts everything. KILN changes nothing because of a number.

## kiln record show

<span class="k-mark reads">reads</span> The record of a feature.

```text
kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
```

## kiln record at

<span class="k-mark reads">reads</span> A factory as it was at a moment.

```text
kiln record at <entry|"18 Dec 03:12"> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

A factory as it was. With a time and neither `--in` nor `--store`: every factory of the workshop.

## kiln record why

<span class="k-mark reads">reads</span> What led to an entry of the record.

```text
kiln record why <entry> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

What led to an entry.

## kiln record status

<span class="k-mark reads">reads</span> How long the record is and whether it is whole.

```text
kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
```

## kiln record verify

<span class="k-mark reads">reads</span> Whether nobody changed the record.

```text
kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
```

## kiln record archive-show

<span class="k-mark reads">reads</span> An older part of the record.

```text
kiln record archive-show --store <dir> --archive <name|path> [--verify yes] [--kind header|doc|task|event|text]
```

## kiln record rebuild-log

<span class="k-mark yours">yours</span> Writes the log of the record anew.

```text
kiln record rebuild-log --store <dir> --run <feature> [--out <file>]
```

## kiln trace export

<span class="k-mark reads">reads</span> Whether traces are sent to a program on this machine.

```text
kiln trace export [--to 127.0.0.1:<port>] [--off] [--again] [--yes] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]
```

Sends the traces of a factory to a program on this machine: shown first, then asked. Without an option: how it stands.

- With `--to`: <span class="k-mark yours">yours</span> Changes whether traces of a factory are sent to a program on this machine.
- With `--off`: <span class="k-mark yours">yours</span> Changes whether traces of a factory are sent to a program on this machine.
- With `--again`: <span class="k-mark yours">yours</span> Changes whether traces of a factory are sent to a program on this machine.
- With `--yes`: <span class="k-mark yours">yours</span> Changes whether traces of a factory are sent to a program on this machine.

## kiln trace keep

<span class="k-mark reads">reads</span> How long KILN keeps which step used which tool.

```text
kiln trace keep [--days <number>] [--yes] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]
```

How long KILN keeps when each step used which tool.

- With `--days`: <span class="k-mark yours">yours</span> KILN keeps for `--days` days which step used which tool.

## kiln check

<span class="k-mark reads">reads</span> Whether KILN itself is in order.

```text
kiln check […]… [--json]
```

## kiln check config

<span class="k-mark reads">reads</span> Whether the settings are in order.

```text
kiln check config --apply --store <dir> [--by <actor>] [--config-dir <dir>]
kiln check config --dir <path> [--json]
```

- `kiln check config --apply --store <dir> …`: commits config.changed/agent.version-changed for every file changed since the record's last word on it.
- `kiln check config --dir <path> [--json]`: check a kiln.config/-shaped tree other than the repository root's.

- With `--apply`: <span class="k-mark yours">yours</span> The changed settings and agent files count from now on.

## kiln check model

<span class="k-mark yours">yours</span> Tries the model `<id>`.

```text
kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]
```

A real round trip, commits model.checked.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

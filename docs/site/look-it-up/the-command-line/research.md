---
type: Reference
title: Commands for research
description: Let an agent look into a question, with sources, and approve its plan first.
parent: The command line
nav_order: 6
tags: [user, commands]
minutes: 5
status: stable
---

# Commands for research

Let an agent look into a question, with sources, and approve its plan first.

25 commands, made from KILN itself. What they are about: [The bench and the Feed](../../use-kiln-every-day/the-bench-and-the-feed.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln research list

<span class="k-mark reads">reads</span> The researches.

```text
kiln research list --store <dir>
```

## kiln research status

<span class="k-mark reads">reads</span> How far a research is.

```text
kiln research status [<id>] [--store <dir>]
```

## kiln research show

<span class="k-mark reads">reads</span> What a research found.

```text
kiln research show <id>
```

## kiln research read

<span class="k-mark reads">reads</span> The page of a research.

```text
kiln research read <id> --store <dir> [--part <part>] [--version <n>]
```

## kiln research diff

<span class="k-mark reads">reads</span> What changed on the page of a research.

```text
kiln research diff <id> --store <dir> [--from <n>]
```

## kiln research plan

<span class="k-mark reads">reads</span> The plan of a research.

```text
kiln research plan <id> --store <dir> [--edit] [--again "what shall be different"]
kiln research plan <id> --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--no-web]
```

- `kiln research plan <id> --store <dir> …`: shows it; with options, changes it.

- With `--again`: <span class="k-mark yours">yours</span> The agent makes another plan: `--again`.
- With `--edit`: <span class="k-mark yours">yours</span> Changes the plan of the research `<id>`.
- With `--note`: <span class="k-mark yours">yours</span> Changes the plan of the research `<id>`.
- With `--path`: <span class="k-mark yours">yours</span> Changes the plan of the research `<id>`.
- With `--web`: <span class="k-mark yours">yours</span> Changes the plan of the research `<id>`.
- With `--no-web`: <span class="k-mark yours">yours</span> Changes the plan of the research `<id>`.

## kiln research comment

<span class="k-mark">keeps</span> Writes a comment on a part of the page.

```text
kiln research comment <id> <part> "…" --store <dir> [--words "…"] [--take-back <n>]
```

## kiln research edit

<span class="k-mark">keeps</span> Puts your words in place of a part of the page.

```text
kiln research edit <id> <part> ["your words"] --store <dir>
```

Without them, in your editor.

## kiln research source

<span class="k-mark">keeps</span> Says what kind of source `<number>` is.

```text
kiln research source <id> <number> <industrial or academic> --store <dir>
```

## kiln research back-to

<span class="k-mark">keeps</span> The page is as it was in version `<version>`.

```text
kiln research back-to <id> <version> --store <dir>
```

## kiln research

<span class="k-mark yours">yours</span> Plans a research: `"question"`.

```text
kiln research "question" --store <dir> [--note <id>]... [--path <file, folder or pattern>]... [--web <address>]... [--no-web]
```

**Sends:** nothing yet. The plan shows what would leave.

## kiln research new

<span class="k-mark yours">yours</span> Begins a research on `"what it is about"`. The agent asks you what is not clear.

```text
kiln research new ["what it is about"] --store <dir> [--question "…"]... [--length short|standard|deep] [--for "who reads it"] [--sources industrial|academic|both] [--web <address>]... [--note <id>]... [--from-concept <name>] [--no-factory] [--without <page>]...
```

Asks for what is missing.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research brief

<span class="k-mark yours">yours</span> Changes what the research `<id>` is about.

```text
kiln research brief <id> --store <dir>
```

With the same options, changes it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research answer

<span class="k-mark yours">yours</span> Answers the agent of the research `<id>`: `"…"`.

```text
kiln research answer <id> ["…"] --store <dir> [--take] [--skip] [--enough]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research approve

<span class="k-mark yours">yours</span> Approves the plan of `<id>`, and the research begins.

```text
kiln research approve <id> --store <dir> [--digest <digest>] [--wait]
```

**Costs:** searches and a model, up to the limit of its length. **Sends:** the search words to the search service, and what is read to the model.

## kiln research confirm

<span class="k-mark yours">yours</span> Confirms the plan of `<id>`, and the research begins.

```text
kiln research confirm <id> --store <dir> [--digest <digest>] [--wait]
```

**Costs:** searches and a model. **Sends:** the search words, and what the plan names.

## kiln research follow-up

<span class="k-mark yours">yours</span> Asks further in the research `<id>`: `"question"`.

```text
kiln research follow-up <id> "question" --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--wait]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research revise

<span class="k-mark yours">yours</span> The agent revises the parts of `<id>` that your comments are about.

```text
kiln research revise <id> --store <dir> [--wait]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research again

<span class="k-mark yours">yours</span> The agent writes once more what `<id>` means for the factory.

```text
kiln research again <id> --store <dir>
```

Writes once more what it means for the factory.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research go-on

<span class="k-mark yours">yours</span> The research `<id>` goes on.

```text
kiln research go-on <id> --store <dir> [--most <dollars>] [--write-now] [--wait]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln research stop

<span class="k-mark yours">yours</span> Stops the research `<id>`.

```text
kiln research stop <id> --store <dir>
```

## kiln research cancel

<span class="k-mark yours">yours</span> Gives up the research `<id>`.

```text
kiln research cancel <id> --store <dir>
```

## kiln research complete

<span class="k-mark yours">yours</span> Completes the research `<id>`. Its page goes into the knowledge base of the workshop.

```text
kiln research complete <id> --store <dir> [--digest <digest>] [--name <page>]
```

## kiln research take-back

<span class="k-mark yours">yours</span> Takes the page of `<id>` out of the knowledge base.

```text
kiln research take-back <id> --store <dir>
```

## kiln research drop

<span class="k-mark yours">yours</span> Drops the research `<id>`.

```text
kiln research drop <id> --store <dir>
```

**Deletes:** all that it found. It cannot be undone.

## For several of them

- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]

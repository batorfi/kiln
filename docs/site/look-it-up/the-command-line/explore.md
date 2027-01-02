---
type: Reference
title: Commands for existing code
description: Look into code that you don't know, and scan a project before KILN works in it.
parent: The command line
nav_order: 8
tags: [user, commands]
minutes: 5
status: stable
---

# Commands for existing code

Look into code that you don't know, and scan a project before KILN works in it.

21 commands, made from KILN itself. What they are about: [Knowledge about your code](../../knowledge-bases/knowledge-about-your-code.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln explore list

<span class="k-mark reads">reads</span> The spaces in which code is explored.

```text
kiln explore list
```

## kiln explore status

<span class="k-mark reads">reads</span> How far a space is read.

```text
kiln explore status [<space>]
```

## kiln explore map

<span class="k-mark reads">reads</span> The modules of the code, or one of them.

```text
kiln explore map [<space>] [<module>]
```

## kiln explore entries

<span class="k-mark reads">reads</span> What enters the program: requests, jobs, events, commands.

```text
kiln explore entries [<space>] [<word>]
```

Lists what enters the program: requests, jobs, events and commands.

## kiln explore hotspots

<span class="k-mark reads">reads</span> Where the code changes most and is most tangled.

```text
kiln explore hotspots [<space>]
```

## kiln explore questions

<span class="k-mark reads">reads</span> Your questions about the code, with the answers.

```text
kiln explore questions [<space>]
```

## kiln explore correct

<span class="k-mark">keeps</span> Corrects a sentence on the page `<page>`.

```text
kiln explore correct [<space>] <page> --replaces "<text>" --with "<text>"
```

## kiln explore keep

<span class="k-mark">keeps</span> Makes the answer `<question>` a page of the space.

```text
kiln explore keep <question> [--as <page>]
```

Makes the answer or trace a page of the knowledge base.

## kiln explore scan

<span class="k-mark yours">yours</span> KILN reads the code and writes its pages.

```text
kiln explore scan [<space>] [--background] [--no-model]
```

Reads the current commit and writes the knowledge base.

- With `--no-model`: <span class="k-mark">keeps</span> Reads the code again, without a model.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln explore open

<span class="k-mark yours">yours</span> Makes a private copy of `<repository>` to explore.

```text
kiln explore open <repository> [--name <name>] [--exclude <folder>]...
```

Makes a private copy and a profile.

**Sends:** a request for the code, if it is kept elsewhere.

## kiln explore ask

<span class="k-mark yours">yours</span> Asks about the code: `"<question>"`.

```text
kiln explore ask [<space>] "<question>"
```

Answers from the code, with each place checked. Only you see it, until you keep it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln explore trace

<span class="k-mark yours">yours</span> Follows an entry of the program, or a line, through the code.

```text
kiln explore trace [<space>] <entry | file:line>
```

Follows one of them to where it ends.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln explore tests

<span class="k-mark yours">yours</span> Runs the tests of the code.

```text
kiln explore tests [<space>] [--setup <command>] [--env <NAME>]... [--yes]
```

Shows the commands; with `--yes`, runs them.

## kiln explore model

<span class="k-mark yours">yours</span> Changes which model reads the code of a space.

```text
kiln explore model [<space>] [<id>] [--allow-remote]
```

## kiln explore forget

<span class="k-mark yours">yours</span> Forgets the question `<question>`.

```text
kiln explore forget <question> | --all
```

**Deletes:** the question with its answer.

## kiln explore remove

<span class="k-mark yours">yours</span> Removes the space `<space>`.

```text
kiln explore remove <space> [--keep-knowledge <folder>] [--yes]
```

**Deletes:** the copy of the code and what was written about it.

## kiln scan status

<span class="k-mark reads">reads</span> How far the scan of the project is.

```text
kiln scan status --store <dir> [--json]
```

## kiln scan report

<span class="k-mark reads">reads</span> What the scan of the project found.

```text
kiln scan report --store <dir> [--repo-path <path> --vault-path <path>] [--json]
```

## kiln scan profile

<span class="k-mark yours">yours</span> Measures the project anew and writes its profile.

```text
kiln scan profile --store <dir> --repo-path <path> --vault-path <path> [--json]
```

## kiln scan correct

<span class="k-mark yours">yours</span> Corrects the profile of the project: `<field>` is `<value>`.

```text
kiln scan correct <field> <value> --store <dir> --by <person> [--json]
```

## kiln scan start

<span class="k-mark yours">yours</span> KILN reads the whole project and writes its pages.

```text
kiln scan start [--estimate-only] --store <dir> --repo-path <path> --vault-path <path> --config-dir <dir> --factory-id <id> --model <id> [--json]
```

- With `--estimate-only`: <span class="k-mark yours">yours</span> Says how long a scan would take, and notes it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## For several of them

- all: [`--by <person>`] [`--home <folder>`] [`--host-dir <folder>`] [`--config-dir <folder>`] [`--json`]

---
type: Reference
title: Commands for concepts and foundations
description: Write concepts, and approve the brief, the constitution, the charter and the design system.
parent: The command line
nav_order: 4
tags: [user, commands]
minutes: 10
status: stable
---

# Commands for concepts and foundations

Write concepts, and approve the brief, the constitution, the charter and the design system.

47 commands, made from KILN itself. What they are about: [Concept engineering](../../concept-engineering.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln concept list

<span class="k-mark reads">reads</span> The concepts and how settled each is.

```text
kiln concept list | map [<name>] --store <dir>
```

## kiln concept map

<span class="k-mark reads">reads</span> How concepts hang together.

```text
kiln concept list | map [<name>] --store <dir>
```

## kiln concept show

<span class="k-mark reads">reads</span> One concept.

```text
kiln concept show <name> --store <dir> [--approved | --version <n>]
```

## kiln concept edit

<span class="k-mark reads">reads</span> Where your draft lies, for your own editor.

```text
kiln concept edit <name> --store <dir>
```

Where your draft is: open it in any editor.

## kiln concept check

<span class="k-mark reads">reads</span> What is missing or unclear in a draft.

```text
kiln concept check <name> --store <dir>
```

## kiln concept diff

<span class="k-mark reads">reads</span> What changed in a concept.

```text
kiln concept diff <name> --store <dir> [--with <version>] [--confirm]
```

- With `--confirm`: <span class="k-mark yours">yours</span> Confirms the differences of `<name>`.

## kiln concept coverage

<span class="k-mark reads">reads</span> Which requirements have a planned feature.

```text
kiln concept coverage --store <dir>
```

Which requirements have a roadmap row, and how settled the concepts behind the rows are.

## kiln concept pinned

<span class="k-mark reads">reads</span> Which versions of the concepts a feature is built from.

```text
kiln concept pinned <feature> --store <dir>
```

Which versions a feature is built from, and which are newer.

## kiln concept differences

<span class="k-mark reads">reads</span> Where merged code and a concept say different things.

```text
kiln concept differences [<difference>] [--all] --store <dir>
```

Where merged code and the concept say different things.

## kiln concept links

<span class="k-mark reads">reads</span> Links from a concept to research that KILN suggests.

```text
kiln concept links [<name>] [--all] [--approve <n> [--digest <digest>] | --turn-down <n> | --bring-back <n>] --store <dir>
```

Lines that would lead from a concept to a research.

- With `--approve`: <span class="k-mark yours">yours</span> Approves the link `--approve`, in a new version of the concept.
- With `--turn-down`: <span class="k-mark yours">yours</span> Turns down the link `--turn-down`.
- With `--bring-back`: <span class="k-mark">keeps</span> Brings back the link `--bring-back`.

## kiln concept start

<span class="k-mark">keeps</span> Begins a draft of `<name>`.

```text
kiln concept start <name> --store <dir> [--from <file> | --note <id> | --concept <name>] [--with-brief] [--departs-from <as-is page>] [--experience]
```

Vision, brief, prd, map, vocabulary, decisions, or a name of your own.

## kiln concept import

<span class="k-mark">keeps</span> Takes a document in as the draft `--as`.

```text
kiln concept import <file> --as <name> --store <dir>
```

A PRD or concept you already have, as a draft.

## kiln concept correct

<span class="k-mark">keeps</span> Puts your words in place of one sentence of `<name>`.

```text
kiln concept correct <name> <idea> --with <text> --store <dir>
```

Your words in place of one sentence; it is not offered again.

## kiln concept accept

<span class="k-mark">keeps</span> Takes suggestions into your draft of `<name>`.

```text
kiln concept accept <name> (<suggestion>... | --all) --store <dir>
kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>] --store <dir>
```

- `kiln concept resolve <difference> revise | propose | accept …`: you decide; KILN changes neither.

## kiln concept take

<span class="k-mark">keeps</span> Brings findings of a research into your draft of `<name>`.

```text
kiln concept take <name> <research> [<finding>...] --store <dir> [--section <heading>]
```

Shows its findings, or brings some in.

## kiln concept talk

<span class="k-mark yours">yours, in a terminal</span> A talk about a concept.

```text
kiln concept talk <name> --store <dir>
```

A conversation (the factory must run).

## kiln concept say

<span class="k-mark yours">yours</span> Says to KILN about `<name>`: `"text"`.

```text
kiln concept say <name> "text" --store <dir>
```

One message (the factory must run).

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln concept write-up

<span class="k-mark yours">yours</span> KILN writes your ideas on `<name>` as finished text.

```text
kiln concept write-up <name> --store <dir> [--section <heading>]
```

Your ideas as finished text, to accept or not.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln concept research

<span class="k-mark yours">yours</span> KILN researches for `<name>`: `"question"`.

```text
kiln concept research <name> "question" --store <dir> [--web <address>]... [--path <pattern>]...
```

Shows a plan (the factory must run).

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln concept opinion

<span class="k-mark yours">yours</span> Another model says what it thinks of your draft of `<name>`.

```text
kiln concept opinion <name> --store <dir> [--model <id>] [--yes] | --last | --take <n>
```

What another model says of your draft: shown first which and where, then asked (the factory must run).

- With `--last`: <span class="k-mark reads">reads</span> What another model said of your draft.
- With `--take`: <span class="k-mark">keeps</span> Takes a remark of the other model into your draft of `<name>`.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** your whole draft, to that model.

## kiln concept as-is

<span class="k-mark yours">yours</span> KILN writes down what the code is today, as a draft.

```text
kiln concept as-is --store <dir> | --from-space <space> [--area <name>] [--measured-only] [--yes]
```

What the code is today, as a draft (the factory must run, unless `--measured-only`).

- With `--measured-only`: <span class="k-mark">keeps</span> Writes down what can be measured of the code today, as a draft.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln concept setup

<span class="k-mark yours">yours</span> Changes which models may work on concepts, and what may leave this machine.

```text
kiln concept setup --store <dir> [--model <id> | --local] [--research off|named|search] [--this-factory-only] [--yes]
```

What may leave this machine.

## kiln concept share

<span class="k-mark yours">yours</span> Puts your draft of `<name>` where everybody of the factory sees it.

```text
kiln concept share <name> --store <dir>
```

Puts the draft in the shared set, as a draft.

## kiln concept approve

<span class="k-mark yours">yours</span> Approves the concept `<name>`.

```text
kiln concept approve <name> --digest <digest> --store <dir> [--interface true|false]
```

## kiln concept owner

<span class="k-mark yours">yours</span> `--to` answers for the concept `<name>` from now on.

```text
kiln concept owner <name> --to <person> --store <dir>
```

## kiln concept drop

<span class="k-mark yours">yours</span> Throws away suggestions, or your draft, of `<name>`.

```text
kiln concept drop <name> (<suggestion>... | --draft) --store <dir>
```

**Deletes:** the suggestions that are named, or the whole draft.

## kiln concept defer

<span class="k-mark yours">yours</span> The requirement `<requirement>` waits.

```text
kiln concept defer <requirement> (--reason <text> | --undo) --store <dir>
```

## kiln concept adopt

<span class="k-mark yours">yours</span> The feature `<feature>` takes newer versions of the concepts from its next step on.

```text
kiln concept adopt <feature> [<concept>...] --reason <text> --store <dir>
```

The feature takes newer versions, from its next step on.

## kiln concept resolve

<span class="k-mark yours">yours</span> Decides what happens where code and concept say different things.

```text
kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>] --store <dir>
```

You decide; KILN changes neither.

## kiln concept compare

<span class="k-mark yours">yours</span> Compares the merged feature `<feature>` with the concepts again.

```text
kiln concept compare <feature> --store <dir>
```

Compares a merged feature again (the factory must run).

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln concept team

<span class="k-mark yours">yours</span> Changes the concepts that the team has in common.

```text
kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>
```

One set for a team (kiln team init | join).

- With `list`: <span class="k-mark reads">reads</span> The concepts that the team has in common.

**Sends:** the team space, to everybody in it.

## kiln concept decline

<span class="k-mark yours">yours</span> KILN does not offer concepts for this code again.

```text
kiln concept decline --store <dir>
```

Do not offer a concept set for this codebase again.

## kiln concept forget

<span class="k-mark yours">yours</span> Forgets the talk about `<name>`.

```text
kiln concept forget <name> --store <dir> [--yes]
```

Deletes the conversation.

**Deletes:** the talk about it.

## kiln brief draft

<span class="k-mark yours">yours</span> A model drafts the product brief.

```text
kiln brief draft --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> [--from <notes-file>] [--vault-path <dir>]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln brief show

<span class="k-mark reads">reads</span> The product brief.

```text
kiln brief show --store <dir> [--vault-path <dir>] [--json]
```

## kiln brief approve

<span class="k-mark yours">yours</span> Approves the product brief.

```text
kiln brief approve --file <path> --interface true|false --store <dir> --vault-path <dir> --config-dir <dir> --by <person> [--json]
```

## kiln constitution draft

<span class="k-mark yours">yours</span> A model drafts the constitution.

```text
kiln constitution draft
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln constitution approve

<span class="k-mark yours">yours</span> Approves the constitution.

```text
kiln constitution approve
```

## kiln charter draft

<span class="k-mark yours">yours</span> A model drafts the experience charter.

```text
kiln charter draft
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln charter approve

<span class="k-mark yours">yours</span> Approves the experience charter.

```text
kiln charter approve
```

## kiln design-system draft

<span class="k-mark yours">yours</span> A model drafts the design system.

```text
kiln design-system draft
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln design-system approve

<span class="k-mark yours">yours</span> Approves the design system.

```text
kiln design-system approve
```

## kiln decision propose

<span class="k-mark yours">yours</span> A model proposes which choices are open.

```text
kiln decision propose --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> --vault-path <dir>
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln decision approve-list

<span class="k-mark yours">yours</span> Approves the list of open choices.

```text
kiln decision approve-list --file <path> --store <dir> --by <person>
```

## kiln decision list

<span class="k-mark reads">reads</span> Open choices and decisions.

```text
kiln decision list [--open | --decided] --store <dir> [--json]
```

## kiln decision show

<span class="k-mark reads">reads</span> One choice or decision, with its reasons.

```text
kiln decision show <choiceId|decisionId> --store <dir> [--json]
```

## kiln decision decide

<span class="k-mark yours">yours</span> Decides a technology question that was proposed.

```text
kiln decision decide <choiceId> --option <text> --consequences <text> --store <dir> --vault-path <dir> --by <person>
```

[`--evidence` note:`<text>` | link:`<url>` | bench:`<ref>`]... [`--binds-constitution --constitution-file <path> --worktree <dir> --config-dir <dir>`].

## For several of them

- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]; a factory that does not run: [`--factory <name>`] [`--vault-path <dir>`]; a draft in an explore space: `--from-space <space>` [`--home <folder>`] in place of `--store`

---
type: Reference
title: Commands for the roadmap
description: Plan what comes next, and keep ideas that could become features.
parent: The command line
nav_order: 3
tags: [user, commands]
minutes: 5
status: stable
---

# Commands for the roadmap

Plan what comes next, and keep ideas that could become features.

25 commands, made from KILN itself. What they are about: [From an idea to a roadmap](../../build-a-product/from-an-idea-to-a-roadmap.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln roadmap rows

<span class="k-mark reads">reads</span> The planned features, in their order.

```text
kiln roadmap rows --store <dir>
```

## kiln roadmap proposals

<span class="k-mark reads">reads</span> Changes to the roadmap that wait for you.

```text
kiln roadmap proposals --store <dir> [--all]
```

Changes to rows that wait for you.

## kiln roadmap evidence

<span class="k-mark reads">reads</span> What speaks for each planned feature, and what against one.

```text
kiln roadmap evidence --store <dir> [--vault-path <dir>] [--json]
```

What speaks for each planned feature, what was learned, and what speaks against one.

## kiln roadmap version

<span class="k-mark reads">reads</span> Earlier versions of the roadmap, and what changed between two.

```text
kiln roadmap version list --store <dir>
kiln roadmap version diff <version-a> <version-b> --store <dir>
```

## kiln roadmap brief

<span class="k-mark yours">yours</span> Replaces what the roadmap is planned for.

```text
kiln roadmap brief show [--config-dir <path>]
kiln roadmap brief edit [--config-dir <path>]
```

- `kiln roadmap brief edit [--config-dir <path>]`: reads new YAML content from stdin; invalid content is refused, the previous content is kept.

- With `show`: <span class="k-mark reads">reads</span> What the roadmap is planned for.

## kiln roadmap row

<span class="k-mark yours">yours</span> Changes one row of the roadmap.

```text
kiln roadmap row add|edit <row-id> --store <dir> --by <actor> [--short <text>] [--deps <id,id,...>] [--pinned true|false] [--serves <requirement,...>]
kiln roadmap row pin|unpin <row-id> --store <dir> --by <actor>
kiln roadmap row move <row-id> up|down --store <dir> --by <actor>
kiln roadmap row drop <row-id> --store <dir> --by <actor> [--because <text>]
kiln roadmap row put-back <row-id> --store <dir> --by <actor>
```

- `kiln roadmap row move <row-id> up|down --store <dir> --by <actor …`: by one place; never above a feature that it needs.
- `kiln roadmap row drop <row-id> --store <dir> --by <actor> …`: what needed it no longer does; it can be put back.

## kiln roadmap shape

<span class="k-mark yours">yours</span> The planner makes a new draft of the roadmap.

```text
kiln roadmap shape --store <dir> --key <k> --model <m> --workspace <w> --tier <t> --session <id>
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln roadmap alternative

<span class="k-mark yours">yours</span> The planner makes an alternative to the draft, as you ask for it.

```text
kiln roadmap alternative <request> --store <dir> --session <id> --by <actor> --model <m> --workspace <w> --tier <t>
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln roadmap ask

<span class="k-mark reads">reads</span> Answers from the record why the roadmap is as it is.

```text
kiln roadmap ask <template-or-question> --store <dir> --session <id> --by <actor> [--model <m> --workspace <w>] [template args as --<name> <value>]
```

- With `--model`: <span class="k-mark yours">yours</span> Asks the planner's model about the roadmap.

## kiln roadmap proposal

<span class="k-mark yours">yours</span> Accepts or declines a proposed change.

```text
kiln roadmap proposal accept|decline <proposal-id> --store <dir> --by <actor>
kiln roadmap proposal accept|reject <proposal-id> --store <dir> --draft <draft-id> --key <k> --by <actor>
```

- `kiln roadmap proposal accept|decline <proposal-id> --store <dir> …`: one of those.

## kiln roadmap correction

<span class="k-mark yours">yours</span> A finding does not count any more.

```text
kiln roadmap correction flag <row-id> --page <page> --because <text> --store <dir> --by <actor>
kiln roadmap correction settle <correction-id> --because <text> --store <dir> --by <actor>
```

- `kiln roadmap correction flag <row-id> --page <page> --because <t …`: a finding speaks against a planned feature; nothing changes, and people see it.
- `kiln roadmap correction settle <correction-id> --because <text> …`: it no longer applies.

- With `flag`: <span class="k-mark">keeps</span> A finding speaks against the planned feature. Nothing changes, and people see it.

## kiln director ask

<span class="k-mark reads">reads</span> Answers from the record what the director did and why.

```text
kiln director ask <template> --store <dir> [--feature <id>] [--gate <key>] [--since <seq>] [--event <id>]
```

## kiln director ask-draft

<span class="k-mark reads">reads</span> Why a draft of the roadmap is as it is.

```text
kiln director ask-draft <draft-id> --store <dir>
```

## kiln director accept

<span class="k-mark yours">yours</span> Accepts the director's proposal `<proposal-id>`.

```text
kiln director accept <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
```

## kiln director reject

<span class="k-mark yours">yours</span> Turns down the director's proposal `<proposal-id>`.

```text
kiln director reject <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
```

## kiln candidate list

<span class="k-mark reads">reads</span> Ideas that could become features.

```text
kiln candidate list [--all]
```

`--all`: merged and closed ones too.

## kiln candidate show

<span class="k-mark reads">reads</span> One idea, with what speaks for it.

```text
kiln candidate show <candidate>
```

## kiln candidate propose

<span class="k-mark">keeps</span> Writes down the idea `--name`.

```text
kiln candidate propose --name "…" --sentence "…" [--assumes "…"]... [--from <note, research or spike>] [--yes]
```

## kiln candidate evidence

<span class="k-mark">keeps</span> Adds what speaks for the idea `<candidate>`.

```text
kiln candidate evidence <candidate> --page <page> | --shared <id> [--says "…"] [--proves <number of an assumption>]... [--yes]
```

## kiln candidate edit

<span class="k-mark">keeps</span> Changes the idea `<candidate>`.

```text
kiln candidate edit <candidate> [--name "…"] [--sentence "…"] [--assumes "…"]... [--drop <number>]... [--unproven <number>]... [--without <page>]... [--yes]
```

## kiln candidate merge

<span class="k-mark yours">yours</span> Puts the idea `<candidate>` into `--into`.

```text
kiln candidate merge <candidate> --into <candidate> [--yes]
```

## kiln candidate close

<span class="k-mark yours">yours</span> Closes the idea `<candidate>`.

```text
kiln candidate close <candidate> --because "…" | reopen <candidate> --because "…"
```

## kiln candidate reopen

<span class="k-mark yours">yours</span> Opens the idea `<candidate>` again.

```text
kiln candidate close <candidate> --because "…" | reopen <candidate> --because "…"
```

## kiln candidate to-roadmap

<span class="k-mark yours">yours</span> Proposes the idea `<candidate>` for the roadmap.

```text
kiln candidate to-roadmap <candidate> [--serves <requirement>]... [--yes]
```

A proposed row that waits for a person.

## kiln candidate to-team

<span class="k-mark yours">yours</span> Proposes the idea `<candidate>` to the team.

```text
kiln candidate to-team <candidate> [--yes]
```

A proposal that the Deciders of the team sign.

**Sends:** the team space, to everybody in it.

## For several of them

- all: `--store <dir>` [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]
- all but list and show need the factory running (`--vault-path <dir>`: its knowledge, for a list without it). Work that belongs to a candidate: kiln note link

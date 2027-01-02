---
type: Reference
title: Commands for teams
description: Found or join a team, share out the work, and ask each other.
parent: The command line
nav_order: 9
tags: [user, commands]
minutes: 4
status: stable
---

# Commands for teams

Found or join a team, share out the work, and ask each other.

19 commands, made from KILN itself. What they are about: [Work as a team](../../work-as-a-team.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln roster show

<span class="k-mark reads">reads</span> Who may do what.

```text
kiln roster show [--config-dir <dir>]
```

## kiln roster grant

<span class="k-mark yours">yours</span> `<person>` gets the role `--role`.

```text
kiln roster grant <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
```

## kiln roster revoke

<span class="k-mark yours">yours</span> `<person>` loses the role `--role`.

```text
kiln roster revoke <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
```

## kiln team shared

<span class="k-mark reads">reads</span> What colleagues shared.

```text
kiln team shared [<id>] [--look]
kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared [<id>]
```

- `kiln team shared [<id>] [--look]`: what members shared; `--look`: fetch first.
- `kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared …`: from your bench (kiln team share `--help`).

## kiln team research

<span class="k-mark yours">yours</span> Tells the team what you look into:

```text
kiln team research say "<words>" [--yes]
kiln team research end <id> | list
kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared [<id>]
```

- `kiln team research say "<words>" [--yes]`: tells the team what you look into. It keeps nobody from anything.
- `kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared …`: from your bench (kiln team share `--help`).

- With `list`: <span class="k-mark reads">reads</span> What colleagues look into.

**Sends:** the team space, to everybody in it.

## kiln team claim

<span class="k-mark yours">yours</span> Makes, renews or releases a claim on a piece of work.

```text
kiln team claim make <team-roadmap-item-id> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim release <claimId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

- With `list`: <span class="k-mark reads">reads</span> Who has claimed which work.

**Sends:** the team space, to everybody in it.

## kiln team request

<span class="k-mark yours">yours</span> Asks a colleague for something, or answers them.

```text
kiln team request send --kind <opinion|required-review|delegated-decider|hand-over> --to <memberId> --feature <id> [--gate <gateId>] [--scope gate|feature] [--expires <ISO>] --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request respond <requestId> --decision <text> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request revoke <requestId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

- With `list`: <span class="k-mark reads">reads</span> What colleagues ask of each other.

**Sends:** the team space, to everybody in it.

## kiln team knowledge

<span class="k-mark yours">yours</span> Publishes the page `--page` to the team.

```text
kiln team knowledge publish --feature <id> --page <pageName> --by <actor> [--vault-path <dir>] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team knowledge check [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

- With `check`: <span class="k-mark reads">reads</span> Whether the pages of the team are in order.

**Sends:** the team space, to everybody in it.

## kiln team roadmap

<span class="k-mark yours">yours</span> Signs or proposes a change to the roadmap of the team.

```text
kiln team roadmap propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team roadmap show <proposalId> [--path <dir>]
kiln team roadmap vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
```

- `kiln team roadmap show <proposalId> [--path <dir>]`: what a vote would sign; signs nothing.

- With `show`: <span class="k-mark reads">reads</span> What a vote on the team's roadmap would sign.

**Sends:** the team space, to everybody in it.

## kiln team rules

<span class="k-mark yours">yours</span> Signs or proposes a change to the rules of the team.

```text
kiln team rules propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team rules vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
```

**Sends:** the team space, to everybody in it.

## kiln team share

<span class="k-mark yours">yours</span> Shares `<note, research or spike>` with the team, signed by you.

```text
kiln team share <note, research or spike> [--yes]
kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared [<id>]
```

- `kiln team share <note, research or spike> [--yes]`: its text goes to the team, signed by you.
- `kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared …`: from your bench (kiln team share `--help`).

**Sends:** the team space, to everybody in it.

## kiln team publish

<span class="k-mark yours">yours</span> Sends to the team what you have signed.

```text
kiln team publish --by <actor> [--message <msg>] [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

**Sends:** the team space, to everybody in it.

## kiln team subscribe

<span class="k-mark yours">yours</span> Fetches what is new from the team.

```text
kiln team subscribe --by <actor> [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

## kiln team init

<span class="k-mark yours">yours</span> Founds a team space.

```text
kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>
kiln team init --member <id> [--remote <address>] [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
```

- `kiln concept team share <name>... | --all …`: one set for a team (kiln team init | join).

## kiln team join

<span class="k-mark yours">yours</span> Joins the team space `<remote>`.

```text
kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>
kiln team join <remote> --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
```

- `kiln concept team share <name>... | --all …`: one set for a team (kiln team init | join).

**Sends:** your key and your name, to the team space.

## kiln team trust

<span class="k-mark yours">yours</span> Says that the team space is the right one.

```text
kiln team trust [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team trust confirm <code> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team trust restore --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

## kiln team members

<span class="k-mark yours">yours</span> Admits somebody to those who decide, or changes who belongs to the team.

```text
kiln team members admit <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team members revoke <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

**Sends:** the team space, to everybody in it.

## kiln team adopt

<span class="k-mark yours">yours</span> Takes `<team-roadmap-item-id>` from the team's roadmap into the factory.

```text
kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor> [--path <dir>] [--config-dir <dir>]
```

## kiln team hand-over

<span class="k-mark yours">yours</span> Hands the gate `<gateId>` to `--to`.

```text
kiln team hand-over <gateId> --to <person> --by <actor> --store <factory-store> [--key <key>]
```

**Sends:** the team space, to everybody in it.

## For several of them

- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]
- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]; a factory that does not run: [`--factory <name>`] [`--vault-path <dir>`]; a draft in an explore space: `--from-space <space>` [`--home <folder>`] in place of `--store`

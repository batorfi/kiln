---
type: Reference
title: Commands for knowledge, notes and the Feed
description: Ask and extend the knowledge base. Keep notes on your bench, and give KILN something to read.
parent: The command line
nav_order: 5
tags: [user, commands]
minutes: 7
status: stable
---

# Commands for knowledge, notes and the Feed

Ask and extend the knowledge base. Keep notes on your bench, and give KILN something to read.

34 commands, made from KILN itself. What they are about: [Knowledge bases](../../knowledge-bases.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln wiki search

<span class="k-mark reads">reads</span> Looks for words in a knowledge base.

```text
kiln wiki search <words> [--vault factory|workshop|team] [--json] [--store <dir>] [--vault-path <dir>] [--config-dir <dir>] [--host-dir <dir>]
```

## kiln wiki read

<span class="k-mark reads">reads</span> A page, with what it is related to.

```text
kiln wiki read <page> [--vault factory|workshop|team] [--store <dir>]
```

The page, with what it is related to.

## kiln wiki questions

<span class="k-mark reads">reads</span> Your questions, with their answers.

```text
kiln wiki questions [<question>] [--store <dir>]
```

Yours, with their answers.

## kiln wiki links

<span class="k-mark reads">reads</span> Links between pages that KILN suggests.

```text
kiln wiki links --store <dir> [--kind <kind>] [--json]
kiln wiki links accept|turn-down|bring-back|remove <number…> --store <dir>
kiln wiki links undo <number> --store <dir>
kiln wiki links look [--yes] [--most <dollars>] [--all] --store <dir>
kiln wiki links stop | go-on [--most <dollars>] | leave --store <dir>
```

- `kiln wiki links --store <dir> [--kind <kind>] [--json]`: the links by meaning that KILN suggests, one after the other: accept, turn down, later.
- `kiln wiki links undo <number> --store <dir>`: takes the last decision on it back, with all that was decided in the same step.
- `kiln wiki links look …`: reads the knowledge base and looks for new links: says the size, the model and the cost, then asks.
- `kiln wiki links stop | go-on …`: all of these also take `--vault` factory|workshop and `--by <actor>`.

- With `accept`: <span class="k-mark yours">yours</span> Accepts the links.
- With `turn-down`: <span class="k-mark yours">yours</span> Turns down the links.
- With `bring-back`: <span class="k-mark yours">yours</span> Brings back the links.
- With `remove`: <span class="k-mark yours">yours</span> Removes the links.
- With `undo`: <span class="k-mark yours">yours</span> Takes back what was decided on link.
- With `look`: <span class="k-mark yours">yours</span> KILN reads the knowledge base and looks for new links.
- With `stop`: <span class="k-mark yours">yours</span> Ends the search for links.
- With `go-on`: <span class="k-mark yours">yours</span> The search for links goes on.
- With `leave`: <span class="k-mark yours">yours</span> Gives up the search for links.

## kiln wiki findings

<span class="k-mark reads">reads</span> What is wrong in a knowledge base.

```text
kiln wiki findings --store <dir>
kiln wiki findings --resolve <id> --store <dir> --by <actor>
kiln wiki findings --links --store <dir>
kiln wiki findings --link <id>|all [--to <page>] [--remove] --store <dir> --by <actor>
kiln wiki findings --unlink <id> --store <dir> --by <actor>
```

- `kiln wiki findings --links --store <dir>`: the links to look at, with what would change.
- `kiln wiki findings --link <id>|all …`: sets a link right: as shown, to a page you name, or without the link.
- `kiln wiki findings --unlink <id> --store <dir> --by <actor>`: takes that back.

- With `--resolve`: <span class="k-mark yours">yours</span> Settles the finding `--resolve`.
- With `--link`: <span class="k-mark yours">yours</span> Sets the link `--link` right.
- With `--unlink`: <span class="k-mark yours">yours</span> Takes back the change to the link `--unlink`.

## kiln wiki for-zed

<span class="k-mark reads">reads</span> The file that KILN would add so that Zed follows links.

```text
kiln wiki for-zed [--vault factory|workshop|team] [--store <dir>] [--by <person>] [--yes]
```

Shows the one file that KILN adds so that Zed follows links; adds it with `--yes`.

- With `--yes`: <span class="k-mark">keeps</span> Adds the file so that Zed follows links.

## kiln wiki ingest

<span class="k-mark yours">yours</span> The keeper makes pages from `--source`.

```text
kiln wiki ingest --store <dir> --source <path> --by <actor> [--focus <text>] [--vault factory|workshop]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln wiki query

<span class="k-mark yours">yours</span> Asks the knowledge base: `<question>`.

```text
kiln wiki query <question> --store <dir> [--vault factory|workshop|team] [--feature <id>] [--file-as <page>] [--yes]
```

Asks the keeper's model; only you see the answer.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln wiki file

<span class="k-mark yours">yours</span> Makes the answer `<question>` a page of the knowledge base.

```text
kiln wiki file <question> --as <page> --store <dir> [--vault factory|workshop] [--feature <id>] [--yes]
```

Makes the answer a page.

## kiln wiki stop

<span class="k-mark yours">yours</span> Ends the question `<question>`.

```text
kiln wiki stop <question> --store <dir>
```

## kiln wiki forget

<span class="k-mark yours">yours</span> Forgets the question `<question>`.

```text
kiln wiki forget <question>
```

**Deletes:** the question with its answer.

## kiln wiki lint

<span class="k-mark yours">yours</span> KILN looks through the whole knowledge base for mistakes.

```text
kiln wiki lint --store <dir> --by <actor> [--vault factory|workshop]
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln wiki revert

<span class="k-mark yours">yours</span> Takes back what was added with `--ingest`.

```text
kiln wiki revert --ingest <unit-id> --store <dir> --by <actor> [--vault factory|workshop]
```

## kiln wiki propose

<span class="k-mark yours">yours</span> Proposes the learning `--learning` for the knowledge base of the workshop.

```text
kiln wiki propose --learning <id> --store <dir> --by <actor>
```

## kiln wiki maturity

<span class="k-mark yours">yours</span> Says how far the page `<page>` can be trusted: `--to`.

```text
kiln wiki maturity <page> --to validated --checked-against <code:…|measurement:…|source:…> --store <dir> --by <actor> [--vault factory|workshop]
kiln wiki maturity <page> --to exploratory --store <dir> --by <actor> [--vault factory|workshop]
```

## kiln note

<span class="k-mark">keeps</span> Writes a note into your notebook.

```text
kiln note "text"
```

## kiln note add

<span class="k-mark">keeps</span> Writes a note into your notebook.

```text
kiln note add (--text <text> | --file <path> | --code <file>:<first>-<last> | --voice <path> | --web <address> [--factory <name>] | --item <page|brief|finding|verdict|feed>:<id> [--store <dir>])
kiln note add
```

- `kiln note add`: keeps what is piped in.

- With `--web`: <span class="k-mark yours">yours</span> Fetches `--web` for your notebook.

## kiln note list

<span class="k-mark reads">reads</span> Your notes.

```text
kiln note list | show <note> | clear <note>
```

Clear: a flagged text is not a secret.

## kiln note show

<span class="k-mark reads">reads</span> One note.

```text
kiln note list | show <note> | clear <note>
```

Clear: a flagged text is not a secret.

## kiln note link

<span class="k-mark">keeps</span> Puts `<note, research or spike>` beside a feature or an idea.

```text
kiln note link <note, research or spike> --candidate <candidate> --store <dir>
kiln note link <note, research or spike> --gate <feature>:<gate> [--off] --store <dir>
```

- `kiln note link <note, research or spike> --candidate <candidate> …`: its time and cost count there, without your name.
- `kiln note link <note, research or spike> --gate <feature>:<gate> …`: once it is knowledge, the brief of that gate shows it.

## kiln note clear

<span class="k-mark yours">yours</span> Says that the note `<note>` holds no secret.

```text
kiln note list | show <note> | clear <note>
```

Clear: a flagged text is not a secret.

## kiln note promote

<span class="k-mark yours">yours</span> Makes the note `<note>` knowledge of the `--to`.

```text
kiln note promote <note>... --to <workshop|factory|team> --store <dir>
kiln note promote (--show | --confirm | --cancel) <promotion> [--store <dir>]
```

- With `--show`: <span class="k-mark reads">reads</span> What a note would become.

## kiln note suggestions

<span class="k-mark reads">reads</span> What KILN noticed about your notes.

```text
kiln note suggestions [--accept <id> | --dismiss <id>]
```

- With `--accept`: <span class="k-mark">keeps</span> Follows the suggestion `--accept`.
- With `--dismiss`: <span class="k-mark">keeps</span> Puts the suggestion `--dismiss` aside.

## kiln note ask

<span class="k-mark yours">yours</span> Asks your notebook: `"question"`.

```text
kiln note ask "question" --store <dir>
```

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln note settings

<span class="k-mark reads">reads</span> The settings of your notebook.

```text
kiln note settings [--folder <path>] [--remote-keeper on|off] [--suggestions on|off] [--transcriber <command>]
kiln note settings --focus on|off [--store <dir>]
```

- `kiln note settings --focus on|off [--store <dir>]`: on: only judged gates and policy stops reach you. off: says what was held back.

- With `--folder`: <span class="k-mark yours">yours</span> Changes a setting of your notebook: folder `--folder`.
- With `--remote-keeper`: <span class="k-mark yours">yours</span> Changes a setting of your notebook: remote-keeper `--remote-keeper`.
- With `--suggestions`: <span class="k-mark yours">yours</span> Changes a setting of your notebook: suggestions `--suggestions`.
- With `--transcriber`: <span class="k-mark yours">yours</span> Changes a setting of your notebook: transcriber `--transcriber`.
- With `--focus`: <span class="k-mark yours">yours</span> Changes a setting of your notebook: focus `--focus`.

## kiln feed capture

<span class="k-mark">keeps</span> Puts something into the Feed.

```text
kiln feed capture --text "…" | --file <path> | < input
kiln feed capture --code <file>:<first>-<last>
```

- `kiln feed capture --code <file>:<first>-<last>`: lines of a file, with their commit. From an editor: `--code <file>:<line> --selected` "…".

## kiln feed list

<span class="k-mark reads">reads</span> What is in the Feed.

```text
kiln feed list [--waiting | --unsorted | --dealt-with]
```

## kiln feed item

<span class="k-mark reads">reads</span> One thing of the Feed, and where it could go.

```text
kiln feed item --id <item>
```

The original, the draft, where it went, and what can be chosen.

## kiln feed sort

<span class="k-mark yours">yours</span> KILN sorts `--id` again.

```text
kiln feed sort --id <item>
```

Again, or now; the running factory does it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln feed route

<span class="k-mark yours">yours</span> Sends `--id` to `--destination`.

```text
kiln feed route --id <item> --destination <place> [--target <gate or step>] [--feature <feature>] [--yes]
kiln feed route --id <item> --destination candidate [--name "…"] [--sentence "…"] [--assumes "…"]... --store <dir> [--yes]
```

What you leave out is taken from KILN's draft.

## kiln feed unroute

<span class="k-mark yours">yours</span> Takes back where `--routing` was sent.

```text
kiln feed unroute --routing <choice>
```

## kiln feed share

<span class="k-mark yours">yours</span> Shares `--id` with the team.

```text
kiln feed share --id <item> [--store <dir>] [--yes]
```

Its text goes to the team, signed by you. `--store`: of a factory whose restricted pages are looked at.

**Sends:** the team space, to everybody in it.

## kiln feed clear

<span class="k-mark yours">yours</span> Says that `--id` holds no secret.

```text
kiln feed clear --id <item>
```

You looked, and it holds no secret.

## kiln feed settings

<span class="k-mark reads">reads</span> The settings of the Feed.

```text
kiln feed settings [--sorting local|elsewhere|off] [--folder <path> [--yes] | --folder off]
```

Every new file in this folder is fed; KILN only reads there.

- With `--sorting`: <span class="k-mark yours">yours</span> The Feed is sorted: `--sorting`.
- With `--folder`: <span class="k-mark yours">yours</span> KILN takes in every new file of the folder `--folder`.

## For several of them

- places: …
- all: with `--store <dir>` of the running factory
- all: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]
- these five: [`--by <person>`] [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]
- The same can be done in the browser, on the Knowledge screen of kiln owner.

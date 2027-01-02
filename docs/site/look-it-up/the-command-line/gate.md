---
type: Reference
title: Commands for gates and features
description: Read what waits at a gate, comment on it and decide. Lead a feature on when it stands still.
parent: The command line
nav_order: 2
tags: [user, commands]
minutes: 7
status: stable
---

# Commands for gates and features

Read what waits at a gate, comment on it and decide. Lead a feature on when it stands still.

32 commands, made from KILN itself. What they are about: [Gates and decisions](../../the-key-concepts/gates-and-decisions.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln gate read

<span class="k-mark reads">reads</span> The document that waits for you, by its parts.

```text
kiln gate read [part] [--all] [--changes] [--file <document>] [--gate <id>] [--in <factory>|--store <dir>]
kiln gate read together
kiln gate read [together] --in <factory>
```

- `kiln gate read together`: at Merge: what came of trying this feature together with others.
- `kiln gate read [together] --in <factory>`: what other features have to do with the one at this gate.

## kiln gate brief

<span class="k-mark reads">reads</span> The whole brief of a gate.

```text
kiln gate brief --store <dir> --gate <id>
```

The full ten-part brief, as readable text.

## kiln gate state

<span class="k-mark reads">reads</span> The state of a gate.

```text
kiln gate state --store <dir> --gate <id>
```

## kiln gate built

<span class="k-mark reads">reads</span> What was built: requirements, commits, files, and what KILN ran.

```text
kiln gate built [--gate <id>]
```

## kiln gate commands

<span class="k-mark reads">reads</span> What KILN runs after each task, and what came of it.

```text
kiln gate commands [--in <factory>|--store <dir>] [--feature <f>]
kiln gate commands --allow "<command>" [--allow "<command>"] [--packages "<command>"] [--local] [--minutes <n>] [--yes]
```

- `kiln gate commands …`: what KILN runs after each task, and what came of it at the safe point.

- With `--allow`: <span class="k-mark yours">yours</span> KILN may run in this project: `--allow`.
- With `--packages`: <span class="k-mark yours">yours</span> KILN may fetch packages with: `--packages`.

## kiln gate comment

<span class="k-mark">keeps</span> Keeps a comment on `<part>` until you decide.

```text
kiln gate comment <part> "<text>"
```

Kept until you decide. "" takes it back.

## kiln gate answer

<span class="k-mark">keeps</span> Keeps an answer to `<question>` until you decide.

```text
kiln gate answer <question> <a|b|"text">
```

## kiln gate change

<span class="k-mark">keeps</span> Keeps your own words for `<part>` until you decide.

```text
kiln gate change <part> --with <file>
```

Your own words for a part, from a file. `--undo` takes them back.

## kiln gate approve

<span class="k-mark yours">yours</span> Approves the gate that waits. The factory goes on.

```text
kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]
kiln gate approve --accept "O2: <why you accept it>"
kiln gate approve|reject --looked "SC-004: met"
```

- `kiln gate approve --accept "O2: <why you accept it>"`: needed for each objection that is still open.
- `kiln gate approve|reject --looked "SC-004: met"`: for a success criterion that only a person can judge, or "SC-004: not met, `<what is missing>"`.

## kiln gate revise

<span class="k-mark yours">yours</span> Sends the document back to its writer, with what you wrote.

```text
kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]
```

## kiln gate reject

<span class="k-mark yours">yours</span> Rejects it. The work goes back to `--target`.

```text
kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]
kiln gate approve|reject --looked "SC-004: met"
```

- `kiln gate approve|reject --looked "SC-004: met"`: for a success criterion that only a person can judge, or "SC-004: not met, `<what is missing>"`.

## kiln gate look-again

<span class="k-mark yours">yours</span> The judge reads the document again.

```text
kiln gate look-again
```

The judge reads the document again, with your own words in it.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln gate clarify

<span class="k-mark yours">yours</span> KILN looks for what is unclear in the specification, and asks you.

```text
kiln gate clarify [--gate <id>] [--in <factory>|--store <dir>]
kiln gate clarify
```

- `kiln gate clarify [--gate <id>] [--in <factory>|--store <dir>]`: KILN looks for what is unclear in the specification that waits for you, and asks at most 5 questions, one at a time.
- `kiln gate clarify`: KILN looks for what is unclear in a specification, and asks you.

| Option | What it does |
|---|---|
| `--yes` | Begin without being asked. |
| `--answer <a\|"your own words">` | `--suggested`  `--stop`  `--again`. |
| `--undo <n>` | Takes answer n back. |
| `--take <part>` | `--keep <part>`             a proposal for words that are yours. |
| `--json` | The state as data. |

One step at a time, for a script:

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln gate wait

<span class="k-mark yours">yours</span> This gate waits for the feature `--for`.

```text
kiln gate wait --for <feature> --in <factory>
kiln gate wait --end --in <factory>
```

- `kiln gate wait --for <feature> --in <factory>`: at Work plan and Merge: the gate waits for another feature. It decides nothing.

- With `--end`: <span class="k-mark yours">yours</span> This gate does not wait any longer.

## kiln gate try-together

<span class="k-mark yours">yours</span> Tries this feature together with others again: the project's commands run on this machine.

```text
kiln gate try-together [--with <feature>] --in <factory>
```

At Merge: try them together again.

## kiln gate move

<span class="k-mark yours">yours</span> Decides `--gate`: `--kind`.

```text
kiln gate move --store <dir> --gate <id> --key <k> --kind <kind> --by <decider> --brief-ref <hash> --state-version <digest> [--note <text>] [--target <gate|@build|roadmap>] [--admit <file.json>] [--begin <feature>] [--shows yes|no] [--limit <dollars>] [--accept "O1: <why>; O2: <why>"]
```

At a factory's Roadmap gate, `--begin` says which feature begins and `--limit` the most it may cost.

## kiln gate open

<span class="k-mark yours">yours</span> Opens a gate, for a script.

```text
kiln gate open --store <dir> --key <k> --gate <id> --gate-key <g> --flow v1|v2 --brief <file.json> [--by <who>] [--returns-to <target,…>]
```

## kiln gate evidence

<span class="k-mark yours">yours</span> Asks a model for more evidence at `--gate`.

```text
kiln gate evidence --store <dir> --gate <id> --key <k> --by <actor> --model <model> --workspace <dir>
```

Request more evidence — additive, costed, policy-bound.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln gate opinion

<span class="k-mark yours">yours</span> Asks a model for its opinion at `--gate`.

```text
kiln gate opinion --store <dir> --gate <id> --key <k> --model <model> --workspace <dir>
```

KILN's own opinion, only on explicit request — never a recommendation inside the brief.

**Costs:** a model is asked. If it is not one of this machine, that costs money. **Sends:** what the model reads for it, if the model is not on this machine.

## kiln gate delegate

<span class="k-mark yours">yours</span> Lets KILN decide later gates of `--feature` by itself.

```text
kiln gate delegate arm --store <dir> --feature <f> --spec-gate <gateId> --key <k> --by <actor> [--merge-included true|false]
kiln gate delegate disarm --store <dir> --feature <f> --key <k> --by <actor>
```

- `kiln gate delegate arm --store <dir> --feature <f> --spec-gate <gateId> --key <k> --by <actor> …`: arm the unattended tail — only at the Specification gate, by the SAME person who just approved it.
- `kiln gate delegate disarm --store <dir> --feature <f> --key <k> …`: voluntarily end an armed, not-yet-objected-to delegation.

- With `disarm`: <span class="k-mark yours">yours</span> KILN decides no gate of `--feature` by itself any more.

## kiln unit steer

<span class="k-mark yours">yours</span> Tells the worker of `--unit`: `--text`.

```text
kiln unit steer --store <dir> --unit <id> --text <text> --by <actor>
```

A short message to a running work step — never a judge.

## kiln unit decide-risky

<span class="k-mark yours">yours</span> Decides whether a worker may do something risky.

```text
kiln unit decide-risky --store <dir> --unit <id> --call <callId> --tool <tool> --decision allow|refuse --by <actor>
```

Allow or refuse one waiting risky tool call.

## kiln feature state

<span class="k-mark reads">reads</span> The state of a feature.

```text
kiln feature state --store <dir> --feature <f>
```

## kiln feature journey

<span class="k-mark reads">reads</span> Where the time of a feature went, gate by gate.

```text
kiln feature journey <feature> [--in <factory>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

Where its time went, gate by gate.

`--in` is needed where the workshop has more than one factory. `--store` names a record in place of a factory.

## kiln feature trace

<span class="k-mark reads">reads</span> The steps, requests and tools of a feature, in the order of time.

```text
kiln feature trace <feature> [--step <number>] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]
```

Its gates, steps, requests and tools, in the order of time.

`--step` lists the requests and tools of one step, one by one.

## kiln feature admit

<span class="k-mark yours">yours</span> Takes a feature into the factory.

```text
kiln feature admit --store <dir> --key <k> --feature <f> --walk <file.json>
```

## kiln feature next

<span class="k-mark yours">yours</span> The factory begins its next feature.

```text
kiln feature next --store <dir> --feature <f> [--after <gateId>]
```

Waits for an event; one JSON line.

## kiln feature go-on

<span class="k-mark yours">yours</span> A feature that stands still goes on.

```text
kiln feature go-on [again|self|end] [--hint "<text>"] [--yes]
kiln feature go-on model <model> [--hint "<text>"]
```

- `kiln feature go-on [again|self|end] [--hint "<text>"] [--yes]`: a feature that stands still.

- With `end`: <span class="k-mark yours">yours</span> Ends the feature that stands still.
- With `self`: <span class="k-mark yours">yours</span> You go on yourself with the feature that stands still.

## kiln feature limit

<span class="k-mark yours">yours</span> Changes what the feature `--feature` may cost.

```text
kiln feature limit --store <dir> --feature <f> --key <k> --by <person> --to <dollars>
```

A higher limit for what a feature may spend on models elsewhere.

## kiln feature move

<span class="k-mark yours">yours</span> Moves the feature `--feature` to another gate. What was decided after it is decided again.

```text
kiln feature move --store <dir> --feature <f> --key <k> --by <decider> --target <gate|@build> --note <text>
```

Always a reject.

## kiln feature publish

<span class="k-mark yours">yours</span> Pushes the branch and opens the pull request again.

```text
kiln feature publish [--in <factory>|--store <dir>] [--feature <f>] [--yes]
```

How a feature that is approved at Merge stands; and after a stop, push and open the pull request again.

**Sends:** the branch of the feature, to the place where the project is kept.

## kiln feature merge

<span class="k-mark yours">yours</span> Merges the feature into the main branch of the project.

```text
kiln feature merge [--way merge|squash|rebase] [--yes]
```

Merge it, at exactly the commit that you approved.

**Sends:** the merge, to the place where the project is kept.

## For several of them

- Commands run without network and without keys, and can write only in the copy of the feature. The one for packages may use the network.
- A part is its number (FR-002, T007), Q1 for a question, S1 for a drawing (S1@40,25 for a place in it, in % from its left and top), or the number that "read" shows, as in 4. Every command takes `--file`, `--gate`, `--in` and `--store`.
- Exit: 0 done, 1 refused, 2 wrong use, 3 the factory does not run.
- Approving at Merge pushes the branch and opens the pull request: kiln gate approve. Colleagues' remarks, failed checks and conflicts are settled on the page of the factory.

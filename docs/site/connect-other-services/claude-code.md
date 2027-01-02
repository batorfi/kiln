---
type: Guide
title: Claude Code
description: Ask KILN in your own words and let Claude prepare steps. You confirm each of them yourself.
parent: Connect other services
nav_order: 6
tags: [engineer, ai]
minutes: 5
before: Parallel
status: stable
---

# Claude Code

If you work with Claude Code, you can ask it about your factory instead of looking for the right command. It reads, explains, and prepares what you want to do. **You confirm every decision in KILN.**

## Set it up

In Claude Code:

```text
/plugin marketplace add batorfi/kiln
/plugin install kiln@kiln
```

The plugin finds your KILN by itself. Then type `/kiln:setup`, and it says what is there and what is missing.

Claude gets nothing yet. **You allow it first**, for each factory: in KILN under **Models & policy › Other agents**. There you also see later what it asked for.

## What you can say

| You say | What happens |
|---|---|
| "What waits for me?" | It lists your open gates and explains them |
| "Why did the judge object to this?" | It reads the finding and the place in the code |
| "Note that Ben wants shorter texts" | It writes a note. You can take it back |
| "Approve the work plan" | It **prepares** the step. Nothing is done yet |

There are eleven skills, such as `/kiln:decide` or `/kiln:team`. You don't have to remember them. Claude takes the one that fits.

## Prepared is not done

Everything that decides, costs money, sends, deletes or gives somebody a right waits for you. You find it at the gate, or under **Prepared steps**. Or in a terminal of your own:

```sh
kiln confirm --list
```

If you don't confirm a step, it ends after seven days, and nothing happens.

Read the gate itself before you confirm. A summary by an assistant leaves something out, and you don't know what.

## What it gets to see

What Claude reads goes to Anthropic. It gets what you have allowed, without restricted pages and without what looks like a key. A factory that works only on this machine tells it nothing at all, even if you allowed it.

> **Careful.** This protects you from mistakes, and not from an attack. KILN recognises Claude Code by marks on its commands. A program that hides them on purpose could pass for you.

## KILN's agents and Claude Code

They are two different things. Your factory doesn't need Claude Code, and Claude Code builds nothing in your factory. If you let Claude change code in your own folder while a feature is under way, you meet in git, as with a colleague. Ask it to look first who is working on a file.

## End it

Under **Models & policy › Other agents** you take the permission back. It holds at once. The plugin itself you remove in Claude Code, with `/plugin`.

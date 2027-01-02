---
type: Guide
title: Let Zed's agent ask KILN
description: How the assistant in your editor gets to know what KILN knows, and what it may see.
parent: Work in your editor
nav_order: 5
tags: [engineer]
minutes: 7
before: KILN beside your editor
status: stable
sources:
  - id: zed-mcp
    title: "Zed documentation: Model Context Protocol"
    resource: https://zed.dev/docs/ai/mcp
---

# Let Zed's agent ask KILN

Zed has an assistant of its own, and it knows nothing of your factory. It doesn't know that a feature is changing the same file, or why the code is as it is. You can let it ask KILN. It can only read, and only after you have allowed it.

![The page Other agents in KILN. An agent with the name Zed is allowed. It may ask about the tea shop, and its model runs on this machine. Beside it stands what an agent can ask, and what it never gets, such as notebook, bench and Feed.](../pictures/screen-other-agents.png)

> **Invented.** The tea shop is made up. The screen is KILN's own.

## What it can ask

| Question | What it is good for |
|---|---|
| Who is building here? | Before it changes files: is a feature or a colleague working on them? |
| Search the knowledge base | Rules and reasons that don't stand in the code |
| Which module is this? | What the module uses, and what uses it |
| What calls what? | What a change reaches. Measured, without a model |
| Where may the factory write? | Which paths to stay away from |
| How are things? | Which features are under way, and what waits for a person |
| A question in ordinary words | A model **on your machine** answers. It can take minutes |

It can't decide, change or start anything. It never gets your notebook, your bench, your Feed or your questions in Explore. What looks like a key or a password is taken out.

## First: where does its model run?

This is the question that counts, and KILN can't answer it for you. If Zed uses a model of a provider, then what KILN tells it **leaves your machine**.

- `--runs here`: the model runs on this machine, for example with Ollama. It gets everything in the list above.
- `--runs elsewhere`: a provider, or you don't know. Then the rules of your factory count, as they do for KILN's own models. Restricted pages stay here.

**A factory that works only on this machine tells an agent elsewhere nothing.** If you set yours up like that, it is so on purpose. Change the factory first, if you want it otherwise.

## Allow it

```sh
kiln agent allow Zed --about tea-shop --runs elsewhere
```

This only shows what it would get and what is held back. Read it. Then run the same line with `--yes`. In the browser you do it under **Models & policy › Other agents**.

KILN then shows a text for Zed's settings. Open them with `zed: open settings file`, and put the text there. It begins with `context_servers`. In Zed's settings for servers a green dot shows that it works.[^zed-mcp]

## Tell the agent when to ask

An assistant often doesn't use a tool that it has. A sentence in your rules for it helps, for example in `AGENTS.md`:

> Before you change files, ask KILN who is building there. If a feature of the factory works on them, tell me and wait.

As it comes, Zed asks you before its agent uses a tool.[^zed-mcp] For KILN's you can allow it once and for all, since they only read.

## See what it got

```sh
kiln agent show Zed
```

It lists each question by its kind, what was given, and whether something was held back. The words of questions and answers are not kept. To end it:

```sh
kiln agent end Zed
```

> **Careful.** Allowing is your consent, and no wall. A program that you start can read your files without asking KILN. If something must never get to a provider, don't let an assistant with such a model work in that folder.

[^zed-mcp]: [Zed documentation: Model Context Protocol](https://zed.dev/docs/ai/mcp), read on 2027-01-02.

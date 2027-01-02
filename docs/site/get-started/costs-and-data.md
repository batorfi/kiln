---
type: Explanation
title: What it costs, and where your words go
description: What models cost, how you set limits, what leaves your Mac and what never does.
parent: Get started
nav_order: 4
tags: [user, cost, privacy]
minutes: 6
status: stable
---

# What it costs, and where your words go

KILN is free, and there is no account for it. Models that run elsewhere cost money, and they get to read your text. You decide on both, for each factory.

## What it costs

**With models on your Mac** it costs nothing, apart from electricity and time.

**With models at OpenRouter** you pay for what they read and write. We have measured one feature: a list with a filter, in a young project, with its tests. It cost **$7.49**.

| For | Cost |
|---|---|
| Plans, specification, concept and designs | $3.92 |
| Judges, critics and the roadmap | $1.63 |
| Knowledge and documents | $1.21 |
| The pull request | $0.37 |
| The code itself | $0.19 |
| Questions about the specification | $0.18 |

Each line is rounded. Most of the money goes into thinking before the code and checking after it, because strong models do that. A larger feature, a larger project and every document you send back cost more. This is one measurement and no promise.

### Three limits

1. **For each feature.** You set it at the Roadmap gate. Before a request could go over it, KILN stops and asks you.
2. **For the whole factory**, under **Models & policy**.
3. **At OpenRouter**, on your key. This one holds even if KILN makes a mistake. Please set it.

Before a feature begins, KILN asks OpenRouter what is left on your account and says so if it doesn't cover the limit. When the money runs out in the middle, the feature stands still and nothing is lost. Add credit and [let it go on](./when-something-goes-wrong.md#a-feature-stands-still).

## Where your words go

| What | Where it goes |
|---|---|
| Code, specifications and designs | To the models you chose. If they run on your Mac, nowhere |
| Notes on your bench | To a model elsewhere only after you allow it |
| Text that looks like a password or a key, and pages you marked as restricted | Never to a model elsewhere |
| Questions for a web search | To [Parallel](https://parallel.ai), if you have set a key for it. You can switch the search off |
| Your branch and the pull request | To your code host, after you approve the Merge gate |
| How you use KILN | Nowhere. KILN reports nothing to us |

> **Careful with secrets.** KILN recognises passwords and keys by how they look, and it can miss one. Keep them out of your project, as you would anyway.

### What a provider does with your text

That depends on the provider. In the setup you name the hosts that may get your text, and you can allow only those that say they keep nothing. KILN also tells OpenRouter not to use a host that trains on it. We can't check what a provider really does. If that isn't enough for your code, use models on your Mac.

### Change it

What each connected service gets, and how to end it, stands in [Connect other services](../connect-other-services.md).

Under **Models & policy** you choose for each factory where its models run and which kinds of text may leave. With "only on this machine", nothing goes to a model elsewhere. KILN refuses settings that contradict this.

## When KILN uses the network by itself

KILN asks GitHub for a new version only when you type `kiln update`, or once a week if you switch that on:

```sh
kiln update --weekly on
```

It never installs anything by itself.

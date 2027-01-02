---
type: Explanation
title: How models are run
description: How a request finds its model, what is checked before it leaves, and what stops it.
parent: The architecture
nav_order: 4
tags: [engineer, models, architecture]
minutes: 7
before: From a decision to its effect
status: stable
---

# How models are run

No agent talks to a model directly. Each request goes through one place in KILN, and this place asks the same questions every time: which model, may this text go there, is there money left, and is it this one's turn?

![Five boxes one below the other. The role, such as worker, has a level. The level has a model. The policy of the factory says whether this text may go there. The budget reserves the most that it can cost. Then the request goes out, and is given a time limit.](../pictures/the-way-of-a-request.svg)

## From the role to the model

An agent file says what an agent does and not which model it takes. In between there is a **level**, such as "strongest" or "standard". You bind levels to models in one place. So you can exchange a model without touching an agent.

One rule is fixed: **judges get the strongest level**. A factory can't lower it, and the check of the settings refuses it.

The record notes for each step which version of the agent file it ran, and that version stays readable. So you can still see later what an agent was told.

## Each step is a new conversation

A judge doesn't see what the worker thought. It gets documents, changes and results, and nothing of the talk. This costs more, because every agent reads the same things again. In return it doesn't inherit the mistakes of the one it judges.

## Tools, and what they can't do

A model can ask KILN for tools, such as reading or writing a file. **There is no tool for a command line.** KILN runs each request itself, and refuses paths outside of the copy of your project, also through links. A step that writes a document may write only that document.

## What leaves the machine

Before **each** request to a model elsewhere KILN looks at the whole text again, not only at what is new:

- Does a rule of this factory allow this kind of text for this agent? Without a rule, nothing goes.
- Is a page in it that is marked as restricted?
- Is there something that looks like a password or a key?

With OpenRouter it also sends along which hosts you allow, and that no host may train on it.

## Money

KILN works out the most that a request can cost, and **reserves** that before it goes out. Afterwards the real price takes its place. If that never comes, because of a crash for example, the reservation stays and counts as spent. So the sum may be a little too high, and never too low.

If a request could go over the limit of the feature, it isn't sent, and you are asked. Without another number the limit is $5.

## Time

| Level | KILN waits at most |
|---|---|
| Strongest | 3 minutes for a reply |
| Standard | 2 minutes |
| Cheap | 1 minute |

Agents that read a lot, such as the planner and the researcher, get more. The limit ends a **step**, never a gate. The feature then stands still and says why.

When a model fails, KILN may take another one, if you named one for this agent. The same checks hold for it, and the record says so.

## Models on your Mac

Two large models rarely fit into memory together. So each factory has **one lane**: one reply at a time. KILN tells Ollama itself when to load a model and when to let it go. It changes the model only when the next step needs another one, because loading can take longer than answering.

KILN stays within an amount of memory that you can set. Several programs of KILN on one Mac tell each other what they are doing. Work on a feature goes before looking around in foreign code.

The lane is a limit too: on local models a factory can't do two things at once. We accept that, because a Mac that swaps memory is slower than one that waits.

## Watching

While a model answers, you can [look at it](../use-kiln-every-day/needs-you-and-watching-a-step.md). KILN only listens to the reply that it gets anyway. What looks like a key is taken out before a line is kept.

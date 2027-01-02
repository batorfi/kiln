---
type: Explanation
title: One feature from start to merge
description: Who does what, step by step, from your first yes to the merged code.
parent: How the pipeline works
nav_order: 2
tags: [engineer, pipeline]
minutes: 7
before: The twelve gates
status: stable
---

# One feature from start to merge

You approve a row of the roadmap. From then on KILN leads the work, agents do it, and it comes back to you at every gate. Here is the whole way once, without the details.

![A sequence between you, KILN, agents and judges, and the code host. You choose a feature with a limit of 5 dollars. KILN makes a branch and a copy, and has the concept written. You answer and approve. The same happens for the other documents. You allow the commands. KILN gives out one task after another, runs the tests and commits. Judges review and prove it. You approve each gate. KILN opens a pull request, and you say when it is merged.](../pictures/one-feature-from-start-to-merge.svg)

## Who does what

**You** decide, answer questions and comment.

**KILN** is the program that runs all this. It isn't a model. It knows the order, hands out the tasks, runs the tests, saves every step and waits for you. Given the same decisions, it does the same.

**Agents** are models with one job each. An agent sees its task, the approved documents and the files it needs. It doesn't know what other agents are doing.

**Judges** are agents that only read. They say what is wrong, and can't change it.

This division matters. A model never decides what happens next. It can't skip a gate, give itself more money, or declare itself finished.

## Where it happens

KILN makes a **copy of your project** and a **branch for the feature**. Everything is written there. Your own folder isn't touched, and you can go on working in it.

Each approved document is one commit on that branch, and so is each finished task. If you read the history of the branch, you read the history of the feature.

Nothing is pushed to your code host before you approve at the Merge gate.

## What one feature took

We measured one real feature: a list with a filter in a small shop project, with models at OpenRouter.

| | |
|---|---|
| From the first yes to the merge | 2 hours 25 minutes |
| KILN worked | 1 hour 19 minutes |
| KILN waited for the person | 41 minutes |
| Cost | $7.49, in 342 requests |
| Writing the code | $0.19, in 200 of these requests |

The last line is worth a second look. Nearly all the money went into documents, judges and knowledge, which use strong models. The code itself came from a cheap one. That is how KILN is meant to work, but it was one small feature, and yours can be different.

## When KILN is stopped

You can end KILN at any moment, and your Mac may crash. Every step is saved before the next one begins. When KILN starts again, it goes on where it was. At most one request to a model, or one use of a tool, is done once more.

## See it for your own feature

In the browser, open the feature. **Where the time went** shows each gate with its duration. In the terminal:

`kiln feature journey <feature>`

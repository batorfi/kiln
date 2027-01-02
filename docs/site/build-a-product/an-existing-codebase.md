---
type: Guide
title: An existing codebase
description: How you bring KILN into a product that has users, without putting it at risk.
parent: Build a product with KILN
nav_order: 4
tags: [user, engineer, brownfield]
minutes: 9
before: From an idea to a roadmap
status: stable
---

# An existing codebase

In a product with users, the most important requirement is one that nobody writes down: everything else goes on working. So begin by looking, then build something small, and let your usual review decide.

![Five steps one below the other. Explore, where KILN only reads. Knowledge, which you correct. Rules and tests, what has to stay. A small feature in a place you know, through your usual pull request. More, where it went well.](../pictures/an-existing-codebase.svg)

## 1. Look, without a factory

You don't have to set up a factory to try what KILN understands. In the folder of the project:

```sh
kiln explore open .
kiln explore scan --no-model
kiln explore map
kiln explore hotspots
```

KILN makes a private copy and only reads your repository. Without a model this takes seconds and costs nothing. You get a map of the modules and the files that change often and are tangled.

With a model it also describes each module, and you can ask questions. [Legacy code](./legacy-code.md) shows this in detail.

## 2. Make it a factory

Run `kiln init` in the project. If you have explored it before, **Make a factory of it** takes along what is known.

- **Documents.** Tick only those that are still true. They become pages of the knowledge base, and whoever asks it gets their answer from there.
- **The constitution.** KILN begins it with the first lines of your README, and that is hardly more than an empty page. [Write it](./write-the-constitution.md): put down what your team does without saying it, such as "money is counted in cents" or "no change to the public interface without a new version".
- **Where models may run.** It is your employer's code. Ask before you allow anything elsewhere.

Nothing of this changes your repository on the code host.

## 3. Get the tests in order

KILN proves with the commands that you have. If they fail today, nobody can see tomorrow whether a feature broke something. KILN tells you which commands fail before a feature begins. Repair these first, or leave them out until they are repaired.

If there are few tests, choose the first feature where there are some.

## 4. The first feature

Take something small, in a part of the code that **you know well**. You want to judge KILN's work, and you can't do that where you have to trust it.

At the gates, look at other things than in a new product:

| Gate | Ask |
|---|---|
| Concept | Does `known.md` describe the code as it is? |
| Architecture | Does it follow the structure that is there, or does it bring a new one? |
| Specification | **Does it say what must not change?** |
| Work plan | Which files does it touch? Are some of them surprising? |
| Code review | Were tests changed that were there before? KILN shows you each one |

The line about the Specification matters most. The writer describes what is new. What has to stay as it is, you often have to add yourself, as a comment:

> Add a requirement: the export for the accountant keeps its columns and their order.

If no test protects this yet, ask at the Work plan for a task that writes one **before** anything is changed.

## 5. Your process stays

The result is an ordinary pull request. Your checks run, your colleagues review, and your rules for merging count. Somebody who knows nothing about KILN can comment on it or refuse it.

Tell your colleagues that it was built with KILN. They will look at it in another way, and they should.

## 6. Then a little more

If two or three features went well, take a part that you know less. If they didn't, look under **Insights** where the time went and what was sent back. Often a line in the constitution is missing.

You don't have to build everything with KILN. Many changes in an old product are small, and an assistant is the better tool for them.

> **Careful:** we have measured one small feature in a small project. How KILN does in a codebase with a million lines, we don't know yet.

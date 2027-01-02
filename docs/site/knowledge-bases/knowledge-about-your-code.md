---
type: Explanation
title: Knowledge about your code
description: What KILN writes about code that is already there, and what each feature leaves behind.
parent: Knowledge bases
nav_order: 6
tags: [engineer, knowledge, code]
minutes: 7
before: Keep it true
status: stable
---

# Knowledge about your code

KILN knows your code in two ways. It can **read** what is there and draw a map. And it writes down **how each feature came to be** while it is built. The second one is something that no program can find out afterwards.

![Three ways lead to pages. The code as it is, read at one commit, gives a map and pages about the modules. Each decided gate adds to the story of the feature, which says why it is as it is. Code review and Verification lead to an overview, a guide and the reasons. All of them are read by you, by the next feature and by other assistants.](../pictures/knowledge-about-code.svg)

## From the code that is there

When KILN reads a codebase, it writes:

- **Start here**: what this is, how it is built and started, where to look first,
- **the architecture map**: the modules, and who uses whom,
- **a page for each module**,
- **hot spots** and an overview of the tests.

You can begin this under **Explore**. [Legacy code](../build-a-product/legacy-code.md) shows it step by step.

What KILN counted is marked **measured**. What a model concluded is marked **inferred**. For a module with a lot of code, the model saw only a part of it, and the page says how much.

## From each feature

After each gate that you decide, KILN writes down what was decided and what came out. From this the pages of the feature grow:

| Page | The question | Written by |
|---|---|---|
| **Story** | How did this come to be? Who decided what, and what was sent back? | KILN itself, from the record |
| **Overview** | Which parts are there, and how do they work together? | The keeper, and again after Code review |
| **Guide** | How do I use it? | The keeper |
| **Explainer** | Why is it done like this, and not in the other way? | The keeper, if somebody would ask |
| **Reference** | Which interfaces and files are there? | KILN itself |

The story is the most honest of these. No model tells it. KILN puts it together from your decisions, in their order, with what you wrote at each gate. The rounds that you sent back are in it too.

> **Invented example**, from the story of "Book a table":

> Round 1 of the Architecture was sent back by Mara: "A calendar service is too much. Ben has a list." In round 2 the holidays come from a file.

In a year somebody will ask why there is no calendar. The answer stands here.

## When the code changes

A page about code names the files and the commit that it is about. If one of these files changes, the page gets the mark **Drifted**. It may still be right. Somebody has to look.

Pages about the whole codebase drift with each new commit. Read the code again from time to time.

## When you are stuck

Ask in this order. It goes from cheap to expensive:

1. **Search** for the name of the file or the function.
2. **Ask** the knowledge base why it is so.
3. **Ask the code** under Explore, if nothing is written about it.
4. **Ask a person**, and write the answer down.

## What it doesn't do

It doesn't replace reading the code before you change it. And it says nothing about people. KILN counts how often a *file* changes, and never who wrote how much.

---
type: Explanation
title: KILN beside your editor
description: What you do in KILN and what in your editor, and which copy of the code is yours.
parent: Work in your editor
nav_order: 1
tags: [engineer]
minutes: 5
before: Workshop, factory, feature
status: stable
---

# KILN beside your editor

Code is read and written in the editor, and decisions are made in KILN. A few commands connect the two. None of them decides anything.

## What you do where

| | In your editor | In KILN |
|---|---|---|
| Read a finding of a judge | the line that it is about | the finding, and what it rests on |
| Decide at a gate | | always, in the browser or in the terminal |
| Ask about code | begin, with a key | read the answer, with its places |
| Keep a thought | select lines, press a key | sort it later |
| Write code of your own | always | |

A terminal inside your editor is a terminal like any other. So `kiln gate read` and everything else works there too.

## Two copies of the code

![Two copies of one repository. On the left is your folder, where you work with your editor on your own branches. On the right is the factory's copy, where the agents work on the branch of the feature. Both belong to the same repository and meet on the main branch.](../pictures/two-copies.svg)

**Your folder is yours.** KILN doesn't write in it while it builds. You can go on working while a feature is under way.

**The factory has copies of its own**, in your workshop. Each feature gets a folder there, with a branch named after it, such as `opening-hours`. There the agents write.

All copies belong to the same repository. They meet on the main branch, as the work of two people does.

So when you open a place from KILN, it matters in which copy. KILN chooses like this:

- A place from a **gate** opens in the **factory's copy**. Only there is the code that is being decided about.
- A place from the **knowledge base** opens in **your copy**. There you want to go on working.

> **Careful.** Don't change files in the factory's copy while an agent works. If you want something else, say it at the gate. A change that nobody knows about may end up in a commit of the factory, or stop it.

## When both touch the same file

While a factory builds in `src/booking/`, you can change something there too. Git puts both together at the merge, or asks you.

Better is to know it before. This command tells you which module a file belongs to, and whether a feature is working on it just now. For the module, KILN must have [scanned the code](../knowledge-bases/knowledge-about-your-code.md) once:

```sh
kiln here known src/booking/free.ts
```

## What KILN doesn't do in an editor

There is no panel of KILN in Zed, and no chat with the factory. You can't approve a gate there. We have thought about all three, and none is built. Once a gate is decided where its full text is hard to see, people approve without reading. So for now the brief opens in the browser.

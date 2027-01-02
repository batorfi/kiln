---
type: Explanation
title: Knowledge
description: What KILN learns about your project, where it comes from, and how far you can trust it.
parent: The key concepts
nav_order: 7
tags: [user, knowledge]
minutes: 5
before: The record
status: stable
---

# Knowledge

A factory has a knowledge base: a set of pages about your project that grows with every feature. You can search it, ask it questions and correct every page. It keeps the reasons that the code doesn't show.

## Why it is needed

The code says what the program does. It doesn't say that Ben keeps the holidays on a sheet beside the till, or that you tried a calendar last year and gave it up. Somebody knows these things today. In a year nobody may remember them.

With agents this gets worse, because they write code that nobody had in their head. The knowledge base is where you can look up why it is as it is.

## Who reads it

- **You**, when you search, read or ask.
- **A research**, before it looks elsewhere.
- **The agent that begins each feature.** Before the Concept it gathers what is known, and KILN gives it up to four pages that fit.
- **Your other assistants**, such as Claude Code or the agent in Zed, if you allow it.

> **Careful:** the later agents don't get these pages themselves. They get `known.md`, in which the first one wrote down what matters. So read it at the Concept. If something is missing there, say so in a comment. If it holds for every feature, write it into the constitution.

## Where the pages come from

- **From documents that you add**, such as a README, design notes or a decision. An agent called the **keeper** reads them and writes pages.
- **From your code**, if you let KILN read an existing project.
- **From the work itself.** With each feature KILN writes down how it was built, what was decided and what was learned.
- **From you.** You can write a page or correct one.
- **From answers.** If you ask the knowledge base something and the answer is good, you can keep it as a page.

## What a page tells you

A page says more than its text:

- **its sources**, so that you can look up where a sentence comes from,
- **its origin**: from outside, from research, or made by the factory itself,
- **how settled it is**, from "exploratory" to "validated" and "decided",
- **links** to related pages.

When a gate shows you something that rests on a page, these labels are shown with it. A concept that rests only on exploratory pages deserves a closer look.

## Can you trust it?

Most of it is written by models, and models make mistakes. When you ask for it, KILN looks through the whole knowledge base for pages that contradict each other, links that lead nowhere, and pages that nobody has checked for a long time. It lists what it finds and leaves the decision to you.

The best check is a person who knows the subject. If you see something wrong, correct it right away. Whoever asks next gets the corrected page.

## It is only files

The pages are Markdown files in a git repository. You can open them in Obsidian, in Zed or in any editor, and you can take them with you if you stop using KILN. Each change is a commit that you can take back.

## Try it

```sh
kiln wiki search "holiday"
```

This looks for a word. Under **Knowledge** in the browser you can also ask a whole question and get an answer with its sources.

The part [Knowledge bases](../knowledge-bases.md) has everything about them.

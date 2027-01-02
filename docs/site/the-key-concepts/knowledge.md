---
type: Explanation
title: Knowledge
description: What KILN learns about your project, where it comes from, and how far you can trust it.
parent: The key concepts
nav_order: 7
tags: [user, knowledge]
minutes: 5
before: The record
status: draft
---

# Knowledge

A factory has a knowledge base: a set of pages about your project that agents read before they work. You can read and correct every page. It is the part of KILN that makes a tenth feature different from a first.

## Why an agent needs it

An agent begins each job knowing nothing about your project. It can read the code, but the code doesn't say that Ben keeps the holidays on a sheet beside the till, or that you tried a calendar last year and gave it up.

Without knowledge you tell every agent the same things again. With it, you say them once.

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
- **how settled it is**, from "exploratory" to "validated",
- **links** to related pages.

When a gate shows you something that rests on a page, these labels are shown with it. A concept that rests only on exploratory pages deserves a closer look.

## Can you trust it?

Most of it is written by models, and models make mistakes. When you ask for it, KILN looks through the whole knowledge base for pages that contradict each other, links that lead nowhere, and pages that nobody has checked for a long time. It lists what it finds and leaves the decision to you.

The best check is a person who knows the subject. If you see something wrong, correct it right away. Every later agent reads the corrected page.

## It is only files

The pages are Markdown files in a git repository. You can open them in Obsidian, in Zed or in any editor, and you can take them with you if you stop using KILN. Each change is a commit that you can take back.

## Try it

```sh
kiln wiki search "holiday"
```

This looks for a word. Under **Knowledge** in the browser you can also ask a whole question and get an answer with its sources.

A later part of this documentation is only about knowledge bases.

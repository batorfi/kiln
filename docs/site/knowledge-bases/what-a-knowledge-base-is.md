---
type: Explanation
title: What a knowledge base is
description: Why a factory needs one, and how it differs from a folder of documents and from the record.
parent: Knowledge bases
nav_order: 1
tags: [user, knowledge]
minutes: 6
before: Knowledge
status: stable
sources:
  - id: karpathy-2026
    title: LLM Wiki
    author: Andrej Karpathy
    resource: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
---

# What a knowledge base is

A knowledge base is a set of short pages that say what is true about your project today, with the source of each statement. Models write most of it. You can read, correct and take back everything.

![Three boxes side by side. Your documents: what did somebody write? They age, and nobody tells you which ones. Knowledge base: what is true today? Pages with sources and links, corrected by people and extended with each feature. Record: what happened? Decisions with who and when, never changed afterwards.](../pictures/documents-knowledge-record.svg)

## Three things that are easily mixed up

**Your documents** are what people have written: a README, notes, an e-mail from the tax adviser. Each was right on the day it was written.

**The knowledge base** brings them together. If a note says that the shop closes at six, and a later one says seven, there is one page about the opening hours that names both.

**The record** says what happened: who approved what, and when. Nobody can change it. The knowledge base can change every day.

## What is in it

> **Invented example:** a page from the tea shop of Mara and Ben.

```markdown
---
type: concept
sources: ["[[note-from-ben]]", "[[book-a-table-story]]"]
origins: [external]
maturity: validated
checked-against: "code:src/holidays.js"
---
# Holidays

The shop is closed on public holidays and for the first week of August.
Ben keeps the days in a list, because the town adds one of its own each
year ([[note-from-ben]]).

The booking page reads this list ([[book-a-table-story]]).
```

Four things make this more than a text:

- **Sources.** You can follow each statement to where it comes from.
- **Links.** One page is about one thing, and the others are one click away.
- **How settled it is.** "Exploratory" means that somebody wrote it. "Validated" means that somebody checked it. "Decided" means that a person settled it.
- **Its age.** KILN knows when it was last changed, and says when it is time to look again.

## Why not just search the documents?

You could give a model all documents each time and let it look. That works as long as there are few. But each time it has to find anew that two of them contradict each other, and each time it may decide in another way. In a knowledge base this is settled once, and somebody can see it and disagree.

The idea isn't ours. Andrej Karpathy described it in April 2026 as a wiki that a model writes and keeps, while the person reads it and chooses the sources.[^karpathy-2026] KILN adds the labels, the findings and the connection to the code.

## Who reads it

You, a research, and other assistants that you allow to ask. At the start of each feature, KILN also looks for pages that fit, and gives up to four of them to the agent that gathers what is known. What it takes from them stands in `known.md`, and [every later agent gets that](../the-key-concepts/knowledge.md#who-reads-it).

## What it isn't

It doesn't decide anything. A page can be wrong, and a gate doesn't open because of a page. And it isn't the manual of your product. That belongs into your repository, for your users.

## Sources

[^karpathy-2026]: Andrej Karpathy, *LLM Wiki*, a text on GitHub Gist, 4 April 2026. An idea and no study: it measures nothing. [gist.github.com](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)

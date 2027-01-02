---
type: Explanation
title: How knowledge comes to be
description: How a source becomes pages, who writes them, and how you see where a sentence comes from.
parent: Knowledge bases
nav_order: 2
tags: [user, knowledge]
minutes: 6
before: What a knowledge base is
status: stable
---

# How knowledge comes to be

An agent called the **keeper** reads each new source and writes it into the pages. The source itself is kept word for word. So you can always compare what was said with what was made of it.

![A sequence between you, KILN, the keeper and the knowledge base. You add a document. KILN looks for secrets and whether the text may leave, and keeps the document word for word. The keeper reads what is there and writes new and changed pages. KILN saves them as one commit and shows you what changed. You leave it or take it back.](../pictures/how-knowledge-comes-to-be.svg)

## Step by step

**1. KILN looks at the source.** If there is something in it that looks like a password or a key, it is refused, and you get the line. Then KILN looks whether the text may go to the model of the keeper. If that model runs elsewhere and your rules forbid it, nothing is sent.

**2. The source is kept.** It goes into the folder `raw` and is never changed.

**3. The keeper reads.** First the source, then the list of all pages, then those that the source is about or may contradict.

**4. It writes.** It should rather change a page than add one, and it leaves standing what a person wrote. Each statement names its source. What nobody said, it may not write.

**5. KILN saves everything in one commit.** So one source can be taken back as a whole.

There is no approval before this. That sounds careless in a program that asks you everywhere else. But a page decides nothing, and it can be taken back. If you had to approve every page, you would soon stop adding anything.

## Where sources come from

| Source | How it gets in |
|---|---|
| Your documents | You choose them in the setup, or add them later |
| Your notes and your Feed | You pass them on when they are ready |
| A research | When you complete it, its page goes in |
| Each decided gate | By itself: what was decided, and what came out |
| The code | When you let KILN read it |
| An answer | When you keep it |

## Two kinds of origin

Each page says where it comes from. **From outside** means that a person or a source said it. **Made by the factory** means that KILN wrote it from its own work.

The difference matters. If a factory only ever reads what it wrote itself, it gets surer and surer, and no more right. When KILN looks through the knowledge base, it can tell such pages apart.

## When two sources disagree

The keeper doesn't decide which one is right. It writes down both and says so at the end. A person decides, because the newer one isn't always the right one.

## Following a sentence back

Open a page, and look at the name behind the sentence. It leads to the source or to another page. If a sentence has no source, treat it as a claim. [Keep it true](./keep-it-true.md) says what you can do then.

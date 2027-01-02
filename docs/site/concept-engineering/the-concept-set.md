---
type: Explanation
title: The concept set
description: Which pages belong to it, which three a new product needs, how they are connected, and where they are kept.
parent: Concept engineering
nav_order: 2
tags: [user, concepts]
minutes: 6
before: What concept engineering is
status: stable
---

# The concept set

A concept set is a handful of pages about one product. Each answers a question of its own, and they link to each other.

![The Concepts page in the browser. A map shows four pages and the links between them: vision, product brief, booking and product requirements. Below is a list with status, version and owner. On the right is the chosen page, the vision, with the pages that link to it.](../pictures/screen-concept-set.png)

> **Invented.** The tea shop, its pages and all its numbers are made up. The screen is KILN's own.

## The pages

| Page | It answers | |
|---|---|---|
| **Vision** | Why does this exist, for whom, what do we believe, what is it not? | needed |
| **Product brief** | Which problem, which users, what should come of it, and within which limits? | needed |
| **PRD** | What must the product do? Numbered requirements | needed |
| **A concept** of its own | One area or one large idea: why, its principles, how it works, what it is not | as many as you need |
| **System map** | Which parts are there, and what is each responsible for? | once there are several parts |
| **Vocabulary** | What does each word mean here? | as soon as two people mean different things |
| **Open decisions** | What is settled, by whom, and what is still open? | as questions come up |

"Needed" means for a new product. KILN asks for these three before the first feature begins.

## How large

As small as you can. For a tool that you write for yourself, vision and brief fit on one page:

```sh
kiln concept start vision --with-brief
```

A few requirements in the PRD complete it. A platform with several teams may need thirty pages. The concept-maker suggests a size once it knows what you want, and you decide.

More pages are no sign of better thinking. Write a new one when an idea turns up in several places and you explain it each time.

## They belong together

A page names another one in double square brackets, such as `[[booking]]`, in the sentence where it matters. KILN turns this into links in both directions and draws the map.

```sh
kiln concept map
kiln concept list
```

- **A link that leads nowhere stops an approval.** Name the page without brackets until it exists.
- **If you mention another concept without linking to it,** the check says so.
- **A new page never changes an old one.** The map shows the new link from both sides.

KILN also suggests links from a concept to a research that fits. They wait for your yes: `kiln concept links`.

## Where the pages are

Approved pages are in the [knowledge base](../knowledge-bases/what-a-knowledge-base-is.md), as ordinary Markdown. You can read them in Obsidian, in Zed or in any other editor. One thing is different from other pages of knowledge: **no agent writes them.** The keeper, which looks after the knowledge, may link to a concept and may report that something contradicts it. It can't change a word.

Drafts are somewhere else. They are private, and only you can read them until you share or approve them. The name of a draft does stand in the record of the factory. Its text does not.

## How deep

A concept stops where another document begins.

| In the concept | Left for later |
|---|---|
| What a part is for, and what it is responsible for | Its files: *Architecture* |
| What must always be true | How it is saved: *Architecture* |
| What somebody should be able to do, and how it should feel | The exact screen: *Experience design* |
| Which quality comes first | The number to be tested: *Specification* |
| What you don't know | The trial that shows it: a *spike* |

If you go deeper in the conversation, the concept-maker says "For later, not for a concept" and offers to keep it as a note.

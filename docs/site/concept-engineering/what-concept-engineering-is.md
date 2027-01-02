---
type: Explanation
title: What concept engineering is
description: Why a product needs a written idea before its features, who writes it, and what it may and may not decide.
parent: Concept engineering
nav_order: 1
tags: [everybody, concepts]
minutes: 8
before: KILN on one page
status: stable
sources:
  - { id: naur-1985, title: "Programming as Theory Building", resource: "https://gist.github.com/onlurking/fc5c81d18cfce9ff81bc968a7f342fb1", author: "Peter Naur", last_modified: 1985-01-01 }
  - { id: fowler-brooks, title: "Mythical Man Month", resource: "https://martinfowler.com/bliki/MythicalManMonth.html", author: "Martin Fowler" }
---

# What concept engineering is

Concept engineering is the work of finding out what a product is, and writing it down so that others can think with it. In KILN you do it in a conversation with an agent, the **concept-maker**. The result is a small set of connected pages that **you** have approved. The roadmap is drawn from them.

![Ideas, notes and research lead into a conversation. It makes the concept set, which leads to the requirements, the roadmap and the features. From the merged code an arrow leads back to the concept set: what was learned, and what has come to differ.](../pictures/where-concepts-stand.svg)

## The problem it solves

Mara asks for five features for the tea shop. Each is well specified, and each passes its gates. Then a guest books a table for Saturday, and the page for the staff doesn't know what to do with it. One feature thought that a table is a piece of furniture. The other thought it was a time on a certain day.

Nobody made a mistake. Nobody had said what a table *is*. Where a person leaves something open, an agent fills it with what is usual, and it does so again for each feature, each time a little differently.

A specification can't repair this, because it looks at one feature. What is missing is the idea that all features share.

## This is an old thought

Two people have described it long before there were agents.

Fred Brooks held that a system should follow one set of ideas. He would rather leave out a good feature than have one that doesn't fit. Martin Fowler, who sums this up, counts it among the lasting ideas of the book.[^fowler-brooks]

Peter Naur went further. For him the real result of programming is not the code. It is what the people understand: how the program answers to the world, why each part is as it is, and how a new wish fits in. He tells of a compiler that a second group took over, with the full text and the documentation. What they proposed to add would have broken the structure, and the first group saw it at once.[^naur-1985]

Both argue from experience. Neither measured it.

Naur also says something uncomfortable for a page like this: **that understanding can't be written down in full.** We take this seriously. A concept set doesn't replace understanding. It is what remains of the conversations in which people gained it, and a place to start the next one. This is why KILN makes you talk, and doesn't hand you a finished concept to sign.

## What is different with agents

Our view, not a finding: agents make the old problem larger.

- **Code comes faster than understanding.** You can own ten features that you have never thought through.
- **An agent doesn't remember** what you meant last week, unless it stands somewhere.
- **It doesn't ask.** A colleague frowns. An agent writes a plausible answer.

## The rules

| | |
|---|---|
| Your ideas come first | The concept-maker never opens with a finished concept. It starts from what you say |
| Your words stay yours | It can suggest a change, and never makes one |
| Each idea says where it comes from | *From you*, *from research*, *suggested and accepted by you*, or *read in the code* |
| It stays a concept | What, why, and how the parts belong together. No files, no tables, no screens in detail |
| It is never finished | You can change it at any time. Work that is under way doesn't change with it |

## It guides, and decides nothing

An approved concept admits no feature and passes no gate. Judges don't measure the work against it. They measure against the specification, the approved design and the rules of the project.

This is on purpose. A concept is written in broad words, and broad words make poor measures. If something in it has to be kept, put it where it binds: as a requirement in a specification, or as a principle in the constitution.

**Don't confuse it with the Concept gate.** That gate asks of *one feature* whether it is worth building. Concept engineering is about the whole product and is not a gate.

## When you need it

- **A new product:** always. KILN doesn't begin the first feature without a vision, a brief and a list of requirements. For something small this is an evening and two pages.
- **Code that is there:** if you like. KILN offers it once, and you can decline.
- **One clear feature in a product that everybody knows:** not at all. Write the specification.

[^fowler-brooks]: Martin Fowler, *Mythical Man Month*. His account of the book by Fred Brooks. We read Fowler's page and not the chapter itself. [martinfowler.com](https://martinfowler.com/bliki/MythicalManMonth.html)
[^naur-1985]: Peter Naur, *Programming as Theory Building*, 1985. An essay with two cases and no measurements. We read most of it in a copy that somebody else has typed. [gist.github.com](https://gist.github.com/onlurking/fc5c81d18cfce9ff81bc968a7f342fb1)

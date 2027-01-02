---
type: Explanation
title: From concepts to features
description: How a sentence in the vision becomes a requirement, a feature and a commit, and what happens when idea and code drift apart.
parent: Concept engineering
nav_order: 7
tags: [user, concepts, roadmap]
minutes: 8
before: Approve a concept and keep its versions
status: stable
---

# From concepts to features

A concept that nobody uses is decoration. In KILN it is the first thing that the planner reads, it stands beside each gate as background, and after each merge it is compared with what was built.

## The chain

![Six steps in a row: the vision, the concept Booking, the requirement BOOK-2, the feature on the roadmap, FR-004 in the specification, and the commit. Each links to the one before it.](../pictures/from-the-vision-to-the-commit.svg)

You can follow it in both directions: from an idea to where it was built, and from a feature to why it exists. In the browser, the page of a concept shows **What came from this page**.

The middle piece is the **PRD**. Each requirement in it has a number that stays, a priority, and a link to its concept:

> **BOOK-2** (Must) A table is never given away twice. → `[[booking]]`

Let the concept-maker propose requirements from the approved concepts, and decide on each of them. One without a concept behind it is marked. Either the concept is missing, or nobody needs the requirement.

## What is covered

```sh
kiln concept coverage
```

This shows which requirements have a feature on the roadmap, which are put off, and which features serve no requirement. You see the same at the Roadmap gate, along with whether the concepts behind a feature are approved.

KILN counts this and doesn't judge. **It never stops you.** If you don't want a requirement now, say why:

```sh
kiln concept defer BOOK-3 --reason "Guests can call to cancel for now"
```

A requirement is no promise. It is built when you choose its feature at the Roadmap gate.

For a new product the rest grows from the set as well: the constitution, the rules for the design, and the first roadmap.

## At the gates

The brief of a gate shows the concept behind the feature, with its version, under a sentence which says that the work isn't measured against it. If a judge has nothing but a concept to rest a finding on, the finding is marked.

Judges in the cloud get no concepts at all.

## When you change your mind

You will, and you should. After the first feature you know more than before.

- **A feature that is being built keeps the version it began with.** Nothing changes below it. Its next brief says that there is a newer one.
- **If the feature should follow the new version,** you decide it and say why. It counts from the next step on, and no gate that is settled opens again:

  ```sh
  kiln concept pinned 9d39b2e3
  kiln concept adopt 9d39b2e3 booking --reason "Two hours instead of an hour and a half"
  ```

  The number in it is the one that `kiln concept coverage` shows beside a feature.

- **Features that are waiting** and touch the change are marked at the Roadmap gate.

## When the code says something else

Building teaches, and sometimes the code is right. After a merge a model on your Mac compares what was built with the concepts behind it. Nothing waits for it.

![The concept says thirty days, the merged code says ten. KILN shows both and changes neither. A person chooses: revise the concept, propose a feature, or accept the difference with a reason.](../pictures/when-idea-and-code-differ.svg)

```sh
kiln concept differences
```

You see both sides, and have three answers. **Revise** the concept, because the code is right. **Propose** a feature, because the concept is right. Or **accept** the difference and say why. KILN corrects neither side by itself.

> **Careful.** The comparison misses much. We planted ten contradictions. A small model found four or five of them, a larger one six and nine in two runs, and the larger one also reported more that wasn't there. "Nothing new" doesn't prove that idea and code agree.

There are further limits. A very large merge is compared only in part, and KILN says what was left out. Tests and prose aren't compared. And if KILN was set up for a project in such a way that its settings lie outside the repository, the comparison doesn't work yet.

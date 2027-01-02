---
type: Explanation
title: The documents of a feature
description: Which documents come to be on the way, how each leads to the next, and where they are kept.
parent: The key concepts
nav_order: 5
tags: [user, documents, specification]
minutes: 5
before: Agents and judges
status: stable
---

# The documents of a feature

Each gate has a document, and each document answers one question for those after it. Together they lead from "why do we want this" to the line of code that does it.

![The chain of documents. Concept, why. Design, which structure. Experience, which screens. Specification, what counts as done. Plan and tasks, in which pieces. Then code and tests, and at the end the pull request. Code and tests are checked against the specification.](../pictures/the-documents-of-a-feature.svg)

## Who reads what

| Document | File | The question | Read later by |
|---|---|---|---|
| What is known | `known.md` | What do the code, the knowledge and other sources say already? | The concept |
| Concept | `concept.md` | Why, for whom, and on which premises? | Everybody after it |
| Design | `design.md` | Which parts, and how do they work together? | The specification and the plan |
| Experience | `experience.md`, with drawings | What does a user see and do? | The specification and the UI review |
| Specification | `spec.md` | What counts as done? | The plan, and every judge after it |
| Plan and tasks | `plan.md`, `tasks.md` | How, and in which pieces? | The worker |
| Pull request | `pr.md` | What is new, and why should it be merged? | Your colleagues |

The documents are in your repository, in a folder for each feature under `specs/`. They travel with the code and can be read without KILN. Plan, tasks and specification have the form of [Spec Kit](https://github.com/github/spec-kit), an open tool by GitHub.

## Following a thread

Take one sentence from the specification:

> **FR-003** On a public holiday the page MUST NOT offer a booking, and MUST name the holiday.

The number goes with it. A task in `tasks.md` names FR-003. The commit for that task belongs to it, and so does a test. At the Verification gate the requirement stands beside its evidence. If you wonder in a year why the page behaves like this, you can go back along the same thread to the concept, and read what Ben said about last Christmas.

It also works in the other direction. Code that belongs to no requirement is a question: who wanted this?

## The constitution

One document stands above all others. The **constitution** has the rules that hold for every feature of the project, such as "no new packages without a reason". Those who write the architecture, the specification and the plan work with it, and the judges measure with it. You approve it before the first feature, and it should change rarely. How to write one is in [Write the constitution](../build-a-product/write-the-constitution.md).

## When documents go out of date

The documents of a feature describe one moment. They say what was agreed when it was built. When a later feature changes something, it has documents of its own. The old ones stay as they are, like a signed contract.

For how things are *today*, look into the [knowledge](./knowledge.md). It is brought up to date with every feature.

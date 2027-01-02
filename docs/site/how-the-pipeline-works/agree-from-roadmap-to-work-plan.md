---
type: Explanation
title: "Agree: from Roadmap to Work plan"
description: What is decided before any code is written, and how a document comes to your gate.
parent: How the pipeline works
nav_order: 3
tags: [engineer, pipeline, documents]
minutes: 8
before: One feature from start to merge
status: stable
---

# Agree: from Roadmap to Work plan

Five of the twelve gates lie before the first line of code. At each of them a document is written, checked and brought to you. All five work in the same way.

![A sequence between you, KILN, a writer and a judge. KILN gives the writer the task and the approved documents, and checks the form of what comes back. A judge looks for weak points, the writer answers each objection once, and the judge says what is still open. You get the document with the objections, and send comments or approve. KILN commits the approved document.](../pictures/a-gate-with-a-document.svg)

## First: the Roadmap gate

Here a feature begins. Before you say yes, the page shows:

- which gates the feature will pass,
- which model works at each, and where it runs,
- what may leave your Mac,
- what it may cost at most. $5 is filled in, and you can change it,
- what is missing, such as a model that isn't there.

If something is missing, you learn it now and not in the middle.

## How a document comes to be

**1. The writer gets its task.** It is told the feature, its job, the names of the approved documents, and your comments from earlier rounds. It reads files of the project if it needs them. It can write only in the folder of this feature.

**2. KILN checks the form.** This needs no model. Is the right file there? Is text of the template still in it? Does every requirement have a number of its own, and every requirement a task in the plan? If something is wrong, the writer gets the list and up to two more tries. After that the feature stops and shows you what is wrong.

**3. A judge reads it**, at Architecture and Experience design. The writer answers each objection once, by changing the document or by saying why not. The judge looks once more. Then the gate opens, even if they don't agree.

**4. You read it.** Open objections stand first.

The writer and the judge get one round and no more. Two models can discuss without end, and agree in the end on something that nobody wanted. You see where they differ, and you decide.

## Questions

If something is unclear, a writer isn't supposed to guess. It asks up to three questions, each with an answer it suggests. You can't approve while a question is open. You can answer and approve in one go.

At the Specification you can also ask KILN to **look for what is unclear**. It then asks at most five questions, one after the other. This is often worth it for a feature that somebody else described.

## Comments

You comment on a part of the document, and the comment waits until you decide. If you send the document back, the writer gets all comments at once. In the next round each comment has an answer beside it: what was changed, or why not. A comment without an answer is named.

You can also change the words yourself. Later rounds keep them, and if one is changed after all, the gate says so.

## The five documents

| Gate | You get | Look at |
|---|---|---|
| Concept | What is known, and why this should be built | The premises. Is one of them wrong? |
| Architecture | The parts, and how they work together | What was decided against, and why |
| Experience design | Screens as drawings that you can open | The states: empty, slow, failed |
| Specification | Numbered requirements | What is missing, more than what is there |
| Work plan | Tasks with the files they change | Whether you would do it in this order |

The Specification deserves the most time. Everything after it is measured against it, and this is the last moment when a change costs nothing but words.

## What comes next

Once you approve a document, it is a commit on the branch of the feature. Later steps read exactly this version. If you find out later that it was wrong, you can [send the work back to it](./objections-repairs-and-limits.md#sending-work-back).

---
type: Explanation
title: Gates and decisions
description: What a gate is, what you can do there, and why nothing ever decides itself.
parent: The key concepts
nav_order: 3
tags: [user, gates]
minutes: 7
before: Workshop, factory, feature
status: stable
---

# Gates and decisions

A gate is a point where the work stops until a person decides. It comes at the moment when a decision is cheap to make and expensive to make later.

![The twelve gates in four rows. Choose: Roadmap. Agree: Concept, Architecture, Experience design, Specification, Work plan. Build and prove: Implementation, Code review, UI review, Verification. Release: Documentation, Merge. At Architecture, Experience design, Code review, UI review and Verification a judge reads the work before you.](../pictures/the-gates-one-by-one.svg)

## Why stop at all

You could let an agent work through to the end and look at the result. For small things that is the better way. For larger ones you face a finished pile of changes, and the only choices left are to take it or to start again.

A gate splits this into smaller questions, each at its own time. Whether the idea is right is settled before anybody thinks about structure. What counts as done is settled before code is written. You never have to judge everything at once.

## What a gate shows you

Every gate has the same form, which KILN calls the **brief**:

- **the question**, in one sentence,
- **the document** or the built work itself,
- **what judges and checks found**,
- **what happens** with each possible answer,
- **what came before**: the earlier rounds, and what changed since you last looked.

You don't have to read everything. But everything that the decision rests on is there.

![KILN in the browser at the Specification gate of an invented tea shop. At the top is the question “What exactly counts as done?” and the line of the twelve gates, four of them decided. Below are the decision and the document. At the right is the box Your move: Approve can't be chosen yet, because three questions have no answer.](../pictures/screen-specification.png)

## What you can do

| You decide | What happens then |
|---|---|
| **Approve** | The factory goes on to the next gate |
| **Send it back** | The same writer gets your comments and changes the document. You see it again |
| **Reject, to an earlier gate** | The mistake was made earlier. The work goes back there, and everything after it is decided again |
| **Start again** (Code review, UI review) | The approach was wrong. The code is built anew from the safe point |
| **Split** (Implementation) | A part becomes a feature of its own |

"Reject" sounds harsher than it is. If you notice at the Specification that the concept rests on a wrong idea, going back costs you a new round of documents. Going on can cost you the whole feature.

## Nothing decides itself

Three things are never a yes: a missing answer, a judge who is satisfied, and KILN being restarted. A gate can wait for a minute or for three weeks. When you come back, it is exactly as you left it.

## When you don't want to decide everything

You may not need to see every gate of every feature. Once you have approved the Specification, you can **hand over the rest** of that feature. KILN then approves the gates after it in your name, and the record says so. It doesn't claim that you looked.

This has limits:

- Only the person who approved the Specification can do it, and only for this one feature.
- It **ends at the first objection** by a judge. Then KILN waits for you again.
- The UI review isn't included, because somebody should look at a screen before others use it.
- The merge stays with you, unless you include it.
- The gates from Roadmap to Specification can never be handed over. What is built is always your decision.

Use it once you know how your factory works, and not for the first features.

## A gate that nobody reads

A gate is only worth something if somebody reads. If you notice that you approve without reading, don't feel guilty. Change something: make the features smaller, hand over the later gates openly, or don't use KILN for this kind of work. An honest "I didn't look" is better than an approval that isn't one.

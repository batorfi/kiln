---
type: Explanation
title: From a decision to its effect
description: What KILN checks when you press Approve, what it saves, and how the next step begins.
parent: The architecture
nav_order: 3
tags: [engineer, architecture]
minutes: 6
before: Work that survives a crash
status: stable
---

# From a decision to its effect

Your decision is checked against what you saw, saved together with its entry in the record, and only then does anything happen. The one who decides and the one who carries it out are two separate parts.

![A sequence between you, the gate, the store and the way of the feature. You approve, naming the text you read. The gate checks the person, the text and the facts. Decision and entry are saved in one commit. You are told that it is saved. The way of the feature reads the decision from the store and begins the next step.](../pictures/a-decision-and-its-effect.svg)

## 1. The decision says what it is about

It isn't just "yes". It names:

- the gate, and what you want: approve, ask for a revision, reject and so on,
- you,
- the **text** that you read, by its fingerprint,
- the **state of the facts** when it was shown, such as test results and objections.

## 2. KILN checks it

In this order, and the first "no" ends it:

1. May this person decide here? They need the role Decider, or somebody has [handed the gate over](../work-as-a-team/review-across-people.md) to them.
2. Is this choice offered at this gate?
3. Did you read the text that is there **now**?
4. Is something in the way that a program can see? At Implementation, the commands must be allowed. At Merge, nothing may conflict or look like a key.
5. Did the judge object? Then you have to accept each objection, with a reason.
6. Have the facts changed since you opened the page?

A refusal says why, and the gate stays open. The sixth check surprises people: you press "Approve", and KILN asks you to look again, because a test has failed meanwhile. That is its purpose.

## 3. It is saved once

Decision and entry go into the store in **one** transaction. Only when it is complete do you hear "approved". From then on it holds, even if the Mac goes off in the same second.

It can't be changed afterwards. If you want something else, you [go back](../how-the-pipeline-works/objections-repairs-and-limits.md), and that is a decision of its own.

## 4. The next step begins

The feature has a program of its own that leads it from gate to gate. When the gate is settled, this program wakes up and reads the decision **from the store**, never from memory. It looks up in the flow what follows, and begins it.

It can't decide a gate itself. There is no code in it for that.

If the process dies between 3 and 4, the decision is there and the next step isn't. At the start KILN sees that and begins it. It does so under a name that follows from the gate, so the step can't begin twice.

## 5. Others hear of it

Afterwards, and without holding anything up, the record tells its [readers](./the-record-and-its-views.md): the pages in your browser, the notification, the story of the feature in the knowledge base. If one of them fails, your decision isn't affected.

## When KILN passes a gate for you

You can allow that for some gates, within limits that you set. Then KILN uses the same way with the same checks, and the record says that it was KILN, in whose name, and by which rule. It is never written down as if you had pressed the button.

## Where to read on in the code

| Part | File below `kiln/packages/` |
|---|---|
| The checks and the commit | `durable/src/gate/move.ts` |
| The way from gate to gate | `durable/src/walk/walk.ts` |
| Which gates there are | `contracts/src/flow/` |
| Kills in the tests | `durable/src/hooks.ts` |

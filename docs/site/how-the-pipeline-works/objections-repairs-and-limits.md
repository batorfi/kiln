---
type: Explanation
title: Objections, repairs and limits
description: What happens when a judge objects, when a step fails, and when the money ends.
parent: How the pipeline works
nav_order: 6
tags: [engineer, pipeline, errors]
minutes: 7
before: "Release: Documentation and Merge"
status: stable
---

# Objections, repairs and limits

Something will go wrong in almost every feature. KILN has one rule for all of it: it repairs what it can within a fixed limit, and then it stops and asks you. It never tries forever, and it never hides what is open.

![A sequence between you, KILN, the worker and the verifier. The verifier says that requirement FR-004 is not proven. KILN passes the finding to the worker, runs the commands after the repair, and asks the verifier to look again. After two rounds, or as many as you set from none to three, the gate opens with what is still open. You accept it or reject.](../pictures/an-objection-at-verification.svg)

## A judge objects

| Where | What happens by itself | Then |
|---|---|---|
| Architecture, Experience design | The writer answers once, and the judge looks once more | You see what is open |
| Code review, UI review | Nothing | You send the findings to the worker, or not |
| Verification | The worker repairs, in two rounds. You can set none to three at the Roadmap gate | You see what is open |

You can approve although an objection is open. Then you have to write why. The reason stands at every later gate and in the pull request. That is no punishment. Judges are wrong sometimes, and the next reader should know that somebody thought about it.

If a judge gives no answer at all, the gate says so. Silence never counts as "fine".

## A step fails

| What failed | How often KILN tries | What you can do |
|---|---|---|
| The form of a document | three times in all | Read what is wrong, and give a hint |
| The tests of a task | three times in all | The same, or choose a stronger model |
| A model doesn't answer | It waits and tries again | Wait, or choose another model |

Then the feature **stands still**. It stays exactly as it was, and all finished work is kept. You have four ways on:

- **Try again**, if possible with a hint. One sentence from you is often worth more than another try.
- **Another model** for this step.
- **Do it yourself.** You repair it in the copy of the feature, and KILN goes on from there.
- **End the feature.** The branch and the record stay.

In the terminal:

```sh
kiln feature go-on
```

This shows what stands still and why. `kiln feature go-on again --hint "<text>"` tries again with your hint.

## The money ends

Each feature has a limit for models that cost money. Before a request that could go over it, KILN stops and asks whether you want to raise it. It doesn't stop in the middle of an answer, and nothing that is finished is lost.

There is a second limit that KILN doesn't control: the one at your provider. If it is reached, requests fail there, and the feature stands still until you raise it.

Models on your own Mac cost nothing and don't count.

## Sending work back

At most gates you can **reject to an earlier gate**. Implementation, Code review and UI review are the exceptions. If you see there that the mistake lies further back, go on to Verification and reject from there. Do this when the mistake lies there. If the code is right but the specification was wrong, no repair of the code will help.

What was approved in between is decided again, because it rested on the old version. This costs time. It costs less than building on something that you know is wrong.

**Start again** at Code review is different. The documents stay, and the code is built anew from the safe point, by a worker who gets the findings. Choose it when the code can't be saved by repairs.

## What to take from it

If features in your factory often stand still at the same place, the cause is rarely bad luck. Under **Insights** you see where it happens. The usual causes are tasks that are too large, requirements that two people would read in different ways, and a worker model that is too weak for your language.

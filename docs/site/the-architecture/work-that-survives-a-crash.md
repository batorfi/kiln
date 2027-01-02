---
type: Explanation
title: Work that survives a crash
description: How KILN goes on after a power cut in the middle of a step, and why nothing is approved by accident.
parent: The architecture
nav_order: 2
tags: [engineer, architecture]
minutes: 7
before: The system at a glance
status: stable
---

# Work that survives a crash

KILN saves each finished piece of work in one transaction, and after a crash it goes on from the last one. What was half done is done again. A gate that waited still waits, for as long as you need.

![A sequence between a step, the store and the owner. The step asks a model and gets an answer. The answer is saved. Then the process dies during the next question. A new owner takes over, reads what was saved, and the step asks the second question again. The first one is not repeated.](../pictures/a-crash-in-the-middle.svg)

## Steps save as they go

A step is a conversation with a model that may use tools many times. After **each** use of a tool KILN saves the point it has reached. If the process dies, the next one rebuilds the conversation from there. Nothing that was only in memory counts.

So at most one request or one use of a tool is lost. If the request went to a paid model, you may pay for it twice. That is the price, and we chose it over the alternative, a step that believes it was finished.

**Reading a file again does no harm. Writing might.** Each tool says whether it may be repeated. If not, the model is told that it was interrupted, and looks for itself what is there.

## Work outside the store

A commit in git or a pull request can't be in the same transaction as the store. There KILN works in this order:

1. Save **what shall be done**.
2. Do it, with a mark that names the step.
3. Save that it is done.

After a crash between 2 and 3 KILN looks for the mark first. A commit that names the step is there already, so it isn't made again. This is why each commit of KILN carries a line with its step.

## Gates have no clock

A gate that waits for you is a saved state and not a running program. It has no timer, and no default answer after a while. It doesn't matter how often the Mac restarts.

Many systems give up on a task that failed several times in a row. For gates this is switched off, because "gave up" would be an answer that nobody gave.

## Two clicks, one decision

Each decision has a key. Sent twice, it counts once, and the second sender gets the first answer. If two different decisions arrive at the same moment, one wins, and the other is told which one.

## How we test it

There are 58 named places in the code where a test can kill the process for real, with `SIGKILL`. A fresh process then reads what is left and compares it with rules such as "no gate is half decided". A check makes sure that each named place is really reached.

Some results, from the tests of the core in October 2026:

| Test | Result |
|---|---|
| 300 kills at random moments while a gate opened and was decided | No rule broken |
| 100 different decisions sent at the same moment | 1 counted, 99 refused, and told which one won |
| 50 owners started at the same moment for one store | 1 became owner, 49 were refused |
| 100 open gates and 20 running steps, killed and started again | Ready after 42 ms |

Random kills can show a fault, but they can't prove that there is none. The named places carry the proof. The lock for owners is an example: our first design let two owners through in two of five rounds, and only this test found it.

## What it doesn't protect against

- **A broken disk.** Make backups, as for any other work.
- **A store from another version of the library.** KILN refuses to open it rather than guess.
- **A step that is wrong.** It survives the crash as faithfully as a good one. Judges and you are there for that.

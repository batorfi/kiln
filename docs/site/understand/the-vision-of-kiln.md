---
type: Explanation
title: The vision of KILN
description: What KILN believes, who it is for, what it is not, and how we will know whether it works.
parent: Understand
nav_order: 4
tags: [everybody, vision]
minutes: 5
before: What is an AI software factory?
status: stable
---

# The vision of KILN

KILN is a software factory that you own. It lets agents do real work on real software while the decisions, the code and the record of both stay with you.

## The problem we want to solve

AI can write most of a feature. It can't be accountable for it. People who work with coding agents meet the same four problems.

- **Trust.** A model that writes code and then judges it marks its own homework.
- **Control.** An agent that runs for hours makes thousands of small decisions. You get to see the result when it is finished, and you never shaped it.
- **Ownership.** Your code and your plans go to somebody else's servers, whether you want that or not.
- **Memory.** Weeks later nobody can say why something was built this way. In a team, nobody knows who is building what.

## What we believe

1. **People decide, models work.** No model approves its own work, and a missing answer is never a yes.
2. **Judges are independent.** The agent that checks is never the one that wrote, and it runs on the strongest model you have.
3. **You decide where your models run.** On your own machine, elsewhere, or both. You set the rules for what may leave, and what left is recorded.
4. **Work survives.** A crash, a restart or a closed laptop interrupts a step and never loses a decision.
5. **Everything can be explained.** Each decision has a person, a time and a reason.
6. **Calm beats noise.** A factory works on one feature at a time, one step after the other. That is easier to follow than twenty agents at once, and it suits models on your own machine.
7. **Your workshop is yours.** In a team everybody decides at their own gates. You share plans and knowledge, and nobody decides for somebody else.

Each of these has a price. Judges cost money, gates cost attention, and one step at a time is slower than many at once. We think it is worth paying, and the [second page of this part](./why-the-agentic-lifecycle-needs-management.md) explains why.

## Who it is for

- **Engineers and small teams** who want agents to do real work, under their own control.
- **Organisations with sensitive code** that may not leave, or that must be able to show who approved what.
- **People who look after a product for years** and want the reasons to survive.
- **Everybody who wants to try models on their own hardware** and see in numbers how far they get.

## What it is not

- **Not an autopilot.** Nothing is released that no person approved, either directly or by allowing KILN beforehand to pass a gate.
- **Not a service.** There is no account and no server of ours. You run it yourself.
- **Not a swarm.** One agent, one step at a time.
- **Not a replacement for your judgment.** KILN brings your judgment to the points where it matters most.

## Where we are

KILN is young. It has been built and used by very few people, on Macs with Apple silicon. A real team hasn't worked with it yet. What was never tried and what we know to be wrong is listed in the [release notes](https://github.com/batorfi/kiln/blob/main/RELEASE-NOTES.md), for every version.

## How we will know whether it works

We have set ourselves questions that can be answered with yes or no:

- Can somebody who didn't build KILN get from nothing to their first decision in under an hour?
- Does a feature built with KILN need fewer repairs later than one built without it?
- Can somebody find out after a year why something was decided, in a few minutes?
- Do people still read at the gates after the twentieth feature, or do they just approve?

We can't answer any of these yet. The last one worries us most, because a gate that nobody reads is worse than none. If you use KILN and know something about it, please [tell us](https://github.com/batorfi/kiln/issues).

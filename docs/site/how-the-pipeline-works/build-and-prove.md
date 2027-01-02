---
type: Explanation
title: Build and prove
description: How the code is written task by task, how it is tested without a network, and how judges look at it.
parent: How the pipeline works
nav_order: 4
tags: [engineer, pipeline, tests]
minutes: 8
before: "Agree: from Roadmap to Work plan"
status: stable
---

# Build and prove

The worker gets one task at a time. After each one KILN runs your tests, and only what passes is committed. When all tasks are done, judges compare the result with what was agreed.

![A sequence between KILN, the worker and the copy of the project. KILN gives the worker one task. The worker writes code and tests. KILN runs your commands without a network. If they fail, the worker gets the output to repair it, at most twice. If they pass, there is one commit for the task.](../pictures/building-task-by-task.svg)

## Implementation: the safe point

Before the building begins, you see two things.

**The point it starts from.** It is a commit to which KILN can return at any time. If the approach turns out to be wrong, the work begins here again.

**The commands that KILN will run**, such as `npm test`. You allow them once, and again when they change. KILN runs nothing in your project that you haven't allowed.

## Why the worker can't run anything

The worker can read and write files. It has no command line. It is KILN that runs the tests and gives the worker their output.

This has two reasons. A model that runs its own tests can also say that they passed. Here the result comes from a program. And a test is code that a model wrote a minute ago. KILN runs it in a closed space:

- it reaches no other machine,
- it writes only in the copy of this feature,
- it gets none of KILN's keys.

If your project has to fetch packages, you allow one separate command for that. It runs before the model has written anything, and it is the only one that may use the network. If your tests start a small server on your own machine, you can allow that too.

> **Careful:** the closed space rests on what macOS offers. It is a strong fence and not a prison. If you build something really delicate, use a machine on which there is nothing to lose.

## Commits

Each finished task is one commit that names the feature and the task. If a task writes a test that has to fail at first, it is committed together with the task that makes it pass.

If a command was failing *before* the feature began, KILN says so. You should repair it first. A test that is always red proves nothing.

## Code review

The code reviewer gets the changed files, the approved documents and the output of KILN's own runs. It looks for faults and for anything that differs from the specification. It is also shown what the feature changed in **tests that were there before**, because the easiest way to a green test is to change the test.

You see the findings beside the lines they are about. You can send them to the worker, approve, or start again from the safe point.

## UI review

The UI reviewer compares the built screens with the approved drawings: missing states, wrong words, somebody who can't use it with a keyboard. It reads the code and **has never seen the screen**. Open it yourself before you approve. This is why KILN never passes this gate for you.

## Verification

Now each requirement gets an answer: **proven**, **failed** or **not proven**. Each answer leads to its evidence, usually a test and its output.

If something isn't proven, the worker repairs it by itself, in two rounds unless you set another number. Then the gate opens, and you see what is left.

In the one real feature that we measured, the verifier found seven gaps. Six were repaired without a person, and the seventh stayed open and was named. Some of the accepted proofs were weak, though. One test pressed keys on an imitation of the page that the worker had written for it. So open one or two of the tests, and ask yourself: would this fail if the feature were broken?

Some things only a person can judge, such as "the page feels calm". There you say whether it is met.

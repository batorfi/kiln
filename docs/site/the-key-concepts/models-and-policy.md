---
type: Explanation
title: Models and policy
description: Which model does what, who decides what may leave your machine, and what it means in practice.
parent: The key concepts
nav_order: 8
tags: [user, models, privacy]
minutes: 6
before: Agents and judges
status: stable
---

# Models and policy

You choose which model does which job and where it runs. The policy of a factory says what may leave your machine. Before every request KILN looks into it.

![A request from an agent comes to the policy of the factory. If the text looks like a secret or is restricted, it is stopped. If the rules allow it, it may go to a model elsewhere. Otherwise only a model on your Mac may see it. Each way is noted in the record.](../pictures/models-and-policy.svg)

## Strengths instead of names

You don't choose a model for each of more than twenty agents. Each agent asks for a strength, and you say which model stands for it.

| Strength | Who uses it | Why |
|---|---|---|
| **Strongest** | All judges, and the writer of the specification | Whatever they miss, everybody after them misses too |
| **Standard** | Most writers, the planner and the keeper | Good text and good structure, often |
| **Cheap** | The worker who writes code, and small helpers | They work a lot, and others check them |

The setup asks only for two models: one that judges and one that works. If you have no cheap one, the standard one does its jobs, and one single model can do everything. But then it judges its own work, and KILN tells you so. You can change an agent's strength at any time, except for judges. They always use the strongest.

It may surprise you that the cheapest model writes the code. In the feature that we measured, it did, and the code cost 19 cents of $7.49. With a clear specification, small tasks and tests, that was enough. If it isn't in your project, give the worker a stronger model.

## Where models run

Each factory has one of three settings:

- **Only on this machine.** Nothing goes to a model elsewhere. KILN refuses any setting that contradicts it.
- **Here, and elsewhere where it is allowed.** You say which kinds of text may go: changes to the code, specifications, designs, and everything else.
- **Elsewhere first.** Most requests go to models elsewhere.

Two things are stopped in every case: text that looks like a password or a key, and pages that you marked as restricted.

## Which should I take?

| Your situation | A good start |
|---|---|
| Open source, or a project of your own | Models elsewhere, with a limit |
| Code that may not leave your company | Only on this machine, with at least 64 GB of memory |
| You want to keep your code here, but want good judges | Write here, judge elsewhere. The judges then see the code |
| You don't know yet | Models elsewhere with a small example project. Decide about the real one afterwards |

The third line is a compromise that is easy to misunderstand. A judge has to read what it judges. If a judge runs elsewhere, the code goes there too.

## What to expect from models on your Mac

They cost nothing and nothing leaves. They are also slower and weaker than the large ones. They miss more as judges, and you will send more back. They get better every few months. KILN tries each model before it uses it and tells you if it can't do the job.

## Changing models

Models come and go. When a new one appears, you change one line, and the next step uses it. Specifications, knowledge, tests and the record stay as they are. This is the reason why KILN keeps them apart from the models.

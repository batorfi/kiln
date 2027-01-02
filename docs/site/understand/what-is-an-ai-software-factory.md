---
type: Explanation
title: What is an AI software factory?
description: A way to build software with AI agents in fixed steps, where other agents check the work and a person decides before it goes on.
parent: Understand
nav_order: 1
tags: [everybody, software-factory]
minutes: 6
status: draft
sources:
  - id: orosz-2026
    title: "What's a “software factory” anyway?"
    resource: https://newsletter.pragmaticengineer.com/p/what-is-a-software-factory
    author: Gergely Orosz
    last_modified: 2026-12-08
  - id: panickssery-2024
    title: LLM Evaluators Recognize and Favor Their Own Generations
    resource: https://arxiv.org/abs/2404.13076
    author: Arjun Panickssery, Samuel R. Bowman, Shi Feng
    last_modified: 2024-04-15
  - id: huang-2024
    title: Large Language Models Cannot Self-Correct Reasoning Yet
    resource: https://arxiv.org/abs/2310.01798
    author: Jie Huang and six others
    last_modified: 2024-03-14
  - id: chen-2025
    title: Do LLM Evaluators Prefer Themselves for a Reason?
    resource: https://arxiv.org/html/2504.03846v3
    author: Wei-Lin Chen and four others
    last_modified: 2025-12-12
---

# What is an AI software factory?

An AI software factory builds software in fixed steps. Agents do the work of each step, independent judges check the steps that are hard to undo, and a person decides before the next step begins. What comes out is tested software, together with a record of how it came to be.

The name is older than the technology. It was coined in 1968, and companies such as Hitachi later used it for organising development with standard methods, trained staff and quality controls. Today it means something new: systems in which AI agents do most of the writing.[^orosz-2026] People use it for very different things, including systems that run without any human input. This page explains what we mean by it, and why in KILN a person stays in charge.

## Three ways to work with a model

![Three rows. With an assistant: you ask, a model writes, you check every line. With an agent alone: you ask, it plans, writes, tests and judges itself, and you see the end. In a factory: for the architecture, the code and the proof, an agent works, a judge checks, and you decide before the next one begins. A record runs below all three.](../pictures/three-ways-to-work-with-a-model.svg)

**With an assistant**, you ask for a function and get one. You stay close to the code, and everything the model writes is yours to check. This works well while the pieces are small. The more the model writes, the more you have to read, and at some point you read less carefully than you should.

**With an agent that works alone**, you describe a goal and come back to a finished change. You save time at the beginning and may pay for it at the end. On the way the agent settled many questions that you never saw: what happens when a booking is cancelled, which library to use, what to do with an empty list. You find its answers in the code, if you find them at all.

**In a factory**, the same work is divided into steps, and each step ends in something you can read: a concept, an architecture, a specification, a plan, then code, then proof that the code does what was specified. Between two steps is a [gate](../look-it-up/terms.md#gate). The work stops there until you approve it, send it back with comments, or reject it.

The difference is *when* you decide. A sentence in a specification takes a minute to change. If you find the same mistake in finished code, the work has to go back through several steps.

## What makes it a factory

Four things separate a factory from a chain of prompts.

1. **The steps are fixed.** Every feature takes the same route, so you know what you will be asked and when. Small features can skip some steps, and that too is a decision.
2. **Nobody approves their own work.** The agent that writes is never the one that judges. A [judge](../look-it-up/terms.md#judge) can object, but it cannot approve.
3. **A person decides.** Silence is not consent. If you don't answer for a month, the feature waits for a month. You can allow KILN to pass some later gates by itself, but only if you say so beforehand, and only as long as no judge objects.
4. **Everything is recorded.** Each decision is kept with its time, its author and its reasons. Six months later you can still find out why something was built the way it was.

## Why the judge is somebody else

It would be simpler to let an agent check its own work, and sometimes it helps. Research suggests that it isn't enough.

- In a study of text summaries, three language models rated their own summaries higher than those written by other models or by people.[^panickssery-2024]
- In a study of reasoning tasks, models that reviewed their own answers without outside help mostly got worse. One model fell from 76 to 42 percent correct on one set of questions after two rounds of reviewing itself.[^huang-2024]
- A later study qualifies this. It looked at mathematics, general knowledge and code, where the right answer can be checked. When strong models preferred their own answers there, it was mostly because those answers were better.[^chen-2025]

These studies used models that are older than today's, and only the last one looked at code. They don't prove that a separate judge finds every mistake. They are a good reason not to rely on a model's opinion of itself, and to look for evidence from outside: another model, a test that runs, or a person who knows what was meant.

## When you don't need one

A factory takes time. You read documents and make decisions before there is any code to look at. That is not always worth it.

- **For small changes**, an assistant is the better tool. Nobody needs a specification to change a colour.
- **For experiments**, where you want to find out what you want, gates get in the way. KILN has the [bench](../look-it-up/terms.md#bench) for that, where you try something and throw it away.
- **If nobody has time to read**, a factory won't help. Approving without reading gives you the cost of the process and none of its benefit.

It is worth the effort when a misunderstanding would be expensive: when a feature takes days rather than minutes, when others depend on it, or when somebody will ask later why it is the way it is.

> **Our view, not a finding.** There is no independent study of KILN. We believe that decisions made early and checked by somebody else lead to better software, and KILN itself is built by the same process. The next page looks at what has been measured, including results that speak against it.

## In short

- An assistant answers, an agent delivers, and a factory lets you decide along the way.
- In KILN, agents write, judges check, and people decide.
- It pays off for work in which a misunderstanding would be expensive, and not for small changes.

**Next:** [Why the agentic lifecycle needs management](./why-the-agentic-lifecycle-needs-management.md)

[^orosz-2026]: Gergely Orosz, *What's a "software factory" anyway?*, The Pragmatic Engineer, 8 December 2026. Covers the history of the term and how companies use it today. We read the part that is free. [newsletter.pragmaticengineer.com](https://newsletter.pragmaticengineer.com/p/what-is-a-software-factory)
[^panickssery-2024]: Arjun Panickssery, Samuel R. Bowman and Shi Feng, *LLM Evaluators Recognize and Favor Their Own Generations*, 2024. Tested three models on summaries of news articles. The authors did not control for how good the summaries really were. [arxiv.org](https://arxiv.org/abs/2404.13076)
[^huang-2024]: Jie Huang and six others, *Large Language Models Cannot Self-Correct Reasoning Yet*, ICLR 2024. Tested four models on mathematics, common sense and questions of fact. The numbers are for GPT-3.5 on CommonSenseQA; GPT-4 lost 2 points there. [arxiv.org](https://arxiv.org/abs/2310.01798)
[^chen-2025]: Wei-Lin Chen and four others, *Do LLM Evaluators Prefer Themselves for a Reason?*, version of December 2025. They also found cases in which a model preferred its own wrong answer. [arxiv.org](https://arxiv.org/html/2504.03846v3)

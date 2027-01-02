---
type: Guide
title: A new codebase
description: How you go from an empty repository to the first features, and what you should decide yourself.
parent: Build a product with KILN
nav_order: 3
tags: [user, engineer, greenfield]
minutes: 9
before: From an idea to a roadmap
status: stable
---

# A new codebase

In an empty project there is nothing that could contradict an agent. It will choose a language, a structure and a dozen libraries in a few minutes, and you live with them for years. So these things are decided first, by you, and written down with their reasons.

![Five steps one below the other. Vision, brief and PRD: what and why. Constitution: the rules, with screens also an experience charter and a design system. Technology decisions: language, storage, tests, each with its reason. Walking skeleton: the first feature, one thin path through everything. Features, each one usable, the riskiest first.](../pictures/a-new-codebase.svg)

In the browser, the page **Foundations** leads you through the first four steps. It shows what is done and what comes next.

## 1. What and why

Write a **vision**, a **product brief** and a **PRD**. They can be short. For a small product, the vision is half a page:

> Mara's tea shop has twelve tables. Guests call to book one, often while Ben is serving. We want them to book by themselves, and Ben to know in the morning who comes.

The brief adds who the users are, what should be true afterwards, and what the product **won't** do. The PRD has numbered requirements.

KILN doesn't begin a feature in a new codebase before these three are approved. Everything after them refers to them.

## 2. The rules

KILN drafts a **constitution** from your brief. Each rule says where it comes from. Cross out what you don't mean, and keep few. [Write the constitution](./write-the-constitution.md) shows how.

If the product has screens, two more follow: the **experience charter** with the users, their most important journeys and the principles, and the **design system** with colours, type and components. [Design the interface](./design-the-interface.md) has more on them.

## 3. The technology

KILN lists the choices that are open: language, storage, how tests run, how it is delivered. For each there are options.

- If you know the answer, decide it and write one sentence why.
- If you don't, begin a [research](./think-before-you-build.md).
- If reading doesn't help, try it in a spike.

Take what you know, if nothing speaks against it. You will have to read this code. An agent writes in any language, but you can only judge the ones that you understand.

KILN keeps each decision with its reasons and what was not chosen.

## 4. The walking skeleton

The first feature is always the same kind: **one thin path through everything**. For the tea shop that could be a page that saves one booking and shows it again. It is ugly and useful, because it contains:

- the structure of the project,
- a test that really tests something, and the command that runs it,
- the checks that run with every pull request,
- a description of how to start it.

When it is done, KILN can prove it in a fresh copy: fetch, build, test, run. What works only on your own machine is found here.

## 5. Then, features

From now on each feature goes through the twelve gates. Two rules help at the beginning:

**Each feature should be usable.** Don't build the storage first, then the logic, then the pages. You would see only at the end whether they fit together.

**The riskiest first.** If nobody knows whether guests will book on a phone, find out with the second feature and not with the tenth.

## What it costs you

This is more reading and deciding than you may like on the first day. In return the agents have something to stand on, and so do you. If you want to try an idea over a weekend, take an assistant, or a spike. Come back when the idea is worth keeping.

> **Careful:** the steps of this page are tested with an invented shop and played models. We have not yet built a whole new product with real models from the first line on.

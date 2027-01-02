---
type: Story
title: The brief, the rules and the technology
description: In a new codebase Mara writes down what it is for, which rules hold, and with what it is built.
parent: "The example: a tea shop"
nav_order: 2
tags: [story]
minutes: 6
before: The shop and the idea
status: stable
---

# The brief, the rules and the technology

Mara begins with an empty repository. Before the first feature she needs a few pages: what it is for, what always holds, and with what it is built. It takes her one afternoon.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## What it is for

The **vision** is four sentences long:

> Guests book a table by themselves, at any hour. Ben knows in the morning who comes. Whoever likes to call can go on calling. The shop stays a place where people talk to each other.

The **product brief** adds what the service *won't* do: no payments, no choice of a certain table, no accounts for guests. The **PRD** turns it into eleven numbered requirements.

An agent helps her with each of them, by asking. "What happens with a guest who doesn't come?" it wants to know. Mara has no answer. She writes down *nothing, for now*, and the question waits until the fourth feature.

## Which rules always hold

KILN drafts a **constitution** from the brief. It has nine rules. Mara crosses out four of them, because they would be true for any project in the world. Five stay:

1. No new package without a written reason.
2. Every function that decides something has a test that fails when the decision is wrong.
3. Of a guest we keep the name and the telephone number, and nothing else.
4. Whatever can be done on the page can also be done by a call.
5. No message goes to a guest before a person has read its text once.

[Write the constitution](../build-a-product/write-the-constitution.md) shows them in full. The judges will measure every feature with them. The third will matter sooner than she thinks.

## With what it is built

KILN lists what has to be decided, with options for each.

| Question | Decision | Why |
|---|---|---|
| Which language? | JavaScript | Mara reads it without effort |
| Where do the bookings lie? | In a file | There are forty a day, and not forty thousand |
| How is it tested? | With what Node brings | Nothing to install |
| Where does it run? | On a small computer in the shop | The names of the guests stay there |

The agent recommended a database. That is the usual way, and it gave good reasons. Mara decides against it and writes one sentence why. If that turns out to be wrong, somebody can read what she was thinking.

## One thin path

The first thing that goes through the gates is no real feature. It is the **walking skeleton**: a page that saves one booking and shows it again. It has no design, and Ben finds it ugly.

But now there is a project that starts, a test that runs, and a check with every pull request. Even this tiny path shows something: the small computer in the shop has an old version of Node. Mara finds it out on the first day, and not on the day before the opening.

> **What this shows.** She wrote about three pages, and crossed out more than she wrote. What stays is short enough that somebody really reads it.

In your own project these steps stand under **Foundations** in the browser. [A new codebase](../build-a-product/a-new-codebase.md) explains each of them.

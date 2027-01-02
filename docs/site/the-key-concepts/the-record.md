---
type: Explanation
title: The record
description: How KILN remembers who decided what, what is in the record and what never is.
parent: The key concepts
nav_order: 6
tags: [user, record]
minutes: 4
before: Gates and decisions
status: stable
---

# The record

The record is the diary of a factory. It notes everything that happens, in order, with the time and the one who did it. Entries are added and never changed.

## What it is good for

- **"Why is it like this?"** You find the decision, the person, and the reason they gave.
- **"What did it cost?"** Every request to a model is noted, with its price if it has one.
- **"What left my Mac?"** You see which kinds of text went where, and which rule allowed it.
- **"Did somebody really approve this?"** You see whether a person decided, or KILN in their name.

In the browser you find it under **Records**. In the terminal:

```sh
kiln record show
```

## Why you can rely on it

Many programs keep a log beside their work. If the program crashes between the two, the log is wrong. KILN saves a change and its entry in **one** step. Either both exist or neither does.

The entries are numbered without gaps, and each one names its cause. KILN can check whether the record is whole:

```sh
kiln record verify
```

This protects you against mistakes and against changes that nobody notices. It doesn't protect against somebody with full access to your Mac who knows exactly what they are doing.

## What is never in it

The record holds facts and no contents. It says *that* the verifier ran, on which model, for how long, and what it decided. It doesn't hold:

- what was said to a model, or what it answered,
- your notes,
- your code, only references to it,
- passwords and keys.

So you can keep it for years and show it to an auditor without showing your product. What you write at a gate, such as the reason for accepting an objection, is kept with that gate, and the record points to it.

## Record, knowledge, git

KILN remembers in three places, and each has its own purpose.

| | Answers | Can it change? |
|---|---|---|
| **git** | What is in the code, and what was it before? | Yes, with every commit |
| **The record** | What happened, and who decided it? | No, it only grows |
| **The knowledge** | What is true about the project today? | Yes, whenever something new is learned |

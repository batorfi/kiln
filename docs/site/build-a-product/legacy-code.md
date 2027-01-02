---
type: Guide
title: Legacy code
description: How you find out what old code does, when nobody is left who knows.
parent: Build a product with KILN
nav_order: 5
tags: [engineer, brownfield, explore]
minutes: 8
before: An existing codebase
status: stable
---

# Legacy code

With legacy code, understanding is most of the work. KILN can read it, draw a map, follow a path and answer questions with the place in the code. It doesn't replace the person who built it, but it gives you a beginning.

You need no factory for this, and your repository is only read.

## 1. Draw the map

```sh
kiln explore open .
kiln explore scan --no-model
kiln explore map
kiln explore hotspots
kiln explore entries
```

- **The map** has the modules and which one uses which.
- **Hot spots** are files that change often *and* are complicated. Mistakes gather there.
- **Entries** are the places where something begins: requests, jobs, commands.

These three are counted and not guessed. In the browser they are under **Explore**, where you can move around in the map.

KILN takes apart Python, Rust, C#, Go, TypeScript and JavaScript. Files in other languages, such as COBOL or Java, are counted and named, and not understood. You learn this from the scan, before you rely on it.

## 2. Let a model describe it

`kiln explore scan` without the option has a model describe each module. Before that, KILN says which model it is and where it runs.

These descriptions are marked **inferred**. What KILN counted itself is marked **measured**. Keep the two apart in your head as well.

## 3. Ask

`kiln explore ask "<question>"`

> Where is it decided that a guest gets a discount?

The model has to quote the code. KILN looks for each quotation and gives you file and line. What it can't find is marked as **not confirmed**.

A found quotation shows that the words are there. Whether they prove the answer, you have to judge.

`kiln explore trace <entry>` follows one path from its beginning, step by step. Where a call can't be followed, KILN shows a gap and doesn't guess. In code that passes its parts around as objects, there are many such gaps.

## How good are the answers?

We tried it on KILN's own code, with a small model that runs on a Mac. Of ten questions whose answers we knew:

| | |
|---|---|
| right | 7 |
| partly right | 1 |
| wrong | 1 |
| "I do not know" | 1 |

A larger model may do better, and a codebase without order may do worse. So treat an answer like one from a new colleague who is quick: a good hint, and worth a look.

## 4. Correct it

If a sentence is wrong, put it right. Your correction stands above what a model says, and it stays when the code is read again. Good answers you can keep as pages.

Do this while you learn. In three weeks you will have forgotten what surprised you today, and the next person will need it.

## 5. Write down what it does today

KILN can draft a concept of the product **as it is**: the parts, the words that the code uses, and what each area does. In the browser it is under **Concepts**. Show it to somebody who has worked with the product for years, as a user too. People can rarely say from memory what a system does. Most can say at once what is wrong on a page.

In our own trial, about a quarter of the sentences that a model had concluded needed a correction. So don't skip this step.

## 6. Change something

Only now. Before each change, have a test written that holds on to **what the code does today**, even if it looks wrong. Somebody may rely on it. Then go on as with [an existing codebase](./an-existing-codebase.md).

## What KILN can't do here

- It writes no complete specification of old behaviour. This is planned.
- It doesn't find dead code or known security holes.
- It doesn't run old systems. If your build works only on a computer under somebody's desk, that computer is your first project.

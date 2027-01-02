---
type: Guide
title: A concept of code that is there
description: How KILN drafts what your existing product is today, what in it was counted and what was guessed, and how you correct it.
parent: Concept engineering
nav_order: 8
tags: [user, concepts, brownfield]
minutes: 7
before: The concept set
status: stable
---

# A concept of code that is there

Every product follows some idea, even if nobody has ever written it down. KILN can draft it from the code. You correct it, because the code can't say what was meant.

This is an offer. Nothing requires it, and nothing is written into your repository.

## Draft it

KILN has to have read the code once. For an existing project this happens when you make a factory of it, and you can repeat it in the browser under **Code**. Then:

```sh
kiln concept as-is
```

You first see what would be read and which model gets it. Then KILN makes two pages: a **system map** with the parts, and a **vocabulary** with the words of your product. Private drafts at first, like any other.

Begin with one area if the product is large: `--area` and its name. If you don't want a model to read along, `--measured-only` gives you what KILN can count by itself: the map, without the vocabulary and without what the parts are for.

If you only want to look at somebody else's code and don't want to build there, an [explore space](../build-a-product/legacy-code.md) is enough: `--from-space` and its name. You can read and correct the drafts there. To approve them you need a factory, and it takes them along.

## Measured and inferred

Each sentence has one of two labels. They mean very different things.

| | Who says it | How far you can trust it |
|---|---|---|
| **Measured** | KILN, by counting. "The part *bookings* is used by three others" | As far as the count goes |
| **Inferred** | A model, with a quotation from the code | It is a guess with a footnote |

KILN looks whether the quotation is really there, and leaves out the sentence if it isn't. That stops what is made up. It **doesn't** show that the sentence follows from the quotation.

> **Careful.** We tried it on KILN's own code with one small model and read all 36 inferred sentences. About a quarter needed correcting. The quotation was there each time, but the sentence said something else, or too little.

So read the inferred sentences as questions to somebody who knows the product.

## Correct it

```sh
kiln concept correct as-is-map i4 --with "Bookings belong to a day, not to a table. This comes from the old paper book."
```

Your words take the place of the sentence and say whose they are. The next draft keeps them.

What only people know is worth more than any correction:

- **Why** something is the way it is, such as "The supplier's system only understood one shop."
- **What was tried** and given up.
- **What you would do differently today.**

Ask the colleague who will retire next year first.

## What it is, and what it should be

The draft says what **is**. When you have corrected it, approve it like any other concept. What you want is a concept of its own that departs from it:

```sh
kiln concept start several-shops --departs-from as-is-map
```

KILN marks both, and on the map a dashed arrow leads from the wish to the present. This matters more than it sounds. If the two are mixed on one page, somebody will sooner or later take a wish for a fact and build on it.

From there it goes on as with a new product, only smaller. You need requirements for what is **to come**, and describe what exists only where it gets in the way.

## It gets old

When the code has changed, draft it again. Your corrections stay. Where the new draft sees it differently, it suggests and doesn't overwrite. After each merge KILN also compares these pages with the files that were changed.

More about old code is in [Legacy code](../build-a-product/legacy-code.md) and [An existing codebase](../build-a-product/an-existing-codebase.md).

---
type: Guide
title: From the first feature to a whole product
description: How you keep a factory useful over months, and how you notice that something goes wrong.
parent: Build a product with KILN
nav_order: 8
tags: [user, product, roadmap]
minutes: 7
before: From an idea to a roadmap
status: stable
---

# From the first feature to a whole product

One feature shows that KILN works. A product shows whether you can keep it up. What you need for that isn't more speed but a few habits.

## The circle

After each merge three things are worth ten minutes.

**Look at what you built.** Use it, as a guest would. Not the tests, the product.

**Look at what was learned.** KILN has written down what was decided and what surprised it. Read the page, and correct what is wrong while you still remember.

**Look at the roadmap.** Is the next feature still the right one? Something that seemed urgent four weeks ago may have settled itself. You may drop it. KILN keeps the reason.

## One after the other

A factory works on one feature at a time. This is on purpose, because two features that change the same files cost more than they save.

If you wait a lot, the work may be split in two factories: one for the product and one for a second project. A larger number helps only if you have time for all the gates. **You are the bottleneck, and that is correct.** If decisions pile up under *Needs you*, don't begin anything new.

## What changes over the months

| At the beginning | Later |
|---|---|
| You read every document | You know where to look |
| You decide at every gate | You hand over some of the later ones |
| The constitution has five rules | It has nine, and each has a story |
| The roadmap comes from you | It also comes from those who use the product |
| You know all the code | You don't, and you look things up in the knowledge base |

## Signs that something is wrong

**You approve without reading.** Then the gates are theatre. Make the features smaller, or build fewer of them.

**You write the same comment again and again.** It belongs into the [constitution](./write-the-constitution.md).

**Verification sends back more and more.** Often the specifications have become vague, because everybody believes they know what is meant.

**Nobody can explain a part of the code any more.** Read the pages about it. If they don't help, have that part explained by asking questions before you build on it.

**The costs go up with each feature.** Look under **Insights** which agent it is. Large features are the most frequent reason.

## Cleaning up is a feature too

Agents add more easily than they remove. Plan a feature from time to time that adds nothing: put two things that are almost the same together, take out what nobody uses. It passes the gates like any other. Its specification says: *nobody notices anything*.

## Releases

KILN ends at the merge. How your product gets to its users is your matter, and your usual way stays. For the notes to a release, the pull requests are a good source, because each says what is new and why.

## When you stop

If you no longer want to use KILN, you lose nothing of your product. The code, the documents and the tests are in your repository. The knowledge base is a folder with text files. What ends is the factory, and not what it built.

> **Careful:** this page is advice from our own work on KILN, which is built in the same way. Nobody has yet used KILN for months on a product of their own. If you do, tell us where we are wrong.

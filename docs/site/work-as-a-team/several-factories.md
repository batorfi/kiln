---
type: Explanation
title: Several factories
description: Two products, or two features of one product at the same time. What KILN watches, and what it costs you.
parent: Work as a team
nav_order: 5
tags: [team, lead]
minutes: 5
before: Review across people
status: stable
---

# Several factories

A factory works on one feature at a time. If you want two things to go on side by side, you run two factories: one for each product, or two for the same one.

> **Careful.** KILN's tests run two factories at once, with played models. Nobody has yet run two with real models side by side. Begin with one, and take a second when you know how much of your day the first one needs.

## The bottleneck is you

Before you start a second factory, look at how long your gates wait, in [Insights](../use-kiln-every-day/insights-and-health.md). If they wait for a day, a second factory gives you more gates that wait, and nothing is finished sooner.

It helps if the two need different things from you. For example one is in the middle of building while you write the brief for the other.

## Two products

This is the simple case. Each factory has its own repository, roadmap, knowledge, record and policy. One may use models elsewhere, and the other may not. They know nothing about each other, and they share your workshop: you, your bench and your models.

In the browser there is no form for a second factory yet. In the terminal it is one long line, with the folder and a name:

```sh
kiln init --no-browser --step first_factory --repo-source-kind local-clone --repo-source-path ~/code/stock --factory-name stock --speckit-add-approve true
```

The last words allow KILN to add the files of Spec Kit. Look what still has to go [on the main branch](../connect-other-services/spec-kit.md#put-it-on-the-main-branch), and put it there with `--to-main`:

```sh
kiln factory spec-kit --in stock
```

Then start all factories together, instead of one with `kiln owner`:

```sh
kiln workshop start
```

The new one has no rules and no roadmap yet. Write the [constitution](../build-a-product/write-the-constitution.md) on its page **Foundations**, and then plan on its page **Roadmap**.

All factories share one address and one list **Needs you**. Most commands now want to know which factory you mean. You say it with `--in stock`.

## Two features of one product

Two factories for the same repository, each with its own copy. Now they can get in each other's way, and KILN looks out for that.

![A sequence between two features and KILN. The first feature names the file it will change. The second one names the same file, and KILN says so at its Work plan gate. You let the second one wait. The first is merged, and the second comes back with the new main branch.](../pictures/when-two-features-meet.svg)

| When | What KILN tells you |
|---|---|
| At the Roadmap gate | Which other features are under way, and where they change something |
| At Architecture and Work plan | The same file is changed by both, with which task, and how far the other one is |
| At Merge | Whether both work together. KILN puts them together in a place of its own and runs your tests |

The last one matters most. Two features can each pass all tests, and fail together, although git sees no conflict.

If two features meet, you can **let one wait**. It leaves your list, and comes back when the other one is merged. Or you let both go on. KILN never decides that for you.

All meetings of this Mac in one list:

```sh
kiln factories --meetings
```

A file that every feature touches, such as a list of versions, needs no warning. You can say so, and KILN stays quiet about it.

## Your Mac

With models on your Mac, two factories take turns, because there is only memory for one large model. You win little. With models elsewhere both really run at the same time, and both cost money at the same time. So give each factory a [budget](../the-key-concepts/models-and-policy.md).

## And with colleagues?

KILN sees only the factories on your own Mac like this. For those of your colleagues there are the [claims](./share-out-the-work.md).

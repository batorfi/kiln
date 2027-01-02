---
type: Guide
title: From an idea to a roadmap
description: How a thought becomes a planned feature, and how you decide what comes first.
parent: Build a product with KILN
nav_order: 1
tags: [user, roadmap]
minutes: 7
before: Your first feature
status: stable
---

# From an idea to a roadmap

An idea becomes a feature in three steps. You write it down, you find out what speaks for it, and you decide at the Roadmap gate. Until then nothing is promised and nothing is built.

![Five steps one below the other: ideas on the bench and in the Feed, candidates with reasons, the roadmap with its order, a feature through twelve gates, and what was learned. An arrow leads from the last back to the first.](../pictures/from-feature-to-product.svg)

## 1. Write it down

Take the thought as it comes. A note is private, and nobody judges it.

```sh
kiln note "Two guests asked for vouchers this week"
```

Most ideas end here, and that is right. If one comes back for the third time, it deserves the next step.

## 2. Make it a candidate

A **candidate** is an idea that others can see, with what speaks for it.

```sh
kiln candidate propose --name "Gift vouchers" --sentence "Guests can buy a voucher on the page." --yes
kiln candidate list
```

KILN then says "Unknown, because there is no evidence yet". That is no criticism. It is the honest state of most ideas. You can add a note, the result of a research, or a page of the knowledge base as evidence.

Also write down what the idea **assumes**, such as "Guests pay in advance". An assumption that you can name is one that you can check.

## 3. Put it on the roadmap

The roadmap is the list of planned features in their order. In the browser it is under **Roadmap**. You can:

- add a feature, drop one, or change its words,
- move it, and **pin** it so that nobody suggests another place,
- say which feature needs which,
- turn a candidate into a proposed row.

## Let the planner help

The **planner** is an agent that suggests features and an order. Give it a goal, not a list:

> Guests book by themselves. Ben answers the phone only when something is special.

Tell it also what must not happen. It gives a reason for each feature. Change what you like. What you have written, ordered or pinned, it leaves alone. If it sees a problem there, it says so and proposes a change.

You can ask the planner for another way, for example "What if nobody may pay online?". It makes a second version, and you compare the two.

## What makes a good feature

- Somebody can use it or see it when it is done. "Set up the database" is a task.
- One person can judge it in one sitting.
- Its title says what people get.

If a feature has an "and" in its title, it is often two.

## What makes a good order

First what others depend on, and what could prove the whole plan wrong. Then what helps people most for the least work.

Many teams begin with what they know how to do, because it feels like progress. Then the hard question waits until most of the money is spent. Begin with the hard question.

## Decide

At the Roadmap gate you choose **one** feature and approve it. The others wait. You will know more after the first one, and the order may look different then. That isn't bad planning. It is the reason why the roadmap is decided again each time.

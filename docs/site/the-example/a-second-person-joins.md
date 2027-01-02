---
type: Story
title: A second person joins
description: Ben builds a feature himself, while Mara works on another one.
parent: "The example: a tea shop"
nav_order: 8
tags: [story]
minutes: 7
before: A change a year later
status: stable
---

# A second person joins

Ben has been deciding with Mara for more than a year, over her shoulder. Now he wants to do a feature himself. He doesn't write code. It works, with one agreement.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

> **Careful:** KILN's parts for teams are built and tested, but so far no real team has worked with them. Read this page as a picture of how it is meant.

## Two workshops, one product

Ben doesn't get a seat in Mara's workshop. He has his own Mac, his own workshop and a factory for the same repository.

![Two Macs side by side. On Mara's, a factory builds "Gift vouchers", on Ben's another builds "Opening hours of each shop". Each has its own gates. Both are connected with the team space, which says who builds what and where, and with the repository, where two pull requests lead to one main branch.](../pictures/two-people-one-product.svg)

They meet in two places. One is the **repository**, as always. The other is the **team space**, a second small repository that says who is working on what. It holds no code, and it decides nothing.

Mara creates it, and Ben joins ([how that is done](../work-as-a-team/begin-a-team-or-join-one.md)). They compare a short code by telephone, so that each can be sure that it is really the other one. From then on everything that they share is signed.

## Who builds what

On the roadmap of the team stand two features. Mara takes "Gift vouchers", Ben takes "Opening hours of each shop". Taking one is called a **claim**. When the work plans are ready, each claim also says which files it will touch.

Then a hint appears with both of them: *both touch the page on which guests book*.

It is only a hint. Nobody is stopped. They talk for five minutes and agree that Ben goes first, because his change is smaller. Without the hint they would have had the same talk a week later, with two finished features that don't fit together.

## What Ben can decide

At the first gates Ben is better than Mara ever was. At the Concept he crosses out a premise: "Guests look at the hours before they book." They don't, he sees it every day. At Experience design he says that the word "capacity" has to go. Nobody in a tea shop has a capacity.

At the Code review he sees forty lines of code, and a judge who has nothing to object to. He could approve. He would be approving something that he doesn't understand.

For this they have made their agreement: **at Architecture and Code review Ben asks Mara**. In the team space he asks her for an **opinion** on the gate, and she reads and answers. The decision stays with Ben, and the record shows that he asked. On the code host nothing gets into the main branch without a look from a second person. That holds for Mara as well.

## Two pull requests

Ben's feature is merged on Thursday. Mara's is at the Merge gate on Friday, and KILN tells her that the main branch has moved on since she began. Her copy is brought up to date, and the tests run again. One of them fails: her page for vouchers used a function that Ben's feature has changed.

The worker repairs it, the verifier looks once more, and on Monday she merges.

## What they share

Ben publishes one page for the team: *why the second shop closes earlier on Thursdays*. Mara publishes a learning: *the worker forgets the time zone unless a task names it*. Everything else stays where it was written. Their notes, their half-finished thoughts and their costs are nobody's business.

> **What this shows.** Gates make it possible that somebody builds who can't write code. They don't make code review unnecessary. Who decides should know what they don't know, and have somebody to ask.

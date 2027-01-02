---
type: Explanation
title: How teams work with KILN
description: Why everybody keeps a workshop of their own, what is shared, and who decides what.
parent: Work as a team
nav_order: 1
tags: [team, lead]
minutes: 6
status: stable
---

# How teams work with KILN

Everybody has their own workshop and decides at their own gates. The team shares the code, as always, and a **team space**: a small git repository that says who builds what, what you have agreed on, and who asks whom for what.

![Two Macs side by side. On Mara's, a factory builds "Gift vouchers", on Ben's another builds "Opening hours of each shop". Each has its own gates. Both are connected with the team space, which says who builds what and where, and with the repository, where two pull requests lead to one main branch.](../pictures/two-people-one-product.svg)

## Why not one factory for all?

It would be simpler to explain. We decided against it for three reasons.

- **A decision needs a person.** If ten people can approve, nobody feels that it was theirs. At each gate in KILN stands one name.
- **People work differently.** One uses models on the Mac, another elsewhere. One builds at night, another thinks for a week.
- **Nothing in the middle can fail.** There is no server and no account. Without a network you go on working.

The price is that you have to talk to each other. KILN shows where that is worth it, and it doesn't do it for you.

## Who decides what

![Four steps. Your gates: you alone, and the record names you. Opinion and review: a colleague answers, and you decide. Roadmap and rules of the team: more than half of those who decide, each signs. Main branch: the rules of your code host, a review before the merge.](../pictures/who-decides-in-a-team.svg)

The team space **never decides at your gate**. It can only say what others think and do. The exception is one that you make yourself: you can [let somebody decide in your place](./review-across-people.md), for one feature and for a time.

## What is shared, and what isn't

| Shared with all | Stays with you |
|---|---|
| The roadmap of the team, and who has taken what | Your gates, your decisions and your record |
| The paths on which somebody works | Your bench, your Feed, your notes |
| Pages of knowledge and concepts that you publish | The knowledge of your factory, until you publish a page |
| Requests to each other, and the answers | What you spent, and how long you took |

Nothing goes out by itself. Before each publishing KILN shows exactly what leaves. What the others have received, you can't call back.

There is also no list that compares people, and we won't build one. Who measures their colleagues by gates gets quick gates.

## Why everything is signed

Everybody in the team can write into the repository of the team space. So KILN doesn't believe what stands there only because it stands there. Each change carries a signature, and each workshop remembers whose key it has accepted. If somebody changes a file by hand, KILN doesn't use it and says so.

Two things this can't do. You don't notice if whoever runs the repository holds back newer changes. And who leaves the team can still read the repository until you take away their access **where it is hosted**.

## Does a team need this?

With two people in one room, perhaps not. The repository, pull requests and a conversation go a long way. The team space helps when you no longer know without asking who is working on what.

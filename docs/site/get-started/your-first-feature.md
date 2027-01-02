---
type: Tutorial
title: Your first feature
description: What happens at each gate the first time, what to look at, and how to say what you think.
parent: Get started
nav_order: 3
tags: [user, gates]
minutes: 9
before: Set up your workshop
status: draft
---

# Your first feature

A feature passes up to twelve gates. At each one KILN stops and waits until you decide. Between the gates it works by itself, and you can do something else.

You can do everything on this page in the browser. The commands do the same in the terminal.

## What you see at each gate

| Gate | The question | What you look at |
|---|---|---|
| **Roadmap** | Which feature next? | The feature, its limit in dollars, and what it needs first |
| **Concept** | Is it worth building, on these premises? | Two or three pages: for whom, why, and what it leaves out |
| **Architecture** | Is this the right structure? | The parts and how they work together, with a critic's objections |
| **Experience design** | Is this right for the people who use it? | Drawings of each screen |
| **Specification** | What exactly counts as done? | Numbered requirements, such as FR-003 |
| **Work plan** | In what pieces is it built? | The tasks, in their order |
| **Implementation** | Do we start from a safe point? | The commands that KILN may run, for example your tests |
| **Code review** | Is the code right? | What a judge found in the code, and the changes |
| **UI review** | Does it look and work as designed? | The built screens beside the drawings |
| **Verification** | Does it do what was specified? | Each requirement, and the test that shows it |
| **Documentation** | Do the documents tell the truth? | What was changed in them |
| **Merge** | Do we ship it? | The pull request |

Experience design and UI review are left out when the feature changes no screen. A small feature may also skip Concept and Architecture.

## Where your time is worth most

Don't spend the same time on every gate. Most of it belongs to the **Specification**. Everything after it is measured against what stands there. A sentence that you correct there takes a minute, and the same correction after the code is written takes another round of building and judging.

For a first feature, this is a good measure:

- **Concept.** Read the part about what is left out. Mistakes are easiest to see there.
- **Specification.** Read every requirement. For each one, ask what happens if nothing is found, or if two people do it at once.
- **Code review.** Start with what the judge found, then look at the files that worry you.
- **Verification.** Look for requirements whose evidence doesn't convince you.

## Read, comment, decide

See what waits, then read it:

```sh
kiln needs
kiln gate read
```

Each part of a document has a number. Read one alone, or leave a comment on it:

```sh
kiln gate read FR-002
kiln gate comment FR-002 "Name the holiday. Guests ask us every time."
```

Some documents ask you something. Take one of the answers, or write your own:

```sh
kiln gate answer Q1 a
```

KILN keeps your comments and answers until you decide. Then you have two ways:

```sh
kiln gate revise
kiln gate approve
```

**Revise** sends the document back to its writer with everything you wrote. You get it again and see what changed. **Approve** lets the factory go on. KILN asks once more before it does either.

If a judge still objects and you want to go on anyway, KILN asks for your reason. It stays in the record, and a year later somebody will be glad about it.

> **Send it back more often than feels polite.** People tend to approve a document that is nearly right. The writer isn't offended, and a second round costs far less than a wrong feature.

## While KILN works

```sh
kiln now
kiln watch
```

The first line says where each feature is and whose turn it is. The second shows what the running step reads, writes and runs. In the browser, press the step that is at work.

You don't have to stay. Close the browser and come back when something waits. If your Mac sleeps or KILN ends, the work goes on from where it was. No gate is ever approved because nobody answered.

## Merge

At the last gate KILN pushes the branch to your code host and opens a pull request. It merges only when you say so. Without a code host it merges on your Mac.

On GitHub the merge happens there, and your own folder doesn't know about it yet. Run `git pull` in it afterwards.

## How long it takes

We have measured one real feature: a list with a filter in a small shop project, with models at OpenRouter. It took 2 hours and 25 minutes from the first decision to the merge, and a person was needed for 41 minutes of that. Yours can take longer, above all with models on your own Mac.

## Look at it again later

```sh
kiln record show
```

This lists every step and every decision, with the person who made it. In the browser it is under **Records**.

You now know how a feature goes through KILN. The next part explains [why it is built that way](../the-key-concepts/kiln-on-one-page.md).

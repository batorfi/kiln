---
type: Explanation
title: The twelve gates
description: Which gates there are, in which order, who works at each, and which are left out.
parent: How the pipeline works
nav_order: 1
tags: [engineer, pipeline, gates]
minutes: 6
before: Gates and decisions
status: stable
---

# The twelve gates

Each feature goes through the same twelve gates in the same order. Ten of them come every time. Two are about screens, and they are left out when a feature has none.

![Twelve gates in a row in four groups. Choose: Roadmap. Agree: Concept, Architecture, Experience, Specification, Work plan. Build and prove: Implementation, Code review, UI review, Verification. Release: Documentation, Merge.](../pictures/the-twelve-gates.svg)

## What happens at each

| Gate | The question | Who works before you see it | A judge? |
|---|---|---|---|
| **Roadmap** | Which feature next? | The planner, if you ask it | |
| **Concept** | Is this worth building, on these premises? | The feature researcher gathers what is known, then the concept writer writes | |
| **Architecture** | Is this the right structure? | The architecture designer | Architecture critic |
| **Experience design** | Is this right for the people who will use it? | The UX designer, with drawn screens | Design critic |
| **Specification** | What exactly counts as done? | The spec writer | |
| **Work plan** | In what pieces and order is it built? | The plan writer | |
| **Implementation** | Do we start from a safe point? | Nobody. KILN shows where it starts and what it will run | |
| **Code review** | Is the code right, measured against the specification? | The worker builds it, task by task | Code reviewer |
| **UI review** | Is it the interface that was agreed? | | UI reviewer |
| **Verification** | Does it work as specified? | | Verifier |
| **Documentation** | Do the documents describe what was built? | The technical writer | |
| **Merge** | Do we ship it? | The writer of the pull request | |

One thing surprises most people: the building happens between Implementation and Code review. At Implementation you say "start". At Code review the code is there.

## Why this order

Each gate settles something that the next one needs. You can't judge a structure before you know what it is for. You can't divide work into tasks before you know what counts as done.

The order also follows the cost of a mistake. A wrong premise costs a few minutes at the Concept. Found at the Merge gate, it costs the feature.

## What can be left out

**Experience design and UI review** belong to features that people see. KILN proposes them from the files that the feature may change. At the Roadmap gate you say whether the feature shows something on a screen, and your answer counts.

**All others come every time**, for small features too. What changes is their length. The documents of a small feature are short, and each has a limit of words that only you can raise.

KILN's own rules would allow skipping Concept and Architecture for small features. For features that begin at the Roadmap gate this can't be chosen yet.

If ten gates are too many for what you have in mind, it is probably no feature. Make the change yourself, or with an assistant.

## Look at it in KILN

```sh
kiln flow list
```

This shows the gates of your factory in their order. In the browser they stand under **Flows**, with the judge and the possible decisions of each.

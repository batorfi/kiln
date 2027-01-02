---
type: Story
title: Looking back
description: What it took, what went wrong, and what Mara would do in another way.
parent: "The example: a tea shop"
nav_order: 9
tags: [story]
minutes: 5
before: A second person joins
status: stable
---

# Looking back

A year and a half after the first note, Mara looks at what it took. Some of it surprises her.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## Where the time went

![Bars for four features, in minutes. Book a table: Mara 85, KILN 150. The page for the staff: Mara 120, KILN 205. Change or cancel: Mara 50, KILN 95. Reminders: Mara 75, KILN 170.](../pictures/where-the-time-went.svg)

The smallest feature on paper, the page for the staff, took the longest. The reason was one missing requirement.

KILN has written all this down while it worked. Mara finds it under **Insights**, or in the terminal:

```sh
kiln insights time
```

About a third of the working time was hers. She had expected less. But it was another kind of work: reading and deciding, and hardly any typing.

## What was found, by whom, and when

| What was wrong | Found by | At | What it cost |
|---|---|---|---|
| The last table for two guests | The architecture critic | Architecture | Some minutes |
| No name for the holiday | Mara | Specification | One round |
| A test that proved nothing | The verifier | Verification | One round |
| Guests can choose yesterday | Mara's mother | UI review | One round |
| Anybody can read the names | The code reviewer | Code review | An evening |
| A test that was bent to fit a fault | Mara, because KILN showed it | Code review | One round |
| Reminders at the wrong time | Ben, by counting | Four weeks later | A feature |

Two things stand out. The later something is found, the more it costs. And no one in this table found everything, neither the people nor the judges.

## What Mara would do in another way

**Ask earlier who may see it.** She now has the rule in the constitution. It was the most expensive lesson.

**Count before building the reminders.** They counted the empty tables, but nobody asked guests *when* they forget. Three calls would have been enough.

**Show things to people sooner.** Her mother found more in two minutes than Mara in twenty. The drawings are there already at the fourth gate. She could have shown them then.

**Fewer words in the constitution.** It grew to eleven rules. Three of them had never led to an objection. She took them out.

## What she would do again

The paper beside the till. The ugly first page that only saved one booking. The telephone that stayed. And the second look at FR-003, which took a minute.

## And without KILN?

Mara would have built the booking page alone in two weekends, with an assistant. It would have worked. She would have met the last table on a Saturday in December, and the names of the guests perhaps never, or in a letter.

For a page that only she uses, she still works like that. For one on which other people rely, she doesn't any more.

## Now your own

Begin smaller than Mara. [Your first feature](../get-started/your-first-feature.md) leads you through one in an afternoon. If you have an idea and no code yet, go on with [From an idea to a roadmap](../build-a-product/from-an-idea-to-a-roadmap.md).

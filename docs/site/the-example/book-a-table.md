---
type: Story
title: Book a table
description: The first feature passes all twelve gates. Mara reads, asks, changes her mind once, and has a page that takes bookings.
parent: "The example: a tea shop"
nav_order: 4
tags: [story]
minutes: 10
before: The roadmap
status: stable
---

# Book a table

Here is one feature from the first yes to the merge, with what stood at each gate and what Mara did. Most gates take her a few minutes. Two take longer, and those are the ones that matter.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## 1. Roadmap: which feature next?

Mara has approved it, with a limit of $5. From now on KILN leads the work. She makes tea.

## 2. Concept: is it worth building?

First an agent has gathered what is known. It found Ben's count, and it also found something against the idea: two regular guests like to call.

The concept names three premises. Two are proven. One is not: **guests book on a page**. It also says how to find out cheaply, namely with this feature and a count after four weeks.

There are two questions. How long is a table taken? Mara asks Ben. He says "until they have finished", and after some thought "an hour and a half". Is the telephone number needed? Yes, for a question back.

```sh
kiln gate answer Q1 a
```

She approves.

## 3. Architecture: is this the right structure?

The design is simple: one part knows the tables, and the page asks it. But before Mara sees it, the **architecture critic** has found a gap.

![KILN's Architecture gate. Objection 01 says that two guests can both see the last table as free and both bookings are saved. Below it stands the critic's advice to look and save in one step, and the designer's answer: changed. The objection is marked as settled.](../pictures/screen-architecture.png)

Two guests look at the page. Both see the last table. Both press the button. In the first draft both would have got it.

The designer has changed it: one part looks *and* saves, in one step, one booking after the other.

![A sequence with Mrs Lind, the page, the tables and Mr Hofer. Both ask for Saturday at 14:30, and one table is free. Both take it. The tables look and save in one step, one after the other. Mrs Lind reads that it is hers, and Mr Hofer that it is gone, with other times.](../pictures/the-last-table.svg)

Mara wouldn't have seen this. She reads the objection twice, and approves.

## 4. Experience design: is it right for the people?

Three drawings: a day with free times, a day on which the shop is closed, and "your table". She opens them on her phone and shows them to Ben. "Where do I see who booked?" he asks. That is the next feature. She approves.

## 5. Specification: what exactly counts as done?

Nine requirements on two pages. Mara takes her time here. At the third she stops:

> **FR-003** On a day on which the shop is closed the page MUST NOT offer a booking.

It is right, and it isn't enough. On holidays guests call every time to ask *why*. She writes a comment and sends the document back:

```sh
kiln gate comment FR-003 "Name the holiday. Guests ask us every time."
kiln gate revise
```

A few minutes later it waits again. KILN shows her what changed, and nothing else.

![KILN's Specification gate in its second round. In FR-003 the old words are struck out and the new ones marked: on a public holiday the page must not offer a booking, and must name the holiday. Below stand Mara's comment and the writer's answer: changed, and a scenario shows it.](../pictures/screen-second-round.png)

She approves. **Her comment took one minute.** Found in the finished page, the same gap would have gone back through four gates.

## 6. Work plan: in which pieces?

Seven tasks. The first ones save a booking, and for a while nothing can be seen. Mara asks in a comment why the page doesn't come first. The answer: the page would have nothing that it could ask. That convinces her. The fourth task names FR-003, the holiday.

## 7. Implementation: do we start?

KILN shows the commit from which the work begins, and the one command that it will run: `npm test`. Mara allows it. She goes to lunch.

The worker writes the code task by task. After each one KILN runs the tests. Once they fail, because a test expects Sunday as the first day of the week. The worker gets the output and repairs it.

## 8. Code review: is the code right?

The reviewer finds nothing that is wrong, and one thing that it can't judge: the small computer in the shop has to have the right time zone. Mara writes it on a list for the day of the opening.

She reads one file herself, the one that looks and saves. It has forty lines, and she understands all of them.

## 9. UI review: is it the page that we agreed on?

The reviewer compares the page with the drawings and is content. Mara opens it all the same, with the keyboard only. It works. Then she gives her phone to her mother, and says nothing.

Her mother books a table for yesterday. The page lets her choose the day, and then says that no table is free. That isn't wrong by any requirement. It is unkind. Mara sends it back with a note:

```sh
kiln gate revise --note "Days in the past should not be offered at all."
```

## 10. Verification: does it work as specified?

Eight requirements are proven. One is not:

> **FR-004** The same table MUST NOT be given to two guests, also when both book at the same moment.

The test books two tables *one after the other*. That proves nothing about the same moment. The worker writes another test that sends both at once. After this round all nine are proven.

One thing is left that only a person can judge: does a guest need less than a minute? Mara takes the time with a neighbour. 40 seconds.

```sh
kiln gate approve --looked "SC-001: met"
```

## 11. Documentation: do the documents say what is so?

The README now explains how Ben enters a holiday. Mara changes one word.

## 12. Merge: do we ship it?

The text of the pull request fits on one screen. It names what was sent back and why. Mara approves, KILN opens the pull request, the checks run, and she merges.

## What it took

| | |
|---|---|
| From the first yes to the merge | 5 hours, with lunch |
| KILN worked | 2 hours 30 minutes |
| Mara read and decided | 1 hour 25 minutes |
| Cost | $4.60 |

In the first week 19 tables are booked on the page. The premise that wasn't proven is proven now.

> **What this shows.** Two people and two judges each found something that the others had missed: the critic the last table, Mara the holiday, the verifier the weak test, and her mother the day that was over.

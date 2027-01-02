---
type: Story
title: A change a year later
description: A second shop opens, and the code believes everywhere that there is only one.
parent: "The example: a tea shop"
nav_order: 7
tags: [story]
minutes: 7
before: Reminders
status: stable
---

# A change a year later

A year has passed, and Ben opens a second shop. What was a new codebase is now an existing one. It has users, and nobody remembers every line.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## What everybody forgot

The concept of the first feature says "one shop", under *out of scope*. That was right. Otherwise Mara would have built something for a shop that existed only in Ben's head.

But what was left out then is now everywhere in the code. Nobody wrote "there is only one shop" anywhere. It is only that nothing ever asks which one.

## Look before you plan

Mara has written little of this code and read most of it, a year ago. So she begins like somebody who is new, and has KILN read the code:

```sh
kiln explore open .
kiln explore hotspots
```

The part that knows the tables has changed with nearly every feature, and it is the most complicated one. That is where it will hurt.

```sh
kiln explore ask "Where does the code assume that there is only one shop?"
```

The answer names four places, each with file and line. Three are right. The fourth is a page that isn't used any more. A fifth place is missing in the answer: the reminder says "See you at the tea shop", and two addresses are possible now. Mara finds it in the knowledge base, on the page about reminders.

KILN gives the agent that begins the feature pages like this one, too. The sentence stands in `known.md` when the Concept comes to her gate.

## The requirement that nobody asks for

The specification lists what is new: a guest chooses the shop, each shop has its own tables and hours. Mara reads it and looks for something that isn't there. Then she writes:

```sh
kiln gate comment 4 "Add: a guest who booked before the change keeps the table, and every old link still works."
```

There are 61 bookings for the next weeks. Nobody would have thought of them until the first guest stood before a table that was given away.

## First hold on to what is there

In the Work plan Mara asks for a certain order.

![Four steps one below the other. Look: where does the code believe that there is only one shop? Hold on to today: a test for what it does now, green before anything is changed. Make room: each booking has a shop, and the old ones belong to the first. The second shop: only now something is new on the page.](../pictures/a-change-to-old-code.svg)

The first task changes nothing. It writes down in tests what the service does *today*, with a copy of real bookings in which the names were replaced. Only when these tests are green may something be moved.

After the third task each booking belongs to a shop, and no guest can notice anything. The tests of the first task are still green. Only the last tasks show something new.

## A test was changed

At the Code review KILN shows something that Mara would have overlooked: **a test that was there before is different now**. It expected eleven free times on a Saturday and now expects twelve.

Is that the new feature or a fault that somebody made disappear? She looks. The second shop opens half an hour earlier, and the test had taken the wrong shop. So the test was made to fit the fault. She sends it back:

```sh
kiln gate revise --note "The test was right. The first shop opens at ten."
```

## A quiet evening

They merge on a Monday, when both shops are closed. On Tuesday Ben opens the page. All 61 bookings are there. No guest notices anything until the second shop appears on the page a week later.

> **What this shows.** In old code the most important sentence is "everything else stays as it is". Somebody has to say it, and a test has to hold on to it. [An existing codebase](../build-a-product/an-existing-codebase.md) has the same way without the story.

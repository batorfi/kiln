---
type: Guide
title: Write the experience charter
description: Six short chapters that hold for every screen, with an example, and how the roadmap is compared with them.
parent: Experience design
nav_order: 2
tags: [user, design, experience]
minutes: 8
before: What experience design is
status: stable
---

# Write the experience charter

The experience charter says for the whole product what it should be like to use. Every designer, every critic and every reviewer gets it. So write only what is meant to hold everywhere.

![The Foundations page in the browser. On the left is the list of what the tea shop is built on, with the constitution approved and the experience charter for Mara to read. On the right is the text of the charter, with two users, three principles, two journeys and three screens.](../pictures/screen-charter.png)

> **Invented.** The tea shop and its charter are made up. The screen is KILN's own.

## How it comes to be

In the browser, under **Foundations**, you have two ways. **Ask for a draft**, and the planner writes one from the approved product brief. Or **write it yourself**.

If KILN came into a project that has screens already, it begins the charter with what it found. In each case it is a draft until a person approves it.

A planner can't know your people. Where it doesn't know, it is asked to write *Proposed:*. Look for that word first.

## The six chapters

**Users.** Who, and above all in which situation. The situation decides more than the person.

> U2 **Ben**, beside the till, between two cups of tea, on a tablet.

From this line alone it follows that the letters have to be large and that nothing important may hide behind a menu.

**Principles.** Three to seven. A good one says what it **rules out**:

> X2 **Every no has a next step.** If nothing is free, the page names the next time. It rules out a page that ends with "sorry".

"The page is user-friendly" rules out nothing, so nobody can object to anything with it.

**Journeys.** The few ways that people must be able to go, step by step, with numbers:

> - J1 **Book a table**: J1.1 see what is free, J1.2 take a table, J1.3 know that it worked

**Screen map.** Which screens there are, and which steps each of them serves. If a screen serves no step, ask why it is there.

**Voice.** How the product speaks, with words that you use and words that you don't. *We say "table" and never "resource".*

**Accessibility floor.** What always has to work, for everybody. A usual measure is WCAG 2.2, level AA. What this means on a screen is in [States, words, and everybody](./states-words-and-everybody.md).

## How it is compared with the roadmap

If a feature names a step of a journey in its title or its sentence, such as "Book a table (J1.1, J1.2)", KILN counts it. At the Roadmap gate you then see which steps are covered by a feature and which are not. J1.3 without a feature means that guests can book and never learn whether it worked.

This needs the numbers. Each journey stands on a line of its own that begins with `- J1`, and its steps are called `J1.1`, `J1.2` and so on. **Without numbers KILN counts nothing,** and says nothing about journeys. The planner is asked to write them like this. Look whether its draft has them, and add them if they are missing. Into the sentences of the roadmap you write them yourself.

It is an aid and stops nothing.

## Change it

You learn more about your people with each feature. You write a change at any time, but **approve it while a Roadmap gate is open**, which means between two features. That way the rules don't change under work that is being done. Each approved text gets a version.

Who may approve it is somebody with the role Decider.

## Keep it short

Two pages are enough for most products. A rule that you have never used to decide anything can go.

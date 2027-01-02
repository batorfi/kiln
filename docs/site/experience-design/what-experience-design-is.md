---
type: Explanation
title: What experience design is
description: What belongs to it besides the looks, why agents need it written down, and where it stands in KILN.
parent: Experience design
nav_order: 1
tags: [everybody, design, experience]
minutes: 6
before: The twelve gates
status: stable
---

# What experience design is

Experience design decides what it is like to use something: what a person sees first, what they can do next, what happens when something goes wrong, and in which words. How it looks is a part of this, and not the largest one.

Take two pages for booking a table. Both are beautiful and both work. On the first you fill in day, time, name and telephone number, press a button, and read that nothing is free. On the second you see the free times at once. The difference isn't a colour. Somebody thought about Mrs Lind, who is on the way to the shop with one hand on the door of the bus.

## Why agents need it written down

Ask a model for a page, and you get a good average of all pages. For one page that is often enough. For a product it has three weaknesses:

- **The average knows nobody.** It doesn't know that Ben reads the list beside the till, from two metres away.
- **Each page is its own average.** The third one calls the same thing by another name and puts the button somewhere else.
- **The states are missing.** You asked for the page with five bookings. Nobody asked what it says when there are none, or when there is no connection.

So KILN asks for the answers before the code. In a drawing a mistake costs you a sentence.

## Where it stands

![Four steps: the experience charter and the design system hold for the whole product. At Experience design each feature is drawn before it is built. At UI review the built pages are compared with the drawings. What was learned leads back to the charter.](../pictures/where-the-experience-is-decided.svg)

| | It answers | For | Decided |
|---|---|---|---|
| **[Experience charter](./write-the-experience-charter.md)** | For whom is it, on which ways, and how does it behave? | the product | under **Foundations** |
| **[Design system](./the-design-system.md)** | What is it made of? | the product | under **Foundations** |
| **[Experience design](./draw-it-before-it-is-built.md)** | Which screens, states and words does this feature have? | one feature | at its gate |
| **[UI review](./look-at-what-was-built.md)** | Is it what was agreed, and can everybody use it? | one feature | at its gate |

The two gates are there only for features that people see. For all others KILN writes down that they don't apply.

## Who does what

- The **UX designer** is an agent. It writes a short text and draws the screens as plain pages.
- The **design critic** is another agent, on a strong model. It looks for what is missing, and for people who are left out.
- The **UI reviewer** compares the built code with the drawings.
- **You** decide at both gates.

None of the three agents has ever *seen* a page. They read the text of which it is made. So they notice a missing label and a wrong word. They don't notice that the page is restless, that the button disappears on a small screen, or that something feels wrong. **For that they need your eyes.** It is the reason why this work can't be handed over completely.

## An experience is more than screens

A letter, an error in the terminal, the silence after a button: these are experiences too. KILN draws pages for the browser. For everything else, describe in the concept and in the specification what a person learns and when.

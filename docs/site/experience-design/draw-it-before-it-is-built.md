---
type: Guide
title: Draw it before it is built
description: What the designer makes at the Experience design gate, how you read it, and how you comment on a place in a drawing.
parent: Experience design
nav_order: 4
tags: [user, design, experience]
minutes: 8
before: Write the experience charter
status: stable
---

# Draw it before it is built

At the Experience design gate you see the screens of a feature before there is a line of code. Changing one costs you a comment.

![KILN's Experience design gate for the page for the staff, with two drawings side by side that can be seen as on a computer or on a phone. One shows a day without bookings. The other shows the guests of a Saturday, and one line says since when a guest is late.](../pictures/screen-experience.png)

> **Invented.** The booking service and its guests are made up. The screen is KILN's own.

## When this gate is there

At the Roadmap gate KILN asks whether the feature shows something on a screen. Say **yes** also if it is only a new message. If you say no, this gate and UI review don't apply, and the record says so.

It comes after the architecture, so that no drawing promises what the structure can't do. And it comes before the specification, so that the requirements can name the screens.

## What you get

**A text of at most 800 words**, `experience.md`, in this order: in short, the screens, the states of each screen, how it works for everybody, what is new against the rules, and at most three questions to you.

**A drawing for each state that matters.** It is a page without any program in it, with the real words on it: headings, buttons, messages and errors. **They are built exactly as they stand there.** The content is invented, and never uses a real person's data.

Nothing in a drawing can run, and it loads nothing from elsewhere. So you can open it without a worry. But you can't click through it either.

## The critic first

Before you see them, the design critic has compared text and drawings with the concept, the architecture, the charter and the design system. It looks first for what would cost most: a step that has no screen, a promise that the system can't keep, a state that is missing.

Its findings stand beside the drawings. The designer has answered each of them. What they can't agree on is yours.

## Read it in this order

1. **The short text.** Can a person now do what the feature promised?
2. **The most important screen, for five seconds.** Look away. What do you remember? It should be what matters most to them.
3. **On a phone.** One button switches all drawings to a narrow screen.
4. **The states without a drawing.** The text lists them. Is one of them more important than it looks?
5. **Every word, out loud.**

Then imagine the person from your charter in their situation. Ben has wet hands. Does it still work?

## Say what you mean, where you mean it

Click on a place in a drawing and write. In the terminal you name the drawing, and the place in percent from the left and from the top:

```sh
kiln gate comment S1 "Ben reads this from two metres away. Larger."
kiln gate comment S1@40,25 "The time first, then the name"
kiln gate revise
```

Say **what is wrong for whom**, and leave the solution to the designer, unless you know it. "Larger" is good. "Ben can't read it beside the till" is better, because it repairs the next screen as well.

The next round shows what was changed and what the designer answered.

## Your moves

- **Approve.** The drawings become part of what was agreed. The specification names them, and UI review compares with them.
- **Send back.** With your comments and the open findings.
- **Reject.** The work goes back to an earlier gate. Take it if the screens are good and the idea behind them isn't.

## What a drawing can't tell you

How it feels. Whether a list scrolls well, whether a long form tires, whether people understand a gesture. If a feature depends on that, try it first in a [spike](../build-a-product/think-before-you-build.md). One afternoon with something that can be touched is worth more than ten drawings.

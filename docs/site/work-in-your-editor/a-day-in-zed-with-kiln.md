---
type: Story
title: A day in Zed with KILN
description: An ordinary working day, from the first look in the morning to the merge.
parent: Work in your editor
nav_order: 3
tags: [engineer]
minutes: 6
before: Set up Zed
status: stable
---

# A day in Zed with KILN

Clara is a developer, and since the spring she has been helping Mara with the tea shop. On this day a factory builds "Opening hours of each shop", and she herself repairs something else.

> **Invented.** Clara, Mara, the shop, its files and the times are made up. The commands, tasks and messages are those of KILN.

## 8:40, the first look

Clara opens her folder in Zed and presses `alt-n`:

```
1 thing waits for you in tea-shop

Architecture of “Opening hours of each shop”   since yesterday, 18:05
```

She runs *KILN: open gate of this branch*. KILN goes by the name of the branch, and she is on `main`. So it says that no gate waits for `main`, and names the one that is open. She opens it from **Needs you**.

## 8:50, a design that is too big

The architecture wants a table of its own for holidays. Clara would like to see how holidays are handled today. Beside the sentence stands the place, `src/hours.ts:41`, with **Open in Zed**. It opens in the factory's copy, at that line.

There are four holidays, in a list. That is enough for two shops. She sends the design back: "Keep the list. Two shops don't need a table."

## 10:15, work of her own

On her branch `fix-telephone-numbers` Clara repairs the field for telephone numbers. In `src/booking/form.ts` she finds a check that she doesn't understand. She puts the cursor there and presses `alt-q`.

The browser opens with the place filled in. She writes: "Why is a number with 15 digits refused?" The answer names the feature with which it came, and the sentence in the specification. It was on purpose. She leaves the check alone.

## 11:30, something that isn't for now

Further down, the same list of countries stands in two files. It has nothing to do with telephone numbers. She selects the lines, presses `alt-k`, and goes on. In the Feed lie the lines, with file and commit. What becomes of them she decides on Friday.

## 14:20, before she changes more

She would like to tidy up `src/hours.ts` too. First she runs *KILN: what is known about this file*:

```
src/hours.ts belongs to the module hours

It knows when the shop is open, and answers for a day and a time.
Used by: booking, staff

tea-shop works on this path: “Opening hours of each shop”
```

So the factory is going to change this file. She leaves it until the feature is merged.

## 16:45, the code review

`alt-n` again: the code review waits. A judge objects that a day without hours counts as open. **Open in Zed** leads to the line, and she sees that it is right. She reads the rest of the change in the brief, rejects it with that one sentence, and goes home.

The factory repairs it in the evening. She decides tomorrow.

> **What this shows.** Clara was in KILN four times, each time for a few minutes. She never looked for a line by hand. And twice a question kept her from a change that she would have had to take back.

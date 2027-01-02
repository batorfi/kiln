---
type: Guide
title: States, words, and everybody
description: The three things that are most often forgotten on a screen, with questions that you can go through at the gate.
parent: Experience design
nav_order: 5
tags: [user, design, experience, accessibility]
minutes: 8
before: Draw it before it is built
status: stable
sources:
  - { id: wcag-22, title: "Web Content Accessibility Guidelines 2.2", resource: "https://www.w3.org/TR/WCAG22/", author: "W3C", last_modified: 2024-12-12 }
  - { id: w3c-tools, title: "Selecting Web Accessibility Evaluation Tools", resource: "https://www.w3.org/WAI/test-evaluate/tools/selecting/", author: "W3C Web Accessibility Initiative", last_modified: 2024-05-13 }
---

# States, words, and everybody

The main screen is rarely the problem. What gets forgotten are the other states, the words, and the people who use it in another way than you do.

> **Invented.** All examples come from the booking service of the tea shop.

## Six states

Each screen can be in several states. Go through them one by one. Not every screen has them all.

| State | The question | On the page "Book a table" |
|---|---|---|
| **Empty** | Nothing is there yet. What does a person do now? | "No table is free on this day. The next one is on Tuesday at 10:30." |
| **Loading** | It takes time. Do they know that something is happening? | The day is there at once. The times follow |
| **Partial** | A part is missing. Do they notice? | "We can't see the bookings by telephone right now. Please call to be sure." |
| **Error** | Something failed. What happened, is anything lost, what now? | "Your booking wasn't saved. Nothing is booked. Try again, or call us." |
| **Success** | It worked. How do they know? | Day, time, number of people, and what to do if something comes up |
| **Offline** | There is no connection | "You are offline. This list is from 14:52." |

The empty state is the first thing that a new user sees. The error is what they tell others about.

And then **much**: two hundred bookings, a name with forty letters, a text in a language that needs more room. Ask for one drawing with too much in it.

## Words

Words are the cheapest and strongest part of an interface.

- **A button says what happens.** "Book this table" and not "Submit".
- **An error has three parts:** what happened, what it means, and what to do.
- **The same thing has the same name everywhere.** If it is a *booking* on one page, it is no *reservation* on the next.
- **Don't blame.** "Choose a day after today" and not "Invalid date".
- **Promise nothing that doesn't happen.** "We will remind you" needs somebody who does it.

> "An error occurred. Please try again later."

What occurred? Is the table booked? When is later? This sentence answers nothing and can be found in almost every draft. Look for it.

## Everybody

Some people can't see the screen, some use no mouse, some can't tell red from green. And everybody is sometimes in the sun, has one arm full, or is tired. What helps the first group helps the others.

The Web Content Accessibility Guidelines, in short WCAG, are the usual measure. Level AA asks for these among others:[^wcag-22]

| | What it means |
|---|---|
| **Keyboard** | Everything can be done without a mouse, and you always see where you are |
| **Contrast** | Normal text stands out from its background by at least 4.5 to 1, large text by 3 to 1 |
| **Colour** | It is never the only sign. "Late since 14:45" and not only a red point |
| **Narrow** | At a width of 320 pixels nothing is lost, and you don't have to scroll sideways |
| **Targets** | What you press is at least 24 by 24 pixels, or has enough room around it |
| **Errors** | The field with the mistake is named, in words |

Write the level that you want into the charter, under *Accessibility floor*. From then on the critic and the reviewer can object with it.

**No tool can tell you that a page is accessible.** The W3C says this itself: programs find a part of the faults, sometimes report what is none, and can't replace a person's judgement.[^w3c-tools] This is all the more true of an agent that only reads the code. Try it yourself, and ask somebody who depends on it.

## A list for the gate

- [ ] What does somebody see who is here for the first time?
- [ ] What happens if I press the button twice?
- [ ] Which sentence do I read when it fails, and do I then know what to do?
- [ ] What if there are two hundred?
- [ ] Can I do it with the keyboard alone?
- [ ] Is something said only by a colour or only by a movement?
- [ ] Would Ben say it like this?

[^wcag-22]: W3C, *Web Content Accessibility Guidelines 2.2*, Recommendation of 12 December 2024. The numbers are from its quick reference. [w3.org](https://www.w3.org/TR/WCAG22/)
[^w3c-tools]: W3C Web Accessibility Initiative, *Selecting Web Accessibility Evaluation Tools*, as of 13 May 2024. [w3.org](https://www.w3.org/WAI/test-evaluate/tools/selecting/)

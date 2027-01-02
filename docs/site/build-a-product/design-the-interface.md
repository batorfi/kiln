---
type: Guide
title: Design the interface
description: How screens are agreed as drawings before they are built, and what is checked afterwards.
parent: Build a product with KILN
nav_order: 7
tags: [user, design, experience]
minutes: 7
before: From an idea to a roadmap
status: stable
---

# Design the interface

If a feature has screens, you see them as drawings before a line of code is written. You can open each one, comment on it and send it back. Later the built pages are compared with these drawings.

This page is the short version. The long one is the part [Experience design](../experience-design.md).

## What should be there first

Two documents help every feature that has screens. KILN drafts them, and you approve them under **Foundations**.

**The experience charter** says for whom you build, which journeys matter most, how the product speaks, and what has to work for everybody, for example with a keyboard alone.

**The design system** has the colours, the type, the distances and the components.

Without them each feature invents its own buttons. After five features you can see it.

If you already have a brand or an existing product, say so in the beginning. Otherwise you get something decent that looks like many other things.

## At the Roadmap gate

You are asked whether the feature shows something on a screen. If you say yes, two gates are added: **Experience design** and **UI review**. Say yes also when only an error message is new. That is where products are weakest.

## At Experience design

You get a short text and a page for each important state. Open them, also on a narrow window.

Look at the **states** more than at the beautiful screen:

- Nothing is there yet. What does a new guest see?
- It takes long.
- Something went wrong. Does it say what, and what to do now?
- There are two hundred entries and not five.

Read the words out loud. They are built exactly as they stand there, and "Submission failed" is easy to change now.

A design critic has looked at it before you. It checks the drawings against the charter, and the designer has answered. What they don't agree on stands on the page.

The drawings are plain pages without any program in them. They show how something looks and not how it feels to use. If you aren't sure about a movement or a long form, make a [spike](./think-before-you-build.md).

## At UI review

The reviewer compares the built pages with the drawings, screen by screen and state by state. It looks for missing states, for people who are left out, for other words, and for colours that aren't from the design system.

It does this by reading the code. **It has not seen the page, and it has measured nothing.** So do it yourself. Five minutes are enough:

1. Open the page and do what a guest would do.
2. Do it again with the keyboard only.
3. Make the window as narrow as a phone.
4. Do something wrong on purpose.
5. Show it to somebody who doesn't know it, and say nothing.

The last one finds more than all the others.

## If you have a designer

They don't lose their work to an agent. They can write the charter and the design system, draw the important screens themselves, and decide at this gate. The agent takes over the eleven states for which there is never time.

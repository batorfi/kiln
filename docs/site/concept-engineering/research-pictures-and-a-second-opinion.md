---
type: Guide
title: Research, pictures and a second opinion
description: "Three helpers for a concept: find out what others know, draw it, and let another model look for holes."
parent: Concept engineering
nav_order: 5
tags: [user, concepts, research]
minutes: 6
before: A talk with the concept-maker
status: stable
---

# Research, pictures and a second opinion

Talking brings out what you know. For what you don't know, can't see, or no longer notice, there are three helpers.

## Research: what others know

Ask from within the concept, so that the result knows what it is for:

```sh
kiln concept research booking "How do small restaurants deal with guests who don't come?"
```

First you see a plan: what would be read, what it may cost, and what the search words give away about your idea. It begins after your yes. Without permission for the web it reads only what you name.

The plan prints the line that starts it, and the line with which you look at the findings afterwards. They don't walk into your page. You look at them and take in what you need. Here the research is called `s-f46c962e86`, and Mara wants its second finding:

```sh
kiln concept take booking s-f46c962e86 2
```

Such a sentence is marked *from research* and keeps its source. A claim about the world without a source is marked as an assumption.

**A source can be real and still not say what the finding claims.** Open the ones that carry your decision.

## Pictures

Ask for one in the conversation: "Can you draw it?" Four kinds are possible.

| Kind | It shows |
|---|---|
| How it fits together | The parts and how they relate |
| What happens in which order | Who does what, one after the other |
| A mock-up | What a screen could be like |
| An overview | The whole idea on one page |

![The approved concept Booking in the browser. Each paragraph says where it comes from. Below "How it works" is a drawing with three columns: the guest, the page and Ben. On the right are the three requirements that came from this page, its links and its versions.](../pictures/screen-concept-page.png)

> **Invented.** The booking service is made up. The screen and the drawing on it are KILN's own.

A picture is text that KILN draws. So you can correct a word in it, compare two versions, and read it in any editor. Each one has a sentence below it that says the same, for whoever can't see it, and to check whether the picture says anything at all.

A **mock-up is always marked as illustrative.** It is no approved design. The design has a gate of its own.

KILN doesn't make photos or painted images, because nobody could correct a word in them.

## A second opinion

After an hour with your concept you no longer see its holes. Another model wasn't there.

```sh
kiln concept opinion booking
```

KILN first says which model it would ask, where it runs, and what it would read: your draft and the approved pages linked with it, and **never the conversation**. Then it asks you. A model that helped to write the concept isn't offered.

It looks for three things: contradictions, weak assumptions and missing parts. A remark that helps becomes a suggestion with one step. The others you drop.

> **Careful.** "Nothing to remark" proves nothing. We tried two small models on planted contradictions. Subtle ones and long concepts we haven't measured. It is advice, and your approval never depends on it.

A person who knows the trade finds other things than a model. Ben needs two minutes to see that nobody stays an hour and a half on a Sunday.

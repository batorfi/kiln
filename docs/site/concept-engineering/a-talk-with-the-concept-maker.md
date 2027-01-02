---
type: Tutorial
title: A talk with the concept-maker
description: Your first concept from an empty page to a finished text, with what you type and what comes back.
parent: Concept engineering
nav_order: 3
tags: [user, concepts]
minutes: 8
before: The concept set
status: stable
---

# A talk with the concept-maker

You say what you have in mind, as it comes. The concept-maker asks, disagrees and suggests. Nothing of it stands on your page until you take it in.

![Mara says something to KILN, which gives it to the concept-maker. The answer goes to KILN, which keeps the suggestions beside the draft. Mara takes some in and leaves others. Only then does the page change.](../pictures/how-a-sentence-gets-on-the-page.svg)

## Before the first talk

KILN asks once which model may be your partner, and whether it may look things up on the web.

```sh
kiln concept setup
```

Everything on your own Mac, with nothing going out, is this:

```sh
kiln concept setup --local --research off --yes
```

A strong model in the cloud is a better partner here than a small one on your Mac. This work is rare, and much depends on it. But it is also where your plans are most private. The choice is for this one role, and no other changes with it. What is sent where is in [Costs and data](../get-started/costs-and-data.md).

## 1. Begin

```sh
kiln concept start booking
```

You get an empty page with a file of its own. If you have something already, begin with that: `--from` takes a file, and `--note` a note from your bench. A finished document from elsewhere comes in with `kiln concept import`.

**Write first.** Two or three sentences in your own words are enough, in the browser or in your editor:

```sh
kiln concept edit booking
```

> **Invented.** Mara writes: *Guests book a table by themselves. Ben answers the phone only when something is special.*

## 2. Talk

In the browser the conversation is on the left and your page on the right.

![Mara's talk with the concept-maker. On the left is her message and the answer with one question. On the right is her draft, in which each sentence is marked as her own, and below it three suggestions in dashed frames, each with a button to accept or drop it.](../pictures/screen-concept-talk.png)

In the terminal you can send a single message, or stay in a conversation with `kiln concept talk booking`.

```sh
kiln concept say booking "They must see at once if a table is free. Ben says people stay an hour and a half. Can you draw it?"
```

Look at what comes back:

- **What you said and the page doesn't say yet** is a suggestion, in your words.
- **One question,** with the reason why it matters. Mara is asked what a guest does who finds everything taken. She hadn't thought of it.
- **What is still open.**
- **What goes too deep** for a concept.

You don't have to answer the question. You can contradict, change the subject, or ask for other ways to see it.

## 3. Take in what is right

```sh
kiln concept show booking
kiln concept accept booking 1 2
kiln concept drop booking 3
```

What you take in is marked *suggested, accepted by* you. Later you still see which ideas are yours. If you then rewrite the sentence, it becomes yours, and its history stays.

**Don't take in everything.** A suggestion that sounds good costs nothing to accept, and then it stands there with your name. Ask of each one: would I defend this in front of Ben?

## 4. Let it be written up

After a few rounds you have true sentences that don't yet make a text.

```sh
kiln concept write-up booking
```

The concept-maker arranges your ideas into connected prose, section by section. Each section waits for your yes, and says which ideas went into it. Your own version stays until then.

## When you stop

Stop at any time. The conversation is saved, and you go on where you were. It is private and never leaves your own store. You can delete it with `kiln concept forget`, and the page stays.

Good moments to stop are when you begin to talk about screens and tables, and when the same question comes a third time. The first belongs in a later document. The second needs a colleague, a research or a trial, and no more talk.

Next: [Write a good concept](./write-a-good-concept.md).

---
type: Guide
title: Needs you, and watching a step
description: What waits for your decision, how to look over an agent's shoulder, and how to say something to it.
parent: Use KILN every day
nav_order: 3
tags: [everybody]
minutes: 7
before: The pages in the browser
status: stable
---

# Needs you, and watching a step

**Needs you** is the one list that you should look at every day. What stands there waits until you decide. Everything else goes on without you.

## What can stand there

- **A gate.** Its brief is ready, and you read and decide.
- **A question from an agent** that can't go on by itself.
- **A limit that is reached,** of money or of rounds. You raise it or stop the work.
- **Something that is prepared.** Claude Code has asked for something that only a person may do. You look at it and confirm it.

Beside it are two quieter lists. **Suggestions** are ideas from KILN. **Worth knowing** says what was decided and what happened. Neither waits for you.

## Work without being interrupted

On the page **Bench** you can turn **focus** on. Then only gates with a judge and stops by your own rules reach you. Everything else is collected, and you see it when you end the focus. No gate is decided meanwhile.

## Look over its shoulder

While a step works, open it from the page of the factory, or:

```sh
kiln watch
```

You see which files the agent reads, what it changes, what the tests say, and how much money it has used. Some models also show what they think. That is **the model's own account, and KILN hasn't checked it.** What counts is what it changed.

Two things are left out on purpose:

- **A judge's words appear only when it has decided.** Otherwise you would begin to lean on half a judgement.
- **What looks like a key** is hidden, and so are the words of a step that has read something restricted.

## Say something to it

If you see that a worker goes in the wrong direction, tell it:

```sh
kiln watch say "The opening hours are in hours.js already"
```

It reads this before its next reply. You can't say anything to a judge. If you see something differently from a judge, you say it at the gate.

Do this seldom. If you have to correct every step, something is missing in the plan or in the constitution, and there it helps each time.

## Stop it

```sh
kiln watch stop
```

What is finished stays. The feature stands still until you say how it goes on. A reply that is on its way may still cost money.

## Read it afterwards

The text of a step is kept for 14 days after its end and then deleted. Names, times and numbers stay. This shows how long, and with a number of days you change it:

```sh
kiln watch keep
```

You don't have to watch. Gates exist so that you don't need to. But with your first two features it is the quickest way to understand what an agent does.

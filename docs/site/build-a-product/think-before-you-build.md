---
type: Guide
title: Think before you build
description: When to research, when to work out a concept and when to try something, before a feature begins.
parent: Build a product with KILN
nav_order: 2
tags: [user, bench, research, concepts]
minutes: 8
before: From an idea to a roadmap
status: stable
---

# Think before you build

Some questions should be answered before a feature begins. KILN has three tools for them. Which one you need depends on what you don't know.

| You ask yourself | You need | You get |
|---|---|---|
| What do others know about this? | A **research** | A page with sources |
| What exactly do we want? | A **concept** | A page in your words, worked out in a talk |
| Does it work at all? | A **spike** | A measured answer, and code to throw away |

None of the three changes your project. They are on the **Bench** and under **Concepts** in the browser.

## Research: what is known

Ask a question that can be answered by reading.

```sh
kiln research "Which ways are there to send a reminder by text message?"
```

KILN answers with a **plan**: what it would read, whether it would search the web, which model does it, and what leaves your Mac. Nothing begins before you agree.

The result is a page. Each statement names its source, and what wasn't found is said too. Read the sources of the statements on which you will build. A source can be real and still not say what the page claims.

The web is off until you allow it. For public searches KILN uses the service Parallel, with a key of your own.

For larger questions there is a longer form, in which the agent first asks you back and then works through the plan for a while. In the browser you find it under **Research**.

## Concept: what we want

A concept says what something is for, how it behaves, and what it is not. You write it, and an agent is your partner in the conversation: it asks, disagrees, and suggests. **Nothing it suggests is on the page until you accept it.**

```sh
kiln concept start vision
kiln concept list
```

A new product needs three of them: a **vision**, a **product brief** and a **PRD**, which is a list of numbered requirements. Later you can add one for each larger idea.

When you think it is ready, you can ask a second model for its opinion. It looks for contradictions and gaps. "Nothing to remark" doesn't prove that the concept is good.

There is a whole part on this: [Concept engineering](../concept-engineering.md).

Approved concepts stand behind the features. The roadmap shows which requirement has a feature and which has none.

## Spike: does it work

A spike is a trial with a limit of time. It gets its own copy of the project, and no gate and no judge looks at it.

```sh
kiln spike start "Can the page list a year of bookings in a second?" --judged-by "a measured time below one second"
```

KILN wants to know beforehand how you will recognise the answer. This is the most useful line. Without it, a trial ends when you like the result.

You can work in the copy yourself or give an agent a task. **Each command that an agent wants to run waits for your yes.** Read it first. There is no closed space around it here: it runs as you, and can do what you can do.

At the end there is a report. A number counts as measured only if KILN finds it in a recorded run.

**The code of a spike never becomes a feature.** KILN looks for it before a merge, and refuses. It recognises the branch, the commits and the same change, but not what somebody has typed off by hand. This sounds strict, but it is the reason why you may work quickly and untidily here. You keep the answer and build it properly.

## How much is enough

Think until you can say what would prove you wrong. Then build. A concept with every detail settled is a product that nobody has tried.

If you have spent three evenings on research for a feature that takes one day, build it and look.

---
type: Guide
title: Find and ask
description: How you search, read and ask the knowledge base, and keep a good answer.
parent: Knowledge bases
nav_order: 3
tags: [user, knowledge]
minutes: 5
before: How knowledge comes to be
status: stable
---

# Find and ask

There are two ways in. You **search** when you know the word. You **ask** when you have a question.

## Search

```sh
kiln wiki search "holiday"
```

This needs no model and costs nothing. KILN looks for the words as you write them, so a search for "holiday" doesn't find a page that only says "day off".

In the browser, the tab **Pages** has the same search. You can also list the pages by kind: features, code, decisions, answers, learnings.

## Read

`kiln wiki read <page>` shows a page and what it is related to. In the browser you see beside the text:

- its sources, and which pages lead here,
- how settled it is, and when somebody last looked,
- a mark if the code it speaks of has **changed** since.

## Ask

```sh
kiln wiki query "Why are orders kept in a file?"
```

The keeper looks for the pages that fit, reads them, and answers with the pages it used. KILN tells you first which model answers and where it runs. If that costs money, it asks you.

Only you see your question and the answer, until you keep it as a page. Look at earlier ones with:

```sh
kiln wiki questions
```

**A good question** names the thing and what you want to know about it. "Holidays?" gives you a page. "Who adds a holiday, and until when does the booking page show it?" gives you an answer.

## Is the answer right?

Look at two things.

**Does it name pages?** If not, the knowledge base had nothing, and the answer is only the model talking. KILN marks answers whose sources it couldn't check as "unchecked".

**Does the page say that?** Open one. This takes ten seconds, and it is the difference between knowing and believing.

"Nothing is known about this" is a good answer. It tells you what is missing.

## What a feature is given

When a feature begins, KILN searches by itself, with the words of its title and its line on the roadmap. The agent that writes `known.md` gets up to four pages, or the part of each that fits best. It is told that the code counts more than a page.

So a good title helps twice: on the page, and on the roadmap. A page about "Holidays" is found for a feature that speaks of holidays, and not for one that speaks of "days off". Restricted pages are left out if the model of this agent runs elsewhere.

## Keep an answer

If you needed the answer, somebody else will too.

`kiln wiki file <question> --as <page>`

In the browser it is the button **Keep it as a page**. The page says that it comes from an answer, and has the sources that the answer named.

## Ask from your editor or from Claude Code

Other assistants can ask the knowledge base as well, if you allow it. You decide what each may ask about, and see what it got. How this is set up is in [Let Zed's agent ask KILN](../work-in-your-editor/let-zeds-agent-ask-kiln.md).

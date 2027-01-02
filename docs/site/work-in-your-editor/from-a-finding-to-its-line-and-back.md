---
type: Guide
title: From a finding to its line, and back
description: How to open a place from KILN, ask about a line, and put lines into your Feed.
parent: Work in your editor
nav_order: 4
tags: [engineer]
minutes: 6
before: Set up Zed
status: stable
---

# From a finding to its line, and back

KILN names places as file and line, such as `src/hours.ts:41`. Each of them leads into your editor, and a key leads from your editor back to KILN.

## From KILN to the line

Places stand in findings at a gate, in answers, and on pages about code. A click on one unfolds its lines. Beside it are **Open in Zed** and **Copy**, for every other editor.

Code changes, and a line number grows old quickly. So KILN first compares the lines with those that it read:

| It finds | It does |
|---|---|
| The lines are as they were | Opens them |
| The same lines stand further down now | Says at which line, and opens it there if you want |
| The lines have changed | Shows both, then and now, and lets you decide |
| The file is gone | Says so |

In a terminal it goes like this. With a commit, KILN compares first:

```sh
kiln editor open src/hours.ts:41
kiln editor open src/hours.ts:41 --as-of main~20
```

## From the line to a question

Put the cursor on the line and run *KILN: ask about this place*, or:

```sh
kiln here ask src/hours.ts:41
```

The browser opens with the place filled in. Write what you want to know. Good questions ask for a reason or a consequence, because the editor can already show you the rest:

- Why is it like this, and since when?
- What breaks if this is empty?
- Who relies on the order?

How the answer comes about, and how far you can trust it, is in [Find and ask](../knowledge-bases/find-and-ask.md).

## From the line to the gate

*KILN: open gate of this branch* goes by the name of your branch. The branches `opening-hours`, `clara/opening-hours` and `012-opening-hours` all belong to a feature "Opening hours".

## Lines into the Feed

Select lines and run *Feed KILN*. With them go the file, the line numbers and the commit, so that you still know in March what you meant in January.

- **Whole lines are fed**, also when you selected only a part of one.
- **The file is saved first.** KILN reads the lines from the file, so that both agree.
- **If the lines were changed since the last commit,** the item says so.
- **Only you see it,** until you send it somewhere.

If nothing happens, look at the terminal in Zed. It stays open when something went wrong, and says what. The most frequent reason is a file that belongs to no repository. That one you feed whole:

```sh
kiln feed capture --file ~/Desktop/notes.md
```

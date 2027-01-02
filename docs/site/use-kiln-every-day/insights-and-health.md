---
type: Guide
title: Insights and health
description: What the numbers can tell you and what they can not, and what to do when KILN itself isn't well.
parent: Use KILN every day
nav_order: 5
tags: [lead, engineer]
minutes: 7
before: The record
status: stable
---

# Insights and health

**Insights** looks back: how did our work go? **Health** looks at now: is KILN all right? Neither changes anything by itself.

## Insights

All numbers come from the record. Each says what it counts and how many cases are behind it, and you can open the cases.

```sh
kiln insights gates --days 90
```

| Tab | The question |
|---|---|
| **Gates** | Where is work sent back, and how long do gates wait for you? |
| **Time** | How long does a feature take from its choice to its merge? |
| **Models** | What did which model cost, and for what was it used? |
| **Judges and fixes** | How often does a judge object, and what comes of it? |

### Few cases are few cases

KILN shows a rate only from **five cases** on, and a trend from **twenty**. Before that it shows the cases one by one. This is less impressive, and it is honest: if two of three features were sent back, you don't know anything yet.

There is no score that adds everything up. KILN also doesn't estimate what it hasn't measured. It lists what is missing, and why.

### What to do with it

| You see | Look at |
|---|---|
| Much is sent back at the Specification | The concept. Was it clear what you want? |
| The Code review objects to the same thing again and again | The [constitution](../build-a-product/write-the-constitution.md). A rule is missing |
| Verification repairs in every feature | The plan. Are the tasks too large? |
| Gates wait for days | Your day, and not the agents |
| A judge never objects | The judge. Perhaps it only says yes |

Ask each time: **what would I do differently?** If nothing, you needn't look at this number.

### About people

KILN shows figures about your own decisions only to you, and none about others. Please don't build a ranking out of the record. Whoever is measured by how quickly they approve will approve quickly.

## Health

![The page Health. Nothing is reported, but three checks are unknown, because KILN has not looked by itself yet. Below is the list of all checks: the promises KILN makes, the record, free disk space, and the model server. Beside it you can look for a new version and make a bundle for support.](../pictures/screen-health.png)

> **Invented.** The factory is made up. The screen is KILN's own.

While KILN runs, it looks at itself: is the record whole, does the model server answer, is there room on the disk, do models load as quickly as usual? And above all: are its own promises kept, such as *no gate without a person*?

**What it doesn't know, it calls unknown.** It never shows that as healthy. In the picture nobody has looked yet.

```sh
kiln health
kiln doctor
```

`health` says what is wrong in your workshop. `doctor` says what this machine can do: how much memory there is, and whether the programs are there that KILN needs, such as Git and Ollama.

### When something is reported

Each entry says what it is, since when, and what you could do. You can say **I know, I am on it**, and then it is quiet and stays on the list. Or you let it remind you later. If a promise of KILN itself is broken, you can't put it off.

KILN repairs nothing by itself here. It tells you.

### When you need help

**A bundle for support** puts the versions, the checks and the last events into a file. There is no code in it, no text of yours and no key. It does name your machine and the folders of your factories. So read it before you give it to somebody. KILN sends it to nobody.

If something doesn't work right now, [When something goes wrong](../get-started/when-something-goes-wrong.md) has the usual cases.

---
name: research
description: 'Research with sources in KILN: from a question to a professionally written page. Use it to plan a research, follow how far it is, read and discuss its page, comment on it, or see what a research means for the factory. Not for a quick look into the code or the web.'
---

# From a question to a page with sources

| The person asks | Run |
|---|---|
| Which researches are there | `kiln research list --store <store>` |
| How far is it | `kiln research status <id> --store <store>` |
| What did it find | `kiln research read <id> --store <store>`, one part with `--part <part>` |
| What is planned, and what may it cost | `kiln research plan <id> --store <store>` |
| What changed on the page | `kiln research diff <id> --store <store>` |

There are two kinds. `kiln research "<question>" --store <store>` is small: one question and its findings. `kiln research new "<what it is about>" --store <store>` is a full research with a brief, a plan and a written page. Say which one you would take and why.

## A full research

1. Look first whether the answer is there: `kiln wiki search <words> --store <store>` and `kiln research list --store <store>`.
2. Help the person to say what they want to know, who reads it, and how long it should be: short, standard or deep.
3. `kiln research new "<what it is about>" --question "<question>" --length short --store <store>` is prepared. After they confirm it, the agent asks what is not clear. Give their answers with `kiln research answer <id> "<text>" --store <store>`.
4. Read the plan with them. Name its limit in dollars and what leaves the machine. `kiln research approve <id> --store <store>` starts it, once they confirm.
5. Read the page with them. Say what is well supported, what rests on one source, and what it means for their factory. Keep the numbers of the sources.

## Working on the page

`kiln research comment <id> <part> "<text>" --store <store>` keeps a remark, and `kiln research edit <id> <part> "<words>" --store <store>` puts their words in place. `kiln research revise <id> --store <store>` lets the agent work on the comments. It costs money and is prepared. `kiln research complete <id> --store <store>` makes the page knowledge of the workshop, also prepared.

Before you prepare `kiln research drop`, say that all that it found is lost.

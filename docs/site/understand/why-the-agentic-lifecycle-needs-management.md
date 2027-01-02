---
type: Explanation
title: Why the agentic lifecycle needs management
description: What studies say about speed and stability with AI, what managing the work costs, and what stays with you afterwards.
parent: Understand
nav_order: 2
tags: [everybody, strategy]
minutes: 8
before: What is an AI software factory?
status: stable
sources:
  - { id: cui-2024, title: "How generative AI affects highly skilled workers", resource: "https://mitsloan.mit.edu/ideas-made-to-matter/how-generative-ai-affects-highly-skilled-workers", author: "Dylan Walsh, on a study by Kevin Cui and others", last_modified: 2024-11-04 }
  - { id: metr-2025, title: "Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity", resource: "https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/", author: "Joel Becker, Nate Rush, Beth Barnes, David Rein", last_modified: 2025-07-10 }
  - { id: metr-2026, title: "We are Changing our Developer Productivity Experiment Design", resource: "https://metr.org/blog/2026-02-24-uplift-update/", author: "Joel Becker and four others", last_modified: 2026-02-24 }
  - { id: dora-2025, title: "Announcing the 2025 DORA Report: State of AI-Assisted Software Development", resource: "https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report", author: "Nathen Harvey, Derek DeBellis", last_modified: 2025-09-23 }
---

# Why the agentic lifecycle needs management

When agents write most of the code, writing is no longer what holds a team back. Deciding what to build, checking what was built and remembering why become the scarce work. Managing the agentic lifecycle means organising exactly that.

"Agentic lifecycle" is a long name for a simple thing: everything that happens to a piece of software from the first idea to the released change, when agents do part of the work. This page looks at what has been measured, what it costs to manage that work, and what you get for it.

## What has been measured

Four sources give a picture that is less clear than most advertising.

| Who was studied | Result | What it doesn't show |
|---|---|---|
| Developers at Microsoft, Accenture and a third large company, with GitHub Copilot | 26 percent more finished tasks on average. Junior developers gained 27 to 39 percent, senior developers 8 to 13 percent[^cui-2024] | Whether the code was good. The researchers couldn't see it |
| 16 experienced developers on 246 tasks in large open-source projects they knew well, early 2025 | They took 19 percent *longer* with AI, and believed they had been about 20 percent faster[^metr-2025] | How it is today, or for other people. The authors say the result is out of date |
| A follow-up with 57 developers, from August 2025 | A small gain that could also be none. The authors call the data unreliable, partly because many developers no longer want to work without AI[^metr-2026] | How large the effect really is |
| Nearly 5,000 professionals in the DORA survey of 2025 | With more AI, teams deliver more, and what they deliver is less stable[^dora-2025] | Cause and effect. It is a survey |

Three things follow from this, if you read them together.

**More output is not the same as more value.** The largest experiment counted finished tasks and could not look at their quality. The survey found more deliveries and less stability at the same time.

**People judge their own speed badly.** In the second study the developers felt faster while they were slower. If you introduce agents and ask the team how it goes, you may hear good news that isn't true.

**AI strengthens what is there.** The authors of the DORA report describe AI as an amplifier. Teams that can test and release quickly gain from it, and teams with slow processes and tangled systems see little benefit. Better agents don't replace a good process. They make you need one sooner.

## What happens when nobody manages it

![Five stages in a ring: decide what to build, agree on what counts as done, build, check, remember. Beside each stage is what is lost without management: work nobody asked for, different understandings, unseen decisions, a model that checks itself, and reasons nobody can find.](../pictures/the-agentic-lifecycle.svg)

Each stage of the work can go wrong in its own way, and agents make each of them happen faster.

- **Deciding.** It is so easy to start something that too much is started. Work is built because it was possible, not because it was needed.
- **Agreeing.** You and the agent understand the task differently, and neither notices.
- **Building.** The agent settles hundreds of small questions. Nobody sees which.
- **Checking.** The same model that wrote the code says that it is fine. Or a person gets a thousand changed lines at the end of the day.
- **Remembering.** The reasons are in a chat that has been closed.

None of this is new. Good teams have always had answers to it: a product owner, a design review, a second pair of eyes, a decision log. The answers were made for the speed at which people write code. Managing the agentic lifecycle means giving the same answers at the speed of agents, without asking people to read everything.

## Why it is an investment

You pay at the beginning and get something back over time. So it should be judged like any other investment.

**What you pay.**

- **Time of people who decide.** In the first real feature that we built with KILN, a person was needed for 41 minutes of 2 hours and 25 minutes. Without gates those 41 minutes would have been spent differently, for example on reading the finished change.
- **Money for models**, if they run elsewhere. That feature cost $7.49, mostly for planning and judging. The code itself cost 19 cents. Both numbers come from [one small feature](../get-started/costs-and-data.md), and yours will differ.
- **Habit.** People have to learn to write down what they mean. The [next page](./why-spec-driven-development-is-a-foundation.md) is about that.

**What stays with you.** Models are replaced every few months. What you invest in them directly, such as carefully tuned prompts, ages with them. Other things keep their value whichever model you use next:

- specifications that say what your product is meant to do,
- decisions with their reasons,
- knowledge about your code and your domain that the next agent can read,
- tests that show what works,
- and people who have practised deciding well.

This is the strategic part. You are not buying speed from a model. You are building something that makes every later model more useful to you.

> **Our view, not a finding.** We know of no study that compares teams with and without a managed agentic lifecycle over several years. The argument above is ours. The studies show why speed alone is a poor goal. They don't prove that our answer is right.

## When it isn't worth it

- **The software won't live long.** A prototype for next week needs no memory.
- **One person knows everything and will stay.** Much of the benefit comes when somebody else has to understand the work, or you yourself a year later.
- **You can't release or test yet.** If a small change takes weeks to reach your users, repair that first. More output would only make the queue longer.

## How to find out for yourself

Don't believe us, and don't rely on how it feels. Take one feature that matters, build it with gates, and write down three numbers: how long it took, how much of that time a person was needed, and how much had to be repaired in the month after the release. Compare them with a similar feature that you built the usual way. KILN keeps the first two for you.

[^cui-2024]: Dylan Walsh, *How generative AI affects highly skilled workers*, MIT Sloan, November 2024, on a study by Kevin Cui, Mert Demirer, Sonia Jaffe, Leon Musolff, Sida Peng and Tobias Salz. We read this report and not the study itself. [mitsloan.mit.edu](https://mitsloan.mit.edu/ideas-made-to-matter/how-generative-ai-affects-highly-skilled-workers)
[^metr-2025]: Joel Becker, Nate Rush, Beth Barnes and David Rein, *Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity*, METR, July 2025. [metr.org](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)
[^metr-2026]: Joel Becker and four others, *We are Changing our Developer Productivity Experiment Design*, METR, February 2026. For new participants the estimate was 4 percent faster, with a range from 15 percent faster to 9 percent slower. [metr.org](https://metr.org/blog/2026-02-24-uplift-update/)
[^dora-2025]: Nathen Harvey and Derek DeBellis, *Announcing the 2025 DORA Report*, Google Cloud, September 2025. We read the announcement and the overview, not the whole report. [cloud.google.com](https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report)

---
type: Explanation
title: Why spec-driven development is a foundation
description: What a specification does when agents write the code, what the evidence says for and against it, and how you learn to write one.
parent: Understand
nav_order: 3
tags: [everybody, specification]
minutes: 9
before: What is an AI software factory?
status: stable
sources:
  - { id: bockeler-2025, title: "Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl", resource: "https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html", author: "Birgitta Böckeler", last_modified: 2025-10-15 }
  - { id: onagh-2026, title: "How Specification Explicitness Shapes Failure in LLM-Generated Code", resource: "https://arxiv.org/abs/2611.20195", author: "Elmira Onagh, Maleknaz Nayebi", last_modified: 2026-11-15 }
  - { id: mu-2023, title: "ClarifyGPT: Empowering LLM-based Code Generation with Intention Clarification", resource: "https://arxiv.org/abs/2310.10996", author: "Fangwen Mu and seven others", last_modified: 2023-10-17 }
  - { id: claudino-2026, title: "The EPIC Framework for Spec-Driven Development", resource: "https://arxiv.org/abs/2610.07534", author: "Bruno Claudino and six others", last_modified: 2026-10-06 }
  - { id: hill-2026, title: "Specification Artifacts in Open-Source Pull Request Workflows Do Not Reduce Defects", resource: "https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.84", author: "Brenn Hill", last_modified: 2026-10-05 }
  - { id: menzies-2016, title: "Are Delayed Issues Harder to Resolve?", resource: "https://arxiv.org/abs/1609.04886", author: "Tim Menzies, William Nichols, Forrest Shull, Lucas Layman", last_modified: 2016-09-16 }
  - { id: agarwal-2026, title: "Spec-Driven Development as Prescribed and as Practiced", resource: "https://arxiv.org/abs/2608.25202", author: "Shyam Agarwal and four others", last_modified: 2026-11-16 }
---

# Why spec-driven development is a foundation

In spec-driven development you first agree in writing on what the software must do, and only then let it be built. When agents write the code, that text is where your intent enters the work. Writing it well becomes a skill that everybody needs.

## What a specification is here

Forget the two-hundred-page document that nobody reads. A specification in KILN describes one feature, usually in two or three pages. It says who the feature is for, what they can do with it, and what must be true when it is finished. It doesn't say how the code should look.

Its heart is a list of numbered requirements. Compare these two:

> Guests can book a table, and holidays are handled properly.

> **FR-003** On a public holiday the page MUST NOT offer a booking, and MUST name the holiday.

Two people can read the first sentence and expect different things. So can an agent, and it won't ask. It decides for itself and carries on. The second sentence can be tested: either the page names the holiday or it doesn't.

People use "spec-driven" for three different things. Birgitta Böckeler sorts them like this:[^bockeler-2025]

- **Spec first.** You write a specification, build from it, and may forget it afterwards.
- **Spec anchored.** You keep it and use it when the feature changes later.
- **Spec as source.** People edit only the specification, and the code is made from it.

KILN is spec anchored. The specification stays in your repository next to the code, and every later check measures against it. But the code is still yours to read and change.

## Why it matters more with agents

When a person builds from a vague request, they notice the gaps. They remember the last discussion, or walk over and ask. An agent has only what you gave it. Each gap in the text becomes a guess in the code.

The specification also becomes the measure for everything that comes later.

![A requirement, FR-003, leads to a task in the work plan, to the code, and to a test. At the Verification gate the test is shown beside the requirement. A judge compares the code with the requirement and not with its own taste.](../pictures/one-requirement-through-the-work.svg)

A [judge](../look-it-up/terms.md#judge) who is asked "is this code good?" can only give an opinion. A judge who is asked "does this code do what FR-003 says?" can show you an answer. Without a specification there is nothing to judge against.

## What the evidence says

The evidence is young, and it doesn't all point the same way.

**In favour**

- In an experiment, 72 people wrote programs with the help of a model. When limits, edge cases and error handling were stated explicitly, hidden tests failed 47 percent less often. A bit of structure without that content helped far less, by about 9 percent. People without explicit requirements also overestimated how correct their programs were, by about 23 percentage points.[^onagh-2026]
- When a model first asked about what was unclear and then wrote the code, it solved more tasks: 81 instead of 71 percent in a test with people answering its questions.[^mu-2023]
- Among 114 open-source projects that work this way, those with the best specifications spent 12 percent of their commits on repairs, and those with the weakest 20 percent. The better projects also had more contributors, so the specification may not be the cause.[^claudino-2026]

**Against**

- A study of 88,052 changes in 119 open-source projects found that changes with a written description or ticket had no fewer defects. People write specifications for their hardest work, and that explains much of what looks like an effect. None of these projects used tools for spec-driven development, so this tests the general claim and not the method.[^hill-2026]
- It is often said that a mistake becomes many times more expensive the later you find it. A study of 171 projects found no evidence for that as a general rule.[^menzies-2016]
- Böckeler tried three tools and found reviewing long generated texts tiring. For a small bug one of them produced four user stories. Agents also ignored parts of the specification, which gives a false sense of control.[^bockeler-2025]
- People who work this way report more reliable agents, and also more effort for planning and review. Many use it only for new features.[^agarwal-2026]

We take three things from this. **Content matters, not form.** A template that is filled in without thought doesn't help. **Small work needs less.** And **a specification that nobody checks against is only a document.**

## What KILN does with these lessons

| The problem | What KILN does |
|---|---|
| Gaps become guesses | Before you read a specification, an agent looks for what is unclear and asks you |
| Too much process for small things | The documents of a small feature are short, and each has a limit of words. For a colour you don't need KILN at all |
| Long texts are tiring to review | You read part by part. After a revision you see only what changed |
| Agents ignore the specification | Judges compare the code with each requirement, and KILN runs the tests itself |
| Requirements that can't be tested | Each one has a number, and the Verification gate shows the evidence beside it |

This reduces the problems and doesn't remove them. You still have to read, and a judge can still miss something.

## Why it is a skill

Writing requirements used to be the job of a few people. If you work with agents, it is part of everybody's job, much like reading code. The good news is that you can practise it.

1. **Start with an example, not with a rule.** "Ben books for 24 December. What does he see?" brings up the question about holidays by itself.
2. **Say what must not happen.** Most surprises hide at the edges: nothing found, twice at once, too late, not allowed.
3. **Make each sentence testable.** If you can't say how you would check it, it is a wish.
4. **Leave out how.** "MUST show the three nearest free times" is a requirement. "MUST use a dropdown" is a design decision, and belongs somewhere else.
5. **Say what you leave out.** "No payment in this version" saves more discussion than any other sentence.
6. **Look back.** When something surprises you in the finished feature, look for the sentence that was missing. This is how you get better at it.

You don't need to write all of this yourself. In KILN an agent writes the first draft. Your skill lies in reading it and seeing what is missing, and that is harder than it sounds.

> **Our view, not a finding.** We call this skill a foundation because it outlasts the tools. Languages, frameworks and models change. Being able to say exactly what you want has always been useful, and now it decides what gets built.

[^bockeler-2025]: Birgitta Böckeler, *Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl*, October 2025. She tried the tools in September 2025, and they have changed since. KILN uses spec-kit. [martinfowler.com](https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
[^onagh-2026]: Elmira Onagh and Maleknaz Nayebi, *How Specification Explicitness Shapes Failure in LLM-Generated Code*, 2026. Small Python tasks. We read the abstract. [arxiv.org](https://arxiv.org/abs/2611.20195)
[^mu-2023]: Fangwen Mu and seven others, *ClarifyGPT*, 2023. Ten people took part, with GPT-4 and small programming tasks. We read the abstract. [arxiv.org](https://arxiv.org/abs/2310.10996)
[^claudino-2026]: Bruno Claudino and six others, *The EPIC Framework for Spec-Driven Development*, 2026. We read the abstract. [arxiv.org](https://arxiv.org/abs/2610.07534)
[^hill-2026]: Brenn Hill, *Specification Artifacts in Open-Source Pull Request Workflows Do Not Reduce Defects*, ESEM 2026. We read the abstract. [drops.dagstuhl.de](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.84)
[^menzies-2016]: Tim Menzies, William Nichols, Forrest Shull and Lucas Layman, *Are Delayed Issues Harder to Resolve?*, 2016. Projects from 2006 to 2014, long before agents. We read the abstract. [arxiv.org](https://arxiv.org/abs/1609.04886)
[^agarwal-2026]: Shyam Agarwal and four others, *Spec-Driven Development as Prescribed and as Practiced*, 2026. Interviews with 21 people, discussions and 266 projects. We read the abstract. [arxiv.org](https://arxiv.org/abs/2608.25202)

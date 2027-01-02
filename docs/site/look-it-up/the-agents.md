---
type: Reference
title: The agents
description: All 27 agents of KILN, what each does, where it works, and which strength of model it asks for.
parent: Look it up
nav_order: 3
tags: [user, agents, models]
minutes: 4
status: stable
---

# The agents

KILN brings 27 agents. Each is one text file in the folder `agents` of your workshop, and its name here is the name of that file. [Agents and judges](../the-key-concepts/agents-and-judges.md) explains why there are so many.

The **strength** is what KILN begins with. If you have no cheap model, the standard one works instead. You change it in the browser under **Models and policy**.

## Agents that work on a feature

| Agent | What it does | Strength |
|---|---|---|
| `feature-researcher` | Gathers what is known before the concept is written | standard |
| `concept-writer` | Writes the concept of a feature | standard |
| `architecture-designer` | Designs the structure | standard |
| `ux-designer` | Describes and draws the screens | standard |
| `spec-writer` | Writes the requirements | strongest |
| `spec-clarifier` | Looks for what is unclear in a specification, if you ask for it | standard |
| `plan-writer` | Plans the work and divides it into tasks | standard |
| `worker` | Writes the code, and repairs it | cheap |
| `techwriter` | Brings the documents of the project up to date | standard |
| `pr-writer` | Writes the text of the pull request | standard |

## Judges

Judges only read and object. They always get the strongest model, and no setting changes that.

| Agent | What it checks | Strength |
|---|---|---|
| `architecture-critic` | Weak points in the structure | strongest |
| `design-critic` | Weak points in the screens | strongest |
| `code-reviewer` | The code against the specification | strongest |
| `ui-reviewer` | The built screens against their design | strongest |
| `verifier` | Each requirement against its evidence | strongest |

## Agents for planning and thinking

| Agent | What it does | Strength |
|---|---|---|
| `planner` | Drafts the roadmap, and alternatives to it | standard |
| `concept-maker` | Talks with you about an idea and writes it as a concept | strongest* |
| `researcher` | Answers questions on the bench, with sources | strongest* |
| `deep-researcher` | Plans and writes a longer research | standard |
| `spike-engineer` | Tries something out in a copy of the project | standard |
| `explorer` | Answers questions about existing code | strongest* |
| `codebase-understanding` | Describes a project that KILN has scanned | strongest* |

\* These four have no line in `tiers.yaml` at the beginning, and then the strongest model works. Give them a cheaper one if you use them often.

## Agents that look after knowledge

| Agent | What it does | Strength |
|---|---|---|
| `keeper` | Writes pages from decisions and sources, and answers questions | standard |
| `page-linker` | Connects pages that belong together | cheap |
| `wiki-lint` | Looks for pages that contradict each other or are out of date | standard |
| `notebook-keeper` | Answers from your own notes | standard |
| `feed-sorter` | Says where a thing in the Feed belongs | standard |

The last two read what is private. They work with a model elsewhere only after you have allowed it for each of them.

## What stands in the file of an agent

| Field | What it says |
|---|---|
| `role` | Its name, the same as the name of the file |
| `kind` | `work`, `judge`, `planner`, `keeper` or `researcher` |
| `tools` | The tools that it may use, and no others |
| `judges_gate` | The gate that it judges, or `null` |
| `version` | A number. Raise it when you change the text, and the record shows which version did what |
| `rounds` | How many times it may use its tools in one step |

Below the fields stands what the agent is told, in plain English. [Make the pipeline yours](../how-the-pipeline-works/make-the-pipeline-yours.md#change-an-agent) says how to change it well.

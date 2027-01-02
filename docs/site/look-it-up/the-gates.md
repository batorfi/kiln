---
type: Reference
title: The gates
description: The twelve gates, what you can decide at each, which documents belong to it, and who may decide.
parent: Look it up
nav_order: 2
tags: [user, pipeline]
minutes: 4
status: stable
---

# The gates

Twelve gates in their order. [The twelve gates](../how-the-pipeline-works/the-twelve-gates.md) explains why they are there. Here is what you can do at each.

## Decisions

| Gate | Short name | You can decide | KILN alone? |
|---|---|---|---|
| **Roadmap** | `gate0` | approve, revise, reject, and change, add or drop a row | never |
| **Concept** | `1-concept` | approve, revise, reject | never |
| **Architecture** | `2-architecture` | approve, revise, reject | never |
| **Experience design** | `2a-experience` | approve, revise, reject | never |
| **Specification** | `3-spec` | approve, revise, reject | never |
| **Work plan** | `4-plan` | approve, revise, reject | if you hand it over |
| **Implementation** | `5-checkpoint` | approve, or split the feature | if you hand it over |
| **Code review** | `6-review` | approve, revise, restart | if you hand it over |
| **UI review** | `6a-ui-review` | approve, revise, restart | never |
| **Verification** | `7-verification` | approve, reject | if you hand it over |
| **Documentation** | `8-docs` | approve, revise, reject | if you hand it over |
| **Merge** | `9-pr` | approve, reject | only if you say so for this gate |

Commands and the record use the short name. You can hand over gates once you have approved the Specification, see [Gates and decisions](../the-key-concepts/gates-and-decisions.md#when-you-dont-want-to-decide-everything). At the two reviews there is no reject: go on to Verification, and reject there.

## What each decision does

| Decision | What happens then |
|---|---|
| **Approve** | The feature goes on to the next gate |
| **Revise** | The document goes back to its writer with your comments. At the two reviews the worker gets them |
| **Reject** | The feature goes back to an earlier gate that you choose. At the Roadmap gate nothing begins. From Concept and from Merge it can also go back to the roadmap |
| **Restart** | The code is built again from the safe point |
| **Split** | The feature is too large. A part of it becomes a feature of its own |

Everything but approve needs a few words from you, because somebody has to work with them.

## Documents and agents

| Gate | Document | Writer | Judge |
|---|---|---|---|
| **Concept** | `known.md`, `concept.md` | `feature-researcher`, `concept-writer` | |
| **Architecture** | `design.md` | `architecture-designer` | `architecture-critic` |
| **Experience design** | `experience.md` and drawings | `ux-designer` | `design-critic` |
| **Specification** | `spec.md` | `spec-writer` | |
| **Work plan** | `plan.md`, `tasks.md` | `plan-writer` | |
| **Implementation** | | | |
| **Code review** | the code | `worker` | `code-reviewer` |
| **UI review** | the built screens | `worker` | `ui-reviewer` |
| **Verification** | the evidence | `worker` | `verifier` |
| **Documentation** | `documentation.md`, and documents of the project | `techwriter` | |
| **Merge** | `pr.md` | `pr-writer` | |

## How long a document may be

A writer has to keep to a number of words, so that you can read everything. If a feature needs more, you raise the limit.

| Document | Words |
|---|---|
| `known.md` | 400 |
| `concept.md` | 600 |
| `design.md` | 700 |
| `experience.md` | 800 |
| `spec.md` | 1,000 |
| `plan.md` | 600 |
| `tasks.md` | 120 for each task |
| `documentation.md` | 300 |
| `pr.md` | 250 |
| The note of a judge | 80 |

## When a gate is left out

Experience design and UI review come only for features that people see. KILN proposes it from the files that the feature may change, such as those under `web/`, `app/` or `design/`, and files that end in `.tsx`, `.vue` or `.css`. You decide at the Roadmap gate.

## Repairs at Verification

A requirement that failed is repaired and checked again without you, two times at most. At the Roadmap gate you can set this to any number from zero to three.

---
type: Reference
title: Terms and definitions
description: Every word that KILN uses in its own way, each explained in one or two sentences.
parent: Look it up
nav_order: 5
tags: [user]
minutes: 6
status: stable
---

# Terms and definitions

These are the words that KILN uses in its own way, and a few that everybody uses but not everybody explains.

[A](#acceptance-scenario) · [B](#bench) · [C](#charter) · [D](#decider) · [F](#factory) · [G](#gate) · [J](#judge) · [K](#keeper) · [L](#legacy-code) · [M](#model) · [N](#needs-you) · [O](#objection) · [P](#pipeline) · [R](#record) · [S](#safe-point) · [T](#team-space) · [W](#worker)

## Acceptance scenario

A short example in a specification that says what should happen: given this, when that, then this. Tests are made from it. More: [Agree: from Roadmap to Work plan](../how-the-pipeline-works/agree-from-roadmap-to-work-plan.md)

## Agent

A model with one job, its own instructions and only the tools for that job. KILN has 27. More: [The agents](./the-agents.md)

## Bench

Your private place in the workshop for notes, research and spikes. Nothing on it changes a feature or decides anything. More: [The bench and the Feed](../use-kiln-every-day/the-bench-and-the-feed.md)

## Brief

Two things have this name. The brief of a **product** says in one page what you want to build and for whom. The brief of a **gate** is what KILN puts together so that you can decide. More: [Think before you build](../build-a-product/think-before-you-build.md)

## Charter

The experience charter: who the product is for, what they want to get done, and the rules for its screens and words. A Decider approves it. More: [Write the experience charter](../experience-design/write-the-experience-charter.md)

## Concept

A document that says why something should exist, for whom, and what it depends on. There are concepts of a product, which live long, and the concept of one feature, which is written at its first gate. More: [Concept engineering](../concept-engineering.md)

## Constitution

The rules that hold for every feature of a project. Writers work with it and judges measure with it. More: [Write the constitution](../build-a-product/write-the-constitution.md)

## Decider

A role. Somebody who may approve the foundations of a project: constitution, charter and design system. More: [Review across people](../work-as-a-team/review-across-people.md)

## Delegation

You let KILN approve the later gates of one feature. It ends at the first objection, and you can end it at any time. More: [Gates and decisions](../the-key-concepts/gates-and-decisions.md)

## Design system

The colours, sizes, components and words that all screens of a product share. More: [The design system](../experience-design/the-design-system.md)

## Factory

Everything that KILN has for one project: its roadmap, features, knowledge, settings and record. It works in a copy of the code, and your own copy stays untouched. More: [Workshop, factory, feature](../the-key-concepts/workshop-factory-feature.md)

## Feature

One piece of work that goes through the gates and ends as one pull request. Before it begins, it is a row of the roadmap. More: [Workshop, factory, feature](../the-key-concepts/workshop-factory-feature.md)

## Feed

A place where you give KILN something to read: a link, a file, a few words. It sorts it, and you say where it goes. More: [The bench and the Feed](../use-kiln-every-day/the-bench-and-the-feed.md)

## Foundations

The documents above all features: vision, brief, constitution, charter, design system and technology. More: [Think before you build](../build-a-product/think-before-you-build.md)

## Gate

A point where the work stops and a person decides. KILN shows what was made, what speaks against it, and what you can do. There are twelve. More: [The gates](./the-gates.md)

## Judge

An agent that checks the work of another one. It only reads and objects. It can't approve or repair anything. More: [Agents and judges](../the-key-concepts/agents-and-judges.md)

## Keeper

The agent that writes the pages of the knowledge base, from decisions and from sources that you give it. More: [How knowledge comes to be](../knowledge-bases/how-knowledge-comes-to-be.md)

## Knowledge base

Linked pages about the project, in plain Markdown. They say how things are today and where that is known from. More: [What a knowledge base is](../knowledge-bases/what-a-knowledge-base-is.md)

## Legacy code

Code that is in use, and that nobody dares to change without care. More: [Legacy code](../build-a-product/legacy-code.md)

## Limit

The most that a feature or a factory may cost. Before it is reached, KILN stops and asks. More: [What it costs, and where your words go](../get-started/costs-and-data.md)

## Model

The program that reads and writes text, such as those that run in Ollama or at OpenRouter. An agent is a model with a job. More: [Models and policy](../the-key-concepts/models-and-policy.md)

## Needs you

The list of everything that waits for you, over all your factories. More: [Needs you, and watching a step](../use-kiln-every-day/needs-you-and-watching-a-step.md)

## Objection

What a judge has found: what is wrong, where, and how serious it is. You send the work back with it, or accept it and say why. More: [Objections, repairs and limits](../how-the-pipeline-works/objections-repairs-and-limits.md)

## Pipeline

The way of a feature through the gates, with the agents that work between them. More: [The twelve gates](../how-the-pipeline-works/the-twelve-gates.md)

## Policy

What a factory may do: where its models run, which text may leave your machine, and what it may cost. More: [Models and policy](../the-key-concepts/models-and-policy.md)

## Provider

Where a model runs. Ollama on your Mac is one, OpenRouter is another. More: [The settings](./the-settings.md)

## Record

The list of everything that happened, in its order: decisions, documents, models and costs. Nothing in it is changed later. More: [The record](../the-key-concepts/the-record.md)

## Requirement

One sentence of a specification that can be checked, with a number such as FR-003. Tasks, tests and evidence carry the same number. More: [The documents of a feature](../the-key-concepts/the-documents-of-a-feature.md)

## Research

A question that an agent looks into, with sources. You approve its plan first, and review what it found. More: [The bench and the Feed](../use-kiln-every-day/the-bench-and-the-feed.md)

## Roadmap

The ordered list of what should be built, one row for each feature. More: [From an idea to a roadmap](../build-a-product/from-an-idea-to-a-roadmap.md)

## Role

What a person may do in a workshop: Operator, Decider or Curator. In the files of KILN the word also stands for the job of an agent. More: [Review across people](../work-as-a-team/review-across-people.md)

## Safe point

The commit from which the building begins. If the code has to be made again, it starts from there. More: [Build and prove](../how-the-pipeline-works/build-and-prove.md)

## Scan

KILN reads an existing project and describes it, before it changes anything. More: [Knowledge about your code](../knowledge-bases/knowledge-about-your-code.md)

## Signal

Something that KILN noticed and that you should know, such as a step that takes unusually long. More: [Insights and health](../use-kiln-every-day/insights-and-health.md)

## Spec Kit

An open tool by GitHub for writing specifications. KILN uses its forms and commands. More: [Spec Kit](../connect-other-services/spec-kit.md)

## Specification

The document that says what counts as done. Everything after it is measured against it. More: [Why spec-driven development is a foundation](../understand/why-spec-driven-development-is-a-foundation.md)

## Spike

A short experiment in a copy of the project, to answer one question. The copy is thrown away, and a report stays. More: [The bench and the Feed](../use-kiln-every-day/the-bench-and-the-feed.md)

## Stands still

A feature stands still when a step could not be finished, for example because a model did not answer. Nothing is lost, and you let it go on. More: [When something goes wrong](../get-started/when-something-goes-wrong.md)

## Step

The work of one agent on one thing, from its instructions to its result. After a crash KILN goes on with the step that wasn't finished. More: [Work that survives a crash](../the-architecture/work-that-survives-a-crash.md)

## Strength

What kind of model an agent asks for: strongest, standard or cheap. You say once which model stands for each. More: [Models and policy](../the-key-concepts/models-and-policy.md)

## Success criterion

How you will see that a feature was worth it, with a number such as SC-002. More: [The documents of a feature](../the-key-concepts/the-documents-of-a-feature.md)

## Team space

A Git repository that the members of a team share. It holds the common roadmap, requests and knowledge, and each entry is signed. More: [How teams work with KILN](../work-as-a-team/how-teams-work-with-kiln.md)

## Token

A piece of a word. Models read and write in tokens, and those who sell them count in tokens too. More: [What it costs, and where your words go](../get-started/costs-and-data.md)

## Worker

The agent that writes the code, one task after another. More: [Build and prove](../how-the-pipeline-works/build-and-prove.md)

## Workshop

Your KILN: you, your bench, your settings and all your factories. More: [Workshop, factory, feature](../the-key-concepts/workshop-factory-feature.md)

## Worktree

A second working copy of a Git repository. Each feature gets one, so that features don't disturb each other. More: [The system at a glance](../the-architecture/the-system-at-a-glance.md)

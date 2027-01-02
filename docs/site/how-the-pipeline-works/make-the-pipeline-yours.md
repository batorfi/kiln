---
type: Guide
title: Make the pipeline yours
description: How you change the agents and their models, hand over gates, and what you can do with gates of your own today.
parent: How the pipeline works
nav_order: 7
tags: [engineer, pipeline, settings]
minutes: 8
before: Objections, repairs and limits
status: stable
---

# Make the pipeline yours

You can change who works, with which model and by which rules. You can hand over the later gates of a feature. Gates of your own can be written down and checked, but no agent works at them yet.

## Change the rules

Begin here, because it has the most effect. The **constitution** of your project is what the designers, the writer of the specification and the judges go by. If you find yourself writing the same comment for the third time, it belongs there.

> Messages to guests are never sent without a person having seen the text once.

Write rules that can be broken. "The code is clean" helps nobody. "No function without a test" can be checked. There is a [whole page](../build-a-product/write-the-constitution.md) about it.

## Change a model

Under **Models and policy** in the browser you choose a model for each kind of work, and for single agents if you want. Give the judges a strong one. Before you change the model of the worker, think of this: a cheap model that needs three tries isn't cheap.

## Change an agent

Each agent is one text file in the folder `agents` of your workshop, usually `~/kiln/agents`. At the head stand its tools and its job, and below is what it is told, in plain English. Open it in your editor and change it.

- Say what it should do, and why. Models follow a reason better than a prohibition.
- Change one thing, and watch the next two features.
- Don't give an agent more tools than it needs.

Each version is noted in the record. So you can see later which feature was built with which version. Under **Agents** you can compare your text with KILN's, also after an update, and choose which one you want.

## Hand over gates

If you have approved the Specification, you can let KILN approve the later gates of this feature. It ends at the first objection, and the UI review stays with you. So does the merge, unless you include it. [Gates and decisions](../the-key-concepts/gates-and-decisions.md#when-you-dont-want-to-decide-everything) has the limits. You find it on the page of the feature, under **Your delegation**.

Don't begin with this. First build a few features and look at each gate. Then you know which of them never surprise you.

## Gates of your own

Some teams need a question that KILN doesn't ask, such as "How could this be attacked?". You can describe such a gate in a file:

`~/kiln/gates/threat-model.md`

```markdown
---
id: threat-model
name: Threat model
question: How could this be attacked, and is the design safe enough?
phase: contract
after: 2a-experience
moves:
  approve: {}
  revise: {}
applies_when:
  paths: ["src/payments/**"]
---
Look at who could misuse this, and what would stop them.
```

A second file says which route contains it:

`~/kiln/flows/with-security.yaml`

```yaml
extends: standard
add:
  - threat-model
```

KILN reads both and shows the route, or says what is wrong with it:

`kiln flow list --flow <name>`

> **Careful:** this is as far as it goes today. A feature that you begin at the Roadmap gate always takes the standard route, and KILN has no agent that would work at a gate of yours.

Until then there are two ways that work. Put the question into the constitution, so that the architecture designer and its critic have to answer it. Or ask it yourself at the Architecture gate, as a comment.

## What nobody can change

- The Roadmap gate comes first, and a person decides there.
- The Merge gate comes last. Only there is something shipped.
- No agent judges its own work.
- No gate decides itself because time has passed.

If you could turn these off, the record would no longer mean anything.

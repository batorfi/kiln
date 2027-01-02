---
type: Explanation
title: KILN on one page
description: How workshop, factory, gates, agents, record, knowledge and models belong together.
parent: The key concepts
nav_order: 1
tags: [user, overview]
minutes: 4
status: stable
---

# KILN on one page

You have a workshop on your Mac. In it, a factory works on one of your projects and takes one feature after the other through a fixed row of gates. Agents do the work, judges check it, and you decide.

![Your workshop contains a factory. In the factory a feature goes from an agent to a judge to you, and then on to the next gate. Above the workshop are your project in git and the models. Below the feature lie the knowledge, which you can ask and each feature extends, and the record, which is written with every step.](../pictures/kiln-on-one-page.svg)

## The parts

- The **[workshop](./workshop-factory-feature.md)** is everything KILN does on your Mac.
- A **[factory](./workshop-factory-feature.md)** builds one product from one repository.
- A **[feature](./workshop-factory-feature.md)** is one piece of work that a user of your product will notice.
- At a **[gate](./gates-and-decisions.md)** the work stops until you decide.
- **[Agents](./agents-and-judges.md)** write, and **judges** check what others wrote.
- Each gate has a **[document](./the-documents-of-a-feature.md)**, and each document builds on those before it.
- The **[record](./the-record.md)** keeps who decided what, when, and why.
- The **[knowledge](./knowledge.md)** is what KILN has learned about your project.
- The **[policy](./models-and-policy.md)** says which models work here and what they may see.

## What happens with one feature

1. You choose a feature from the roadmap and set the most it may cost.
2. An agent writes the concept. Another one has read your code and your documents first.
3. You read it, comment on it, send it back or approve it.
4. This repeats for the structure, the screens, the specification and the work plan. For some of them a judge has read the document before you do.
5. An agent writes the code, task by task, and KILN runs your tests.
6. Judges review the code and check every requirement.
7. You approve, and KILN opens a pull request.
8. What was learned on the way goes into the knowledge, where you and your assistants can ask for it.

The last step is easy to overlook. It is the reason why the tenth feature should be easier than the first.

## Three rules behind everything

**No answer is never a yes.** If you are away, the work waits. There is no time limit after which something approves itself.

**Nobody checks their own work.** The judge is always another agent than the writer.

**What isn't written down didn't happen.** Every step that changes something is saved together with its entry in the record. Neither exists without the other.

---
type: Explanation
title: Workshop, factory, feature
description: What belongs to you, what belongs to the project, and what is one piece of work.
parent: The key concepts
nav_order: 2
tags: [user, overview]
minutes: 5
before: KILN on one page
status: stable
---

# Workshop, factory, feature

The workshop is yours, the factory belongs to a product, and a feature is one piece of work on that product. Most questions about where something is kept answer themselves once you know which of the three it belongs to.

![A workshop holds two factories. Each factory has its own repository, features, knowledge and record. The workshop holds what is common to them: you, the models, the bench and the knowledge of the workshop.](../pictures/workshop-factory-feature.svg)

## The workshop

There is one workshop on your Mac. It holds what is common to all your work:

- you, and the name that stands beside your decisions,
- the models you can use, and the settings for each agent,
- your **bench**, a private place for notes, questions and small trials,
- knowledge that is useful in more than one project.

Your workshop is a folder, usually `~/kiln`. You can back it up like any other.

## The factory

A factory builds one product from one git repository. It has its own roadmap, its own knowledge, its own record and its own policy. So you can allow cloud models for your hobby project and forbid them for the one at work.

A factory works on **one feature at a time**. This is on purpose:

- You can follow what is happening. With five features at once you would be the one who can't keep up.
- Each feature builds on the finished one before it, so there is less to untangle.
- Your Mac can keep the right model in memory instead of changing it all the time.

If you want to work on several things at the same time, you use several factories. That is meant to work, but so far nobody has run two with real models side by side.

**Your own folder stays yours.** The factory works in its own copy of the repository, on a branch for each feature. You meet where you always meet other people: in git.

## The feature

A feature is a piece of work that a user of your product will notice. "Guests see whether the shop is open" is a feature. "Clean up the database code" isn't one, but it can be part of one.

Cut features small. These signs say that one is too big:

- you need the word "and" to say what it does,
- the specification has more than about fifteen requirements,
- you can't say how you would show it to somebody in two minutes.

At the Implementation gate KILN tells you if the work is larger than usual, and you can split it there. It is easier to do it on the roadmap.

## Where does it belong?

| You have | It belongs to |
|---|---|
| A rule for all code in this project | The factory, in the constitution |
| An idea you aren't sure about | Your bench |
| The fact that holidays are kept in a file by hand | The knowledge of the factory |
| The fact that a certain model is bad at long texts | The knowledge of the workshop |
| "The button should be on the left" | The feature, as a comment at the gate |

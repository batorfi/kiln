---
type: Guide
title: With a designer, or with a look that is there
description: How a person who designs works with KILN, and what to do when the product already has a face.
parent: Experience design
nav_order: 7
tags: [user, designer, brownfield]
minutes: 6
before: The design system
status: stable
---

# With a designer, or with a look that is there

Many products have a look, and some teams have somebody who designs. In both cases the agents follow, and don't lead.

## If you design

You don't lose your work to KILN. What changes is where you put it: less into single screens, more into what holds for all of them.

- **Write the charter.** Nobody in the team can do it better. It is the text with which two judges object.
- **Write the design system,** or point to the one that you have.
- **Draw the important screens yourself.** Give your drawing to the feature at the gate, with a comment or your own words in the text.
- **Decide at the two gates.** In a team space, a colleague can also ask you for your opinion on their gate.
- **Leave the states to the agent.** The empty list, the message without a connection, the eleventh error. There is never time for these, and here a diligent draughtsman is useful.

KILN has no drawing program and doesn't read files from design tools. Its drawings are plain web pages. You can change one in your editor, or make one from your tool if it can write HTML. Nothing in it may run or be loaded from elsewhere.

> **Careful.** We haven't tried this with a design team. What stands here follows from how KILN works, and not from experience with many people.

## If there is a look already

Agents like to add. In a product that exists, this is how a second style begins. So the first rule is to write down what is there.

1. **Look at what you have.** Open five screens side by side. Which button is the real one?
2. **Describe the present, not the wish.** Under **Foundations** KILN begins both documents with what it finds in the repository. Correct them. Say where the colours and the parts are in the code.
3. **Name the exceptions.** "The old settings pages look different. Don't copy them."
4. **Then decide what should change,** as features on the roadmap, one after the other.

If you ask a feature to add a button and to renew the look at the same time, you can judge neither.

## The idea behind the look

How a product should feel belongs at the very beginning, in its concept. For this there is a concept page of its own kind:

```sh
kiln concept start evening-in-the-shop --experience
```

It says what an experience should be like, without drawing a screen. It may hold a mock-up, which is always marked as illustrative. The charter turns the idea into rules, and the gates turn the rules into screens.

![The way of an idea: a concept says how it should feel, the charter makes rules of it, the drawing shows one feature, and the code makes it real. Each step binds more than the one before.](../pictures/from-a-feeling-to-a-screen.svg)

More on this is in [Concept engineering](../concept-engineering.md).

## When you need none of this

If a tool has one user and that is you, a charter of five lines will do: who, one principle, one journey. If a product has no screens at all, KILN asks for none. It learns this from the product brief.

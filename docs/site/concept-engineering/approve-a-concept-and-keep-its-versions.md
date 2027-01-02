---
type: Guide
title: Approve a concept and keep its versions
description: What KILN checks, what only you can judge, what an approval means, and how a team shares one set.
parent: Concept engineering
nav_order: 6
tags: [user, concepts, team]
minutes: 6
before: Write a good concept
status: stable
---

# Approve a concept and keep its versions

You approve exactly the text in front of you. From then on it is part of the set, with a version, a date and your name.

## Look first

```sh
kiln concept check booking
```

In the browser it is **Check and approve**. You see the whole page once more, and two lists.

**What has to change first.** For example:

- a section that is needed is missing, or one is empty,
- a link leads nowhere,
- there is text that was to be filled in, like "TODO",
- a picture can't be drawn or has no sentence,
- it isn't known where a sentence comes from,
- there is something that looks like a password or a key,
- there are characters that nobody can see.

**What is worth a look.** Suggestions that you haven't answered, open questions, names of other concepts without a link, and which requirements, roadmap rows and running features the change touches. None of this stops you.

KILN finds what is missing. Whether it is **right**, and whether it is well written, only you can say.

## Approve

The check prints the line for the approval. It holds a short number, the *digest*, that belongs to this text and no other:

```sh
kiln concept approve booking --digest 385cfb1717c4
```

If somebody has changed a word since then, KILN refuses. This way nobody approves what they haven't read.

With the product brief, KILN also wants to know whether people will see an interface. Say it with `--interface true` or `--interface false`. Only with one is there something to design.

## Change it later

An approved page isn't edited. You begin a new draft from it and approve that:

```sh
kiln concept start booking
kiln concept diff booking
```

The earlier version stays, and can be read and compared. A feature that is being built keeps the version with which it began. More about this is in [From concepts to features](./from-concepts-to-features.md).

## Who may approve

Whoever approves a concept first is its **owner**. Later versions are approved by the owner, or by a person with the role Decider. You hand it on like this:

```sh
kiln concept owner booking --to ben
```

An agent can't approve, and a draft that nobody looks at remains a draft, however long it waits.

## One set for a team

People who build one product should have one idea of it. With a [team space](../the-key-concepts/workshop-factory-feature.md) a set can be shared:

```sh
kiln concept team share --all
kiln concept team use
```

- **You read either your own set or the team's,** never a mixture. `kiln concept team leave` brings your own back.
- **A change to the vision or the PRD** needs the agreement of as many members as your team has laid down. For other pages the owner is enough.
- **If two people work on the same page,** each sees that the other one does, but not the draft. Nobody's text is merged by a machine. Whoever is second compares, and takes in the change of the first.
- **There is no button to reject.** A proposal that isn't agreed on within fourteen days lapses. Talk to each other before that.
- **Nothing that is marked *restricted* goes to the team.** Beyond that, each member's own settings decide to which models the shared pages may go.

For somebody new, the set is the first thing to read.

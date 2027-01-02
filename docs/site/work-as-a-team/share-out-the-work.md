---
type: Guide
title: Share out the work
description: Take a feature, say where you work, and notice early when two of you touch the same place.
parent: Work as a team
nav_order: 3
tags: [team]
minutes: 6
before: Begin a team, or join one
status: stable
---

# Share out the work

You take a feature from the roadmap of the team, and the others see it. When your work plan is ready, you say which paths it touches. If somebody works there too, both of you get a hint, and you talk.

![Five steps. Team roadmap: the features you agreed on. Claim: one of you takes a feature. Paths: after the work plan you name where you work. Hint: KILN says who else works there. Merge: you give the claim up, and the paths are free.](../pictures/from-the-team-roadmap-to-the-merge.svg)

## The roadmap of the team

It has the features that you want to build together, and no more. What only one of you plans can stay on the roadmap of their own factory.

Who decides in the team can propose a change, in **Team space › Propose a change**. It counts when more than half have signed. A proposal that isn't signed by enough people ends after 14 days and has changed nothing. Nobody's silence counts as a yes.

## Take a feature

Press **I take it**, and publish. In the terminal:

```sh
kiln team claim make opening-hours --by human@Ben
kiln team publish --by human@Ben
```

This is called a **claim**. Then put the feature on the roadmap of your factory, with **Put a feature on the roadmap of a factory**. It goes through your gates like any other.

## Say where you work

At the Work plan gate you know which files will change. Now narrow your claim to them:

```sh
kiln team claim list --by human@Ben
```

It shows the name of your claim. In the browser it is **Narrow it**, with one path on each line, such as `src/shops/**`.

Name as little as is true. Who claims all of `src` gets a hint about everybody, and soon reads none.

## What a hint means

*You and Ben both work there: `src/pages/book.ts`.* It also stands at your Work plan gate.

Nobody is stopped. Talk for five minutes. Usually one of three things comes of it:

- **One goes first.** The smaller change, or the one that others wait for.
- **You cut differently.** One of you changes the shared file for both.
- **It doesn't matter.** You change different ends of a long file, and git can handle it.

## Places that one person has alone

Some paths are so important that two people shouldn't work there at once, such as the form of the database. The team can protect them, under **Rules**. Then a claim there is **exclusive**: a second one is refused until the first is given up.

Use it for two or three places. If half of the code is protected, you have built yourselves a queue.

## When a claim ends

| | It is quiet after | It ends after |
|---|---|---|
| Ordinary | 3 days | 7 days |
| Exclusive | | 48 hours |

Each time you publish something, your claims begin anew. So nobody blocks a place by going on holiday. When your feature is merged, **give the claim up yourself**. KILN doesn't do that for you.

Only the claim ends. Your feature and your work stay as they are.

## And at the merge

Claims help early. What counts in the end is git. If main has moved on since you began, KILN says so at the Merge gate, and the tests run again on both changes together. So merge small things often. Ten days alone on a branch is a risk that no hint takes away.

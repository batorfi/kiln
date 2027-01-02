---
type: Explanation
title: "Release: Documentation and Merge"
description: What happens before the code goes out, and how it gets into your main branch.
parent: How the pipeline works
nav_order: 5
tags: [engineer, pipeline, github]
minutes: 6
before: Build and prove
status: stable
---

# Release: Documentation and Merge

Two gates stand between proven code and your main branch. The first one brings the documents up to date. At the second one you decide whether it ships.

![A sequence between you, KILN, the code host and colleagues. KILN shows the text of the pull request and you approve. KILN looks for secrets, pushes the branch and opens the pull request. Colleagues review it. KILN shows you the checks and reviews, you say merge, and exactly the approved commit is merged.](../pictures/from-the-merge-gate-to-main.svg)

## Documentation

The technical writer reads what was really built and brings the documents of your project up to date, such as the README or a user guide. You see each change marked, and can comment on it like on any other document.

This is about the documents that belong to your product. What KILN learned for itself goes into the [knowledge base](../the-key-concepts/knowledge.md), and no gate is needed for that.

## Merge: what you see

- the text of the pull request, which you can change,
- all commits, and all decisions with who made them,
- everything that you **accepted although it was open**, with your reasons,
- whether main has moved on in the meantime, and whether there is a conflict.

Read your own reasons once more. What you wrote when you accepted an objection goes into the pull request. "All good" helps nobody who reads it in a year.

## Approve is not merge

These are two steps, and that is on purpose.

**When you approve**, KILN looks once more for anything that must not go out, such as a key or a path of your computer. If it finds something, nothing is sent, and you see the place. Otherwise it pushes the branch and opens **one** pull request.

**Then others can look.** Your usual checks run, and colleagues review as always. It is an ordinary pull request, and they don't need KILN for it. KILN shows you what stands there and when it last asked.

**When you say merge**, KILN merges exactly the commit that you approved. It doesn't offer this while your code host still requires something, such as a review. You can also merge on the code host. KILN notices, and the feature is finished.

## If something comes back

Somebody asks for a change, or a check fails. This doesn't start any work by itself. You read it and decide what goes to the worker. The new commits go into the same pull request.

KILN treats what people write there as their words, and never as instructions. A comment by a stranger can't make your factory do anything.

## Without a code host

If your project has no GitHub repository, there is no pull request. KILN merges the branch into main on your Mac when you say so.

KILN uses the `gh` program for GitHub, with the sign-in that you already have there. It never asks for your password and never keeps it.

## Afterwards

The feature is done, and the next one can begin. Your own folder still has the old main. Fetch the new one as you always do, for example with `git pull`.

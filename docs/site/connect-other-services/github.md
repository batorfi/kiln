---
type: Guide
title: GitHub
description: KILN opens one pull request after you approve, with the sign-in that you already have.
parent: Connect other services
nav_order: 1
tags: [user, github]
minutes: 5
before: "Release: Documentation and Merge"
status: stable
sources:
  - id: gh-login
    title: "GitHub CLI manual: gh auth login"
    resource: https://cli.github.com/manual/gh_auth_login
  - id: gh-protect
    title: "GitHub Docs: About protected branches"
    resource: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
---

# GitHub

KILN can open a pull request for each feature, show you its checks and reviews, and merge it when you say so. Without GitHub it merges on your Mac instead.

![A sequence between you, KILN, the code host and colleagues. KILN shows the text of the pull request and you approve. KILN looks for secrets, pushes the branch and opens the pull request. Colleagues review it. KILN shows you the checks and reviews, you say merge, and exactly the approved commit is merged.](../pictures/from-the-merge-gate-to-main.svg)

## Set it up

Get the GitHub program from [cli.github.com](https://cli.github.com), and sign in:

```text
gh auth login
```

It opens your browser. The sign-in is then kept in the password store of your Mac, if there is one.[^gh-login] KILN runs the same program as you. It never sees your password.

The project also needs its address on GitHub. Look whether it has one:

```text
git remote -v
```

That is all. `kiln doctor` shows whether the program is there.

## What GitHub gets, and when

Until the Merge gate: nothing. When you approve there, KILN looks once more for keys and for paths of your computer. Then it pushes **one branch** and opens **one pull request**, with a text that you have read.

The specification, the plan and the tasks of the feature are in that branch too. If your repository is public, so are they.

Your bench, your Feed, your notes and the record stay on your Mac.

## Protect the main branch

We recommend it also if you work alone. On GitHub, under the rules for branches, you can require that a pull request has an approving review before it is merged.[^gh-protect] You can require your checks as well.

KILN respects that: it doesn't offer to merge while GitHub still requires something. So the last word can lie outside of KILN, and that is a good place for it.

If you work alone, don't require a review. Nobody could give it.

## When something comes back

Comments, requests for changes and failed checks appear in KILN at the Merge gate. Nothing begins by itself. You read them, and decide what goes to the worker. A stranger's comment can never make your factory do anything.

## If GitHub doesn't answer

The feature waits at Merge, and nothing is lost. Look at the sign-in with `gh auth status`. Then try again at the gate.

## End it

Sign out with `gh auth logout`. This holds for everything on your Mac that uses this program. KILN goes on. At the Merge gate it then can't open a pull request.

[^gh-login]: [GitHub CLI manual: gh auth login](https://cli.github.com/manual/gh_auth_login), read on 2027-01-02.
[^gh-protect]: [GitHub Docs: About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), read on 2027-01-02.

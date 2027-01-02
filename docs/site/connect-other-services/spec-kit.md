---
type: Guide
title: Spec Kit
description: The form in which specification, plan and tasks are written. It runs on your Mac, and you need it.
parent: Connect other services
nav_order: 2
tags: [user]
minutes: 4
before: GitHub
status: stable
sources:
  - id: spec-kit
    title: "Spec Kit, README"
    resource: https://github.com/github/spec-kit
---

# Spec Kit

[Spec Kit](https://github.com/github/spec-kit) is a free tool by GitHub for spec-driven development. KILN uses its commands and templates to write the specification, the plan and the tasks of each feature. Nothing leaves your Mac for it.

## Why KILN uses it

We didn't want to invent a form of our own. With Spec Kit the documents of a feature look the same as in projects that have never heard of KILN. If you stop using KILN tomorrow, everything stays readable, and you can go on with the same commands in another tool.

It also works the other way. If your project uses Spec Kit already, KILN takes it as it is.

## Set it up

```text
uv tool install specify-cli
```

This is the command that Spec Kit gives.[^spec-kit] It needs `uv`, a program that installs Python tools. KILN installs neither of them for you.

In each new factory the setup shows which files of Spec Kit it would add to your project, and waits for your yes. Most of them lie in the folder `.specify`.

## Put it on the main branch

A feature begins from your main branch. So the files of Spec Kit have to be there as well. See whether something is missing:

```sh
kiln factory spec-kit
```

If so, this makes one commit with exactly these files. It asks first and sends nothing to GitHub:

```sh
kiln factory spec-kit --to-main
```

## Change a template

The templates in `.specify/templates` belong to your project. You can change them, for example if each specification should have a part about data protection. KILN uses what stands there. Put the change on the main branch, and the next feature has it.

Keep the numbers of requirements and success criteria, such as `FR-001`. KILN needs them to follow each one to its task and its test.

## Update it

KILN doesn't do that for you. Update Spec Kit as its own page says, look at what changes in your project, and commit it like any other change. A feature that is under way keeps what it began with.

## End it

A factory can't work without Spec Kit. If you take it away, no new feature can begin, and KILN says what is missing. What is written already stays yours.

[^spec-kit]: [Spec Kit, README](https://github.com/github/spec-kit), read on 2027-01-02.

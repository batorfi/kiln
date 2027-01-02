---
type: Tutorial
title: Set up your workshop
description: The six steps of the setup, what each one asks, and what a good answer is.
parent: Get started
nav_order: 2
tags: [user, setup]
minutes: 8
before: Install KILN
status: stable
---

# Set up your workshop

The setup asks you six things in your browser. At the end the first gate is open. You can stop at any step and go on later with the same command.

```sh
kiln init
```

Each step says what it will do before it does it. Nothing is downloaded before you have seen its name and size.

## 1. Machine

KILN looks at your memory, your free disk space and the programs it needs. Anything red has to be put right before you can go on. The line beside it says how.

## 2. Models

Here you choose who works and who judges. You can see for each model how much memory it needs or what it costs.

**What to choose.** Give the judges the strongest model you have. They read the work of everybody else, and a judge that misses a mistake is expensive. The agent that writes the code can use a cheaper model, because its work is tested, reviewed and verified.

If you use models on your Mac, KILN tries each one before it is used. Some models can't call tools properly, and it is better to find out now.

## 3. Workshop

You give the place a name, and you give your own name. Yours appears beside every decision you make, so use one that you will recognise in a year.

KILN also shows where it will keep its files. The usual place is `~/kiln`.

## 4. First factory

Choose the project that KILN is to work on. It has to be a git repository, and an empty one will do.

**KILN doesn't touch your folder.** It makes a copy of the project and works there, on a branch for each feature. You can go on working in yours as always.

If the project has no **constitution** yet, KILN begins one with the first lines of your README. These are the rules that everything must follow, for example "every change has a test" or "no new packages without a reason". Read it carefully and cross out what you don't mean. Five rules that you stand behind are better than twenty that sound good.

You also decide where the models of this factory may run. You can [change it later](./costs-and-data.md#change-it).

## 5. Knowledge

KILN shows which documents it found, such as a README or design notes. Tick those that are still true. An old document that nobody has corrected does more harm than a missing one, because agents believe what they read.

KILN makes pages from them, and you can read on while it does.

## 6. First roadmap

Write in a few sentences what the product is for and what you want next. KILN proposes two to four features in an order, with a reason for each. Change the order, rewrite a feature, or add your own.

**A good first feature is small and visible**, such as a list, a filter, or one new page. It should take you about a day to build by hand. A first feature that touches everything teaches you little about KILN and a lot about waiting.

In a new project without any code you agree on the vision and the product first. KILN leads you there.

## Then

The **Roadmap gate** is open. Choose the feature, set the most that it may cost, and approve it. Now KILN begins to work, and the [next page](./your-first-feature.md) says what comes back to you.

## The next day

KILN runs until you end it with Ctrl+C. You lose nothing by that. To go on:

```sh
kiln owner
```

It prints an address. Open it, and look at **Needs you**. Everything that waits for you is there. In the terminal you see the same with:

```sh
kiln needs
kiln now
```

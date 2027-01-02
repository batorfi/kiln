---
type: Guide
title: Set up Zed
description: Six tasks, three keys and the place of your copies, in about five minutes.
parent: Work in your editor
nav_order: 2
tags: [engineer]
minutes: 6
before: KILN beside your editor
status: stable
sources:
  - id: zed-tasks
    title: "Zed documentation: Tasks"
    resource: https://zed.dev/docs/tasks
---

# Set up Zed

You copy two texts into Zed: the tasks, and the keys if you want them. Both are made for your machine, with the right paths.

## 1. Get the texts

In the browser, open **Models & policy › Zed**. Or in a terminal:

```sh
kiln editor text
```

## 2. The tasks

In Zed, open the command palette and run `zed: open tasks`. Paste the first text. If there are tasks already, put the new ones between the same square brackets.

| Task | What it does |
|---|---|
| *KILN: what waits for me* | Lists what waits for you in the factory of this folder |
| *KILN: state of this repository* | Says what each feature does now |
| *KILN: open gate of this branch* | Opens the gate in your browser |
| *KILN: ask about this place* | Opens a question, with file and line filled in |
| *KILN: what is known about this file* | Names its module and who works there, and opens its page |
| *Feed KILN* | Puts the selected lines into your [Feed](../use-kiln-every-day/the-bench-and-the-feed.md) |

You start a task with `task: spawn`. *Feed KILN* only stands in the list while something is selected.[^zed-tasks]

## 3. The keys, if you like

Run `zed: open keymap file` and add the second text:

| Key | Task |
|---|---|
| `alt-k` | Feed KILN |
| `alt-n` | What waits for me |
| `alt-q` | Ask about this place |

Any free keys will do. On some keyboards `alt` with a letter writes a special character. Then take others.

## 4. Where your copy is

KILN usually finds your copy by itself. Have a look:

```sh
kiln editor copy
```

If it says *not known*, name the folder. It has to be a copy of the same repository:

```sh
kiln editor copy tea-shop ~/code/tea-shop
```

## 5. Try it

Start your workshop, if it isn't running:

```sh
kiln workshop start
```

On the page **Zed** in KILN, press **Try it**. The README of your project opens in Zed. Then press `alt-n` in Zed. It says what waits for you, or that nothing does.

## When it doesn't work

| It says | What to do |
|---|---|
| *There is no Zed on this machine* | Zed is in an unusual place. Set `KILN_ZED` to the whole path of its command |
| *KILN is not running* | `kiln workshop start` |
| *KILN does not know this repository* | It is another clone: name it as in step 4. Or there is no factory for it yet |
| *Two factories work on this repository* | Add `"--factory", "<name>"` to `args` of each task |

After an update of KILN you don't have to do anything. The texts name the version that is in use, whichever it is.

[^zed-tasks]: [Zed documentation: Tasks](https://zed.dev/docs/tasks), read on 2027-01-02.

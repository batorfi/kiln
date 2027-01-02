---
type: Guide
title: When something goes wrong
description: The two commands to try first, and what to do about the problems that happen most.
parent: Get started
nav_order: 5
tags: [user, problems]
minutes: 5
status: stable
---

# When something goes wrong

Two commands help in most cases. The first says what is missing on your Mac. The second says what is wrong in your workshop.

```sh
kiln doctor
kiln health
```

What you have decided and what KILN has finished is saved. You can end KILN at any time and start it again without losing it.

## The terminal doesn't find `kiln`

Open a new terminal window. One that was open during the installation doesn't know KILN yet. If that doesn't help, put this line at the end of `~/.zshrc` and open a new window:

```text
export PATH="$HOME/.local/bin:$PATH"
```

## The browser shows nothing, or doesn't know you

KILN has to be running. Start it, and open the address that it prints:

```sh
kiln owner
```

The address contains a secret that belongs to you. Don't pass it on.

## A feature stands still

This happens when a model doesn't answer, when the money is used up, or when a command fails again and again. See why:

```sh
kiln now
kiln feature go-on
```

The second line says what happened and how it can go on. Then choose one:

| You type | What happens |
|---|---|
| `kiln feature go-on again` | The same step once more. Right after you have added credit or started Ollama |
| `kiln feature go-on again --hint "…"` | The same, with a hint from you |
| `kiln feature go-on model <model>` | Another model does this step |
| `kiln feature go-on self` | You do this part yourself, and KILN goes on after it |
| `kiln feature go-on end` | The feature ends. What was made stays in its branch |

If the same step fails twice for the same reason, a third try rarely helps. Give it a hint or another model.

## The money doesn't cover the next request

OpenRouter holds back the most that an answer could cost, which is more than it costs in the end. So KILN can stop although a little is left. Add credit at OpenRouter or raise the limit of your key there. Then type `kiln feature go-on again`.

## Ollama doesn't answer, or is very slow

```sh
kiln doctor
```

Look whether Ollama runs and whether the model fits into your memory. A model that is too large makes the whole Mac slow. Take a smaller one under **Models & policy**, or let the judges run elsewhere.

If KILN says that Ollama runs a model "outside KILN's residency path", another program is using Ollama at the same time. End that program or wait for it. Then let the feature go on.

## KILN was ended, or the Mac was switched off

Start it again with `kiln owner`. It continues with the step that was running. What was decided stays decided.

## An update isn't right

```sh
kiln update --back
```

If a new version doesn't start at all, KILN goes back by itself and tells you.

## Tell us

Write to us at [github.com/batorfi/kiln/issues](https://github.com/batorfi/kiln/issues). Say what you did, what you expected, what happened, and which version you have (`kiln --version`).

This line writes a file about the state of KILN. It first shows what goes into it:

```sh
kiln health bundle
```

The file contains no code and no documents, but it names your Mac. Look at it before you send it. KILN sends nothing by itself.

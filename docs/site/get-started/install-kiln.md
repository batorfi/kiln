---
type: Tutorial
title: Install KILN
description: What you need, the one line that installs KILN, and how to update or remove it.
parent: Get started
nav_order: 1
tags: [user, installation]
minutes: 5
status: stable
---

# Install KILN

You install KILN with one line in the terminal. It needs no password, and you can remove it with one line too.

## What you need

| | Why | How to get it |
|---|---|---|
| A Mac with Apple silicon | KILN has not been tried on anything else, neither Linux nor Windows | |
| Node 22.19 or newer | KILN runs on it | [nodejs.org](https://nodejs.org) |
| git | Your project and KILN's own files are kept in it | `xcode-select --install` |
| [Spec Kit](https://github.com/github/spec-kit) | KILN writes its specifications with it | `uv tool install specify-cli` |
| A model | It does the work | See below |
| The [GitHub program](https://cli.github.com), signed in | Only if KILN is to open pull requests | [cli.github.com](https://cli.github.com) |

The command for Spec Kit uses `uv`, a program that installs Python tools. If you don't have it, the page of Spec Kit says how to get it.

For the models you have two ways, and you can use both:

- **On your Mac**, with [Ollama](https://ollama.com/download). It costs nothing and nothing leaves your machine. You need at least 32 GB of memory, and 64 GB is better.
- **Elsewhere**, with a key for [OpenRouter](https://openrouter.ai). This works on any Mac with Apple silicon, and it [costs money](./costs-and-data.md).

If you aren't sure, begin with OpenRouter and a low limit. The models there are stronger, and you find out sooner whether you like working this way.

## Install it

```sh
curl -fsSL https://github.com/batorfi/kiln/releases/latest/download/install.sh | sh
```

This downloads the newest version and checks that the file is the one that was published. Then it puts two things on your Mac:

- the program, in `~/.local/share/kiln`
- the command, in `~/.local/bin/kiln`

If your terminal doesn't look into that second folder yet, one line is added to its settings, such as `~/.zshrc`. If something is missing, the installer says what it is and how to get it.

Open a new terminal window. `kiln` now works from every folder:

```sh
kiln --version
kiln doctor
```

The second line lists what your Mac has and what KILN still misses.

## Give KILN your key

Skip this if all your models run on your Mac.

KILN never asks you for a key, and it doesn't write it down. It reads the key from your terminal. Put this line into `~/.zshrc` with your own key, and open a new window:

```text
export OPENROUTER_API_KEY="…"
```

Set a limit on the key at OpenRouter. Then it can never cost you more than that, whatever happens.

## Update

```sh
kiln update --look
kiln update
```

The first line shows what is new and changes nothing. The second one installs it after you say yes. Your settings, factories and knowledge stay as they are. If the new version doesn't suit you, go back to the one before:

```sh
kiln update --back
```

## Remove it

End KILN first with Ctrl+C. Then:

```sh
kiln uninstall
```

This removes the program. Everything of yours is in `~/kiln`, and that folder stays. Look into it before you delete it: your factories and their records are in there.

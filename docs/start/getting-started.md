# Getting started

From an empty Mac to your first decision. You install KILN with one line, and the rest happens in your browser.

Want to see first what comes out? After the installation, type `kiln demo` and read through a finished feature. It needs no setup and no model.

## What you need

- **A Mac with Apple silicon.** KILN has not been tried on other systems.
- **Node 22.19 or newer**, from [nodejs.org](https://nodejs.org).
- **git.** If it is missing: `xcode-select --install`
- **[Spec Kit](https://github.com/github/spec-kit).** KILN writes its specifications with it: `uv tool install specify-cli`
- **A model.** One of these, or both:
  - [Ollama](https://ollama.com/download), for models on your Mac. It needs at least 32 GB of memory, and 64 GB is better.
  - A key for [OpenRouter](https://openrouter.ai), for models elsewhere. This costs money: see [What it costs](./costs-and-data.md).
- **The [GitHub program](https://cli.github.com)**, signed in, if KILN is to open pull requests.

You also need a project in git. An empty one will do.

## 1. Install KILN

```sh
curl -fsSL https://github.com/batorfi/kiln/releases/latest/download/install.sh | sh
```

It asks for no password. The program goes to `~/.local/share/kiln`, and the command to `~/.local/bin/kiln`. If your terminal does not look there, one line is added to its settings, such as `~/.zshrc`. Then open a new terminal window, and `kiln` works from every folder. Before it unpacks anything, it checks that the file is the one that was published. If something is missing on your Mac, it says so and how to get it.

Look whether it is there, and what your Mac has:

```sh
kiln --version
kiln doctor
```

## 2. Give KILN your key, if you use OpenRouter

KILN never asks you for a key. It reads the key from your terminal, and does not write it down. Put this line into `~/.zshrc`, with your own key, and open a new terminal:

```text
export OPENROUTER_API_KEY="…"
```

Give the key a limit at OpenRouter. Then it can never cost more than that.

## 3. Set up

```sh
kiln init
```

Setup opens in your browser. It has six steps, and you can stop at any time and go on later with the same command.

1. **Machine.** What your Mac has, and what is missing.
2. **Models.** Who works and who judges. Judges check the work of the others, so give them the strongest model you have.
3. **Workshop.** A name for the place, and yours. Your name stands beside every decision you make.
4. **First factory.** Your project. KILN works in a copy, and your own folder stays as it is.
5. **Knowledge.** Documents that KILN is to read first, such as a README or design notes.
6. **First roadmap.** You say what the product is for, and KILN proposes features.

Each step says what it will do before it does it. Nothing is downloaded before you have seen its name and size.

## 4. Decide for the first time

At the end of setup the **Roadmap gate** is open. It asks which feature is built first. Choose one, set the most it may cost, and approve it. Now KILN begins to work.

How it goes on from there: [Your first feature](./first-feature.md).

## The next day

KILN runs until you end it with Ctrl+C. Nothing is lost by that. To go on:

```sh
kiln owner
```

It prints the address of the page. Keep it open, and look at **Needs you**: everything that waits for you is there. In the terminal:

```sh
kiln needs
kiln now
```

## Updates

```sh
kiln update --look
kiln update
```

The first line only says what is new. The second one fetches it after a yes. Your settings, factories and knowledge stay as they are. If the new version does not suit you, `kiln update --back` returns to the one before.

## Where your things are

Everything of yours is in one folder, `~/kiln`: settings, factories, knowledge and records. `kiln uninstall` removes the program and leaves that folder alone.

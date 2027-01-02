---
type: Guide
title: Ollama
description: Models on your own Mac. Nothing leaves it, and it costs memory and time instead of money.
parent: Connect other services
nav_order: 3
tags: [user, models]
minutes: 5
before: Spec Kit
status: stable
sources:
  - id: ollama-faq
    title: "Ollama documentation: Local FAQ"
    resource: https://docs.ollama.com/faq
---

# Ollama

With Ollama the models run on your Mac. Nothing leaves it, and nothing costs money. In return they are weaker and slower than the large ones, and they need much memory.

## Is it right for you?

| | |
|---|---|
| **Yes** | Your code may not leave the machine. Or you want to try KILN without spending anything |
| **For a part** | Small helpers run here, and the judges run elsewhere |
| **Rather not** | Your Mac has less than 32 GB of memory. 64 GB is better |

## Set it up

1. Get Ollama from [ollama.com](https://ollama.com/download) and start it.
2. Get a model, in a terminal. Look at its size before you do. For example:

   ```text
   ollama pull qwen4
   ```

3. Let KILN look: `kiln doctor` lists what it finds. Then choose the model in the setup, or later under **Models & policy › Models**.

**KILN tries a model before it uses it.** It has to be able to call tools. Many small ones can't do that reliably, and then KILN refuses them and says why.

## How KILN deals with your memory

Large models don't fit side by side. So KILN lets them work one after another, and keeps the one that is needed in memory. This is one reason why a factory works on one feature at a time.

While a model works your Mac may be slow. The box at the lower left in KILN shows how much memory is in use.

## What it gets to see

Everything that your agents read, and it stays on the machine. Ollama listens only on your own Mac as long as you don't change that, and says that it doesn't see your prompts when a model runs locally.[^ollama-faq]

> **Careful.** Ollama also offers models that run in the cloud. To KILN they look almost like the others. If nothing may leave, take only models that you have downloaded. Ollama can switch its cloud off.[^ollama-faq]

## What to expect

They miss more as judges, and you will send more back. Take smaller features, and read the code yourself. We have no measurement that compares a whole feature on local models with the same one on large models.

## If it is slow or doesn't answer

See [When something goes wrong](../get-started/when-something-goes-wrong.md#ollama-doesnt-answer-or-is-very-slow). Often another program uses the memory.

## End it

Choose other models under **Models & policy** first. Then you can remove Ollama. If you don't, the next step stands still and says that the model doesn't answer.

[^ollama-faq]: [Ollama documentation: Local FAQ](https://docs.ollama.com/faq), read on 2027-01-02.

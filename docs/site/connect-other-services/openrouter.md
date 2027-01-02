---
type: Guide
title: OpenRouter
description: One key for many strong models. How to set a limit, which hosts may get your text, and what it costs.
parent: Connect other services
nav_order: 4
tags: [user, models, cost]
minutes: 6
before: Ollama
status: stable
sources:
  - id: or-faq
    title: "OpenRouter: Frequently Asked Questions"
    resource: https://openrouter.ai/docs/faq
  - id: or-keys
    title: "OpenRouter: Management API Keys"
    resource: https://openrouter.ai/docs/guides/overview/auth/provisioning-api-keys
  - id: or-data
    title: "OpenRouter: Data Collection"
    resource: https://openrouter.ai/docs/guides/privacy/data-collection
---

# OpenRouter

OpenRouter passes your requests on to many models of many companies, with one account and one key. It is the shortest way to strong models. Your text then goes to OpenRouter **and** to the host that runs the model.

![The page Models and policy of a factory. Its models may run only on this machine, and nothing may go elsewhere. Below stand the kinds of text that never leave, and the budget of the factory.](../pictures/screen-policy.png)

> **Invented.** The tea shop is made up. The screen is KILN's own. In this factory nothing may leave. With OpenRouter the first two lines say something else.

## Set it up

1. Make an account at [openrouter.ai](https://openrouter.ai) and buy some credit. OpenRouter adds a fee to it: 5.5 % with a card, and at least $0.80.[^or-faq]
2. Make a key **with a limit**. The limit can begin anew each day, week or month.[^or-keys] $20 a month is a good beginning.
3. Put it into `~/.zshrc`, and open a new terminal window:

   ```text
   export OPENROUTER_API_KEY="…"
   ```

4. Choose the models in the setup, or later under **Models & policy › Models**.

Never write the key into a file of your project. KILN looks for such mistakes, but it can miss one.

## Two models are enough

Take a strong one for the judges, and a cheaper one for the work. Why in this order is said in [Models and policy](../the-key-concepts/models-and-policy.md).

## Who gets your text

OpenRouter says that it doesn't keep questions and answers unless you switch that on.[^or-data] The hosts behind it have rules of their own. So for each model you can say:

- **which hosts** may run it, by name,
- that only hosts count which say that they **keep nothing**.

KILN always asks OpenRouter to leave out hosts that train on your text. Nobody can check from outside what a host really does. If that isn't enough for your code, [use models on your Mac](./ollama.md).

What may go at all, the policy of the factory says. Text that looks like a key, and restricted pages, never go.

> **Careful.** Fewer hosts is safer, and it can stop your work. If you allow only one and it is down, the step stands still until it is back, or until you allow another.

## What it costs

The price of the model for what it reads and writes. One small feature that we measured cost [$7.49](../get-started/costs-and-data.md). Before a feature begins, KILN asks what is left and tells you if it doesn't cover your limit for the feature.

Three limits protect you: the one for the feature, the one for the factory, and the one on the key. Set the last one in any case. It holds even if KILN makes a mistake.

## When the money runs out

The feature stands still, and nothing is lost. Add credit, and let it go on.

## End it

Choose other models first. Then delete the key at OpenRouter and the line in `~/.zshrc`. A key that you have deleted there is worth nothing, even if somebody finds it.

[^or-faq]: [OpenRouter: Frequently Asked Questions](https://openrouter.ai/docs/faq), read on 2027-01-02.
[^or-keys]: [OpenRouter: Management API Keys](https://openrouter.ai/docs/guides/overview/auth/provisioning-api-keys), read on 2027-01-02.
[^or-data]: [OpenRouter: Data Collection](https://openrouter.ai/docs/guides/privacy/data-collection), read on 2027-01-02.

---
type: Reference
title: The settings
description: Which files hold the settings of a workshop, and every field that may stand in them.
parent: Look it up
nav_order: 4
tags: [user, engineer, settings]
minutes: 6
status: stable
---

# The settings

Most people never open these files, because the browser writes them under **Models and policy**, **Agents** and **You**. They are plain text, so you can read them, compare them and keep them in Git.

After you have changed one by hand, let KILN check it:

```sh
kiln check config
```

It names the file and the field that is wrong. A faulty setting is never used.

## Where everything lies

All files are in the folder of your workshop, usually `~/kiln`.

| File | What it holds |
|---|---|
| `workshop.yaml` | Who you are, and the roles you have |
| `tiers.yaml` | Which strength of model each agent asks for |
| `models.yaml` | The models you have, and which strength each stands for |
| `providers/<name>.yaml` | Where models run |
| `factories/<name>.yaml` | What one factory may do: where its models run, what may leave, what it may cost |
| `policies/egress.yaml` | What no factory of this workshop may let out |
| `policies/budgets.yaml` | What no factory of this workshop may go beyond |
| `policies/research.yaml` | Limits for research, and the search service |
| `agents/<name>.md` | [The agents](./the-agents.md) |
| `gates/`, `flows/` | [Gates of your own](../how-the-pipeline-works/make-the-pipeline-yours.md#gates-of-your-own) |
| `health.yaml` | When KILN warns you |
| `team.yaml` | The team space that you joined (`remote`) and your name in it (`member_id`) |

`setup.yaml` and `kiln.json` belong to KILN. Leave them alone.

No file holds a key. A setting only says where the key is, for example `env:OPENROUTER_API_KEY`.

## Who you are

In `workshop.yaml`:

| Field | What it says |
|---|---|
| `name` | The name of the workshop |
| `owner` | Your name, as it stands in the record |
| `roles` | A list: `operator`, `decider`, `curator` |
| `key` | Your signature for teams. KILN writes it |

## Strengths

`tiers.yaml` has one line for each agent. An agent without a line gets the strongest model.

```yaml
worker: cheap
spec-writer: strongest
```

The names are free, but `strongest` has to exist, and the judges have to use it. Each name stands in `models.yaml` beside exactly one model.

## Models

`models.yaml` is a list. Each model has these fields:

| Field | What it says |
|---|---|
| `id` | The name that its provider uses |
| `provider` | The file in `providers/`, without its ending |
| `family` | The family of the model. Judges can be asked from another family than the writer's |
| `version` | Which version was checked |
| `tier` | The strength that it stands for |
| `capabilities` | What KILN found when it tried the model. KILN writes it |
| `cost` | The price, for models that cost something |

For a service that leads to several hosts, such as OpenRouter, there are five more: `providers` (which hosts may serve it, instead of `provider`), `allowFallbacks`, `dataCollection`, `zdr` (only hosts that keep nothing) and `requireParameters`.

Add a model in the browser. KILN tries it first and fills in the fields.

## Providers

| Field | What it says |
|---|---|
| `type` | `ollama`, `openrouter`, `anthropic` or `openai-compatible` |
| `endpoint` | The address, for what runs on a machine of yours |
| `locality` | `local`, `private` (a machine of your own network) or `remote` |
| `credentials` | Where the key is, never the key |
| `data_handling` | What the provider says about your text: `training`, `retention_days`, `region` |
| `residency` | `managed-by-kiln` if KILN may load and unload models |
| `residency_budget_bytes` | How much memory the loaded models may take |

## One factory

`factories/<name>.yaml`, here with an example of each part:

```yaml
profile: hybrid
egress:
  rules:
    - { category: spec, locality: remote, allow: true }
    - { category: diff, locality: remote, allow: false }
  cross_family_judging: true
  web: { allow: true, hosts: ["*.example.com"], search: false }
budget:
  factory_usd: 50
```

| Field | What it says |
|---|---|
| `profile` | `local-only`, `hybrid` or `remote-first`. Without this file it is `local-only` |
| `egress.rules` | Which kind of text may go where. The kinds are `spec`, `design`, `diff` (changes to code), `source` (everything else from your project) and `path-pattern` |
| `egress.cross_family_judging` | `true`, or a list of judges that have to be of another family than the writer |
| `egress.web` | Whether agents may read the web: `allow`, `hosts`, `roles`, `search` |
| `budget.factory_usd` | The most that this factory may cost, in dollars |
| `budget.rows` | The same for single rows of the roadmap |
| `tier_overrides` | Another strength for an agent, in this factory only |

With `local-only` there can be no `egress` and no `tier_overrides`. What looks like a key is stopped whatever the rules say.

## Limits for the whole workshop

`policies/egress.yaml` has `rules` and `web` like a factory. What is forbidden here, no factory can allow. For example, so that changes to code and everything else from your projects never go to a model elsewhere:

```yaml
rules:
  - { category: diff, locality: remote, allow: false }
  - { category: source, locality: remote, allow: false }
```

A judge that runs elsewhere can then not read the code either. Choose one on your machine.

`policies/budgets.yaml` has `factory_usd`, and no factory can set a higher one.

`policies/research.yaml`:

| Field | What it says | Without it |
|---|---|---|
| `caps.minutes_per_person_per_day` | How long research may run in a day | no limit |
| `caps.usd_per_person_per_day` | What it may cost in a day | no limit |
| `limits.max_pages` | How many pages one research reads | 10 |
| `limits.link_depth` | How many links deep it follows | 1 |
| `review_after_days.exploratory` | When a page with little evidence should be looked at again | 30 |
| `review_after_days.validated` | The same for a well-founded page | 180 |
| `search` | The search service, see [Parallel](../connect-other-services/parallel.md) | none |

## Warnings

Everything in `health.yaml` is optional.

| Field | What it says |
|---|---|
| `tick_interval_ms` | How often KILN looks, in thousandths of a second. Usually 30,000 |
| `still_learning_below` | With fewer past measurements than this, KILN doesn't yet call anything unusual. Usually 20 |
| `far_outside_deviations` | How far from the usual something has to be, in standard deviations. Usually 3 |
| `unknown_since_missed_ticks` | After how many missed looks KILN says that it doesn't know |
| `remote_judge_budget_usd` | The most that checks by judges elsewhere may cost |
| `rules` | When KILN stops a feature by itself. Each rule has a `name`, a `when` (what was found) and an `action`, which is `pause` or `hold` |

## Variables

| Variable | What it does |
|---|---|
| `OPENROUTER_API_KEY` | The key for [OpenRouter](../connect-other-services/openrouter.md) |
| `PARALLEL_API_KEY` | The key for [Parallel](../connect-other-services/parallel.md) |
| `KILN_HOME` | Another folder than `~/kiln` |
| `KILN_OLLAMA_PORT` | Another port of Ollama than 11434 |

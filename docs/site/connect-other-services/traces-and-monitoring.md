---
type: Guide
title: Traces and monitoring
description: KILN can send times, models and costs of each step to a program of yours. No text of yours is in it.
parent: Connect other services
nav_order: 7
tags: [engineer, monitoring]
minutes: 4
before: Claude Code
status: stable
sources:
  - id: jaeger
    title: "Jaeger documentation: Getting Started"
    resource: https://www.jaegertracing.io/docs/latest/getting-started/
---

# Traces and monitoring

You can see in KILN how long each step took and what it cost. If you already have a program for such data, KILN can send it there. It gets names, times and amounts, and none of your text.

You don't need this to use KILN. [Insights](../use-kiln-every-day/insights-and-health.md) shows the same numbers.

## First: look in KILN

```sh
kiln feature trace
```

With the name of a feature behind it, this lists its gates, steps, requests and tools in the order of time. That answers most questions, such as "where did the three hours go?"

## Send it to a program of yours

KILN speaks OpenTelemetry, a common language for such data, in the form OTLP over HTTP with JSON. The program has to run **on this machine**. Jaeger is a free one, and its page says how to start it on your own computer.[^jaeger]

```sh
kiln trace export --to 127.0.0.1:4318
```

KILN shows an example of what it would send, and asks. In the browser it is the card **Traces to another program** under **Models & policy**. Without an option the command says how it stands:

```sh
kiln trace export
```

> **Careful.** We have tested this against a receiver of our own, and not yet against Jaeger or another real program. If yours refuses something, please tell us.

## What it gets

| It gets | It never gets |
|---|---|
| Names of the factory, features, gates and steps | Questions and answers of models |
| Names of roles, models and tools | Files, paths and notes |
| Times, tokens and costs | Names of people |
| Whether a step failed | |

The names of features are yours. If one gives away something, it is in there. And what your program does with the data, KILN can't see. It may send it on.

## When it arrives

A part is sent when its gate is over. If your program is switched off, your features go on, and KILN sends what is missing when it answers again. To send everything from the beginning once more, use `kiln trace export --again`.

## How long KILN keeps it

Gates, steps and requests stay in the record for good. When each step used which tool is kept for 90 days. You can change that:

```sh
kiln trace keep --days 30
```

## What to look for

Our suggestion is to begin with one question, and not with a dashboard. For example: which gate waits longest for a person? In most factories it isn't the models that are slow.

That last sentence is our experience with few features, and not a finding.

## End it

```sh
kiln trace export --off
```

[^jaeger]: [Jaeger documentation: Getting Started](https://www.jaegertracing.io/docs/latest/getting-started/), read on 2027-01-02.

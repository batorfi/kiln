---
name: health
description: 'Find out why something in KILN stands still, failed or costs more than expected, and look into its record, numbers and traces. Use it for "why does it not go on", "what is wrong", "what happened last night", "who decided that", "how long do our gates take", "what did it cost".'
---

# What is wrong, and what happened

| The person asks | Run |
|---|---|
| Is anything wrong | `kiln health`, for one factory with `--factory <factory>` |
| What happened with a feature | `kiln record show --store <store> --run <feature>` |
| What led to this | `kiln record why <entry> --in <factory>` |
| How was it at a certain time | `kiln record at "18 Dec 03:12"` |
| Did anybody change the record | `kiln record verify --store <store>` |
| How long do gates take, what do models cost, do judges find something | `kiln insights gates`, `time`, `models`, `judges` |
| Are KILN's settings in order | `kiln check config` |

## Why something stands still

1. `kiln now` first. Most often it is the person's turn, and nothing is broken. Then say which gate waits, and since when.
2. If not, `kiln health`. Name the problem, since when it is there, and what KILN itself suggests.
3. If the cause is not clear, follow the record: `kiln record show` for the last entries, then `kiln record why <entry>` for the one that matters.
4. Say what you know from the record and what you conclude from it, apart from each other. If the record does not say it, say that.

## Reading numbers

Say how many cases a number rests on. With few cases it is no trend, and KILN says so. Do not compare people with each other.

## What may follow

- `kiln health ack <signal>` and `kiln health snooze <signal> --for <duration>` make a warning quiet. Both are prepared. They do not solve it, so say what stays open.
- `kiln health bundle` writes a file about the whole workshop, for whoever helps. It is prepared, and the file stays on this machine. Suggest that the person looks at it before they send it to anybody.
- A feature that stands still goes on through /kiln:gate, with `kiln feature go-on`.

# Data: KILN in Claude Code

## In the workshop's store

| Table | Key | Fields |
|---|---|---|
| `prepared_step` | number | `client`, `command` (its name in the list), `argv`, `cwd`, `about` (factory or space, with its place), `feature`, `gate`, `says`, `costs`, `leaves`, `deletes`, `texts` (what Claude wrote, each with its place), `files` (copies), `print` (the fingerprint), `state`, `at`, `ends_at`, `ended_at`, `ended_by`, `answer` (its end, at most 4,000 letters) |

Claude Code's permission is a row in the list of clients that r44 made. That list is not changed.

## States of a prepared step

```text
waits ─┬─ the person confirms ─▶ taken ─┬▶ done
       │                                ├▶ refused by KILN, with the reason
       │                                └▶ not known (KILN ended in between)
       ├─ the person throws it away ───▶ thrown away
       ├─ what it was made for changed ▶ older state
       └─ seven days, or its gate is over ▶ ended
```

## Kinds of a command

| Kind | What happens when Claude Code runs it |
|---|---|
| `reads` | It runs. What is held back is left out |
| `own` | It runs. What it wrote is marked as written with Claude Code |
| `person` | It is prepared and not run |
| `terminal` | It is not run. KILN gives the line to type |

## In the record

| Event | Where | Fields |
|---|---|---|
| `client.prepared` | workshop | name, command, about, number |
| `client.confirmed` | workshop | name, command, about, number, how it ended. The actor is the person |
| `client.dropped` | workshop | name, number, why |
| `client.answered` | workshop | As since r44, with the tool `kiln`: the command, the names of the pages that the answer names, and how many things were left out |
| `client.refused` | workshop | As since r44, with the tool `kiln`: the command |

A decision at a gate carries `preparedWith: "Claude Code"` beside who decided. A draft at a gate carries the same until the person changes it. No event holds a text.

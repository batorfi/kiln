# Data: KILN builds a real feature

## In the factory's store

| Document | Key | Fields |
|---|---|---|
| `kiln.feature-work` | feature | `name`, `row`, `branch`, `folder` (of the documents), `base` (commit), `safe` (commit), `limitUsd`, `models` by role, `begun` |
| `kiln.gate-document` | gate and round | `files` with digest, `parts` (number, title, digest, place), `check` (faults, tries), `hooksLeftOut` |
| `kiln.gate-draft` | gate, round, person | `comments`, `words`, `answers`, `savedAt`. Emptied with the move |
| `kiln.gate-answers` | gate and round | what was sent: each comment with part, version, words, person; the writer's answer: `changed`, `kept` with a reason, or none |
| `kiln.objections` | feature | `list` of objections, each with number `n`, `gate`, `round`, `by`, `text`, `answer`, `looked`, `state` (settled, open, accepted) and `accepted` (person, reason, gate, time); `seen`: what the judge of each gate read; `looking`, `failed`: a second look that was asked for; `unseen`: what was approved without a judge's reading |
| `kiln.build` | feature and attempt | tasks in order, each `waiting`, `running`, `held`, `committed`, `stopped`, with step, tries, commit |
| `kiln.command-run` | number | command, commit, exit, time, end of the output, contained or allowed once |
| `kiln.requirement-state` | feature and commit | for each requirement `proven`, `failed`, `not proven`, with the run that shows it |
| `kiln.spend` | feature | `limitUsd`, `spentUsd`, `reserved` by request, `raised` with person and time, `stopped` while a step waits for a higher limit |
| `kiln.pull-request` (extended) | feature | also `number`, `head`, `state`, `checks`, `reviews`, `conflicts`, `askedAt`, `mergedBy`, `mergedAt` |

`kiln.gate-document` also holds `drawings`: each page of `mockups/`, with its text and digest, as it was shown.

## In the workshop's folder

- `copies/<factory>/<feature>/`: the copy of the project
- `allowed-commands.json`: for each factory the commands, what of this machine they may reach (nothing, named ports, all), the command for packages, by whom and when. It never travels with the project
- `contained.json`: whether containment was proven on this machine, when, for which version of the system

## New events

They hold references, numbers and digests, no text of a person and no address.

`feature.begun` · `step.told` · `document.checked` · `gate.answered` · `document.committed` · `judge.answered` · `objection.accepted` · `commands.allowed` · `commands.ran` · `task.committed` · `task.stopped` · `spend.stopped` · `spend.raised` · `branch.pushed` · `pull-request.opened` (as today) · `pull-request.state` · `feature.merged` · `copy.removed`

## Rules

- A **part** has one number in its document. The key of a comment is gate, round, part and person.
- **Own words**: part and text. In each later round they are compared letter by letter. If they differ, the brief says so.
- **Questions**: at most three for each document. An approval with an open one is refused, by the server too.
- An approval over an open objection or a requirement that is not proven needs a **reason**; without it the move is refused.
- **States of a feature**: `beginning`, `works`, `waits` (for a gate, a yes to commands, money), `stopped` (task, check, push), `on the code host`, `merged`, `dropped`. The track shows these states and invents none.
- **One commit for each step** at most: the number of the step stands in it.
- **Spent** is the sum of settled requests, and of reserved ones that were never settled.

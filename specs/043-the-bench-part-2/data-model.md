# Data model: The bench, part 2

## Private store (`bench.db`)

`session.kind` gains `spike`; `session.state` gains `asking` (it waits for a yes, without the lane).

**spike**

| Field | Meaning |
|---|---|
| `id` | such as `sp-3f9a21c07e` |
| `factoryId` | whose code it is about |
| `question`, `judgedBy` | what is asked, and how the answer will be recognised |
| `branch`, `base` | its branch and the commit it began from |
| `folder` | its worktree, until it is removed |
| `minutes`, `usedSeconds` | the time box with its extensions, and what is used |
| `state` | see below |
| `answer` | *yes*, *no*, *partly*, or none yet |
| `reportNote` | the note that holds the report |
| `candidate` | the candidate it was started for, or none |

```text
open → time-up → open (extended)
  │        ├──→ concluded
  │        └──→ abandoned
  ├──→ concluded | abandoned
  └──→ handed-on
```

`paused` is a mark on an open spike, not a state.

**command**: `id`, `spikeId`, `sessionId` (none when the person ran it), `text`, `folder`, `purpose`, `state` (asked, allowed, refused, running, done, failed, stopped, interrupted), `standing` (the yes covers the same words again), `commit`, `changedSinceYes`, `startedAt`, `ms`, `exit`, `output`, `outputCut`, `secretFlag`, `busy`, `branchesMoved`, `round` (for repeats).

A command is saved as *running* before it starts. After a restart one that is still *running* becomes *interrupted* and needs a new yes.

**measurement**: `id`, `spikeId`, `name`, `value`, `unit`, `commandIds`, `found` (by KILN, in the output, not found), `median`, `lowest`, `highest`.

**bench_link**: `what` (note, session, spike), `id`, `to` (a gate of a feature, or a candidate).

**setting**: `focus` with the time it began, and `focusEnded` with the last one until the person has seen what was held back. Both also name the suggestions that were open, since a suggestion has no time of its own.

## Factory's record

**kiln.candidate**

| Field | Meaning |
|---|---|
| `id`, `name`, `sentence` | up to 80 and 300 characters |
| `assumptions` | text, and *proven* with the evidence that proved it, or not |
| `evidence` | see below |
| `from` | note, research, spike, page, feed, planner's gap, or a person; never which note |
| `by`, `at` | who proposed it |
| `state` | open, proposed, on-roadmap, merged, closed |
| `into`, `row`, `reason` | the candidate it was merged into, its row, why it was closed |
| `work` | per linked work: its kind, minutes and dollars, under a random key that only its owner's private store can lead back. Shown as totals |
| `others`, `version` | whether somebody but its proposer has touched it; goes up with every act |

```text
open ⇄ proposed → on-roadmap
 ├→ merged
 └→ closed → open (opened again, with a reason)
```

A declined proposal takes a candidate back to *open*.

**Evidence**: `ref` (a knowledge page, or a shared result with its version), `by`, `at`, `says` (one line that its author confirmed), `answer` for a report. Origin, maturity and flags are read from the page each time, never copied.

**kiln.roadmap-correction** (`kiln.correction` belongs to concepts already): `id`, `row`, `ref`, `why`, `by`, `at`, `base` (what the row said then), `settled` (because, by, at). *Taken in* is not stored: it is so when the row says something else than `base`.

**kiln.row-proposal** and **kiln.roadmap-row** gain `candidate`. **kiln.move** gains `known` at a Roadmap gate: the evidence and readiness at the moment of the decision.

`kiln.row-proposal.from` gains `candidate`; a row keeps the candidate's id.

## Events

| Event | Holds |
|---|---|
| `bench.spike-started`, `-extended`, `-concluded`, `-abandoned`, `-handed-on` | spike id, minutes; *concluded* also the answer |
| `bench.command-decided` | spike id, allowed or refused. No text |
| `bench.shared` | what kind, id |
| `bench.candidate-proposed`, `-evidenced`, `-changed`, `-closed`, `-reopened` | candidate id, by |
| `roadmap.correction-flagged`, `roadmap.correction-settled` | correction id, row, by |

That the first group stays free of content is tested with a planted phrase (SC-005).

## Team repository

Signed by their author: `bench/claims/<id>.json` (words, since, ended), `bench/shared/<id>.md` with its labels and version, `bench/spikes/<id>.json` (question, base, branch, commit, chosen runs, for whom).

## When a time box ended

`spike_up` in the private store: `spikeId`, `at`. Written when the clock finds that the time of a spike is up, and again if it is up once more after an extension. *Needs you* orders by it.

# Contract: spikes, candidates and the Bench screen

● needs the factory running.

## Terminal

```text
kiln spike start "<question>" --judged-by "<how the answer is recognised>" [--minutes 90] [--name <branch>] [--for <candidate>]   ●
kiln spike list [--all]
kiln spike show <spike>
kiln spike ask <spike> "<task>" [--yes]          ●   an agent works on it
kiln spike steer <spike> "<text>"                ●
kiln spike run <spike> [--times <n>] [--limit <minutes>] [--env <NAME>] -- <command>
kiln spike commands <spike>
kiln spike allow <command> [--again]             ●   --again: the same words, for the rest of this spike
kiln spike refuse <command> [--because "<text>"] ●
kiln spike measure <spike> "<name>" <value> [--unit <unit>] --from <command>    # <value>: as it stands in the output, or time, or exit
kiln spike clear <command>                       # its output holds no secret
kiln spike extend <spike> --minutes <n>          ●
kiln spike pause|resume|stop <spike>
kiln spike conclude <spike> --answer yes|no|partly [--no-model]   ● without --no-model
kiln spike report <spike>                        # with every figure looked up again
kiln spike abandon <spike> --because "<text>"    ●
kiln spike branches                              # kept ones, with age and size
kiln spike forget <spike>                        # deletes its branch; asks first

kiln candidate list [--all]
kiln candidate show <candidate>
kiln candidate propose [--from <note|spike>] --name "…" --sentence "…" [--assumes "…"]…   ●
kiln candidate evidence <candidate> --page <page> | --shared <id> [--says "…"] [--proves <n>]…   ●
kiln candidate edit <candidate> [--name|--sentence|--assumes "…"] [--drop|--unproven <n>]… [--without <page>]…   ●
kiln candidate merge <candidate> --into <candidate>   ●
kiln candidate close|reopen <candidate> --because "…"   ●
kiln candidate to-roadmap <candidate> [--serves <requirement>]…   ●   a proposed row that waits for a person
kiln candidate to-team <candidate>               ●

kiln roadmap evidence [--json]                       what speaks for each planned feature; without a running factory
kiln roadmap correction flag <row> --page <page> --because "…"   ●
kiln roadmap correction settle <correction> --because "…"        ●

kiln note link <note|session|spike> --gate <feature>:<gate> | --candidate <candidate>
kiln note link <note|session|spike> --gate <feature>:<gate> --off
kiln note settings --focus on|off
kiln team research say "<words>" [--yes]           the team reads these words; gone after 14 days
kiln team research end <id> | list
kiln team share <note|research|spike> [--yes]      its whole text, labelled and signed
kiln team shared [<id>] [--look]                   --look: fetches first
kiln spike hand-on <spike> --to <member> [--outputs] [--not-secret <commit>:<file>:<line>]… [--yes]
kiln spike take [<handed>] --store <dir> [--minutes <n>]     without a name: which wait for you
kiln team roadmap show <proposal>                  what a vote would sign; signs nothing
```

- `start` prints the worktree's folder. The person can open it in any editor.
- `ask` says first which model works and where it runs.
- `run` is the person's own command, so it needs no yes. It is recorded like an agent's.
- `allow` without `--again` covers one run. Before the first yes in a spike, KILN prints what a command can do and asks for a plain confirmation.
- `conclude --no-model` makes the report from the record alone.
- Whatever leaves (`propose`, `share`, `hand-on`, `to-team`) prints exactly what others will see, and asks. `--yes` answers that and is needed without a terminal. **`allow` has no `--yes`.**

Exit codes: 0 done; 1 refused or failed; 2 wrong use.

## What a waiting command shows

```text
The agent wants to run a command in spike sp-3f9a21c07e.

  node export.mjs --rows 100000

In       the spike's own folder, on commit 9be04c2
What for "to measure how long an export of 100,000 rows takes" (the agent's words)
Changed  2 files since you last allowed a command
Limits   10 minutes, 1 MB of output

It runs as you. It can read and change your files and use the network. KILN cannot prevent that.
```

The command is printed whole. Characters that do not print are shown as their codes, so that nothing can hide in it.

## Front door

All need the page's secret. Reads are GET and never cause a model call.

| Route | Answers |
|---|---|
| `/bench` | the person's notes, research and spikes in short, candidates, waiting commands, focus |
| `/bench/note?id=`, `/bench/research?id=`, `/bench/spike?id=` | one, whole |
| `/bench/command?id=` | one command with its output |
| `/bench/candidate?id=` | one, with evidence and readiness |
| `/bench/branches` | kept spike branches |
| `/bench/team` | who looks into what, what was shared, spikes handed to this person; as of the last fetch |
| `/bench/shared?id=` | one shared result |
| `/bench/focus` | whether focus is on, since when, and what was held back |
| `/bench/search?q=` | the notes that hold all these words |
| `/bench/promotion?id=`, `/bench/asked?id=` | what a note would become as a page; the answer to a question to one's notes |
| `/roadmap/evidence` | per row: candidate, evidence, assumptions, readiness; what was learned; corrections |
| `/roadmap/act` (POST) | `flag` and `settle` a correction. By name, never a command line |

`POST /bench/act` takes `{ command, … }` with the names of the terminal. What leaves the bench takes two steps: the first answers with what others will see and its digest, the second carries that digest. 409 when it would now be something else.

The acts and their fields are listed in `packages/cli/src/bench-fields.ts`; a field that is not listed is refused. Options of the terminal are part of the name: `note promote --confirm`. Only the screen has `note edit` and `note delete`, which carry the digest of the text as shown (409 when the file changed). Taking dictation is left to the terminal.

Variables for a command are given by name. KILN's own keys for providers are refused (FR-008), here and in the terminal.

`/needs` adds the waiting commands and ended time boxes of the bench of the person who runs KILN, read from the private store when it is asked. `kiln needs` does the same. The factory's own answer never has them.

During focus an item of `/needs` that came since and does not come through has `held: true`. It stays in the list; the number beside *Needs you* leaves it out. `through` is `judged` or `policy`.

`allow` carries the command's id and the digest of its words as shown. 409 when they do not match.

## The guard

`spikeCommitsIn(repository, branch, base)` answers `{ found: [{ commit, how: "same commit" | "marked" | "same change" }] }` or fails. `openPullRequest` and the opening of a Merge gate ask it. A finding or a failure refuses.

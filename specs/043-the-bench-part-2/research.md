# Research: The bench, part 2

What was tried was tried on 2026-12-24 in scratch repositories. The rest is from reading the code.

## R1 Agent work in a spike is a private session

**Decision**: a session kind `spike`. Each task that the person gives the agent is one session of the spike.

**Why**: research and questions run this way. The conversation stays in the private store, the factory sees numbers only, and stopping, caps, the lane and resuming exist. An ordinary worker step writes its conversation into the factory's record, which would break the bench's privacy.

**Consequence**: a private session can only read today (`workers/src/conversation.ts`), and one that asks for an approval ends as an error. Both change for this kind only.

## R2 Three tools, all answered by the bench

**Decision**: `read-source` as in research, and two new ones: `change-file` and `run-command`. All go through the session's own reader and never through the shared `write-file`.

**Why**: the bench must check each call against this spike. The shared `write-file` compares paths as text and does not follow links: a link inside the worktree that points outside would be followed. In a feature no agent can make a link; in a spike a command can.

**Rules for `change-file`**: the real path must be inside the worktree. `.git` is refused, and so is every path through a link that leads outside.

## R3 A command waits in the private store

**Decision**: `run-command` saves the request, sets the session to *asking* and gives the lane back. The person's answer is saved, and the session goes on. The existing store for risky calls is not used.

**Why**: a command's text is private, and the existing mechanism keeps its question in the factory's record. Giving the lane back matters because the answer may take a day.

**Allowing again**: "for the rest of this spike" compares the command and folder exactly. KILN says in the run's line when files changed since the yes.

## R4 How a command runs

**Decision**: with a shell, in the worktree, in a process group of its own. It gets PATH, HOME, language, time zone and a temporary folder; any other variable must be named by the person. Ten minutes and 1 MB of output at most by default, both changeable per run.

**Why**: `explore` runs a repository's tests this way (r43). It moves to `bench` so that both use one piece of code.

**Tried**: ending the group ends children and grandchildren. **A process that opens its own session survives.** KILN looks for processes that still use the worktree as their folder and names them. It does not promise that everything has ended (FR-009 says "as far as the system allows").

**Limits, said to the person**: HOME is passed on, so a command can read what the person can, their keys on disk included. The network is open.

**Alternative**: a sandbox. macOS has one that is marked as deprecated, Linux has several. It would need its own row (FR-081).

## R5 Worktree, branch and commits

**Decision**: a linked git worktree under KILN's home, on `spike/<id>` unless the person gives a name. KILN commits everything that is not ignored before each run and at the end, without running the repository's hooks, with the line `KILN-Spike: <id>`.

**Why**: the PRD asks for a worktree. The branch name is visible to everybody who uses the repository, so KILN puts no words of the question into it.

**Tried**: hooks stay off with the setting used elsewhere in KILN. After the worktree is removed the branch is still there.

**Found**: a command in the worktree can move `main`, because a linked worktree shares its branches with the repository. Comparing all branches before and after a command shows it. KILN does that and says which branch moved and where it stood. It does not move it back by itself.

**Alternative**: a separate clone cannot touch the branches. It costs more disk, and handing the branch over needs a second step. If the live trial shows agents running git commands often, this is worth another look.

## R6 Spike code never merges

**Decision**: before KILN opens a pull request, and when a Merge gate opens, it looks at the commits that the branch has and `main` has not:

1. Is one of them a commit of a `spike/` branch?
2. Does one carry the line `KILN-Spike:`?
3. Is its change the same as a change of a kept spike, or as the whole of one?

**Tried**: a commit taken over with `cherry-pick` is not found by 1 and is found by 2. One taken over by squashing is not found by 1 or 2 and is found by 3.

**Not found**: code copied and then changed. KILN says so and does not claim more.

If the check itself cannot run, KILN refuses and says why.

## R7 What counts as measured

**Decision**: two sources. KILN's own: duration and exit code. (The size of a file is measured with a command that prints it, such as `wc -c`; KILN has no way of its own for that.) And a value in the output of a run: whoever names it gives the run and the exact text, and KILN looks for that text as a whole number or word. `--times <n>` repeats a run; KILN works out the median and shows the range.

**Why**: a model that writes a report invents or rounds numbers. Matching the text finds that.

**Limit**: KILN can tell that 41 stands in the output, not that 41 is the start-up time. The report links each value to its run, so that a reader can see.

**Busy machine**: KILN notes whether a model of this machine was working during the run.

## R8 The time box

**Decision**: the clock runs while the spike is open and KILN is running, counted each minute in the private store. A gap of more than two minutes, such as sleep, is not counted. The person can pause it.

At the end the command in progress may finish within its own limit. Nothing new starts.

## R9 Candidates are the factory's

**Decision**: a document per candidate in the factory's record, changed only through the running factory, like rows and proposals. Events name the candidate and the kind of change. The private store remembers which note it came from.

**Why**: several people read and decide about them, they move with the factory, and a restart must not lose them.

**Two editors**: a change carries the digest of what the person saw. If it does not match, it is refused and the new state is shown.

**Rights**: Deciders and Curators edit, merge and close. The proposer may edit until somebody else has added something.

## R10 Readiness

```text
unknown   no evidence
ready     a piece of evidence that is spike-measured, validated or decided, and no unproven assumption
thin      everything else
```

A page whose code has changed since it was written (*drifted*), that is contradicted, or that can no longer be found does not count towards *ready*. The reason is always shown with the word.

A report that answers *no* is evidence too. It makes a candidate *thin*, and KILN suggests closing it, because "ready" would mislead.

## R11 The Roadmap gate

**Decision**: evidence and readiness are read when the brief is shown and saved with the brief when the gate is decided, so the record says what the person saw. "Since the last approval" counts from the last approve at this gate.

**Which page**: the front door has a live Roadmap page and gate brief in `index.html`; `s7-roadmap.html` shows sample data. This row adds to the live ones.

**The planner** gets the open candidates as material, and may name one per row. A name that does not exist is refused, as with requirements today.

## R12 A correction

A finding becomes a correction when a person says which queued row it contradicts and why. The keeper may suggest one. It stands under *worth knowing* and in the next brief until the row was changed, or a person says it no longer applies.

## R13 Focus

**Decision**: a setting of one person in their private store. It holds back notices, not the list: *Needs you* still shows everything. When it ends, KILN lists what was held back.

## R14 In a team

**Decision**: signed files in the team repository, as claims and concepts are today: who researches what, a shared result with its text, a handed-on spike with its question, commit and chosen runs. Outputs of runs go along only when their owner ticks them.

Handing on pushes the branch `spike/<id>`. Before that KILN checks every commit of the branch for likely secrets, not just the last state, because a push takes the history with it.

A colleague's spike is code from somebody else. Commands wait for a yes there too, and earlier yeses do not travel.

## R15 The screen and the charter

In the approved charter S17 is for experiments on models and serves J9.2, as S9 and S12 do. This row proposes: S17 becomes the bench with a new journey J15, J9.2 stays with S9 and S12, and experiments would belong to S12. Decided by a person with the designs.

## R16 The role

**Decision**: a new role `spike-engineer`, on the same tier as `worker`. Its instructions differ: small steps, say what a command is for, expect a no, and never claim a number. The trial of 2026-12-24 (notes.md) adds three things: it is told the folder it works in and that commands start there; it names every point of the question that it did not check; and it always says what stays open.

A factory without this role can still have spikes; only asking an agent is refused, with the reason.

## R17 A reply that is too long

Done on this branch: every private session names its longest reply, 16,000 tokens unless it says otherwise. The number is an estimate. A file that is written whole may need more; the live trial of step 1 shows it.

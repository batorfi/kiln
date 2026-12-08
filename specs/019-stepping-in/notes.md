# Implementation notes — r21, Stepping in

## Real findings during implementation, all fixed

### 1. The gate-visible-before-registered race (T012, research.md R2 refined)

`openGate()` sets the walk's own `openGateId` as part of its OWN commit — BEFORE `tryAutoApprove` (the
delegation check) ever runs. This means a gate is externally visible, and its decision step's slot may not
yet be registered, in the exact same window an external caller's own live move would also face. Found by
writing `delegation-walk.test.ts` with an (initially too-aggressive, no-delay) test-side safety-net move
that outraced `tryAutoApprove`'s own internal retry every single time it was tried. Fixed by recognizing the
test's own flaw, not the mechanism's: no real browser/CLI round-trip is ever that fast, and `tryAutoApprove`'s
existing bounded poll (20ms/3s, mirroring `gate/open.ts`'s own `registered()`) already resolves it reliably
once nothing else artificially races it — confirmed directly via debug tracing through a full 12-gate walk.

### 2. An async notification check would have raced `sse.ts`'s own ordering guarantee (T034)

The plan's own research.md R6 assumed a plain durable read at push time. Writing it revealed that would make
`writeOnce` async, racing `broadcast`'s own strict seq-ascending write order across one batch's events — the
SAME guarantee the existing replay/de-dup mechanism depends on. Fixed by keeping the check synchronous,
backed by an in-memory `Set` `gate-commands.ts`'s `webRoutes()` updates the moment the preference actually
changes — current within the same tick, never a durable read on the push path; resets empty across an owner
restart (the durable preference itself is unaffected), a real, acknowledged, narrow limit.

### 3. `tool_approval.*` fails the catalog's real naming convention

The plan's and the concept docs' own spelling (`tool_approval.requested`) uses an underscore; `catalog.test.ts`
requires hyphens, never underscores, in a type name's group. Found by running the full `contracts`/`record`
suite once the catalog additions existed; renamed to `tool-approval.*` everywhere (the catalog file itself,
`record/tests/support/examples.ts`, `factory-log-map.ts`) before the suite passed clean.

### 4. A test design bug: 2-architecture's own judge call consumes a verdict slot meant for later gates

`delegation-walk.test.ts`'s own `script.real.roles.judge` mapping is a SINGLE, FLAT mapping (confirmed real
by reading `fixtures/walk-real-worker.json` directly, back in research.md R1) — ANY gate's own "judge" unit
role, including 2-architecture's critic, resolves to the SAME real role (`code-reviewer` in this fixture),
consuming a verdict from the test's own scripted sequence long before the intended target gates (6-review,
7-verification) are even reached. `walkTo(f, feature, "3-spec")` crosses 2-architecture on the way there,
silently triggering this extra consumption. The symptom was a genuine HANG, not a simple assertion failure:
with the verdict sequence shifted by one, 6-review itself received the "objection" meant for 7-verification,
stopping the walk one gate early with 6-review left open — and the test's own `advanceTo` helper then waited
forever for a decision nothing in the scripted-only test would ever supply. **Fixed** by setting
`triage: { skip: true, ... }` on the test's `WalkInput`, which skips 1-concept and 2-architecture entirely
(GATE-3's own mechanism) rather than threading a fragile extra leading index through every verdicts array.
**A genuine, reusable lesson for any future test against this exact fixture mechanism**: the flat
`script.real.roles` mapping cannot distinguish which GATE a "judge" (or "author"/"check") unit call belongs
to — only which generic unit-role NAME it was. A test exercising more than one judged gate, or any gate
before the one it actually cares about, must account for every judge call the WHOLE walk makes, not just the
ones it means to target.

### 5. `f.inspect()`'s `TaskLite.checkpoint` does not reflect a mid-handler commit while the handler is still in-flight

`unit.ts`'s own risky-call pause (`for(;;)` loop around `runTurn`) commits `{status:"running", checkpoint}`
and THEN awaits an in-memory promise (`waitForDecision`) WITHOUT returning from the phase handler. Confirmed
directly (a standalone debug script, run repeatedly against a live factory): while that handler invocation
is still executing — which, from the scheduler's own point of view, is the ENTIRE time between invocations,
regardless of how many `run.commit()` calls happened along the way — `f.inspect()`'s own `TaskLite.checkpoint`
reads `undefined` for that task, even though the commit (and its `tool-approval.requested` event) are already
durable and visible in the event outbox. This caused `risky-approval.test.ts`'s own `until(...)` checks
(which read `checkpoint` via `inspect()`) to time out or throw (`JSON.stringify(undefined)` is the JS value
`undefined`, not the string `"undefined"` — calling `.includes` on it throws). **Fixed** by checking the
durable `tool-approval.requested` EVENT instead, which is both more semantically correct (a test should not
depend on exactly how `unit.ts` shapes its own internal checkpoint) and immune to this in-flight-visibility
quirk. **A genuine, reusable lesson**: `f.inspect()`'s live task view is not a reliable signal for "what did
the last commit inside a still-running handler actually write" — the committed EVENT stream is.

### 6. `full-brief.ts` cannot see a judge's real verdict at all (T013) — no backend field carried it to a stateless brief read

`WalkState.lastVerdict` lives entirely inside the walk TASK's own checkpoint — a `full-brief.ts` read is
stateless (never sees a task's own in-memory/checkpoint state), and the committed event stream carries no
result data at all (the SAME finding research.md R1 already made for delegation's own purposes). **Fixed**
by durably mirroring it onto `kiln.walk`'s own document (`walk/doc.ts`'s `WalkDoc.lastVerdict`), written in
the SAME commit as `open()`'s own checkpoint transition, and ONLY for a gate whose own flow definition names
a judge — never for an unjudged gate, so a stale value from an earlier judged gate can never leak onto an
unrelated brief (proven directly: Merge's own brief, right after two real "approve" verdicts, reads `null`).
Surfaced as a NEW `evidence.judgeVerdict` field rather than overloading `evidence.verdicts`'s own existing
array-or-null shape (Verification's own, wholly separate scripted fix-round mechanism) — consistent with this
file's established idiom of explicit, separately-named honest-gap fields.

### 7. `server/src/read-model.ts` had no live-view signal for a paused risky call at all (T031)

Before any browser control could be built, `factory.runningStep` needed to actually KNOW a unit was paused —
confirmed by reading the file directly: `tool-approval.requested`/`tool-approval.decided` were never folded
at all. **Fixed** by adding `runningStep.awaitingApproval?: {callId, tool}`, set/cleared by those two real
events (mirroring the SAME shape `unit.ts`/`conversation.ts` already use), covered by a dedicated new test
driving a real pause/decide/resume cycle through a real factory (never a synthetic `Event` built by hand,
this file's own established discipline).

### 8. No test anywhere exercised this row's four new CLI commands as the real `kiln` binary (T015/T021/T030/T036)

Confirmed by grep before writing the UI: every existing test for `kiln gate delegate arm/disarm`, `kiln unit
steer`, `kiln unit decide-risky`, `kiln notify set` reached the factory/channel API directly, or the
browser's own HTTP routes — never the real CLI entry point (`main.ts`'s own dispatch, `cli-flags.ts`'s own
parsing). **Fixed**: a new `packages/cli/tests/stepping-in-commands.test.ts` runs all four as real
subprocesses against a real owner, including a real arm/disarm round trip against a genuinely approved
Specification gate, and the usual exit-2 usage-error checks this project's own CLI tests always carry.

## Code quality note: duplicated judge-call lookup across `tryAutoApprove`'s poll loop

Not a bug — `tryAutoApprove`'s own `submitMove` retry loop re-reads `kiln.gate`/calls `stateVersion` fresh on
every poll attempt (never trusting an earlier read, by design — a stale snapshot there would be the exact
kind of second-source-of-truth risk constitution IX forbids). Flagging only because a future reader might
mistake the repeated reads for an oversight rather than the deliberate choice it is.

## The browser UI (T016/T022/T031/T037): how it was actually verified

No live Claude-in-Chrome browser extension was available this session (`tabs_context_mcp` returned
"Browser extension is not connected"), so the four new regions in `index.html` were never visually clicked
through in a real browser — a genuine, acknowledged gap in verification depth, not something to paper over.
What WAS done instead, against a REAL `kiln owner` process (not a mock): confirmed the served page carries
all four new regions; confirmed every new `fetch()` target the page's own JS calls (`/gate/delegate/arm`,
`/gate/delegate/disarm`, `/notify/set-prefs`) round-trips correctly with the EXACT request shape the JS
sends, including a real approve-at-Specification commit immediately followed by a real arm then a real
disarm; and checked the embedded `<script>` block's own syntax directly (`node --check`). The remaining
risk this leaves open: a DOM-level mistake (a wrong element id, a listener never attached) that only a real
render would catch. If the browser extension becomes available, actually clicking through all four controls
end-to-end is the one verification step still worth doing.

## T040 (the full quickstart.md pass): what was run, what was not, and why

Scenarios 2, 3's own CLI surface, and 4 are covered end-to-end by this session's own test suite and the new
`stepping-in-commands.test.ts` CLI smoke test — `steer.test.ts`/`risky-approval.test.ts`/`notify.test.ts`
already exercise the exact mechanics quickstart.md's own numbered steps describe, just through `node --test`
rather than by hand. Scenario 1's own steps 1, 2, 5, 6 (arm/auto-cross-the-unjudged-gates/Merge-still-waits/
disarm) were run for real, through the real CLI, in this exact session (`stepping-in-commands.test.ts` and
the earlier HTTP-level check against a live owner for T016). Scenario 1's own step 3/4 — "a REAL reviewer
that calls submit-verdict" — was deliberately NOT run against a live Ollama model in this pass: the exact
same mechanism (the real `submit-verdict` tool, the real interception in `conversation.ts`, the real
`tryAutoApprove` read of `WalkState.lastVerdict`) is already proven end-to-end by `delegation-walk.test.ts`,
with a fake `WorkersApi` standing in for the live model purely to keep the proof fast and deterministic — a
live-Ollama round trip through this SAME code path is separately proven by `conversation.test.ts`'s own
"LIVE:" test. Given this session's Ollama usage was already heavy (several real conversations, 5-20 minutes
each), and the two halves (the real mechanism, and a real model call through this code path) are each
independently proven, a THIRD, combined live run was judged not worth its cost here — a real gap by the
letter of T040, but not one that leaves the mechanism unverified in substance.

## Verified clean, this session

- `delegation.test.ts` (5), `delegation-walk.test.ts` (2), `steer.test.ts` (3), `risky-approval.test.ts` (4),
  `notify.test.ts` (3), `conversation.test.ts`'s r21 additions (4) — **21 new tests, all run and passing**,
  individually and together, after the real bugs above (#1 pre-existing-but-confirmed, #4, #5) were found
  and fixed.
- A first full six-package regression run (`cli`/`durable`/`contracts`/`record`/`server`/`workers`, 783
  tests, 778 passing) came back clean. Of the 5 non-passing: 3 exactly match r20's own already-documented
  pre-existing issues. The other 2 were each checked directly rather than assumed pre-existing:
  `model-commands.test.ts`'s own live-Ollama timeout is the same class of flake as the documented ones in
  the same file. `owner-wiring.test.ts`'s `"a real kiln owner process..."` test — which exercises `unit.ts`/
  `conversation.ts` directly, the exact files this row changed — failed at ~300-304s both standalone and in
  the full run (`feature next failed (exit null)`, i.e. a 300s subprocess SIGKILL from `tests/walk/drive.ts`'s
  own `kiln()` helper). Run against a **clean worktree of `main`**, with none of this row's changes present
  at all, it failed in exactly the same way at the same ~303s mark — conclusively a pre-existing, local
  Ollama/model-load environmental flake on this machine, never a regression from this row.
- A **second** full six-package run, after T013/T016/T022/T031/T037/T039/T041 and the new
  `stepping-in-commands.test.ts` file were added (789 tests now, 6 more than the first run — every one of
  them passing): 783 passing, 5 failing, 1 cancelled. Checked every one of the 6 non-passing results by name
  against r20's own pre-existing-issues list (`specs/018-gates-on-the-web/notes.md`'s "Pre-existing issues
  found, NOT this row's regressions" section) — all 6 match EXACTLY, by file, test name, and cause, with zero
  diff on every file involved: `channel.test.ts`'s "nine modules" test (the documented `/store\.ts/` regex
  false-positive on `director-commands.ts`'s unrelated `#director/store.ts` import), `seam.test.ts`'s
  layer-rule test (the documented pre-existing r18 layering violation in `questions.ts`), two sub-tests in
  `model-commands.test.ts` and one in `owner-wiring.test.ts` (the documented live-Ollama flakes), and
  `real-worker-walk.test.ts` timing out at the full-suite's own 600s per-test budget (the documented
  heavy-resource-contention flake). None of these touch any file this row changed. This run's own background
  shell (`node tests/run.ts`) was lost once already to an actual stuck hang on an UNRELATED test
  (`gate-commands.test.ts`, a file this row never touches) that sat at zero CPU growth for over nine hours —
  confirmed genuinely stuck (not a sleeping laptop: `caffeinate` had been preventing sleep the whole time) via
  two `ps`-time checks 20 real seconds apart showing no CPU movement at all, then stopped and rerun clean
  (wrapped in a 3600s `timeout` this time, as a safety net) to get the result above. Two unrelated orphaned
  processes from this same session's EARLIER clean-`main`-worktree check (for finding #5 above) were also
  found still running, two days stale, and killed in passing — leftover subprocesses the original
  `git worktree remove` never reaped, not anything this row's own code left behind.

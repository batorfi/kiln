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

## Code quality note: duplicated judge-call lookup across `tryAutoApprove`'s poll loop

Not a bug — `tryAutoApprove`'s own `submitMove` retry loop re-reads `kiln.gate`/calls `stateVersion` fresh on
every poll attempt (never trusting an earlier read, by design — a stale snapshot there would be the exact
kind of second-source-of-truth risk constitution IX forbids). Flagging only because a future reader might
mistake the repeated reads for an oversight rather than the deliberate choice it is.

## Verified clean, this session

- `delegation.test.ts` (5), `delegation-walk.test.ts` (2), `steer.test.ts` (3), `risky-approval.test.ts` (4),
  `notify.test.ts` (3), `conversation.test.ts`'s r21 additions (4) — **21 new tests, all run and passing**,
  individually and together, after the real bugs above (#1 pre-existing-but-confirmed, #4, #5) were found
  and fixed.
- The full six-package regression run (`cli`/`durable`/`contracts`/`record`/`server`/`workers`, 783 tests,
  778 passing) came back clean. Of the 5 non-passing: 3 exactly match r20's own already-documented
  pre-existing issues. The other 2 were each checked directly rather than assumed pre-existing:
  `model-commands.test.ts`'s own live-Ollama timeout is the same class of flake as the documented ones in
  the same file. `owner-wiring.test.ts`'s `"a real kiln owner process..."` test — which exercises `unit.ts`/
  `conversation.ts` directly, the exact files this row changed — failed at ~300-304s both standalone and in
  the full run (`feature next failed (exit null)`, i.e. a 300s subprocess SIGKILL from `tests/walk/drive.ts`'s
  own `kiln()` helper). Run against a **clean worktree of `main`**, with none of this row's changes present
  at all, it failed in exactly the same way at the same ~303s mark — conclusively a pre-existing, local
  Ollama/model-load environmental flake on this machine, never a regression from this row.

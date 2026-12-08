# Research: Stepping in (r21)

Every item below was resolved by reading the real, current code directly (never by reading the concept docs' illustrative text as if it were already built) — the same discipline r19/r20's own research followed.

## R1 — A judge's real verdict has no machine-readable form anywhere in production today (the single most consequential finding)

**Decision**: add a judge-only `submit-verdict` tool (`{verdict: "approve" | "objection", note?: string}`), declared for exactly two roles — `code-reviewer` and `verifier` — whose call becomes the unit's own terminal, structured result. Nothing is inferred from free text.

**Why this is necessary, not optional**: traced `walk.ts`'s `verify()` directly — the ONLY place a "verdict" exists today is `const verdict = (walk.verifier ?? [])[w.fix.ix] ?? "pass"`, a **scripted test-input array**, consulted unconditionally even when `realBinding` configures an actual model for the verifier role. The real unit's own output is never read for this decision. `full-brief.ts`/`brief.ts` confirm `evidence.verdicts` is `null` for every gate except Verification (whose own "verdict" is the same test-harness fiction). Architecture, Experience design, Code review and UI review have no verdict field at all — a real judge's objection today only ever reaches a person as free text they read and act on themselves. GATE-4's "any judge's objection ends the delegation" has nothing to check against, for a real feature, anywhere in the system as built.

**Scope is bounded to two roles**: of the five gates `delegable: "default"` covers (Work plan, Implementation, Code review, Verification, Documentation), only Code review and Verification carry a `judge` field at all — the other three have none, so they are trivially always "clean" (nothing to object). Architecture and Experience design (where the real "one answer round" objection-and-reply dialogue conceptually lives) are `delegable: "never"` — delegation never needs to read their verdict, so this row never has to build that dialogue's own structured form.

**Alternatives considered**:
- *Parse a required free-text marker line* (e.g. a mandated `VERDICT: approve` first line): rejected — fragile, has no schema to fail closed against, and asks a model to maintain a text convention the system cannot verify it followed.
- *Narrow the row to skip real verdict capture entirely*, leaving Code review/Verification always waiting for a person under delegation: rejected — it would make GATE-4's own acceptance line ("crosses clean gates as delegated") only partially true, and the roadmap row's dependency on this exact behavior is explicit.

**How it reaches the walk**: `conversation.ts`'s `runTurn` already runs one committed tool call at a time; when the call is `submit-verdict`, the unit's own result (`UnitResult`) gains the structured `{verdict, note}` pair instead of (or alongside) its usual artifact ref. `walk.ts`'s `work()`/`verify()` read this REAL result when `realBinding` configured a real role for that step; the SCRIPTED `walk.verifier`/`todo` path is completely unchanged for every existing test (additive only, per the project's own established discipline — confirmed no existing test depends on the scripted path producing a different answer).

## R2 — Where the auto-approve move is submitted (closes the race by construction, never a second settlement path)

**Decision**: the check and the auto-approve submission both happen **synchronously inside `walk.ts`'s own `open()` task phase**, between `await s.hooks.at("walk.gate-opened")` (the gate has just opened and its decision step is live) and the commit that transitions to the `"decide"` checkpoint. If an active delegation covers the gate `w.cursor` just opened, and the gate's own verdict for this round reads clean (R1; vacuously clean for an unjudged gate), `open()` calls the EXACT same `submitMove(s, gateId, key, move)` (`gate/move.ts`) a person's own move already goes through, with `move.decidedBy` naming the delegation actor and `move.stateVersion` computed by the SAME `stateVersion()` (`walk/full-brief.ts`) the gate was just opened with. Since this all happens before the walk task ever yields control past the open commit, nothing else can have observed the gate as open-and-undecided yet — no slot hack, no new settlement path, no window for a race.

**Alternatives considered**:
- *A separate consumer reacting to `gate.opened`*: rejected — an async consumer introduces exactly the race a person-vs-delegation commit ordering must never have (constitution V/VII: a delegated approve must never be confused with, or race against, a live human move for the SAME just-opened gate).
- *A dedicated "auto-decision" settlement path, bypassing `submitMove`*: rejected outright — CORE-3's gate contract ("the move and completion are one atomic commit, keyed exactly-once, first move wins") is a single, never-duplicated path; a parallel settlement mechanism would be the second-source-of-truth risk constitution IX forbids.

## R3 — Disarming reuses the SAME commit shape as an objection-caused end

**Decision**: a new `kiln.delegation` document (one per feature) holds `{armedBy, armedAt, mergeIncluded, endedAt?, endedReason?: "objection" | "disarmed", endedBy?}`. Both an objection (found in R2's own `open()` check) and a person's disarm command write the SAME `endedAt`/`endedReason`/`endedBy` fields through the SAME idempotent-key commit discipline every other durable command already uses (`runCommand`, `gate/move.ts`'s own style) — first commit wins, exactly as the Edge Cases describe for a disarm racing an objection.

## R4 — Steering threads through `runTurn`'s existing checkpoint loop, never Pi Durable's Harness

**Confirmed directly** (read `node_modules/@earendil-works/pi-durable/dist/harness/inbox.d.ts`): Pi Durable's real `InboxItem`/`mode: "steer"` primitive exists and is exactly what the concept docs describe — but `workers/src/conversation.ts` never constructs a Pi Durable `Conversation`/`Harness` at all; it calls `@earendil-works/pi-ai` directly with its own `runTurn` control loop, resumed from `UnitCheckpoint`. There is no Harness-level inbox to steer.

**Decision**: a new `kiln.steer` document family, keyed by unit id, holds a small FIFO of `{text, by, at}` entries. `runTurn` gains one new parameter: on each invocation, before resuming the model conversation, it pops the oldest queued steering message (if any, and only for a unit whose `role` is NOT one of the flow's declared judge roles — `contracts/roles.ts`'s existing `isJudge`, FR-009) and prepends it to the conversation as a user-turn message, exactly as a real person's own mid-conversation message would appear. A steering attempt against a judge role, or against a unit that is no longer `running` (checked against the SAME `kiln.unit` task status every other caller already reads), is refused before anything is written to the queue.

## R5 — Risky-call approval reuses the gate's own slot-register/wait/deliver idiom, never Pi Durable's `beforeTool`

**Confirmed directly** (read `node_modules/@earendil-works/pi-durable/dist/harness/tool.d.ts`): the real `ToolHooks.beforeTool` hook exists and can return a pending `Promise` — but, as R4 found, nothing in `workers/` ever constructs the Harness that would run it.

**Decision**: extend `contracts/tools.ts`'s `ToolMetaDecl` with a declared `risky: boolean` field, alongside the existing `replaySafe` one (the Clarifications' own decision — whole-tool, never per-call). `conversation.ts`'s own tool-execution step, on reaching a call to a risky tool with no recorded decision yet, returns a new `turn.kind: "awaiting-approval"` (instead of `"continue"`/`"done"`) carrying the proposed call. `unit.ts`'s `work()` phase commits a checkpoint of that shape and the unit task **waits** — registering a slot keyed by `(unit, callId)`, the exact `Slot`/`SlotRequest` register-wait-deliver idiom `gate/tasks.ts`'s own `kiln.decision` task already uses for a gate's move — until a person's allow/refuse decision is delivered to it. The decision is committed as its own `kiln.risky-decision` document (keyed by `(unit, callId)`, durable, read again on any later replay of the identical call per FR-016), never a gate move, never able to settle a gate.

**No built-in tool is risky today** (confirmed: `workers/tools.ts` declares exactly `read-file`/`write-file`, neither flagged `risky` by this row) — the mechanism is exercised in tests against a declared, policy-flagged fixture tool, the same honest-gap discipline r20 applied to HITL-3/egress.

## R6 — Notification preferences: storage is new, delivery reuses the existing live surfaces

**Decision**: a new, small `kiln.notify-prefs` document, keyed by person, holding the set of gate kinds marked for active notification. Delivery reuses what already exists rather than inventing a channel: the browser's already-live SSE stream (`server/src/sse.ts`) carries a distinguishable event when a `gate.opened` matches a marked kind, which the page surfaces visibly (e.g. a highlighted Needs-you entry or a browser-level `Notification`, a client-side choice, not a new server mechanism); the CLI's existing blocking wait primitive (`feature next`, confirmed real in `gate/tasks.ts`'s `wait`/`decision` phase and its own tests) is the natural CLI-side equivalent. No email, push, or desktop-alert channel is introduced — this is a local, loopback-only tool with no other reason to have one.

## R7 — CSRF / session discipline: unchanged, reused exactly

Every new state-changing route this row adds (arm, disarm, steer, decide-risky, set-notify-prefs) is a `POST` route behind `startWebServer`'s existing `checkRequest(..., stateChanging=true)` (`server/src/http.ts`/`session.ts`, r20's own FR-029/030/031) — no new security mechanism, confirmed by direct reading that r20's rule is already keyed off the HTTP method alone, never a per-route list, so no route can be missed.

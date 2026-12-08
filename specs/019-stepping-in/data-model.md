# Data Model: Stepping in (r21)

## §1. Delegation (`kiln.delegation`, keyed by feature)

```ts
interface DelegationDocData {
  armedBy?: string;        // the actor who approved Specification AND armed the tail (research.md R3)
  armedAt?: number;
  mergeIncluded?: boolean; // whether the "9-pr" gate (delegable: "explicit") is in scope
  endedAt?: number;
  endedReason?: "objection" | "disarmed";
  endedBy?: string;        // the judge's gate key (objection) or the person's actor id (disarmed)
}
```

**Validation**: `armedBy` MUST be the SAME actor as the Specification gate's own `decidedBy` (FR-001). `mergeIncluded` is fixed at arming time and never changes afterward. Absent `armedAt` means never armed for this feature — the vocabulary FR-003/FR-004 governs is only ever consulted once this document is populated.

**State transitions**: `(none armed)` → `active` (arm) → `ended` (objection, found by R2's check at a gate open, or disarmed, by a person's own command) — one-way; a feature never re-arms a SECOND delegation once one has ended (re-arming would need a fresh Specification-gate approve, which only happens for a different feature or round, never this one retroactively).

**Relationships**: read by `walk.ts`'s `open()` phase (R2) on every gate open for the feature; one delegation per feature, never per gate.

## §2. Verdict (structured judge output, part of `UnitResult`)

```ts
interface Verdict {
  verdict: "approve" | "objection";
  note?: string; // free text, shown in the gate's own evidence/risks parts — never parsed for meaning
}
```

**Validation**: only committable by a unit whose `role` is `code-reviewer` or `verifier` (contracts' own `isJudge`-shaped check, extended to name exactly these two for this row — research.md R1); the `submit-verdict` tool's call is the unit's OWN terminal result, never a second, independent write.

**Relationships**: read by `walk.ts`'s `work()`/`verify()` phases when `realBinding` configures a real judge for that round; fed into R2's "is this gate clean" check; ALSO surfaces in the gate's own `evidence.verdicts` (a real fix for `full-brief.ts`'s own pre-existing `null` gap for these two roles, a side benefit of this row's own required work, not a separately-scoped fix).

## §3. Steering message (`kiln.steer`, keyed by unit id — a FIFO family)

```ts
interface SteerDocData {
  queue: { text: string; by: string; at: number }[];
}
```

**Validation**: a steering attempt is refused, by name, before any write, when the named unit's own task status is not `running`, OR the unit's `role` is one of the flow's declared judge roles (FR-009/FR-011).

**State transitions**: appended to on a steering command; popped (oldest first) by `runTurn`'s own next invocation (research.md R4) — never read or mutated anywhere else.

## §4. Risky-call decision (`kiln.risky-decision`, keyed by `(unit, callId)`)

```ts
interface RiskyDecisionDocData {
  tool: string;
  decidedBy?: string;
  decision?: "allow" | "refuse";
  decidedAt?: number;
}
```

**Validation**: a call reaching a risky tool with no decision yet pauses the unit (FR-013); the SAME document, once written, is read again on any later replay of the identical `(unit, callId)` pair (FR-015) — never re-asked, never re-decided.

**Relationships**: written by a new "decide risky call" command, delivered to the unit's own registered slot (research.md R5, the same `Slot`/`SlotRequest` idiom `gate/tasks.ts`'s `kiln.decision` task already uses) — never a gate move, never able to settle a gate (FR-017).

## §5. Notification preference (`kiln.notify-prefs`, keyed by person)

```ts
interface NotifyPrefsDocData {
  notifyOn: string[]; // gate keys (e.g. "6-review") this person wants actively notified
}
```

**Validation**: naming a gate key that does not exist in a feature's chosen flow has no effect (Edge Cases) — never an error. Purely a preference; changing it never touches any open gate's own state.

**Relationships**: read by the SSE hub (`server/src/sse.ts`) when forwarding a `gate.opened` event, to decide whether to mark it for active notification (research.md R6) — read-only consultation, never a second copy of the gate's own state.

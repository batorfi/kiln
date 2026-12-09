# Data Model: Shaping the roadmap together (r22)

Every entity below is new storage this row adds, except where marked "reused unmodified" (research.md R1-R6). None replaces or duplicates `kiln.draft`/`kiln.draft-target`/`checkDraft` (r18) — this row gives those their first real referent (research.md R1, R4).

## §1. Roadmap row (`kiln.roadmap-row`, keyed by `rowId`)

```ts
interface RoadmapRowDocData {
  id: string;            // "candidate-<n>" until admitted; never reuses specs/ROADMAP.md's own rNN ids (R1)
  short: string;
  deps: string[];        // other rowIds, cycle-checked by checkDraft's existing dependency-cycle rule
  origin: "person" | "planner" | "candidate";  // "candidate" = suggested by a brief pointer, not yet a full row
  pinned: boolean;        // this row's own new concept (research.md R3) — distinct from `rowOwner`
  lastChangedBy: "person" | "planner";
  content: string | null; // mirrors `kiln.draft-target`'s own content field for targetRef "roadmap-row:<id>" — see §4
}
```

**Validation**: `origin` is set once, at creation, and never changes; `pinned` and `lastChangedBy` change only through a direct edit (FR-020/021) or an accepted proposal (FR-022) — never through a planner draft's own commit. A row with `pinned: true` OR `lastChangedBy: "person"` is folded into `checkDraft`'s `CommittedStateSnapshot.rowOwner` as `"person"` (research.md R3), regardless of `origin`.

**Relationships**: named by a roadmap version's own row-id list (§3); a planner draft's `references.rows` (r18, unmodified) names these same ids; a `DraftProposal` targeting one uses `targetRef: "roadmap-row:<id>"` (§4).

## §2. Roadmap brief (`kiln.config/roadmap-brief.md`, a file — not a document)

Structure (validated per research.md R8, `record/src/config/`):

```yaml
goals: string[]
must_haves: string[]
must_nots: string[]
constraints: string[]
order_preferences: string[]
appetite: string           # free text, e.g. "no feature larger than two weeks' worth of steps"
own_rows: { short: string; after?: string[] }[]   # the engineer's own candidate rows, pre-draft
pointers: string[]         # knowledge pages, spikes, issues, notebook entries — plain text/paths, no index lookup (R1 knowledge-index-empty, continued from r18)
```

**Validation**: same shape-checking discipline as `agents/*.md`/`tiers.yaml` (r17); an invalid edit is refused and the previous valid content is kept (FR-002). An absent file is treated as every field empty (FR-004), never an error.

**Relationships**: read fresh by every planner step that drafts a `"roadmap-proposal"` (FR-003); `own_rows` entries become `kiln.roadmap-row` documents with `origin: "person"` the first time a version includes them.

## §3. Roadmap version (`kiln.roadmap-version`, keyed by `versionId`)

```ts
interface RoadmapVersionDocData {
  versionId: string;
  rowIds: string[];           // every row this version includes
  ordering: string[];         // same ids, in firing order
  producedBy: { kind: "direct-edit"; by: string } | { kind: "draft"; draftId: string } | { kind: "proposal-decision"; proposalId: string };
  checked: DraftCheckResult | null;   // r18's existing shape (contracts/director/draft.ts), reused unmodified
  coverage: JourneyCoverageEntry[];   // §5 — computed alongside `checked`, same commit
  at: number;
}
```

**Validation**: a new version is produced by every committed edit or redraft (FR-030); `checked` runs r18's existing `checkDraft` (unmodified, research.md R3) against a `CommittedStateSnapshot` built from the CURRENT `kiln.roadmap-row` documents at commit time (never the moment a planner step started — Edge Cases); a version is never mutated after creation (append-only, same discipline as `kiln.draft`).

**Relationships**: the Roadmap gate's brief (`kiln.roadmap`'s `openGate`/`liveFactsOf`, research.md R2) names the latest PASSING version's `versionId`; `gate/move.ts`'s existing stale-move check compares this id (folded into `stateVersion`'s digest) against what the move names (FR-041).

## §4. Roadmap-row proposal — reuses `DraftProposal`/`kiln.draft-target` unmodified (r18, research.md R4)

No new shape. A planner's proposed change to a roadmap row is an ordinary `DraftProposal` (`contracts/src/director/draft.ts`) with `targetRef: "roadmap-row:<rowId>"`. `decideProposal` (`durable/src/record/proposal.ts`) runs unmodified; its accept path writes the accepted `proposedRef`'s content into `kiln.draft-target` at that same ref — this row's own direct-edit command (§1) reads/writes the IDENTICAL `kiln.draft-target` ref for a row's `content` field, so both paths converge on one piece of live state per row, never two.

## §5. Journey coverage entry (part of `RoadmapVersionDocData.coverage`, never its own document)

```ts
interface JourneyCoverageEntry {
  journeyId: string;        // "J3", from the experience charter's own text (research.md R9)
  stepIds: string[];        // "J3.1".."J3.5"
  coveredBy: { rowId: string; stepId: string }[];  // which row cites which step id, if any
  uncovered: string[];      // step ids with no citing row
}
```

**Validation**: computed purely from the experience charter's current text and the version's own rows — no model call, no event committed by computing it (FR-053); a row citing a step id the charter does not define is a separate, named fault (FR-052), carried in `checked.faults` (§3), not here.

## §6. Shaping-session turns — one new document family, plus events

**Corrected during implementation**: this section originally inlined each turn's own text (`text`/`question`/`answer`/`request`) directly on its event. That is a real defect, not a style choice — `contracts/src/events/grammar.ts`'s `CONTENT_KEYS`/FR-006 already forbid an event from carrying free text directly (`"answer"` is one of the named forbidden keys; `validate.test.ts`'s own "a valid example of every catalog type validates" caught it immediately). Fixed the SAME way `kiln.steer`'s own `entries` array already solves this for a steering message: the turn's own text lives in a new, minimal `kiln.roadmap-session` document (append-only, keyed by `sessionId`), and the event instead carries `turnRef`/`turnDigest` (`contentPair("turn")`, the same pair `walk.returned`'s `noteRef`/`noteDigest` already uses) — a new `RefLocator` kind, `roadmap-session:<sessionId>#<index>`.

```ts
// kiln.roadmap-session, keyed by sessionId — append-only, oldest first
interface RoadmapSessionDocData { turns?: { text: string; by?: string; at: number }[] }
```

Three new event types (`contracts/src/events/catalog/roadmap.ts`), each committed by the mechanism research.md names, each naming only facts/references:

```ts
// committed by a planner step (schedulePlannerUnit, research.md R5) — a NEW output shape, not a Draft
type RoadmapPlannerAsked = { type: "roadmap.planner-asked"; data: { sessionId: string; citesBriefEntries: string[]; turnRef: string; turnDigest: string; draftId?: string } };

// committed ONLY for a synthesis question (research.md R6); a record-answered-template question commits nothing (r18 FR-043, unchanged)
type RoadmapSynthesisAnswered = { type: "roadmap.synthesis-answered"; data: { sessionId: string; askedBy: string; turnRef: string; turnDigest: string } };

// committed when an alternative roadmap is requested, before its own planner step runs (FR-012)
type RoadmapAlternativeRequested = { type: "roadmap.alternative-requested"; data: { sessionId: string; requestedBy: string; estimatedUnits: number; turnRef: string; turnDigest: string } };
```

**Relationships**: read back, in event order, interleaved with `director.draft-created`/`director.proposal-decided`/direct-edit events for the same factory, as the "shaping session" a person reads as a conversation (FR-010/013) — no session-lifecycle state exists anywhere (Clarifications); this IS the whole of what a "session" is. A turn's own text is read by resolving its `turnRef` against `kiln.roadmap-session`, the same two-step read `move.committed`'s `noteRef` already requires.

## State transitions summary

- **Roadmap row**: created (`origin` set once) → edited directly (`lastChangedBy`/`pinned`/`content` change, new version) → proposed-against (no row change yet) → accepted (content changes, new version) or rejected (no change, proposal recorded decided).
- **Roadmap version**: created → checked (pass/fail, synchronously, same commit) → either superseded by a later version (always) or named by a gate0 brief (if passing and current when a brief is assembled) → (optionally) approved at gate0 — approval does not end versioning; the next edit after an approval produces the next version exactly as before (FR-043).
- **Proposal** (§4): pending → accepted or rejected — r18's existing, unmodified transition, now against a real `roadmap-row:<id>` target.

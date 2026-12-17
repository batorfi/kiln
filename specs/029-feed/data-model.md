# Data Model: The Feed

This row's own state lives entirely in the workshop's own store (`WorkshopStore`, `packages/workshop/src/
store.ts`), beside the already-existing factory registry/worktree/overlap/health tables (research.md R2) — never
inside any one factory's own durable Pi store, and never a new `kiln.*` document type in that store's own sense.

## §1. `feed_item` — one captured thing, kept untouched

| Field | Type | Notes |
|---|---|---|
| `id` | `string` (uuid7) | the item's own id, used as its content directory name (§5) |
| `kind` | `"text" \| "link" \| "screenshot" \| "file" \| "voice" \| "ticket" \| "folder"` | detected at capture, never inferred later |
| `contentHash` | `string` | hash of the raw content; a second feed of the same hash adds a row to a `feed_capture` join table (§1a) rather than a new item |
| `source` | `string` | `"web"` or `"cli"` (FR-006/FR-053: no other surface exists yet) |
| `capturedAt` | `number` (ms epoch) | |
| `secretFlagged` | `boolean` | `findSecretLike` (research.md R6-adjacent reuse) matched on capture — never blocks capture, forces local-only sorting (FR-003) |
| `state` | `"sorting-soon" \| "waiting" \| "could-not-be-sorted" \| "withdrawn"` | the-feed.md §8's own state words, minus `"kept as a note"`/`"dismissed"` (row r54's own states; not reachable in this row) |
| `sortFailReason` | `string \| null` | set only when `state = "could-not-be-sorted"` |
| `currentVersion` | `number` | starts at 1; `FR-002`'s "an edit creates a new version" increments it (§1b) |

**Validation**: `kind` is set once, at capture, from the capture surface's own detected MIME/extension — never
guessed by the sorting unit. `state` only ever transitions `sorting-soon → waiting`, `sorting-soon →
could-not-be-sorted`, or `could-not-be-sorted → waiting` (a person re-triggers sorting by hand, FR-014) —
never `waiting → sorting-soon` on its own.

### §1a. `feed_capture` — every time the same content was fed

| Field | Type | Notes |
|---|---|---|
| `itemId` | `string` | references `feed_item.id` |
| `capturedAt` | `number` | |
| `source` | `string` | |

One row per feed of the same `contentHash` (FR-004) — the first row's own `capturedAt`/`source` match
`feed_item`'s own fields exactly; a second (or later) feed of the same content adds a row here, not a new item.

### §1b. `feed_version` — an edited item's prior content

| Field | Type | Notes |
|---|---|---|
| `itemId` | `string` | |
| `version` | `number` | |
| `contentHash` | `string` | the hash as of this version |
| `editedAt` | `number` | |

FR-002's "an edit creates a new version, never overwrites the prior one" — the prior version's own raw content
file (§5) is kept, named by its own `(itemId, version)` pair.

## §2. `feed_proposal` — the labelled, checked draft

| Field | Type | Notes |
|---|---|---|
| `itemId` | `string` | one row per item (a re-sort replaces this row, never appends a second) |
| `gist` | `string` | |
| `findings` | `string` (JSON) | mentioned factories/tickets/overlap, as the sorting unit's own output names them |
| `destinations` | `string` (JSON array) | each entry: `{destination: <one of the closed list>, target: <gate id \| tier \| step kind \| foundation name \| null>, wording: string}` — checked against the closed list and against each target's own existence (FR-012) before this row is ever written; a rejected output never reaches this table — the item's own `feed_item.state` becomes `could-not-be-sorted` instead |
| `sortedAt` | `number` | |
| `model` | `string` | which model ran the sorting unit, for the same audit reason `keeper.ts`'s own output carries one |

**Validation (FR-012)**: before this row is written, every entry in `destinations` is checked: its own
`destination` value is one of the six closed-list values, and its `target` (a gate id, a roadmap, a step kind, or
a foundation name) is confirmed to still exist. Any entry that fails either check causes the WHOLE proposal to
be rejected — `feed_item.state` becomes `could-not-be-sorted`, `sortFailReason` names which check failed, and no
`feed_proposal` row is written at all (a half-trustworthy draft is not shown in part).

## §3. `feed_routing` — a person's own recorded choice

| Field | Type | Notes |
|---|---|---|
| `id` | `string` (uuid7) | |
| `itemId` | `string` | |
| `destination` | one of the closed list | |
| `target` | `string \| null` | the gate id / tier / step kind / foundation name this routing actually resolved to |
| `routedBy` | `string` | the actor |
| `routedAt` | `number` | |
| `state` | `"active" \| "taken-back" \| "consumed" \| "withdrawn"` | `"consumed"`: the target itself was fully used (e.g. the knowledge page was filed, the gate settled with the evidence present); `"withdrawn"`: the target disappeared before being consumed (FR-033) |
| `unroutedAt` | `number \| null` | set when `state` becomes `"taken-back"` |

**Validation (FR-027)**: a new `feed_routing` row for `(itemId, destination)` is refused while an `"active"` row
for that same pair already exists — a destination is routed once at a time per item.

## §4. Events — the same `events.jsonl` the registry and health telemetry already write to

Committed via a new, free-function wrapper module (`packages/workshop/src/feed-events.ts`, mirroring
`health-telemetry.ts`'s own `commit` helper exactly — `appendEvent(join(hostDir, EVENTS_LOG_NAME), {type,
subject, actor, data}, now)`), never as a `WorkshopStore` method (research.md R2):

| Event | `subject` | `data` | When |
|---|---|---|---|
| `feed.captured` | `feed:<itemId>` | `{itemId, kind, contentHash, source, secretFlagged}` | a `feed_item` row is inserted |
| `feed.sorted` | `feed:<itemId>` | `{itemId, gist, destinations}` | a `feed_proposal` row is written |
| `feed.sort-failed` | `feed:<itemId>` | `{itemId, reason}` | sorting fails or a proposal is rejected (§2) |
| `feed.routed` | `feed:<itemId>` | `{itemId, destination, target, actor}` | a `feed_routing` row is inserted |
| `feed.unrouted` | `feed:<itemId>` | `{itemId, destination, actor}` | a `feed_routing` row's `state` becomes `"taken-back"` |

Every event names its own actor (`"system"` for `captured`/`sorted`/`sort-failed`, the routing person for
`routed`/`unrouted`) — the same discipline every other workshop-level event already follows (constitution
Principle VII).

## §5. Raw content storage — files, not SQLite

An item's own raw content lives at `<hostDir>/feed/<itemId>/original.<ext>` (plus an `extracted.txt` sidecar
when intake extraction succeeds, research.md R6) — `hostDir` being the same directory `workshop.sqlite`/
`events.jsonl` already live in. Never inside a SQLite column, never inside the event log, which carries only
`contentHash` and metadata (the-feed.md §12's own rule, matched exactly).

## §6. The three new, narrow mechanisms outside `WorkshopStore`

| Mechanism | Lives in | Shape |
|---|---|---|
| **Roadmap input** | `packages/director/src/roadmap/session.ts` (existing file, extended) | appends one labelled plain-text line (`"from your feed: <gist> (<link>)"`) to the existing roadmap brief's `pointers: string[]` field (research.md R5) — no schema change |
| **Gate evidence** | `packages/durable/src/gate/feed-evidence.ts` (new, small file) | a new, additive fact — `{gateId, itemId, attachedBy, attachedAt}` — appended to a gate's own document (`packages/durable/src/gate/documents.ts`'s existing evidence-grants convention, same append-only shape, research.md R3), surfaced in that gate's own brief's evidence part only |
| **Suggestion** | wherever `NeedsYouItem` is assembled (`packages/durable/src/types.ts` + its assembler) | a new `"worth-knowing"` entry, `{itemId, target: "constitution" \| "charter" \| "design-system"}`, read from `feed_routing` rows targeting `"suggestion"` (research.md R4) |
| **Knowledge page** | reuses the existing keeper-unit round trip unmodified (`packages/knowledge/src/keeper.ts`) | role `"keeper"`, operation `"ingest"`, the item's own content (plus extracted text, if any) as the unit's `inputs` |
| **Question for a step** | reuses the existing `inputs: string[]` field unmodified (same mechanism `scheduleKeeperUnit`/`schedulePlannerUnit` already use) | the fed item's own gist is held in `feed_routing` (`state: "active"`, `target: <step kind>`) until a step of that kind is next scheduled, then appended, labelled, to that step's own `inputs` |
| **Not now** | no mechanism at all | `feed_item.state` stays `"waiting"`; no `feed_routing` row is ever created for this choice |

## §7. Screen wiring (no new entity — an existing screen's data source, replaced)

`kiln/packages/web/public/data/s19-feed.js` (r57's own fixture module) is replaced by a real data-source module,
per r57's own `contracts/data-source-module.md` convention, reading `feed_item`/`feed_proposal`/`feed_routing`
through the existing web front door's channel. `s19-feed.html`'s own markup is unchanged (FR-040); a proposal
action belonging to a destination this row does not build (`"Feature candidate"`, `"Keep as note"`) is rendered
exactly as r57 left it, but its handler is a no-op until row r54 ships (FR-041).

## Out of scope — confirmed, not merely omitted

No change to any factory's own durable Pi store, event stream, or `kiln.*` document type (constitution Principle
XI). No new OCR/speech-to-text dependency (research.md R6). No editor-integration code (research.md R7). No
team-aware owner routing (research.md R4). No `"feature candidate"` or `"keep as a note"` destination, no team
sharing, no watched-inbox folder — all four stay row r54's own scope (FR-050).

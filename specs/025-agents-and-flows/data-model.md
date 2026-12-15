# Data Model: Agents and flows (r26)

Three kinds of new state: files a person writes by hand under `kiln.config/` (gates, flows — the same
"configuration as files" discipline r17 already established for roles); loaded, in-memory shapes those files
parse into, extending types `packages/contracts/src/flow/types.ts` already reserves for this row (research.md
R1); and one new kind of record, the try-run, kept in the workshop's own store (r25's `kiln.host/`) rather than
any one factory's. No existing document, event, or channel op is removed or renamed.

## §1 — Gate definition file (`kiln.config/gates/<id>.md`, FLOW-4)

A markdown file: YAML frontmatter plus a body (the author's own instructions, the same shape r17's
`kiln.config/agents/<role>.md` already uses).

| Frontmatter field | Type | Notes |
|---|---|---|
| `id` | string | the gate's key once loaded; must not collide with a built-in `GateKey` |
| `name` | string | |
| `question` | string | |
| `phase` | `"contract" \| "build-and-prove" \| "release"` | never `"program"` — only the Roadmap gate is that phase |
| `after` | string | an existing gate's key (built-in or another added gate already in the same flow); validated by R3's cycle check |
| `artifact` | string | optional — human-only gates (no author) may omit it |
| `author` | string | optional; a role name from `kiln.config/agents/` |
| `judges` | string[] | optional; role names, each checked strongest-tier by the widened `FlowRoster` (research.md R11) |
| `moves` | object | keyed by move kind from the closed set; each value is a label and, for corrective kinds, whether a note is required |
| `delegable` | `"never"` | this row never allows `"default"`/`"explicit"` on an added gate — constitution-level arming stays Specification-only, and a non-arming added gate still needs an explicit stance, kept conservative until a later row's own text asks for more |
| `hold_lane` | boolean | optional |
| `applies_when` | object | `paths`, `labels` (existing shape) plus, for added gates only, the new generic diff predicates (research.md R4) |
| `team_required` | object | optional; `paths`/`labels` — marks this gate as not droppable from a matching flow (research.md R2/R3) |
| `deciders` | `"any"` \| string[] | |
| `brief.emphasis` | string[] | |
| `version` | integer | bumped by hand-editing the file; every prior version is kept in git history, never deleted, same discipline as an agent role file |

**Loaded shape**: parses directly onto `GateDefinition` (`contracts/src/flow/types.ts`) with `origin: "added"`,
`after` set from the frontmatter, and a new, OPTIONAL `teamRequired?: { paths?: readonly string[]; labels?:
readonly string[] }` field this row adds to that same interface (research.md R2).

## §2 — Flow definition file (`kiln.config/flows/<name>.yaml`, FLOW-5)

```yaml
# kiln.config/flows/security-sensitive.yaml
extends: standard
no_triage_skip: true
add:
  - threat-model
  - security-review
version: 1
```

| Field | Type | Notes |
|---|---|---|
| `extends` | `"standard"` | the only legal value this row ships; a flow always starts from the built-in v2 flow, never from another custom flow (keeps the cycle/placement reasoning in R1/R3 one level deep) |
| `no_triage_skip` | boolean | optional; stricter than the default, never looser (FLOW-5) |
| `add` | string[] | gate ids from `kiln.config/gates/`, each already checked on its own (§1) before a flow may reference it |
| `version` | integer | pinned per feature at admission (research.md R5/R6); bumped by hand-editing |

**Loaded shape**: a `FlowDefinition` (`contracts/src/flow/types.ts`) whose `gates` array is the built-in v2's own
twelve gates (unchanged, in order) plus the named added gates spliced in at their own `after` placement — exactly
the shape `validateFlow` already expects (research.md R1).

## §3 — `FlowRef`: how a feature's pinned flow is actually named (research.md R5)

```ts
type FlowRef =
  | { kind: "builtin"; version: "v1" | "v2" }
  | { kind: "custom"; name: string; version: number };
```

Stored wherever a feature's flow identifier already lives today (replacing the bare `"v1" | "v2"` string with this
richer, backward-compatible shape — a `"builtin"` ref reads identically to today's string for every EXISTING
record, per FR-012's own already-settled "the flow a RECORD that names none was made under is v1"). Recorded once,
at admission, on the same event the Roadmap gate already commits; every later gate event for that feature carries
the SAME `FlowRef` plus that specific gate's own `version` (FR-023).

## §4 — Try-run record (FLOW-8, CFG-7)

Kept in the workshop's own store (`kiln.host/`, r25), never a factory's:

| Field | Type | Notes |
|---|---|---|
| `tryRunId` | string | |
| `gate` | string | a `GateKey`, built-in or added |
| `roleVersions` | object | the author's and each judge's role name → version tried |
| `factoryId` | string | which factory's own feature was replayed |
| `feature` | string | the feature key replayed against |
| `actor` | string | who launched it |
| `brief` | object | the replay's own gate brief — the same ten-part shape a real gate brief has, stored so the Agents screen (§5) and a later `kiln gates try` re-read can both show it without re-running the replay |
| `occurredAt` | number | |

**Committed as**: one `agent.try_run` event (research.md R9), `contracts/src/events/catalog/config.ts`, alongside
the existing `agent.version-changed`.

## §5 — Agents screen read model (S12, research.md R10)

A read-only projection `server/src/agents.ts` builds from `kiln.config/agents/*.md`'s current parse (r17's
existing `read.ts`) plus every role's recorded version history (existing `agent.version-changed` events) plus
every try-run on record for that role (§4):

| Field | Type | Notes |
|---|---|---|
| `role` | string | |
| `kind` | `"producer" \| "judge"` | from the role file itself (r17) |
| `currentVersion` | integer | |
| `tier` | string | from `tiers.yaml`, unchanged |
| `versionHistory` | `{ version: integer; changedAt: number; tried: boolean }[]` | `tried` is true once at least one `agent.try_run` names that version — the same fact FR-030's refusal checks before a judge version applies |

## §6 — Extended `GateDefinition` and `FlowDefinition` fields (summary)

| Type | New field | Purpose |
|---|---|---|
| `GateDefinition` | `teamRequired?: { paths?; labels? }` | §1 — FLOW-5's team-required marker, checked by `validateFlow` (research.md R3) |
| `FlowDefinition` | (none new — `gates` already accepts `origin: "added"` entries, research.md R1) | |
| `AppliesWhen`-sibling `DiffFacts` | `dependencyChanged`, `lockfileChanged`, `fileTypesChanged`, `sizeExceeds` | §1/research.md R4 — added-gate diff predicates, computed by a real check, never an LLM |

No existing field changes shape or meaning; every addition is optional and ignored by every pre-r26 record and
caller, the same additive discipline r14, r17, r23, r24, and r25 each already followed for their own extensions.

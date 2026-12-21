# Data Model: First run

Entities below extend spec.md's own Key Entities with concrete fields, derived from the Functional Requirements and research.md's own decisions. None of this is new storage infrastructure — every entity lives in a plain file (YAML/Markdown/JSON) or an existing SQLite store, per the "everything is files" / "configuration is code" principles.

## 1. SetupState (`kiln.config/setup.yaml` — new file)

The one new file this row adds to `kiln.config/`'s existing shape. Exists from the moment step 1 starts; the authoritative *record* of what happened is the workshop's own event stream once it exists (research.md R8) — this file is setup's own working memory, letting steps 1-2 survive an interruption before any store exists to record them, and letting any step answer "is this done, and what did the engineer pick" without replaying the whole event stream.

| Field | Type | Notes |
|---|---|---|
| `version` | string | schema version of this file, for a future migration (not this row's own concern — research R9) |
| `steps.machine` | `{status, completedAt?, measured?}` | `status`: `pending \| done`; `measured` holds the last `MachineReport` (§2) |
| `steps.models` | `{status, completedAt?, bindings?}` | `bindings`: list of `ModelBinding` (§12) written to `tiers.yaml` |
| `steps.workshopStorage` | `{status, completedAt?, kilnHome?}` | `kilnHome`: the `KilnHome` (§3) chosen |
| `steps.firstFactory` | `{status, completedAt?, factoryId?}` | the `FirstFactory` (§5) this step created |
| `steps.knowledge` | `{status, completedAt?, sourcesTicked?, ingestStatus?}` | `ingestStatus`: `not_started \| running \| done` |
| `steps.firstRoadmap` | `{status, completedAt?, draftVersion?}` | `draftVersion`: the checked roadmap version id |
| `steps.team` | `{status: "reachable"}` | fixed value — never progresses past this; `kiln team` (r38) owns anything further |

**Validation**: `status` only ever moves `pending → done`; `kiln init --step <name>` resets one step back to `pending` without touching any other step's own field, and without deleting any artifact that step already wrote (FR-003) — the re-run simply re-offers that step's own choices.

## 2. MachineReport (`kiln doctor`'s own output; not persisted beyond the latest run in `setup.yaml`)

| Field | Type | Notes |
|---|---|---|
| `checks` | `Check[]` | one entry per FR-010 item: hardware, ollama, git, node, specify, uv, python, network, (local-only hosts only) ollama-cloud-off |
| `recommendation` | `{maxFactories, modelSizeHint, memoryBudgetGB, concurrency}` | derived from `checks`, never hardcoded (FR-012) |

**Check**: `{name, status: "pass" | "fail" | "info", detail, fixHint?}`. `status: "fail"` on git or Node is blocking (FR-014); every other `fail` is informational and does not stop setup.

## 3. KilnHome

| Field | Type | Notes |
|---|---|---|
| `rootPath` | path | default `~/kiln/`, confirmable before creation (FR-032) |
| `configDir` / `factoriesDir` / `workshopDir` / `notebookDir` / `archiveDir` | path | the fixed sub-layout first-run.md §7 names |
| `diskBudgetGB` | number | warns at 80%, never auto-deletes (FR-033/034) |
| `backupsEnabled` | boolean | off by default |
| `backupLocation` | path? | only when `backupsEnabled` |
| `retentionDefaults` | `{record: "permanent", telemetryDays: 90, archivedTranscripts: "until removed"}` | first-run.md §7's own stated defaults |

## 4. WorkshopOwnerKey

| Field | Type | Notes |
|---|---|---|
| `keyId` | string | |
| `publicKey` | string | |
| `privateKeyPath` | path | **outside** `kiln.config/` — the OS user's own config directory, never git-tracked (FR-030, SC-006) |
| `algorithm` | `"ed25519"` | reuses `#team/keys.ts` as-is (research.md, spec Assumptions) |
| `createdAt` | timestamp | |

## 5. FirstFactory

| Field | Type | Notes |
|---|---|---|
| `factoryId` | string | |
| `repoSource` | `{kind: "local-clone" \| "remote-clone" \| "new-empty", pathOrUrl}` | FR-040 |
| `worktreePath` | path | the KILN-managed worktree; never the person's own clone |
| `profile` | `"local-only" \| "remote-capable"` | chosen, not defaulted (FR-041, Clarification) |
| `providerRef` | string? | only set when `profile === "remote-capable"`; names a `providers/*.yaml` entry |
| `flow` | `"standard"` | fixed for this row — no alternate flow offered at setup |
| `storePath` | path | the factory's own SQLite store, created by `openFactory` |

**Validation**: `profile === "remote-capable"` requires `providerRef` to resolve to a `providers/*.yaml` entry whose `credentials` field is non-empty (R5); a `FirstFactory` is never created with `profile` unset.

## 6. SpecKitAdoptionRecord

| Field | Type | Notes |
|---|---|---|
| `outcome` | `"adopted" \| "upgrade-pending" \| "added"` | the three cases FR-043/044/045 distinguish |
| `specifyVersion` | string | |
| `integration` | `"pi"` | KILN never touches another agent's own integration (FR-046) |
| `templateDiffs` | `{file, change}[]` | populated only for `upgrade-pending` or `added` |
| `featureNumbering` | `"sequential" \| "timestamp"` | read from `.specify/init-options.json` when adopting |
| `existingFeatures` | `string[]` | `specs/NNN-name` directories found, listed as history (FR-043) |

**State transition**: `upgrade-pending` requires the engineer's explicit approval before any template file is actually written; until then the factory exists but is read-only for Spec Kit purposes (FR-044).

## 7. Constitution

| Field | Type | Notes |
|---|---|---|
| `sourcePath` | `".specify/memory/constitution.md"` | fixed |
| `origin` | `"adopted" \| "drafted"` | FR-047 |
| `principles` | `{text, citedFrom?}[]` | `citedFrom` populated only when `origin === "drafted"` |
| `version` | string | |
| `approvedBy` | string | the engineer's own identity — never a model (Constitution Principle I) |
| `approvedAt` | timestamp | |

**Validation**: `approvedBy`/`approvedAt` must both be set before `FirstRoadmapDraft` (§11) can exist (FR-047).

## 8. ExperienceCharter / DesignSystem

Same shape for both, since FR-080/FR-081 treat them identically except for ordering (charter before design system):

| Field | Type | Notes |
|---|---|---|
| `offered` | boolean | only `true` when the repository has an interface |
| `accepted` | boolean | the engineer's own choice; `false` leaves the artifact absent, not failed (FR-082) |
| `origin` | `"drafted" \| "discovered-confirmed" \| "adopted"` | |
| `sourcePath` | path? | `.specify/memory/experience-charter.md` or `.specify/memory/design-system/`, only when `accepted` |
| `version` | string? | |
| `approvedBy` | `"workshop-owner-as-decider"` | fixed, per Clarification — no separate named-owner field exists at first run |
| `approvedAt` | timestamp? | |

## 9. KnowledgeSource

| Field | Type | Notes |
|---|---|---|
| `path` | path | repository-relative |
| `kind` | `"readme" \| "docs" \| "adr" \| "changelog" \| "arch-notes" \| "contributing" \| "constitution" \| "specs-feature"` | never `"source-code"` — explicitly excluded (FR-060) |
| `sizeBytes` | number | shown to the engineer before ticking |
| `ticked` | boolean | the engineer's own choice |

## 10. WikiIngestRun

| Field | Type | Notes |
|---|---|---|
| `sourcesTicked` | `path[]` | the `KnowledgeSource`s selected |
| `status` | `"running" \| "done"` | runs on the lane, one source at a time (FR-061) |
| `pagesProduced` | `path[]` | first `index.md` + overview/concept pages, each citing its own source |
| `startedAt` / `completedAt` | timestamp | |

## 11. FirstRoadmapDraft

| Field | Type | Notes |
|---|---|---|
| `input` | `{goal?, mustHaves?, constraints?, orderPreferences?, fromOpenIssues: boolean}` | exactly one of `goal` or `fromOpenIssues` drives the draft (FR-070) |
| `features` | `Feature[]` | **length constraint: 2 ≤ length ≤ 4** (FR-071) |
| `version` | string | a real, checked roadmap version id — same mechanism every later roadmap version uses |
| `editedAt` | timestamp? | set whenever the engineer edits/reorders/pins (FR-072) |

**Feature**: `{title, readinessNote, answeredInputs: string[]}`.

**Validation**: `Constitution.approvedBy` must be set before a `FirstRoadmapDraft` can be created (FR-047); every edit produces a new, re-checked `version` before it becomes the one the gate opens against (FR-072).

## 12. ModelBinding

| Field | Type | Notes |
|---|---|---|
| `role` | string | e.g. `work`, `judge` |
| `modelId` | string | |
| `tier` | string | |
| `locality` | `"local" \| "remote"` | mirrors `FirstFactory.profile` for the bound role |
| `checkedCapabilities` | `string[]` | subset of `tool-calling`, `streaming`, `context-size`, `tokens-per-sec`, whichever the role needs |
| `checkedAt` | timestamp | |

**Validation**: no `ModelBinding` with `role: "judge"` exists unless it is bound to the strongest model checked so far (FR-023); a model failing a capability its role needs is never written as a binding for that role (FR-022).

## 13. ProviderCredentialRef (remote-capable path only)

| Field | Type | Notes |
|---|---|---|
| `providerName` | string | names a `providers/<name>.yaml` entry |
| `credentialPointer` | string | one of: an environment variable name, a file path, or `keychain:<name>` — **never** a raw secret value (R5) |
| `costNote` | string | shown to the engineer before the choice is confirmed (FR-025) |

## 14. DemoFactory

| Field | Type | Notes |
|---|---|---|
| `downloaded` | boolean | only `true` on explicit request — never bundled (first-run.md §15, already decided) |
| `downloadedAt` | timestamp? | |
| `readOnly` | `true` | fixed — nothing in it is ever a real decision (FR-074) |

## Relationships

```text
SetupState 1--1 MachineReport (latest)
SetupState 1--1 KilnHome
SetupState 1--1 FirstFactory
FirstFactory 1--1 SpecKitAdoptionRecord
FirstFactory 1--1 Constitution
FirstFactory 1--0..1 ExperienceCharter
FirstFactory 1--0..1 DesignSystem
FirstFactory 1--many KnowledgeSource
KnowledgeSource many--1 WikiIngestRun
FirstFactory 1--1 FirstRoadmapDraft (once constitution approved)
FirstFactory 1--many ModelBinding
ModelBinding 0..1--1 ProviderCredentialRef (only when locality = "remote")
```

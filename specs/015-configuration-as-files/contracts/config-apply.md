# Contract: applying a configuration change (`cli/src/config-commands.ts`, `durable/src/commands.ts`)

**Spec**: FR-040 … FR-043 · **PRD**: CFG-4, CFG-8 · **Research**: R4, R5, R6, R10

Types and signatures only. `config-commands.ts` lives in `cli/src/` (already permitted to import `durable`, `lane`, `workers`) and is the **only** writer of `kiln.config-blob/<sha256>` and the **only** committer of `config.changed`/`agent.version-changed`. It is reached from `kiln check config --apply --by <actor> --store <dir>`; without `--apply` the command is exactly `config-check.md`'s dry-run, no store touched.

```ts
// cli/src/config-commands.ts — as built (Phase 7/T041): one call scans and applies every changed file under
// `dir`, not one file at a time. `s`/`ApplyRequest` below were this contract's own draft signature before
// implementation; `storeDir`/`dir` are plain strings because the writer (`durable/src/admin.ts`'s
// `openAdminWriter`, R17) is opened fresh per file inside this call, not passed in by the caller.
interface ApplyResult { applied: { file: string; event: string }[] }
// `applied` (R25, found during code review): files from this SAME call already committed durably before a
// LATER file's refusal — the per-file commit loop is not atomic (each file is its own independent
// `runCommand` transaction), so a refusal partway through does not roll back what already happened. Absent
// when the refusal happened before any commit at all (the whole-tree checkConfig gate, or the version-bump
// pre-check).
interface ApplyRefusal { refused: { code: string; file?: string; detail: string }[]; applied?: { file: string; event: string }[] }
function applyConfigChange(storeDir: string, dir: string, actor: string): Promise<ApplyResult | ApplyRefusal>;
```

## The sequence

1. Read `req.file`'s current bytes from disk (the working tree's `kiln.config/`, already git-tracked — constitution VIII, K1 "files first").
2. Run `checkConfig(KILN_CONFIG_DIR)` (config-check.md) against the **whole tree**, not just `req.file` — FR-031's all-or-nothing: a bundled change to two files where only one is valid applies **neither**.
3. If the check fails: print the failures (same `render()` shape `main.ts` already uses for every other `kiln check`), commit nothing, exit non-zero. No `config.changed` event, no blob write (FR-031, FR-030).
4. If the check passes: compute `afterDigest = sha256(content)`; look up (by reading the record, not the file) whether `req.file` has a prior `config.changed`/`agent.version-changed` event — if so, its `afterDigest` becomes this call's `beforeDigest`/`beforeRef`; if not, `before*` fields are omitted (data-model.md §7 — a brand-new file).
5. Call `runCommand(s, key, kind, { file: req.file, afterDigest }, effect, req.actor)` where `kind`/`effect` are chosen by `req.file`'s own shape:
   - `req.file` matches `agents/<role>.md`: `kind = "agent.version-changed"`; `effect(tx)` writes the `kiln.config-blob/<afterDigest>` document (if not already present — R10's write-once), then `appendEvent(tx, { type: "agent.version-changed", data: { role, fromVersion, toVersion, beforeRef?, beforeDigest?, afterRef, afterDigest }, actor: req.actor, ... })`.
   - otherwise: `kind = "config.apply"`; `effect(tx)` writes the blob the same way, then `appendEvent(tx, { type: "config.changed", data: { file: req.file, actor: req.actor, beforeRef?, beforeDigest?, afterRef, afterDigest }, ... })`.
6. `key` is deterministic from `(req.file, afterDigest)` — applying the *same* file content twice (a repeated `--apply` with nothing changed on disk since) is a `runCommand` `"repeat"`, not a second event (R4); applying *different* content under a key already used for different content is a `"key-conflict"`, refused by name — the same race discipline r13/r15 already guarantee for every other command.

**Correction (R26, found during code review):** `key` as actually built also names the TRANSITION (`:from:<fromVersion-or-beforeDigest, or "none">`), not only the destination content/version as this contract originally said. Without it, reverting a file back to byte-identical earlier content (or a role back to a version it already held) reproduces an earlier commit's exact key+request, so `runCommand` reports `"repeat"` and the revert would be silently never recorded — the opposite of FR-040's own guarantee. Naming what the change moves FROM, not just what it moves TO, keeps a genuine later revert distinguishable from an accidental retry of the same attempt.

## Next-step timing (FR-041, User Story 4)

`applyConfigChange` commits through `runCommand`, via `durable/src/admin.ts`'s ownerless writer (R17) — a SEPARATE SQLite connection from the live `kiln owner` process, not the owner's own connection. It does **not** touch any running task's own checkpoint or in-flight state. A step already executing (`durable/src/tasks/unit.ts`'s `work` phase, mid-`runTurn`) resolved its role/tier/model once, at the moment it started (`workers/src/config-roster.ts`'s `bindConversationRole`, called at step start, not re-read per round) — so a `config.changed` commit landing mid-step changes nothing about that step's own in-flight binding, by the same construction r16's `kiln-provider.ts` already uses for a lease held across multiple conversation rounds.

**Correction (R18, found during implementation, Phase 7/T043):** this contract originally assumed the owner's in-memory `ParsedConfig` would refresh via "a transactional backbone consumer, r15's own mechanism... reused unmodified." That assumption does not hold: a backbone consumer's `apply(tx, events)` only ever fires for a commit the OWNER'S OWN store instance makes (`library/tasks.ts`'s `onAppended`) — never for a commit made through a different connection, which is exactly what `admin.ts`'s writer is. Nothing else in `durable/src` already polls the store for an external reason, so there is no existing mechanism to reuse. The actual mechanism is `cli/src/config-watch.ts`'s `startConfigWatch`: a small, explicit poll (every 250ms, inside `kiln owner`) that reads only the new range of the record since its last check and, on seeing a relevant event, re-runs `loadConfigRoster` to replace `config-roster.ts`'s cache. The **next** step that calls `bindConversationRole` sees the refreshed cache; this is a short-latency (bounded by the poll interval, not instantaneous) "next step sees it" guarantee, not the exact, same-commit one originally assumed.

## Every past version reconstructable (FR-042, User Story 6, Acceptance Scenario 1)

`kiln record show --store <dir> --run <feature>`-style reading (or a dedicated `kiln config history <file>`, a thin read, no new mechanism) walks every `config.changed`/`agent.version-changed` event naming `req.file`, in order, resolving each `afterRef` against `kiln.config-blob/<digest>` — reconstructing every version of the file that was ever applied, without touching git. Nothing is ever deleted: a blob is immutable by construction (R10), and events are never rewritten (constitution VII, unchanged from r13 onward).

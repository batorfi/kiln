# Contract: applying a configuration change (`cli/src/config-commands.ts`, `durable/src/commands.ts`)

**Spec**: FR-040 … FR-043 · **PRD**: CFG-4, CFG-8 · **Research**: R4, R5, R6, R10

Types and signatures only. `config-commands.ts` lives in `cli/src/` (already permitted to import `durable`, `lane`, `workers`) and is the **only** writer of `kiln.config-blob/<sha256>` and the **only** committer of `config.changed`/`agent.version_changed`. It is reached from `kiln check config --apply --by <actor> --store <dir>`; without `--apply` the command is exactly `config-check.md`'s dry-run, no store touched.

```ts
// cli/src/config-commands.ts
interface ApplyRequest {
  file: string;              // path relative to kiln.config/, e.g. "agents/worker.md" or "tiers.yaml"
  actor: string;              // from --by, the existing actor grammar (r15): human@<token>
}
function applyConfigChange(s: Services, req: ApplyRequest): Promise<CommandOutcome<{ committed: boolean }>>;
```

## The sequence

1. Read `req.file`'s current bytes from disk (the working tree's `kiln.config/`, already git-tracked — constitution VIII, K1 "files first").
2. Run `checkConfig(KILN_CONFIG_DIR)` (config-check.md) against the **whole tree**, not just `req.file` — FR-031's all-or-nothing: a bundled change to two files where only one is valid applies **neither**.
3. If the check fails: print the failures (same `render()` shape `main.ts` already uses for every other `kiln check`), commit nothing, exit non-zero. No `config.changed` event, no blob write (FR-031, FR-030).
4. If the check passes: compute `afterDigest = sha256(content)`; look up (by reading the record, not the file) whether `req.file` has a prior `config.changed`/`agent.version_changed` event — if so, its `afterDigest` becomes this call's `beforeDigest`/`beforeRef`; if not, `before*` fields are omitted (data-model.md §7 — a brand-new file).
5. Call `runCommand(s, key, kind, { file: req.file, afterDigest }, effect, req.actor)` where `kind`/`effect` are chosen by `req.file`'s own shape:
   - `req.file` matches `agents/<role>.md`: `kind = "agent.version_changed"`; `effect(tx)` writes the `kiln.config-blob/<afterDigest>` document (if not already present — R10's write-once), then `appendEvent(tx, { type: "agent.version_changed", data: { role, fromVersion, toVersion, beforeRef?, beforeDigest?, afterRef, afterDigest }, actor: req.actor, ... })`.
   - otherwise: `kind = "config.apply"`; `effect(tx)` writes the blob the same way, then `appendEvent(tx, { type: "config.changed", data: { file: req.file, actor: req.actor, beforeRef?, beforeDigest?, afterRef, afterDigest }, ... })`.
6. `key` is deterministic from `(req.file, afterDigest)` — applying the *same* file content twice (a repeated `--apply` with nothing changed on disk since) is a `runCommand` `"repeat"`, not a second event (R4); applying *different* content under a key already used for different content is a `"key-conflict"`, refused by name — the same race discipline r13/r15 already guarantee for every other command.

## Next-step timing (FR-041, User Story 4)

`applyConfigChange` commits through `runCommand`, which commits through `s.store.commit` — a single, ordinary store transaction, exactly like `gate open`/`feature admit`. It does **not** touch any running task's own checkpoint or in-flight state. A step already executing (`durable/src/tasks/unit.ts`'s `work` phase, mid-`runTurn`) resolved its role/tier/model once, at the moment it started (`workers/src/config-roster.ts`'s `bindConversationRole`, called at step start, not re-read per round) — so a `config.changed` commit landing mid-step changes nothing about that step's own in-flight binding, by the same construction r16's `kiln-provider.ts` already uses for a lease held across multiple conversation rounds. The **next** step that calls `bindConversationRole` reads whatever `ParsedConfig` is current at that moment (`kiln owner`'s own config cache, re-read lazily on a committed `config.changed`/`agent.version_changed`/`model.checked` — a transactional backbone consumer, r15's own mechanism, R8 of `specs/013-the-record/research.md`, reused unmodified: the consumer's `apply(tx, events)` refreshes the owner's in-memory `ParsedConfig` in the same commit the event lands in, so "next step sees it" is exact, not eventually-consistent).

## Every past version reconstructable (FR-042, User Story 6, Acceptance Scenario 1)

`kiln record show --store <dir> --run <feature>`-style reading (or a dedicated `kiln config history <file>`, a thin read, no new mechanism) walks every `config.changed`/`agent.version_changed` event naming `req.file`, in order, resolving each `afterRef` against `kiln.config-blob/<digest>` — reconstructing every version of the file that was ever applied, without touching git. Nothing is ever deleted: a blob is immutable by construction (R10), and events are never rewritten (constitution VII, unchanged from r13 onward).

# Implementation Plan: Configuration as files (row r17)

**Branch**: `015-configuration-as-files` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/015-configuration-as-files/spec.md`

## Summary

`kiln.config/` becomes the file-backed source of truth r16's own header already promised: `agents/*.md` (role instructions, tools, replay classification per tool, judged gate, version), `tiers.yaml` (role → tier), `providers/<name>.yaml` (`type: ollama` only this row) and `models.yaml` (the model catalog, its `capabilities` field written only by `kiln check model`). A new, pure, offline parser and validator (`record/src/config/`) reads and schema-checks the tree — reusing `record`'s existing freedom to touch `node:fs` (precedent: `roadmap.ts`) and `contracts`'s existing `isJudge`/`bindRole`/`TierPolicyError` (constitution II) — so `kiln check config` can run through the same statically-registered, durable-free path every other `kiln check` subcommand already runs through. `kiln check model <id>` cannot be that: a real capability probe needs `lane`'s own `residency.probe()` (r16), which transitively pulls in `durable` — so it is a new, dynamically-imported CLI command in the `owner`/`gate`/`feature`-command family, not a `checks/index.ts` entry. Workers' real-conversation path (`workers/src/roster.ts`, provisional since r16's own header) is replaced wholesale by resolving against the same parsed, checked configuration. Every applied change commits exactly one event (`config.changed`, `agent.version_changed`, or `model.checked`) through `durable/src/commands.ts`'s existing `runCommand` — the same one-shot, idempotent, single-writer mechanism every other CLI-triggered state change (gate open, feature admit) already uses; nothing new is invented for "apply." A new pinned dependency, `yaml@2.9.1`, parses both the `.yaml` files and `agents/*.md`'s YAML frontmatter.

## Technical Context

**Language/Version**: TypeScript, Node `^22.19.0 || >=24.1.0` (unchanged from r16)

**Primary Dependencies**: `yaml@2.9.1` (**new this row** — see research.md R1 for why this one, confirmed by reading the installed package, not assumed); `@earendil-works/pi-ai@1.4.0` and `@earendil-works/pi-durable@1.4.0` (already pinned, unchanged — r17 reuses r16's provider and residency machinery, it does not touch `pi-ai`'s request surface itself)

**Storage**: extends the existing `kiln.command` ledger (via `runCommand`, unchanged) and the event record with three new catalog types (`config.changed`, `agent.version_changed`, `model.checked`); adds one new document family, `kiln.config-blob/<sha256>` (content-addressed, write-once — the "before"/"after" text a config-change event's refs point to, per r15's own content-reference discipline, R6 of `specs/013-the-record/research.md`); bumps `unit.started` to catalog schema version 2, adding `roleVersion` (R13), with a proven-lossless `upcast`/`downcast` pair so every pre-r17 event still replays. `kiln.config/` itself is plain files in the repository (constitution VIII: K1 "files first"), not a store document — the store holds the record of changes to it, not the files themselves.

**Testing**: `node tests/run.ts` (default + proof tiers, as r12–r16); a new fixture tree (`fixtures/kiln.config-valid/`, `fixtures/kiln.config-invalid/<case>/`) exercises `checkConfig` against real files on disk, the same way `fixtures/walks/` exercises the record's replay

**Target Platform**: macOS (as the rest of the codebase), loopback-only for `kiln check model`'s real probe

**Project Type**: single Node package tree (`kiln/packages/*`), systems/infrastructure feature — no UI

**Performance Goals**: not latency-bound; `kiln check config` is a one-pass, offline, file-tree validation (bounded by the size of `kiln.config/`, today a handful of files); `kiln check model` is bounded by r16's own probe latency (one real round trip per capability, parallelized — R8 of `specs/014-real-local-workers/research.md`)

**Constraints**: no new network port; `kiln check config`'s own module tree must never import `durable`/`lane`/`workers` (it is reached through the statically-imported `checks/index.ts`, which `kiln check`'s default invocation loads eagerly — `packages/cli/src/main.ts`'s own comment: "`kiln check` must not pull in the durable package"); a judge never binds weaker than `strongest` (constitution II, FR-010/011, unchanged mechanism); an Ollama `:cloud`/`-cloud` tag is never `local` (constitution VIII, FR-023); no secret's value in any file (FR-005); a configuration change never alters a step already running (constitution V's "a missing person never approves" cousin — here, "a running step never has its binding changed under it," FR-041)

**Scale/Scope**: one workshop, one host, the twelve built-in gates' five judges plus one producer (`worker`) get real `agents/<role>.md` files this row (Clarification 2); the other nine producer names stay data-only in `flow/v2.ts`'s roster, validated only as judge-roster membership (`contracts/flow/validate.ts`, unchanged)

**Grounding notes (confirmed by reading the real code and the installed package, not assumed)**:
- `checks/boundaries.json`'s layer table today is `contracts: imports: [], builtins: "none"` / `record: imports: [contracts]` / `durable: imports: [contracts, record]` / `lane: imports: [contracts, record, durable]` / `workers: imports: [contracts, record, lane]` / `checks: imports: [contracts, record]` / `cli: imports: [contracts, record, server, checks, durable, lane, workers]`. `contracts` alone has `builtins: "none"` (`checks/boundaries.ts` line 155: `boundary-contracts-io`); `record` already reads files (`packages/record/src/roadmap.ts`, `log.ts` both import `node:fs`). This is why the new parser lives in `record`, not `contracts`.
- `packages/cli/src/main.ts` dynamically imports `gate-commands.ts`/`record-commands.ts`/`feature-commands.ts` for `owner`/`gate`/`record`/`feature`, with the comment "loaded on demand: `kiln check` must not pull in the durable package (and the library behind it)" — but `check`'s own dispatch (`CHECK_NAMES`, `runChecks`, `checks/index.ts`) is a **static, top-of-file** import. Any check reachable by typing bare `kiln check` must therefore not import `durable`/`lane`, directly or transitively. `kiln check model`'s real probe (through `lane/src/residency.ts`) cannot satisfy this, so it is not a `checks/index.ts` registrant; it is dispatched the same dynamic way `owner`/`gate`/`feature` already are.
- `packages/contracts/src/flow/v2.ts`'s `roster` is `{ judges: ["architecture-critic","design-critic","code-reviewer","ui-reviewer","verifier"], producers: [... 10 names including "worker"] }` — the exact five-plus-one this row's Clarification 2 names.
- `packages/durable/src/commands.ts`'s `runCommand(s, key, kind, request, effect, actor)` is the existing one-shot, idempotent (key→hash, repeat-safe, key-conflict-refused), single-writer command mechanism already used for `gate open`, `feature admit`, etc. — exactly what "apply" (K3, FR-030/031/041) needs, with zero new primitive.
- `packages/contracts/src/events/catalog/builder.ts`'s `contentPair(prefix)` → `{ [prefix+"Ref"]: nonEmpty, [prefix+"Digest"]: hexDigest }` is r15's own established "text lives elsewhere, the event carries a locator and a hash" shape (R6 of r15's research.md) — reused verbatim for `config.changed`'s `beforeRef`/`beforeDigest`/`afterRef`/`afterDigest` rather than inventing a second content-reference convention.
- `npm view yaml dependencies license version` (run during this planning session): `yaml@2.9.1`, license `ISC`, **zero runtime dependencies** (no `dependencies` field at all). `npm view js-yaml dependencies license version`: `js-yaml@5.5.0`, license MIT, one dependency (`argparse@^3.0.3`). A scratch `npm install yaml@2.9.1 --save-exact` confirmed the real lockfile entry: `integrity: "sha512-3NxN8+78OdzbT7C/WjGsyfPAtJaN3FNDsWxv7Y7mcDsT/oOmgW8BpyQQFFBnvZE3j9Y2Sdz1ULFLezL7Eb2yFw=="`. Its exported API (`dist/index.d.ts`) ships `parse`, `parseDocument`, `stringify`, and `YAMLParseError` — enough for both plain `.yaml` files and extracting `agents/*.md`'s frontmatter block, with a named error type to refuse-by-name on malformed YAML (matching every other `kiln check`'s discipline). `yaml` is the choice: fewer sub-dependencies than `js-yaml` (`DEPENDENCIES.md`'s own "one seam per dependency" rigor extends naturally to "fewest transitive packages for the same job").

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Rule | On the hook? | How the design satisfies it |
|---|---|---|
| **I** Author/judge separation | No change | Not touched — this row configures roles, it does not change who authors versus who judges a gate. |
| **II** Judges on the strongest model | **Yes — the row's own first acceptance line** | `kiln check config` refuses, by name, any `tiers.yaml` binding of a judge role (the flow's own five, read from `contracts/src/flow/v2.ts`'s roster, unchanged) to anything but `strongest` (FR-010), and refuses a `strongest` binding whose resolved model fails `kiln check model`'s last recorded capability result for what the role needs (FR-011) — reusing `contracts/src/roles.ts`'s `bindRole`/`TierPolicyError` unmodified, exactly as r16 already did. |
| **III** One lane, sequential | No change | Not touched — the lane and residency mechanics (r16) are unchanged; this row only changes where the role/model names they're handed come from. |
| **IV** Model affinity | No change | Unchanged; `affinity.ts` is not read or written by this row. |
| **V** A missing person never approves | **Yes — extended by analogy** | A configuration change never settles anything on its own: it takes effect for a factory's *next step* only (FR-041); a step already running is unaffected, the same "nothing but a person's or the factory's own committed decision changes an outcome" discipline constitution V already states for gates, now applied to configuration. |
| **VI** Roadmap gate human-only | No change | Not touched. |
| **VII** Everything recorded | **Yes — the row's own second acceptance line** | Every applied change commits exactly one event (`config.changed` / `agent.version_changed` / `model.checked`) naming the file, the actor, and the content before and after (FR-040), via `runCommand`'s existing one-writer, idempotent commit — no new "write without recording" path exists, because there is no second way to apply a change. |
| **VIII** Local by default | **Yes — the row's own fifth user story** | An Ollama `:cloud`/`-cloud` model id is recorded as locality `remote` independent of any check (FR-023, checked by string convention, not guessed); `providers/<name>.yaml` accepts only `type: ollama` this row (FR-003); the network allowlist (`checks/network-allowlist.json`) still excludes `ollama.com`, and nothing in `kiln.config/`'s own files can add to it — only a reviewable code change to the allowlist check itself could (FR-024). |
| **IX** One committed state, no polling | No change | `kiln check config`/`kiln check model` are one-shot, synchronous CLI invocations, not durable tasks; nothing polls. |
| **X** Knowledge is context, never authority | N/A | No knowledge-base interaction in this row. |
| **XI** Factory is portable | No change | `kiln.config/` lives at the repository root, outside any factory's workspace; moving a factory is unaffected. |
| **XII** Workshops are sovereign | No change | Single-workshop scope (spec Assumptions); the team-floor concept (`configuration.md` §9) is explicitly out of scope this row. |

**Gate result: PASS.** No violation needs justification in Complexity Tracking. Rules II, VII and VIII are the row's own stated acceptance lines (User Stories 1, 4, 5) and are exactly where the design's structural guarantees (one parser, one apply path, one locked-down `checks/` import graph) do the real work.

*Re-checked after Phase 1 design below (post-design gate).*

## Project Structure

### Documentation (this feature)

```text
specs/015-configuration-as-files/
├── plan.md                    # this file
├── research.md                # Phase 0 output
├── data-model.md              # Phase 1 output
├── quickstart.md              # Phase 1 output
├── contracts/                 # Phase 1 output
│   ├── config-check.md
│   ├── model-check.md
│   └── config-apply.md
└── tasks.md                   # Phase 2 (/speckit-tasks — not produced here)
```

### Source Code (repository root)

```text
kiln.config/                        # NEW — the configuration tree itself, a sibling of kiln/, specs/, docs/ (spec Assumptions)
├── agents/
│   ├── architecture-critic.md
│   ├── design-critic.md
│   ├── code-reviewer.md
│   ├── ui-reviewer.md
│   ├── verifier.md
│   └── worker.md
├── tiers.yaml
├── providers/
│   └── ollama-local.yaml
└── models.yaml

kiln/packages/
├── contracts/src/
│   └── tools.ts                     # NEW — TOOL_DECLS (name, replaySafe, schema): moved out of workers/src/tools.ts (R11) so record/src/config can check an unknown tool name without workers→record→workers cycling
├── record/src/
│   └── config/                     # NEW — pure, offline: parses and validates kiln.config/, zero durable/lane import
│       ├── read.ts                   # walks kiln.config/, parses .yaml (yaml@2.9.1) and agents/*.md frontmatter+body
│       ├── schema.ts                 # per-file shape validation (required fields, closed objects — FR-002/003/004)
│       ├── judge-tier.ts             # FR-010/011: cross-checks tiers.yaml against contracts' judge roster + models.yaml's recorded capabilities
│       ├── secrets.ts                # FR-005: refuses a file that appears to carry a secret's value, by name
│       ├── locality.ts               # FR-023: the :cloud/-cloud tag rule
│       └── check.ts                  # checkConfig(dir) -> CheckResult — the all-or-nothing, never-vacuous sweep (FR-030/031/032)
├── durable/src/
│   ├── commands.ts                  # UNCHANGED — runCommand reused verbatim for "apply"
│   └── tasks/unit.ts                # unchanged shape; now resolves role/model from kiln.config/ via workers, not PROVISIONAL_ROSTER
├── lane/src/residency.ts            # unchanged — kiln check model's real probe reuses probe() exactly as r16 built it
├── workers/src/
│   ├── roster.ts                     # DELETED — this row's whole reason to exist (spec Provenance)
│   ├── config-roster.ts              # NEW — resolveRole()/bindConversationRole() against record/src/config's parsed tree, replacing roster.ts's provisional table
│   ├── tools.ts                      # reduced to run() implementations only; replaySafe/schema re-exported from contracts/src/tools.ts (R11), not declared here a second time
│   └── provider.ts                   # unchanged — still the one real pi-ai call site
└── cli/src/
    ├── config-commands.ts           # NEW — `kiln check config [--apply --by <actor>]`: dynamically imported only when --apply needs runCommand; the bare check is registered in checks/index.ts
    └── model-commands.ts            # NEW — `kiln check model <id> --store <dir> --by <actor>`: dynamically imported (needs lane's real probe), commits model.checked via runCommand

kiln/checks/
├── index.ts                        # CHECK_NAMES gains "config"; registry.config -> checkConfig(KILN_CONFIG_DIR) (record/src/config/check.ts) — pure, no durable
└── config.ts                       # NEW — thin wrapper, parallel to checks/record.ts
```

**Structure Decision**: the parser/validator is new content in the already-existing `record` package (not a new package) — `record` already has the one property this needs (file I/O without pulling in `durable`) and is already the layer `checks` is allowed to import. `checks/boundaries.json` gains no new layer edge for `kiln check config` (it stays `checks → contracts, record`, unchanged); it gains nothing for `kiln check model` either, because that command is never reached through `checks/index.ts` — it is a `cli`-only dynamic import, exactly like `owner`/`gate`/`feature`, so `cli`'s already-declared `imports: [..., durable, lane, workers]` covers it with no boundary change. `workers/src/roster.ts` is deleted outright (FR-002's own Provenance: "not kept alive beside the new files as a second, unused path").

## Complexity Tracking

*No Constitution Check violations to justify — table omitted.*

---

## Post-design Constitution Check (after Phase 1)

Re-evaluated against the finished `data-model.md` and `contracts/`:

- **II**: `contracts/config-check.md` and `data-model.md §4` make the judge-tier guarantee a property of `checkConfig`'s own return value (a `judge-tier` failure code, never a thrown exception a caller could swallow) — checkable the same way `kiln check config`'s own acceptance scenarios describe it: run once, read the result, nothing applies on a failure.
- **VII**: `contracts/config-apply.md` traces the full path from a passed check to a committed event through the existing `runCommand`, with no new commit primitive — the content-addressed blob store (`data-model.md §6`) is the one new document family, and it is write-once by construction (its key is its own content's hash), so "kept forever" (FR-042) holds structurally, not by convention.
- **VIII**: `contracts/model-check.md` confirms the `:cloud`/`-cloud` rule is checked by `record/src/config/locality.ts` — a pure string-pattern function with no network dependency — independent of whether `kiln check model` has ever run for that id (User Story 5, Acceptance Scenario 2: locality is reported even without a check).
- **No new violation surfaced during design.** Gate result: **PASS**, unchanged from the pre-design check.

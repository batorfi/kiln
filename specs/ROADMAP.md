# ROADMAP.md — the `kiln-v1` firing program · **Roadmap gate: APPROVED (2026-10-22, human@batorfi)**

> **Admitted.** **human@batorfi** approved this program at the **Roadmap gate** (internal id `gate0`) on
> **2026-10-22T12:20:22Z**, as proposed — written from scratch on 2026-10-20 and revised on 2026-10-21 (decisions, team
> space, r42) and 2026-10-22 (r43–r52: explore, Zed, remote judges) and 2026-10-25 (r53 the Feed, in `kiln-v1`, and r54 its remainder, in `kiln-v1.x` — added at human@batorfi's request, queued until the next Roadmap gate) and 2026-10-25 again (the twelve-gate flow of constitution 2.1.0 and the experience charter, design system and interface gates folded into r12, r14, r15, r17, r19, r20, r22, r28–r30, r32 and r43 as `edit-rows` text — at human@batorfi's request, then **approved at the Roadmap gate on 2026-10-25T18:17:27Z** (`gate0.note`, entry 2): no row, dependency or order changed) and 2026-12-08 (r55, the design system wired into the web front door — added at human@batorfi's request, `gate0.note` entry 15, queued right after r22, deps r21, no other row or order changed) and 2026-12-15 (kiln-v1's own scope extended through r37 at human@batorfi's request: r34, r36, r37 and r45 move from kiln-v1.x into kiln-v1, each losing its dependency on r32 — the release row — and gaining a real one instead (r37 now depends on r25/r26; r36 and r45 now depend on r27; r34 gains no new dependency); r33 and r35 follow r45 and r34 respectively, already satisfied through that same chain; r54 follows r35 and additionally becomes a new direct dependency of r32, so the release genuinely waits on it; r32 itself gains r34, r36, r37, r45 and r54 as five new direct dependencies; no row dropped, no existing dependency removed from any row outside this set, kiln-v1.x now 9 rows) and 2026-12-16 (r33 added as a sixth direct dependency of r32, at human@batorfi's request: 2026-12-15's own amendment moved r33 out of `kiln-v1.x` and onto r45, but never made r33 itself gate the release — r32 depended on r45 without depending on what r45 itself was built to lead to; fixed so all five rows human@batorfi named — r45, r33, r36, r37, r54 — actually block the release, not just r33's own four siblings; the table projection below, left stale by 2026-12-15's edit, is also brought into line: r32/r45/r33/r34/r35/r36/r37/r54 lose their stale `kiln-v1.x` phase label and deps column, replaced with the head's own current phase and deps; no row dropped, no dependency removed) and 2026-12-16 again (at human@batorfi's request, the full 19-screen UX of the experience charter — both WEB-3's Must-core and Should-rest screens, and the charter-only, no-PRD-citation screens beyond WEB-3 — is now committed to `kiln-v1`, not left optional or unclaimed: r27 gains the Health screen (S15); r28's already-implied browser flow is made explicit as the First run screen (S11); r33 gains Models & policy (S9); r35 gains Bench (S17, un-deferring `experience-charter.md`'s own prior "no wireframe: deferred" note for it, amended the same day); r36 gains Insights (S16, un-deferring the charter's matching note) and Flows (S13, left unclaimed when r26 closed having built only S12 Agents); r37 gains Hosts (S14); r39 gains Team space (S10) and People (S18); r53 gains an explicit claim to the Feed screen (S19, already functionally implied); and a new row, **r56** ("Knowledge on the web"), claims Knowledge (S8) since its natural owners, r23 and r24, already closed without building it — deps r24, queued right after r24 in the ordering, and a new seventh direct dependency of r32 so it also gates the release; no row dropped, no existing dependency removed, kiln-v1.x unchanged at 9 rows (S0-S7, S9-S19 minus the deferred-no-longer S16/S17 are now ALL kiln-v1's own commitment; only each row's own not-yet-written spec can still narrow this, the same way every spec in this program always could) and 2026-12-16 a third time (at human@batorfi's own request, relaying a separate side-conversation's proposal: a new row, **r57** ("A clickable prototype of the full 19-screen UX"), added for a static, mock-data-only, clickable walkthrough of all 19 charter screens, built against r55's already-approved design-system tokens, so the whole UX concept can be reviewed and signed off independent of when each screen's own real, backend-wired row ships — deps r55 only, queued right after r55 in the ordering, and an eighth direct dependency of r32 so it also gates the release; human@batorfi confirmed, when asked, that this row's markup/CSS is REUSED as each real screen's own row's starting commit, not thrown away once that row ships its real version — noted in r57's own short text and in each of r27/r28/r33/r35/r36/r37/r39/r53/r56's own future implementation, though none of their own roadmap text was changed by this; no row dropped, no existing dependency removed) and 2026-12-16 a fourth time (at human@batorfi's own request: r57 is reframed from a disposable prototype to the real frontend for all 19 screens — its markup/CSS is now written as genuine production code directly in `kiln/packages/web`, following r55's own hand-authored, no-build-step convention, with only the data layer behind a swappable mock interface; r57's own short text and the per-row table are reworded accordingly, dropping "prototype" language; no row, dependency or order changed — this clarifies what r57 builds, it does not add or move anything) and 2026-12-16 a fifth time (at human@batorfi's own request: a new row, **r58** ("Serving the 20-screen frontend through kiln owner"), is added — r57's own research.md R1 explicitly left two things unresolved once any of its 20 static screens goes live: `kiln owner`'s web server has a route for `index.html` alone, nothing for any of r57's 20 per-screen files, yet a screen's own real `fetch(withSecret(path))` wiring cannot run under `file://` at all once it is added; and `index.html`'s own already-real S1 implementation (r19–r55) was never reconciled with r57's separately-authored `s1-workshop-overview.html`. r58 builds that serving mechanism and that reconciliation, touching no screen's own data wiring (that stays each screen-owning row's own job, per r57's own FR-014) — deps r57 only, queued right after r57 in the ordering, and a ninth direct dependency of r32 so it also gates the release; no row dropped, no existing dependency removed) and 2026-12-25 (at human@batorfi's request, **r37**, factories anywhere, leaves `kiln-v1` and follows the release again as a `kiln-v1.x` row, with the Hosts screen (S14) and shared hosts (TEAM-9): r32 no longer depends on it, r37 depends on r32; gate log entry 22) and 2026-12-25 again (at human@batorfi's request, **r61**, the whole of KILN in the browser, joins `kiln-v1` before r44 and r36, and r32 depends on it; gate log entry 23) from the PRD
> ([`docs/prd/kiln-prd.md`](../docs/prd/kiln-prd.md)) and the concept set in [`docs/concepts/`](../docs/concepts). **r12, the admitted first row, closed `done` at PR #2 (merged 2026-10-25T18:34:50Z; gate entry 3); r42, the go/no-go spike, closed `done` at PR #4 (merged 2026-10-26T12:42:41Z; verdict `go`; gate entry 4); r13, the durable core and the gate contract, closed `done` at PR #6 (gate entry 5); r14, gates as data walked headless, closed `done` at PR #7 (gate entry 6); r15, the record, closed `done` at PR #8 (gate entry 7); r16, real local workers, closed `done` at PR #9 (merged 2026-11-03T06:27:40Z; gate entry 8); r17, configuration as files, closed `done` at PR #10 (merged 2026-12-03T05:33:18Z; gate entry 9); r18, the director, closed `done` at PR #11 (merged 2026-12-04T12:00:53Z; gate entry 10); r19, web front door read-only, closed `done` at PR #12 (merged 2026-12-04T18:35:53Z; gate entry 12); r20, gates on the web, closed `done` at PR #13 (merged 2026-12-07T05:59:47Z; gate entry 13); r21, stepping in, closed `done` at PR #14 (merged 2026-12-08T06:02:42Z; gate entry 14); r22, shaping the roadmap together, closed `done` at PR #17 (merged 2026-12-09T09:36:18Z, completing PR #15's incomplete merge; gate entry 16); r55, the design system wired into the web front door, closed `done` at PR #16 (merged 2026-12-09T09:36:44Z; gate entry 17); r23, the factory knowledge base, closed `done` at PR #18 (merged 2026-12-10T08:31:54Z; gate entry 18); r24, implementation knowledge and the workshop wiki, closed `done` at PR #19 (merged 2026-12-12T18:41:33Z; gate entry 19); r25, one workshop several factories, closed `done` at PR #21 (merged 2026-12-14T08:04:56Z; gate entry 20); r26, agents and flows, closed `done` at PR #22 (merged 2026-12-15T10:22:02Z; gate entry 21); r27, health and
> broken guarantees, closed `done` at PR #23 (merged 2026-12-16T07:35:27Z; gate entry 22); r57, the real frontend for the
> full 20-screen UX, closed `done` at PR #24 (merged 2026-12-16T12:31:00Z, merge commit `be70b83`); r58, serving the
> 20-screen frontend through kiln owner, closed `done` at PR #25 (merged 2026-12-17T04:41:49Z, merge commit `b65c54c`);
> r53 is the
> next row in the committed ordering.** Every other row stays `queued` until its own first gate opens; the Roadmap gate re-opens after every merged
> or abandoned feature, where the program can be revised with **approve / revise / reject / edit-rows / add-row / drop-row**.
> The decision and its context are logged in `gate0.note`.
>
> **What it replaces.** The previous approved program — r1–r11, KILN as a Pi extension with a terminal UI — is archived,
> unchanged, at [`specs/archive/ROADMAP-2026-09-kiln-on-pi.md`](./archive/ROADMAP-2026-09-kiln-on-pi.md), with its full
> Gate 0 log. Its closed rows (r1, r2, r3, r7, r8) are the code this program reuses (PRD §10). Row ids here **continue from
> r12**, so every row id stays unique across the repository's history and its `specs/NNN-*` directories; the next Spec Kit
> feature directory is `specs/009-…`.
>
> **Head:** the structured block below is the source of truth, validated by `kiln/schemas/roadmap.schema.json` and
> `kiln/validate/roadmap.ts`. **Table:** a projection of the head for people; the validator does not gate on it.

```json
{
 "deliverable": "kiln-v1 — the new KILN (local web front door on Pi Durable), per docs/prd/kiln-prd.md",
 "owner": "human@batorfi",
 "updated": "2027-01-02T10:15:28Z",
 "rows": [
  {
   "id": "r12",
   "short": "Foundations reset — the new codebase layout (packages: contracts, durable, record, lane, workers, director, server, web, cli, checks), the legacy Pi extension frozen in legacy/, and the keep-list ported with its tests green: the standard flow as versioned data (v1 the first program's ten-gate rail; v2 the twelve-gate flow of constitution 2.1.0, with Experience design and UI review declared conditional) and move kinds, schemas, validators, affinity scheduler, strongest-judge tier policy, the never-vacuous network check; the legacy live-Pi suite skips with a printed reason on a Pi version it has not measured (Pi 1.1.0 today, measured 0.85.1) instead of failing",
   "deps": [],
   "status": "done",
   "spec": "specs/009-kiln-foundations-reset/spec.md",
   "outcome": "@PR#2"
  },
  {
   "id": "r42",
   "short": "Spike: completing a waiting task from outside — a time-boxed go/no-go on the pinned Pi Durable: a move committed from outside the gate task completes its decision task in one atomic commit, keyed exactly-once, first move wins, proven by kill-at-every-step tests; natively, or else an upstream proposal plus the named fallback (a KILN decision table in the same SQLite transaction as the task store, behind the seam); a spike report decides go, go-with-fallback or no-go, and a no-go re-opens the Roadmap gate before r13",
   "deps": [
    "r12"
   ],
   "status": "done",
   "spec": "specs/010-external-completion-spike/spec.md",
   "outcome": "@PR#4"
  },
  {
   "id": "r13",
   "short": "Durable core — the Pi Durable seam and the gate contract: roadmap, row, unit, gate and lane tasks; a move and its gate's completion in one atomic commit, first move wins, no clock settles a gate, headless means waiting; proven by kill-and-resume with nothing approved by a restart",
   "deps": [
    "r12",
    "r42"
   ],
   "status": "done",
   "spec": "specs/011-durable-core-gate-contract/spec.md",
   "outcome": "@PR#6"
  },
  {
   "id": "r14",
   "short": "Gates as data, walked headless — the standard flow (Roadmap gate + eleven feature gates; Experience design and UI review carry a deterministic applies_when and are recorded as not applicable when it is false) executed from data with the closed set of move kinds and kiln check flow for the default flow; a scripted interface feature walks all eleven feature gates and a non-interface one the nine that apply, from the CLI, and both survive kill-and-resume at every gate",
   "deps": [
    "r13"
   ],
   "status": "done",
   "spec": "specs/012-gates-as-data-walked-headless/spec.md",
   "outcome": "@PR#7"
  },
  {
   "id": "r15",
   "short": "The record — transactional outbox, schema-versioned event envelope and catalog, backbone with consumer cursors; the factory-log as a projection rebuilt byte-identically; the old committed walks replayed as event streams; the catalog includes the not-applicable gate outcome and the charter and design-system approved and amended events",
   "deps": [
    "r14"
   ],
   "status": "done",
   "spec": "specs/013-the-record/spec.md",
   "outcome": "@PR#8"
  },
  {
   "id": "r16",
   "short": "Real local workers — conversations on local models through pi-ai, tool sets and replay discipline, the residency manager (explicit load/unload, loopback only) and the model pool on one host; a scripted feature walks with real workers and real judges",
   "deps": [
    "r13",
    "r15"
   ],
   "status": "done",
   "spec": "specs/014-real-local-workers/spec.md",
   "outcome": "@PR#9"
  },
  {
   "id": "r17",
   "short": "Configuration as files — kiln.config/ with role files (agents/*.md), the tier map with judges bound to the strongest model (including the design critic and the UI reviewer), the built-in interface roles (ux-designer, design-critic, ui-checker, ui-reviewer), kiln check config and kiln check model, changes recorded with before and after and applied from the next step; Ollama :cloud tags recorded as remote and refused under local-only",
   "deps": [
    "r16"
   ],
   "status": "done",
   "spec": "specs/015-configuration-as-files/spec.md",
   "outcome": "@PR#10"
  },
  {
   "id": "r18",
   "short": "The director — the deterministic core executing a feature's pinned flow, affinity ordering, capped automatic fix rounds, and the planner role drafting proposals that are checked before anyone sees them; answers from the record",
   "deps": [
    "r14",
    "r17"
   ],
   "status": "done",
   "spec": "specs/016-the-director/spec.md",
   "outcome": "@PR#11"
  },
  {
   "id": "r19",
   "short": "Web front door, read-only — the loopback server with a per-launch secret and Host/Origin checks, read models with live push and resume-from-seq, and the first screens: workshop overview, factory live view, record explorer — built under KILN's own experience charter and design system, approved by a person before the screens are",
   "deps": [
    "r15"
   ],
   "status": "done",
   "spec": "specs/017-web-front-door-read-only/spec.md",
   "outcome": "@PR#12"
  },
  {
   "id": "r20",
   "short": "Gates on the web — the ten-part gate brief with its headline (its yardstick citing charter and design-system ids and versions; mockups and approved-versus-built comparisons rendered at the interface gates), moves bound to the state version they were made against, the brief recorded as seen, and Needs you; a person decides every gate of a real feature in the browser, and the same gates from the kiln CLI (status, needs, gate brief as text, moves)",
   "deps": [
    "r18",
    "r19"
   ],
   "status": "done",
   "spec": "specs/018-gates-on-the-web/spec.md",
   "outcome": "@PR#13"
  },
  {
   "id": "r21",
   "short": "Stepping in — the unattended tail armed at the Specification gate and ended by any objection, steering of work steps (never judges), risky-action approvals held by policy, and notifications that are information only",
   "deps": [
    "r20"
   ],
   "status": "done",
   "spec": "specs/019-stepping-in/spec.md",
   "outcome": "@PR#14"
  },
  {
   "id": "r22",
   "short": "Shaping the roadmap together — the roadmap brief of the engineer's inputs, a shaping conversation with the planner, direct edits and pins the planner never silently changes, versioned drafts checked on every version, row origins in the Roadmap gate brief, a journey-coverage map from the charter, approve bound to the version read",
   "deps": [
    "r20"
   ],
   "status": "done",
   "spec": "specs/020-shaping-the-roadmap-together/spec.md",
   "outcome": "@PR#17"
  },
  {
   "id": "r23",
   "short": "The factory knowledge base — an LLM wiki per factory (raw sources, pages, schema, log as a projection) with ingest, query and lint as steps, the Obsidian vault contract readable in Zed, Curator edit rights, and knowledge cited in gate briefs",
   "deps": [
    "r20"
   ],
   "status": "done",
   "spec": "specs/022-the-factory-knowledge-base/spec.md",
   "outcome": "@PR#18"
  },
  {
   "id": "r24",
   "short": "Implementation knowledge and the workshop wiki — implementation digests per gate, feature stories, overviews, explainers and how-tos grounded in code at a commit with drift flagged; a workshop wiki anyone may edit, included read-only in every factory vault",
   "deps": [
    "r23"
   ],
   "status": "done",
   "spec": "specs/023-implementation-knowledge-and-the-workshop-wiki/spec.md",
   "outcome": "@PR#19"
  },
  {
   "id": "r25",
   "short": "One workshop, several factories — the factory registry, the model pool shared across factories with the host scheduler, people and roles for a single user, and Needs you across factories",
   "deps": [
    "r20"
   ],
   "status": "done",
   "spec": "specs/024-one-workshop-several-factories/spec.md",
   "outcome": "@PR#21"
  },
  {
   "id": "r26",
   "short": "Agents and flows — the Agents screen with role versions and try-runs on past features; added gates and flows from files, per-feature flow choice at the Roadmap gate, team-required gates, gate try-runs, kiln check flow for added gates",
   "deps": [
    "r18",
    "r25"
   ],
   "status": "done",
   "spec": "specs/025-agents-and-flows/spec.md",
   "outcome": "@PR#22"
  },
  {
   "id": "r27",
   "short": "Health and broken guarantees — the observe-never-act health watcher with signals, baselines and unknown-since states; broken-guarantee signals always critical and kept in the record; core metrics derived from events; kiln health, and the Health screen in the browser (S15, read-only: signals, heartbeats, recovery reports — NOT delivered at close, see outcome note; unclaimed until a later row picks it up)",
   "deps": [
    "r19",
    "r15"
   ],
   "status": "done",
   "spec": "specs/026-health-and-broken-guarantees/spec.md",
   "outcome": "@PR#23"
  },
  {
   "id": "r28",
   "short": "First run — the First run screen in the browser (S11) and kiln doctor: machine check, models recommended and checked, workshop and storage, a first factory from a repository with Spec Kit adopted or added and the constitution confirmed, the experience charter and design system set up and approved by a person, knowledge bootstrap, and the first roadmap shaped together; kiln doctor checks that Ollama's cloud features are off on local-only hosts",
   "deps": [
    "r17",
    "r22",
    "r23"
   ],
   "status": "done",
   "spec": "specs/033-first-run/spec.md",
   "outcome": "@PR#30"
  },
  {
   "id": "r29",
   "short": "New codebases — start empty: create the repository with Spec Kit, the product brief, a constitution and an experience charter written from it, technology decisions recorded by a person, and a walking skeleton built from the first design system's tokens and core components, on the foundation flow, verified from a clean clone",
   "deps": [
    "r26",
    "r28"
   ],
   "status": "done",
   "spec": "specs/037-new-codebases/spec.md",
   "outcome": "@PR#34"
  },
  {
   "id": "r30",
   "short": "Existing codebases, part 1 — the codebase profile and the full scan of code and repository history into the knowledge base: raw scan facts, codebase and module pages cited at the scanned commit, a discovered experience-charter and design-system draft, open questions, a scan report with coverage; durable, local, deep in the territory",
   "deps": [
    "r24",
    "r28"
   ],
   "status": "done",
   "spec": "specs/034-existing-codebases-part-1/spec.md",
   "outcome": "@PR#31"
  },
  {
   "id": "r43",
   "short": "Explore space — explore an existing codebase before adopting the factory: a lightweight space with no roadmap and no gates, on top of the profile and full scan, with the architecture map, hot spots and test landscape (and a discovered charter draft), and questions and traces answered with citations labelled measured or inferred and filed back as knowledge; it writes nothing to the repository and becomes a factory's starting point",
   "deps": [
    "r30"
   ],
   "status": "done",
   "spec": "specs/040-explore-space/spec.md",
   "outcome": "@PR#38"
  },
  {
   "id": "r44",
   "short": "KILN in Zed, phase 1 — deep links both ways (every citation opens in Zed at its line, factory worktree for factory work and the engineer's clone for knowledge), task templates and keybindings for the kiln CLI, vaults and specifications as Zed projects, and a read-only KILN MCP server (knowledge, ask, trace, module for file, claims, territory, status) filtered by egress policy, every response recorded, allowed clients only",
   "deps": [
    "r20",
    "r24",
    "r43"
   ],
   "status": "done",
   "spec": "specs/046-kiln-in-zed/spec.md",
   "outcome": "@PR#59"
  },
  {
   "id": "r31",
   "short": "Existing codebases, part 2 — the baseline of failing and flaky tests, the factory's territory, fitting the team's process (conventions, CI as evidence, code owners, the Merge gate opening a pull request) and base drift shown in briefs",
   "deps": [
    "r30",
    "r21"
   ],
   "status": "done",
   "spec": "specs/035-existing-codebases-part-2/spec.md",
   "outcome": "@PR#32"
  },
  {
   "id": "r38",
   "short": "Team space, part 1 — the team-space repository with subscribe and publish, members' signing keys and signed acts, the team floor, the team roadmap decided by quorum; personal workshops on their own machines, no shared host required",
   "deps": [
    "r24",
    "r25"
   ],
   "status": "done",
   "spec": "specs/032-team-space-part-1/spec.md",
   "outcome": "@PR#29"
  },
  {
   "id": "r39",
   "short": "Team space, part 2 — claims and protected paths with overlap at the Work plan gate, requests and mirrored reviews between workshops (required reviews condition approve), the team-aware Merge gate with the code host's merge queue, published progress, team knowledge, the Team space screen in the browser (S10), and the People screen (S18: members and roles, completing r25's own single-user PPL-1)",
   "deps": [
    "r38",
    "r31"
   ],
   "status": "done",
   "spec": "specs/036-team-space-part-2/spec.md",
   "outcome": "@PR#33"
  },
  {
   "id": "r32",
   "short": "Cut the kiln-v1 release — installer, newcomer docs, a demo factory (downloaded on request) replaying a committed walk through all eleven feature gates of an interface feature, a release manifest and version tag; acceptance: a newcomer installs KILN, runs first setup on a real repository, and decides its first Roadmap gate in under an hour",
   "deps": [
    "r21",
    "r24",
    "r26",
    "r27",
    "r29",
    "r31",
    "r33",
    "r34",
    "r36",
    "r39",
    "r43",
    "r44",
    "r45",
    "r53",
    "r54",
    "r56",
    "r57",
    "r58",
    "r59",
    "r60",
    "r61",
    "r63",
    "r64",
    "r65",
    "r66",
    "r67",
    "r68",
    "r69"
   ],
   "status": "done",
   "spec": "specs/055-the-release/spec.md",
   "outcome": "@PR#75"
  },
  {
   "id": "r45",
   "short": "Remote judges — a judges-only hybrid: architecture critic, code reviewer and verifier on a remote frontier model through a direct provider or OpenRouter pinned (only, allow_fallbacks false, data_collection deny, zdr where required, require_parameters), judge-context egress policy, budgets that pause, model served and provider recorded with a mismatch as a broken guarantee; workers and the planner stay local",
   "deps": [
    "r27"
   ],
   "status": "done",
   "spec": "specs/030-remote-judges/spec.md",
   "outcome": "@PR#27"
  },
  {
   "id": "r33",
   "short": "Models beyond the machine — building on r45's remote judges: the model catalog with locality, profiles, per-role routing with cross-family judging, egress policy checked before sending, budgets, fallback as policy, policy stops in Needs you, and the Models & policy screen in the browser (S9)",
   "deps": [
    "r45"
   ],
   "status": "done",
   "spec": "specs/031-models-beyond-the-machine/spec.md",
   "outcome": "@PR#28"
  },
  {
   "id": "r34",
   "short": "The bench, part 1 — the private notebook with capture and promotion, keeper suggestions, research steps with cited results, origin and maturity labels",
   "deps": [],
   "status": "done",
   "spec": "specs/038-the-bench-part-1/spec.md",
   "outcome": "@PR#36"
  },
  {
   "id": "r35",
   "short": "The bench, part 2 — spikes in throwaway worktrees with spike reports, propose as feature, the candidate list with evidence and readiness at the Roadmap gate, bench work shared in a team, and the Bench screen in the browser (S17: notebook, research, spikes and candidates together)",
   "deps": [
    "r34"
   ],
   "status": "done",
   "spec": "specs/043-the-bench-part-2/spec.md",
   "outcome": "@PR#48"
  },
  {
   "id": "r36",
   "short": "Observability in full — per-feature traces, insights with honest numbers, time travel in the record explorer, a feature's journey, the opt-in loopback OpenTelemetry export, the Insights screen in the browser (S16), and the Flows screen (S13, read-only — r26 claimed only S12 Agents, leaving S13 to this row)",
   "deps": [
    "r27"
   ],
   "status": "done",
   "spec": "specs/047-observability/spec.md",
   "outcome": "@PR#63"
  },
  {
   "id": "r37",
   "short": "Factories anywhere (kiln-v1.x) — the host runtime and channel, host join and measure, placement decided at the Roadmap gate, moves with handover, sleeping hosts, network failure that never approves anything, shared hosts serving several member workshops of a team, and the Hosts screen in the browser (S14)",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r46",
   "short": "Explore: as-is specifications (kiln-v1.x) — specifications of what the code does today in Spec Kit's format, business rules cited to their code, open questions and characterization-test proposals, confirmed or corrected by a person and drift-flagged like knowledge; a constitution discovered from the code; past changes replayed as spec-driven worked examples",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r47",
   "short": "Explore: tours and archaeology (kiln-v1.x) — guided tours drafted by KILN and reviewed by an expert, tours per role, why-it-is-like-this narratives per module, and recovered decisions drafted as ADRs for a person to confirm, correct or reject",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r48",
   "short": "Explore: readiness (kiln-v1.x) — the spec-coverage map, adoption stages 0–2 (explore, understand, specify as-is) recorded with their evidence, change sizing as candidates, and the factory readiness report — candidate territories and first features with evidence, no person scored",
   "deps": [
    "r46",
    "r35"
   ],
   "status": "queued"
  },
  {
   "id": "r49",
   "short": "Explore: legacy languages (kiln-v1.x) — deterministic parsing for the first legacy languages chosen by demand, model reading labelled inferred elsewhere, and scan reports that say exactly what was parsed and what was only inferred",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r40",
   "short": "Existing codebases, the rest (kiln-v1.x) — preserved behaviour and characterization tests, adoption stages with rehearsal on past changes, brownfield knowledge from history and interviews, incremental re-scans, issues as candidates",
   "deps": [
    "r31",
    "r35",
    "r48"
   ],
   "status": "queued"
  },
  {
   "id": "r41",
   "short": "New codebases, the rest (kiln-v1.x) — conventions enforced from the second feature, vertical slices riskiest first, growing into brownfield practices by recorded decision, starting a new product as a team",
   "deps": [
    "r29",
    "r35",
    "r39"
   ],
   "status": "queued"
  },
  {
   "id": "r50",
   "short": "KILN in Zed, phase 2 (kiln-v1.x) — the KILN agent in Zed's Agent Panel over ACP, read-only: talk to the director, Needs you and notices, full gate briefs with every citation followed in the editor, diffs in Zed's diff view, explore questions, and risky-action approvals as permission requests",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r51",
   "short": "KILN in Zed, phase 3 (kiln-v1.x) — decide where the code is: Code review, then Verification and Implementation, decided in Zed through ACP elicitation after the full brief, through the same move intake with decided_by from a session token kept in the OS keychain (browser fallback if elicitation falls short); follow and steer workers",
   "deps": [
    "r50"
   ],
   "status": "queued"
  },
  {
   "id": "r52",
   "short": "KILN in Zed, phase 4 (kiln-v1.x) — ambient awareness through a KILN language server (territory and claims, knowledge on hover, drift, preserved behaviour, judges' findings, code actions) and teammates' required reviews given from a shared Zed workspace and mirrored into the owner's record",
   "deps": [
    "r51"
   ],
   "status": "queued"
  },
  {
   "id": "r53",
   "short": "The Feed — the Feed screen in the browser (S19): free-form intake of notes, links, screenshots, files, voice notes, tickets and folders, kept untouched; a labelled planner draft proposes destinations from a closed list (only those that exist in the build: roadmap input, gate evidence, knowledge page, question for a step, suggestions, not now); a person routes or takes it back; every use shows 'from your feed'",
   "deps": [
    "r22",
    "r24"
   ],
   "status": "done",
   "spec": "specs/029-feed/spec.md",
   "outcome": "@PR#26"
  },
  {
   "id": "r54",
   "short": "The Feed, the rest — the destinations the bench provides (keep as a note in the notebook, feature candidates), share a single item to the team, and the opt-in watched inbox folder with capture from other surfaces",
   "deps": [
    "r53",
    "r35",
    "r39"
   ],
   "status": "done",
   "spec": "specs/044-the-feed-part-2/spec.md",
   "outcome": "@PR#50"
  },
  {
   "id": "r55",
   "short": "The design system wired into the web front door — KILN's own approved teal-and-sand tokens, typography and status colours (docs/concepts/design-system.md) actually used by packages/web/public/index.html's already-built screens and regions (workshop overview, factory live view, gate brief, delegation, notifications, risky-action approvals), replacing the ad-hoc placeholder CSS r19, r20 and r21 shipped with; no new screens, regions or design-system content — only the already-approved system applied to what is already built",
   "deps": [
    "r21"
   ],
   "status": "done",
   "spec": "specs/021-design-system-web-front-door/spec.md",
   "outcome": "@PR#16"
  },
  {
   "id": "r56",
   "short": "Knowledge on the web — the Knowledge screen in the browser (S8): search, read and ask the factory wiki and the workshop wiki r23/r24 already built, with citations and honest drift/restricted flags, matching the same read-only query surface kiln wiki already gives the CLI; no new authoring surface, the vault stays the source of truth",
   "deps": [
    "r24"
   ],
   "status": "done",
   "spec": "specs/042-knowledge-on-the-web/spec.md",
   "outcome": "@PR#47"
  },
  {
   "id": "r57",
   "short": "The real frontend for the full 19-screen UX, not a disposable prototype — every screen the experience charter names, built as genuine production markup/CSS directly in kiln/packages/web, following r55's own hand-authored, no-build-step convention (its tokens, components and patterns), with the data layer alone behind a swappable mock interface (static fixtures now, no live backend); navigable end to end so the whole UX concept can be reviewed and signed off on now, independent of when each screen's own real, backend-wired row ships; decided at human@batorfi's own request (2026-12-16, amended 2026-12-16 again to drop the throwaway framing): this row's own markup/CSS IS each real screen's own first commit, not a reference to copy from — each real screen's own row (r27, r28, r33, r35, r36, r37, r39, r53, r56, and any later row that touches an already-shipped screen) starts from this row's own commit for that screen and only wires in live data calls against the already-real markup, never rebuilding the UI from scratch; this row neither blocks nor is blocked by any of them, only by r55",
   "deps": [
    "r55"
   ],
   "status": "done",
   "spec": "specs/027-real-frontend-full/spec.md",
   "outcome": "@PR#24"
  },
  {
   "id": "r58",
   "short": "Serving the 20-screen frontend through kiln owner — the mechanism r57's own research.md R1 explicitly left for a future row: kiln owner's own web server (packages/cli/src/gate-commands.ts) gains a route for every one of r57's 20 per-screen static files, not index.html alone, since a screen's own real fetch(withSecret(path)) wiring (any of r27/r28/r33/r35/r36/r37/r39/r53/r56's own future work) cannot run under file:// at all once it lands; and index.html's own already-real S1 implementation (r19-r55) is reconciled with r57's separately-authored, parallel s1-workshop-overview.html, so the frontend has exactly one live front door for S1, not two. Touches no screen's own data wiring — that stays each screen-owning row's own job (r57's own FR-014); this row only makes any of the 20 pages reachable as a real URL inside kiln owner",
   "deps": [
    "r57"
   ],
   "status": "done",
   "spec": "specs/028-serving-frontend-kiln-owner/spec.md",
   "outcome": "@PR#25"
  },
  {
   "id": "r59",
   "short": "Concept Engineering, part 1 — an engineer and the concept-maker role on the strongest reasoning model work out the product's concept together: a concept set in the knowledge base (vision, brief, concept docs, system map, vocabulary, open decisions) with every key idea's origin shown, cloud models and cited public research under the egress policy, approval by a person, a PRD drafted from the concepts, a required step sized to the product for new codebases, computed PRD coverage and concept readiness at the Roadmap gate, and kiln concept on the command line",
   "deps": [
    "r29",
    "r33",
    "r34"
   ],
   "status": "done",
   "spec": "specs/039-concept-engineering-part-1/spec.md",
   "outcome": "@PR#37"
  },
  {
   "id": "r60",
   "short": "Concept Engineering, part 2 — concept mockups, infographics and system visualisations from editable sources, concepts added and revised while features are built (features pin the version they were admitted with), concepts cited as context at the gates, drift between concepts and merged code resolved by a person, an as-is concept set drafted from an existing codebase's scan, shared concept sets in a team, a second opinion on request, and the Concepts screen in the browser",
   "deps": [
    "r39",
    "r43",
    "r59"
   ],
   "status": "done",
   "spec": "specs/041-concept-engineering-part-2/spec.md",
   "outcome": "@PR#43"
  },
  {
   "id": "r61",
   "short": "The whole of KILN in the browser — no invented data in a real factory, every waiting gate opened and decided there with all its options under the person's name, the roadmap and the director, all factories with health, models and policy, team and people, and the beginning: setup, a new product, a scan and exploring code; at the end every kiln command has its place in the browser or a stated reason why not, kept so by a test",
   "deps": [
    "r26",
    "r27",
    "r29",
    "r31",
    "r33",
    "r39",
    "r43",
    "r54",
    "r56",
    "r58",
    "r60"
   ],
   "status": "done",
   "spec": "specs/045-kiln-in-the-browser/spec.md",
   "outcome": "@PR#56"
  },
  {
   "id": "r62",
   "short": "Insights, the rest (kiln-v1.x) — targets on how the factory works, never on people, how fast somebody decides or how much is made, with no consequence of their own; and the comparison between workshops of a team, which each workshop joins by itself, from three workshops on, as ranges and never as a ranking",
   "deps": [
    "r32"
   ],
   "status": "queued"
  },
  {
   "id": "r63",
   "short": "KILN builds a real feature — approving a row at the Roadmap gate begins it; every step is told what the feature is and gets the approved documents; each document gate has a real document behind it, written by a role with a full agent file; a person comments on its parts, changes words and answers questions, and the next round answers each comment; what the workers write is committed; the pages show live progress and whose turn it is; and the agent files are reviewed one by one with a person",
   "deps": [
    "r26",
    "r36",
    "r60",
    "r61"
   ],
   "status": "done",
   "spec": "specs/048-the-factory-flow/spec.md",
   "outcome": "@PR#64"
  },
  {
   "id": "r64",
   "short": "Knowledge that links itself by meaning — when something is added to a knowledge base, KILN looks for the pages that belong with it, a model says how they belong together and why, from a fixed list (rests on, part of, example of, replaces, contradicts, see also), and KILN checks each answer; the new page gets its links at once and gives them back when the addition is taken back; links on older pages are suggestions that a person accepts; every page shows its related pages, in both directions, each with its reason; and whenever an engineer asks for it, on the screen or in the terminal, KILN reads a whole knowledge base and looks for new links by meaning between the pages that are there already: it says before how much there is to read, with which model and at what likely cost, shows how far it is, can be stopped and goes on after a restart, changes no page by itself, and does not suggest again what a person turned down",
   "deps": [
    "r24",
    "r56",
    "r63"
   ],
   "status": "done",
   "spec": "specs/050-links-by-meaning/spec.md",
   "outcome": "@PR#67"
  },
  {
   "id": "r65",
   "short": "Clarify at the Specification gate — before deciding, a person can start Spec Kit's speckit.clarify on the specification: KILN looks for what is unclear or missing and asks at most five questions, one at a time, each with a suggested answer and why it matters; the person answers, takes the suggestion or stops at any time; each answer is written into spec.md at once, under Clarifications and in the part it changes, and the person sees what changed; it is optional, nothing waits for it, and approving without it is the same as today; in the browser and in the terminal",
   "deps": [
    "r63"
   ],
   "status": "done",
   "spec": "specs/049-clarify-at-the-gate/spec.md",
   "outcome": "@PR#66"
  },
  {
   "id": "r66",
   "short": "Factories that know of each other — at the Roadmap gate, and at the Architecture and Work plan gates, KILN says which other factory of this machine works on a feature in the same folders or files, and what each of them changes, so that a person can let one wait, split the work or go on; before a feature merges, KILN puts it together with main and with the other features that are nearly finished, runs the tests on the combined code, and shows where one change breaks what another one uses even though the lines do not conflict; and what several factories write into the workshop's knowledge base at the same moment is written one after the other, so that nothing fails or gets lost; in the browser and in the terminal",
   "deps": [
    "r25",
    "r31",
    "r39",
    "r63",
    "r64"
   ],
   "status": "done",
   "spec": "specs/052-factories-that-know-each-other/spec.md",
   "outcome": "@PR#71"
  },
  {
   "id": "r67",
   "short": "Deep research — an engineer has KILN research a topic behind a concept, in three stages: a brief (scope, the three questions to answer, how long, for whom, academic or industrial sources, and what KILN's research agent asks to make the scope clear), a research plan that the agent proposes and the person changes and approves before anything is searched, and the research itself, section by section, which finds public pages with Parallel through a key from the environment, reads them itself and writes one page from a standard template, every statement with its source; the person reviews the page and has parts revised before they complete it; then it joins the workshop's knowledge base and is linked by meaning to other research and to what was made with Concepts, where a concept gets the link in a new version that a person approves; in the browser and in the terminal",
   "deps": [
    "r34",
    "r56",
    "r59",
    "r60",
    "r64"
   ],
   "status": "done",
   "spec": "specs/051-deep-research/spec.md",
   "outcome": "@PR#69"
  },
  {
   "id": "r68",
   "short": "KILN in Claude Code — a plugin with which an engineer works with KILN from Claude Code: a small set of skills, one for each kind of work (what needs me, gates, roadmap, concepts, knowledge, research, bench, explore, factories and health, setup and the rest), which together know every command of the kiln CLI, find the right one for what the person asks, run it and explain what came back; Claude reads, explains and prepares, and whatever decides something, costs money or leaves this machine is shown first and confirmed by the person themselves; restricted content does not go to Claude; and a check fails when a command has no skill or a skill names a command that is not there",
   "deps": [
    "r44",
    "r61",
    "r66",
    "r67"
   ],
   "status": "done",
   "spec": "specs/053-kiln-in-claude-code/spec.md",
   "outcome": "@PR#72"
  },
  {
   "id": "r69",
   "short": "A live view into each step — while KILN works at a gate, a person can open the running step and watch it: what it was given, which files it reads, searches and changes, the text or the code as it is being written with what changed in the file, the commands that KILN runs and what came of them, and, where the model gives it, a short account of what it is thinking about; beside it stand how many of its replies, how much of its time and how much money it has used, and KILN warns before a step runs into one of its limits; for a judge a person sees what it reads and, once it has decided, how it came to that, and can say nothing to it; from the same place a person says a word to a step that is no judge and sees when it was read, or stops it with what is written kept; afterwards the same view plays a finished step again; nothing is asked of a model for it, so it costs nothing, what is restricted or looks like a key is not shown, and the text of a step is kept on this machine only as long as the person has set; in the browser and in the terminal",
   "deps": [
    "r36",
    "r63"
   ],
   "status": "done",
   "spec": "specs/054-a-live-view-into-each-step/spec.md",
   "outcome": "@PR#74"
  },
  {
   "id": "r70",
   "short": "The documentation of KILN — one set of pages, written for people from beginners to experienced engineers, published as a website on GitHub Pages and carried by each release as one file in the Open Knowledge Format for AI assistants; thirteen parts from why KILN exists to the reference of every command, with knowledge bases and working in an editor each in a part of their own, and one invented example from the idea to a second person; with diagrams, sequences, screens and lines for the terminal; always for the released version, and checks fail when a page names what KILN does not have",
   "deps": [
    "r32"
   ],
   "status": "queued"
  }
 ],
 "ordering": [
  "r12",
  "r42",
  "r13",
  "r14",
  "r15",
  "r16",
  "r17",
  "r18",
  "r19",
  "r20",
  "r21",
  "r22",
  "r55",
  "r57",
  "r58",
  "r23",
  "r24",
  "r56",
  "r25",
  "r26",
  "r27",
  "r53",
  "r28",
  "r29",
  "r30",
  "r43",
  "r31",
  "r38",
  "r39",
  "r45",
  "r33",
  "r34",
  "r59",
  "r60",
  "r35",
  "r54",
  "r61",
  "r44",
  "r36",
  "r63",
  "r65",
  "r64",
  "r67",
  "r66",
  "r68",
  "r69",
  "r32",
  "r70",
  "r37",
  "r62",
  "r46",
  "r47",
  "r48",
  "r49",
  "r40",
  "r41",
  "r50",
  "r51",
  "r52"
 ],
 "chain_unattended": false,
 "gate0": {
  "status": "approved",
  "rows": "r12..r55 (program, 42 rows in the committed ordering, r55 added at gate entry 15); next row: r25 (r12 done, @PR#2; r42 done, @PR#4; r13 done, @PR#6; r14 done, @PR#7; r15 done, @PR#8; r16 done, @PR#9; r17 done, @PR#10; r18 done, @PR#11; r19 done, @PR#12; r20 done, @PR#13; r21 done, @PR#14; r22 done, @PR#17; r55 done, @PR#16; r23 done, @PR#18; r24 done, @PR#19)",
  "decided_by": "human@batorfi",
  "at": "2026-12-04T18:40:00Z",
  "note": "ROADMAP GATE LOG (chronological, P-VII recorded):\n 1) 2026-10-22T12:20:22Z  human@batorfi  APPROVE  the kiln-v1 program as proposed — 41 rows, r12..r52, in the committed ordering; kiln-v1 = 26 rows ending with the release r32; kiln-v1.x = 15 rows. Admitted under constitution v2.0.1, with the PRD (final 2026-10-21, amended 2026-10-22) as the yardstick. r12 is the ADMITTED NEXT ROW; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); chain_unattended=false — nothing else is chained, and the Roadmap gate re-opens after every merged or abandoned feature. No optional reshaping taken (r27 stays after r19's dependents; r29 stays before r30/r31). Recorded with the decision: the legacy live-Pi suite fails 8 tests on this host (Pi 1.1.0 vs the measured 0.85.1), identically on main — handled in r12; r42 is a go/no-go and a no-go re-opens this gate before r13. PROPOSED BY: the director (draft of 2026-10-20, revised 2026-10-21 and 2026-10-22). DECIDED BY: the human — P-VI/P-I: the program did not admit itself.\n 2) 2026-10-25T18:17:27Z  human@batorfi  APPROVE (edit-rows text)  the text edits of commit 60a2c7e, as written: the twelve-gate flow of constitution 2.1.0 and the experience charter, design system and interface gates folded into rows r12, r14, r15, r17, r19, r20, r22, r28, r29, r30, r32 and r43 (and the prose 'ten gates' -> the twelve-gate flow). No row, dependency or order changed; the 41-row program of entry 1 stands. Decided at the gate with r12 IMPLEMENTED BUT NOT MERGED: r12 (branch 009-kiln-foundations-reset, 87 of 87 tasks; specs/009-kiln-foundations-reset/{implementation,code-review,verification}-report.md) STAYS 'queued' - a row is 'done' only with its merged '@PR#N' (schema) - and this gate RE-OPENS when its PR is merged, to close it and to name the next row (r42, the go/no-go spike). Decided with it: review findings 1, 3 and 4 (the network and boundary checks miss some import spellings and scan roots; skipped tests are not shown in the runner's closing line) are fixed ON THE r12 BRANCH before the PR is opened; finding 2 (a pre-delegation after its approval still authorises it - the first program's behaviour, kept) is NOT changed by r12 and stays a proposal for a later row. chain_unattended=false. DECIDED BY: the human - P-VI/P-I: the build did not decide it.\n 3) 2026-10-25T18:37:45Z  human@batorfi  CLOSE r12  r12 -> 'done', outcome @PR#2 (branch 009-kiln-foundations-reset, merged 2026-10-25T18:34:50Z, merge commit 7d0ce16; spec specs/009-kiln-foundations-reset/spec.md). Delivered: legacy/ frozen byte-identical to the baseline (tree 20a82c7e, 168 files); the new kiln/ with the standard flow as versioned data (v1 and v2 = the twelve-gate flow of constitution 2.1.0), the record validators, one runner, and three never-vacuous checks (network, boundaries, legacy); 87 of 87 tasks; npm test = 184 new + 500 legacy tests, exit 0; all eight success criteria met (limits: a MEASURED Pi is stub-tested, not run; macOS only). Handled as entry 1 asked: the 8 legacy live-Pi failures on an unmeasured Pi are now a printed skip (a demanded --pi still fails them by name). Review findings 1, 3, 4 fixed before the merge as decided in entry 2. NOT changed by r12 and carried forward as PROPOSALS for a later row: (a) a pre-delegation recorded AFTER the approval it authorises still satisfies R3/R4 (the first program's behaviour, kept by FR-011); (b) no type-check exists (4 strict tsc errors, none behavioural); the 19 deferred legacy test cases wait for r13 and r16. Evidence: specs/009-kiln-foundations-reset/{implementation,code-review,verification}-report.md. NEXT: r42 (the go/no-go spike on Pi Durable) is the ADMITTED NEXT ROW, unchanged in the committed ordering; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; a no-go on r42 re-opens this gate before r13; chain_unattended=false. DECIDED BY: the human - P-VI/P-I: the build did not decide it.\n 4) 2026-10-26T12:44:11Z  human@batorfi  CLOSE r42  r42 -> 'done', outcome @PR#4 (branch 010-external-completion-spike, merged 2026-10-26T12:42:41Z, merge commit 22970f5; spec specs/010-external-completion-spike/spec.md). VERDICT: go. One native composition of Pi Durable 1.4.0 (native-signal: a waiting decision step held in the owner process's memory, completing the gate in ONE commit) holds all five guarantees - atomic, keyed exactly once, first move wins, no clock, resumes as it was - at 10 of 10 named kill points, under 300 randomised kills and with the completer in a separate process, on macOS (Node 25.9.0; native-signal also on Node 22.19.0, the library's floor). Caveat the seam must enforce: restartLimit = Infinity (at the default of 5 a gate killed 7 times is parked and every move is refused - demonstrated). No fallback and no upstream proposal were needed; the abort-driven composition (native-abort) fails a, c and d. 65 of 65 tasks (T051-T054 skipped by design); spike suite 87 tests; kiln/ and legacy/ unchanged (npm test = 184 new + 500 legacy, exit 0; npm run check three PASS). Evidence: specs/010-external-completion-spike/{spike-report,implementation-report}.md and contracts/gate-completion-port.md. CARRIED TO r13 as decisions for r13, not made here: the Node floor of kiln/ becomes >= 22.19.0 and r12's Node-floor run is repeated; kiln/ stops being dependency-free (91 packages, 112 MB) - the externals seam, the network-external-dependency rule and the 'nothing to install' statements are r13's to amend; the library's storage rests on Node's experimental node:sqlite; one owner per store must be enforced structurally (a second process can take the SQLite write lock); host power loss is outside the guarantee and was not tested. Limits: macOS only; the other strategies and the spike suite were not run on Node 22.19.0. NEXT: r13 (Durable core and the gate contract) is the ADMITTED NEXT ROW, unchanged in the committed ordering; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; the no-go path was not triggered; chain_unattended=false. DRAFTED BY the build from the spike report; DECIDED BY: the human - P-VI/P-I - by merging the pull request that carries this entry.\n 5) 2026-10-27T10:09:54Z  human@batorfi  CLOSE r13  r13 -> 'done', outcome @PR#6 (branch 011-durable-core-gate-contract; spec specs/011-durable-core-gate-contract/spec.md; the merge time and commit are those of the merge of PR #6, not restated here). Delivered: one seam over Pi Durable 1.4.0 (packages/durable, the library touched only in library/); the gate contract - a gate opens whole, a move and its gate's completion are ONE commit, keyed exactly once, first move wins, no clock settles a gate; the roadmap, row, unit, gate, decision and lane task kinds (shells; the lane scripted); one owner per store with a private Unix-socket channel and a thin CLI; a kill-at-every-step proof judged by a fresh reader and shown able to fail; the dependency record (three exact pins, a lock, DEPENDENCIES.md kept equal by a test). 80 of 80 tasks; npm test = 474 new + 500 legacy (30 skipped) tests, exit 0; npm run check three PASS; the 474 pass on Node 22.19.0, 23.6.0, 24.1.0 and 25.9.0 (macOS only). Code review (specs/011-durable-core-gate-contract/code-review.md): one defect fixed before the merge - a unit step that failed while holding the lane never released it - with five smaller fixes. CARRIED FORWARD as decisions for a later row, not made here: (a) nothing distinguishes a person from a program as the decider of a move - any process of the same OS user can run 'kiln gate move --by <anyone>' and settle a gate, the Roadmap gate included; (b) a pid reused after a reboot keeps a store refused until its lock is emptied by hand. Evidence: specs/011-durable-core-gate-contract/{implementation-report,code-review,baseline}.md. NEXT: r14 (Gates as data, walked headless) is the ADMITTED NEXT ROW, unchanged in the committed ordering; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - by merging the pull request that carries this entry.\n 6) 2026-10-28T07:12:51Z  human@batorfi  CLOSE r14  r14 -> 'done', outcome @PR#7 (branch 012-gates-as-data-walked-headless; spec specs/012-gates-as-data-walked-headless/spec.md; the merge time and commit are those of the merge of PR #7, not restated here). Delivered: the flow as data run by a pure engine in contracts (order, next gate, applies_when with a reproducible reason, the consequence of every move kind, reject targets, triage, the fix-round cap, validateFlow); a walk in durable - kiln.row grown a walk form whose whole state is its checkpoint - that opens each next gate, records not applicable and skipped once in the commit of the state they change, applies revise, reject with re-crossing, restart and split+revise, runs Verification's bounded fix rounds and ends at Merge; a feature-level reject that withdraws an open gate in one commit; kiln check flow (the fourth check, a 37-member negative suite); kiln feature admit|next|move|state and kiln gate move --note --target --admit; gate-rail.md rewritten for what executes, with a drift test. All 89 tasks done; after the code-review fixes npm test = 648 new + 500 legacy (30 skipped) tests, exit 0, and npm run proof = 92 of 92, exit 0 (Node 25.9.0, macOS); the default tier on Node 22.19.0, 23.6.0 and 24.1.0 was recorded for the tree before the review fixes (baseline.md) and was not repeated after them. Code review (specs/012-gates-as-data-walked-headless/code-review.md): four defects fixed before the merge - a feature could be admitted twice under different keys and the second walk then failed; a feature-level move could be recorded pending while a gate was open; a pending feature-level move was dropped without a record when the person's own move ended the walk; an abandoned 'feature next' was never released - with smaller fixes. CARRIED FORWARD as decisions for a later row, not made here: (a) a scripted decider is not a person - nothing distinguishes a person from a program as the decider of a move (r13's item, unchanged); (b) whether Verification's fix-round budget resets on each crossing of the gate - the walk contract pins it for the life of the feature, the spec text (FR-032) reads as per opening; (c) the open-gate branch of the feature-level move's re-check has no deterministic test. Not in this row: the ten-part brief and moves in a browser (r20), arming and delegated crossings (r21), the event stream (r15), real workers (r16). Evidence: specs/012-gates-as-data-walked-headless/{implementation-report,code-review,baseline}.md. NEXT: r15 (The record) is the next row in the committed ordering, its dependency r14 now done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved the implementation and asked for the row to be closed on 2026-10-28; the merge of the pull request that carries this entry is what lands it.\n 7) 2026-10-29T13:32:13Z  human@batorfi  CLOSE r15  r15 -> 'done', outcome @PR#8 (branch 013-the-record; spec specs/013-the-record/spec.md; the PR number is the next after r14's and was written before the pull request was opened - correct it if the number differs; the merge time and commit are those of the merge of that PR, not restated here). Delivered: every state change the factory makes is an event written in the commit that makes the change, validated against a versioned catalog of 42 closed schemas, numbered gap-free, stored in chunks of 256 with a head and a per-run index, and read back at the catalog's current version whatever version was stored (upcast on read; stored events immutable); a backbone with durable cursors, so consumers follow the record with no timer; the first program's factory-log as a pure reducer over a run's events, rebuilt byte-identically by 'kiln record rebuild-log'; three of the five old named walks (r2, r3, r7 - five streams, 73 events) replayed to their original bytes and verdicts; a finished feature archived by the factory itself - a checksummed file, verified before any tombstone, with its move keys kept; kiln check record (the fifth check, 25 negative members across 20 codes). The Node floor was raised during this row, by a person, from ^22.19.0 || >=23.6.0 to ^22.19.0 || >=24.1.0: Node 23.6.0 ignores the busy-timeout option of its SQLite module, so a second connection failed at once with 'database is locked'; the seam and the owner lock now refuse to open, by name, on a Node whose busy timeout is 0. After the code-review fixes npm run test:new = 813 tests, 0 failures, and kiln check = all five checks PASS (Node 25.9.0, macOS); the default tier was recorded green on Node 22.19.0, 24.1.0 and 25.9.0 for the tree before the final floor change and was not repeated after it; the proof tier was green (128 of 128) on 25.9.0 and on 22.19.0 once the machine was not loaded; it was re-run after the final floor change (2026-10-29): 128 of 128 on 25.9.0, and on 22.19.0 three full runs gave 126, 128 and 119 of 128 - every failure a start-up or progress timeout (\"the owner did not start within 45000 ms\", \"did not finish within 120000 ms\") while the machine's load average was above 20, none a wrong or partial state, the same class the first run of this row recorded on 22.19.0 before the floor change; the 126-of-128 failure (a start-up-race test and its never-vacuous check) also failed the same way at the commit before the floor change, so it is not the floor change's; the timeout failures have no matching run under the same load, so they are not shown to be caused by the floor change and not ruled out (CORRECTED in place after the entry was first written, at the human's request). Code review (specs/013-the-record/code-review.md; an earlier /code-review high over the branch is in implementation-report.md section 8.7): nine real defects fixed with regression tests, and eight findings on the Node-floor change fixed (no runtime guard on an unsupported Node; the owner lock kept the old workaround; documents quoting the old range; the lock's engines could drift). CARRIED FORWARD as decisions for a later row, not made here: (a) r1 and r8 never produced an event stream, so the row closes with 3 of 5 named walks replayed and the two reported by name - closing the row records that as accepted; (b) documents that still quote the older Node range and were left alone as final or historical - the PRD section 7, docs/concepts/first-run.md and its mockup, the kiln-v1.md explainer; (c) the pinned library cannot delete documents or tasks, so archiving frees text, not rows - a capability to raise with the dependency record; (d) readRun re-reads and re-upcasts the whole old outbox on each call on a store that carries r13/r14 entries - a cost, not a wrong answer; (e) nothing about loss of host power. Not in this row: the experience, delegation, roadmap and system events beyond their schemas (24 of 42 types are committed), telemetry (r28), real workers (r16). Evidence: specs/013-the-record/{implementation-report,code-review,baseline}.md. NEXT: r16 (Real local workers) is the next row in the committed ordering, its dependencies r13 and r15 now done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who asked for the row to be closed on 2026-10-29; the merge of the pull request that carries this entry is what lands it.\n 8) 2026-11-03T06:27:40Z  human@batorfi  CLOSE r16  r16 -> 'done', outcome @PR#9 (branch 014-real-local-workers; spec specs/014-real-local-workers/spec.md; merged 2026-11-03T06:27:40Z, merge commit 368a04c). Delivered: a unit whose spec names a role opens a real, fresh pi-ai conversation on a local Ollama model in place of the scripted sleep(stepMs) stand-in, proven live end to end against an installed Ollama and gemma4:12b; the checkpoint's toolCalls/pending log commits one tool call at a time, so a kill between any two calls loses only work never committed, with a structured interruption notice on resume; a judge's tier refusal and a residency failure both happen before any model call, never substituting a weaker or different model; the residency manager owns every load/unload over loopback with keep_alive always pinned, and reconcile() catches a bypass while correctly not mistaking its own restart for one; a per-tier timeout fails a hung step by name without ever touching its gate. A real kiln owner process launched from the actual CLI binary now has a real lane and real workers (real-workers.ts, additive only); the walk engine itself - not only the CLI wiring, found necessary beyond the originally-scoped T037 - can bind a flow walk's gate steps to a real role (WalkInput.script.real), so the full small-interface walk reaches Merge with every author/judge step a real conversation (SC-001, ~178-215s), survives a kill mid-generation during that same full walk (SC-002/SC-008 inside a real walk, not a unit in isolation), and the record it produces is shape-identical to a scripted walk's except for real lane.*/unit.* content. All 47 tasks done; npm test = 905 new + 500 legacy (30 skipped) tests; npm run proof = 133 of 133, exit 0; kiln check = all five PASS, two new boundary edges (cli -> lane, cli -> workers); 6 of 6 mutation checks caught. The Node floor matrix ran on the two Node binaries actually installed on this host (v24.21.0, v26.8.2, both green); the historical 22.19.0 floor point could not be installed here (no version manager) and is recorded as a limitation, not fabricated. One correction to the plan, decided at this gate: FR-027 originally named lane.transition as an event this row would emit; confirmed during implementation that it is legacyEntry, permanently read-only, reserved for replaying the first program's streams - struck; real residency transitions are observable through the already-committable lane.acquired/lane.swapped/lane.released events and kiln.lane's document fields instead. Two rounds of code review: the implementing work's own manual read (one finding, the readiness probe's per-round cost, deferred) and a second, independent /code-review high pass over the whole branch, run because the implementing work had no access to the real skill and had substituted a manual one - found ten issues, five genuine defects fixed beyond the manual review: a real deadlock-adjacent performance bug (the lane was released and reloaded after every single tool-call round, not once per unit's whole conversation, fixed together with a guard against a self-reacquire deadlock the naive fix would have introduced - acquire() has no protection against a task asking for a lease it already holds); the readiness probe's four checks parallelized; a missing port parameter in a real generation's model object; a declared-but-never-checked streaming capability; unvalidated config that silently became NaN. CARRIED FORWARD as decisions for a later row, not made here: (a) pin/hold are fully implemented but no production call site ever engages either - deciding when to pin a model is a policy call for r17 (configuration as files) or r18 (the director), not this row's provisional roster to guess at; (b) reconcile()'s restart-adoption path hardcodes pin:false, inert today for the same reason; (c) the readiness probe's per-round frequency (its sequencing is fixed) remains uncached, a performance trade-off recorded for a focused follow-up; (d) a trivial unused marker file (packages/workers/src/marker.ts) was left over from early scaffolding, harmless, not cleaned up. Not in this row: configuration as files (r17), several factories sharing one model pool (LANE-4, r25), remote models (r45/r33), real per-step token usage or cost persisted (capability-detection only, Clarification 2). Evidence: specs/014-real-local-workers/{implementation-report,notes,baseline,overview}.md. NEXT: r17 (Configuration as files) is the next row in the committed ordering, its dependency r16 now done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 9) 2026-12-03T05:33:18Z  human@batorfi  CLOSE r17  r17 -> 'done', outcome @PR#10 (branch 015-configuration-as-files; spec specs/015-configuration-as-files/spec.md; merged 2026-12-03T05:33:18Z, merge commit 0c22f30). Delivered: kiln.config/ (agents/<role>.md, tiers.yaml, providers/<name>.yaml, models.yaml) as the single, checked source of truth for the roster, replacing workers/src/roster.ts's hardcoded PROVISIONAL_ROSTER and the KILN_OLLAMA_PORT/KILN_MODEL_BUDGET_BYTES env vars; a pure, offline parser/validator (record/src/config/) reachable from checks/config.ts with no import of durable/lane/workers; a judge can never bind weaker than the strongest resident model, confirmed against the model's own last-recorded capability, not just a tier name; an Ollama :cloud/-cloud tag is recorded remote and refused under local-only before any network call; kiln check model makes a real round trip against Ollama and commits model.checked; kiln check config --apply checks the whole tree once (all-or-nothing), then commits content-addressed config.changed/agent.version-changed events, applying from the next step via a 250ms poll inside kiln owner (config-watch.ts) since an external commit never fires the owner's own backbone consumer; unit.started moved to schema v2 (roleVersion: int | null, a proven-lossless upcast/downcast pair) so every step records which role version it actually ran, reconstructable from the record alone. All 59 tasks done; npm run check 6/6 PASS; npm test = 988 new + 500 legacy (30 skipped) tests, modulo the two already-documented pre-existing live-model timeout flakes; npm run proof = 133 of 134, the one failure the same documented tool-hallucination flake (gemma4:12b calling an undeclared tool); 6 of 6 mutation checks caught (one with a double-safety-net finding, documented in notes.md). A genuine, pre-existing concurrency limitation in the external pi-durable dependency was found, escalated to the human, and accepted rather than silently worked around or the architecture reconsidered (R19): two connections minting a new document/task id around the same moment can collide; the losing connection is safely refused but its whole session can then be left refusing every further commit until restarted; mitigated with retries on the short-lived admin-writer side (cli/src/config-commands.ts), but a live, long-running kiln owner has no self-recovery from this today. A real /code-review pass, run after implementation, found and fixed 5 genuine correctness bugs none of this row's own tests caught: kiln check model discarded a refused commit's outcome and reported PASS anyway; createRealWorkers hardcoded the literal provider name \"ollama-local\" instead of resolving whatever the tree actually declares; the provider-endpoint loopback check was narrower than this codebase's own canonical isLoopbackHost definition; and applyConfigChange's per-file commit loop was neither atomic nor immune to a reverted file being silently dropped as a repeat of an earlier commit, never re-recorded — all fixed and verified before this PR merged (research.md R22-R26). CARRIED FORWARD as decisions for a later row, not made here: (a) roleVersion is only as accurate as whoever constructs a task — nothing today cross-checks a static walk file's claimed role version against config-roster.ts's own live resolution, scoped to r18 (the director); (b) R19's concurrency risk has no self-recovery for a live kiln owner — routing config writes through the owner's own connection instead of a second one would close it, worth deliberate consideration for a future row. Not in this row: the director's deterministic orchestration (r18), several factories sharing one model pool (LANE-4, r25), remote models (r45/r33). Evidence: specs/015-configuration-as-files/{implementation-report,notes,baseline,overview}.md. NEXT: r18 (The director) is the ADMITTED NEXT ROW in the committed ordering, its dependencies r14 and r17 now done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 10) 2026-12-04T12:00:53Z  human@batorfi  CLOSE r18  r18 -> 'done', outcome @PR#11 (branch 016-the-director; spec specs/016-the-director/spec.md; merged 2026-12-04T12:00:53Z, merge commit ad4bbed). Delivered: the planner, a new kind: planner role (kiln.config/agents/planner.md, ROLE_KINDS already reserved it in r17, zero config-schema change), defaulting to the strongest tier when tiers.yaml is silent (workers/src/config-roster.ts's one targeted addition) and accepted, recorded, never refused, on an explicit cheaper binding; a planner step runs as an ordinary kiln.unit (no new task kind), its output becoming exactly one labelled draft (a roadmap proposal, a work plan or a split) checked by three deterministic rules (unresolved role/row/dependency, a dependency cycle, an unattributed change to a person's own row) before any person can see it - a failed draft is still stored and labelled 'failed check', never shown as passed; a draft's change to a person-attributed row is a Proposal, decided only through a new owner-channel op (proposal.decide) - accept changes exactly its own target, a stale target (edited since the draft) is refused by name, never silently overwritten; kiln director ask answers four fixed, record-computed templates (state/order/history/cause), committing zero events under every input including its own refusal path; a planner-drafted or director-planned unit never carries a pre-resolved roleVersion, closing r17's own carried-forward gap by construction; zero lines changed in contracts/src/flow/*, contracts/src/moves.ts or durable/src/walk/* - the deterministic core r14 built is untouched. All 49 tasks done (two, T046/T048, with a stated, deliberate scope reduction: no genuine fresh-clone quickstart run; one manual sabotage-and-revert cycle performed directly instead of the full mutate.ts sweep). npm test = 1029 new + 500 legacy (30 skipped) tests, exit 0; kiln check 6/6 PASS; legacy/ tree and specs/ROADMAP.md unchanged (guardrails confirmed). A real /code-review pass, run after implementation, found and fixed 2 genuine correctness bugs, both CONFIRMED by a dedicated verification pass before being reported: accepting a proposal never verified its proposedRef blob was actually written - tx.doc's create-from-seed-if-absent semantics meant a dangling ref silently applied empty content as a 'successful' accept, fixed by recomputing and comparing the blob's own digest before trusting it; liveTargetDigest conflated 'never seeded' with 'seeded, content legitimately empty' (both read back as \"\"), permanently refusing a legitimately-empty target as stale, fixed by making DraftTarget.content a string | null with null as the real 'never seeded' sentinel - both now regression-tested. Evidence: specs/016-the-director/{implementation-report,notes,baseline,overview,code-review}.md. CARRIED FORWARD as decisions for a later row, not made here: (a) none of the three draft kinds wires into any real gate's own live brief yet - accepting a roadmap-proposal draft does not change kiln.roadmap's own brief and a split draft does not itself produce r14's existing split+revise move; wiring is r22's (DIR-7) and a later row's job respectively; (b) no knowledge index exists anywhere in the codebase - every draft's citations field and every Q&A answer's knowledge grounding is an empty set until a dedicated row builds one; (c) the LLM 'explain step' half of DIR-4 (a synthesis answer needing a real step) is not built, only the four fixed, record-computed templates are - r20's territory; (d) a genuine, pre-existing concurrency limitation in the external pi-durable dependency (r17's own research R19) was re-confirmed directly under this row's own CLI tests - an ownerless admin-writer connection and a live owner's own connection can collide on the library's own id allocation; absorbed here with a bounded retry (director/src/store.ts's runRetrying), the same mitigation class r17 already used, with no self-recovery built for a live, long-running owner. Not in this row: pause-after-step/abort-step (unbuilt anywhere, no later row claims them yet); delegation arming (r21); any web surface (CLI-only, per r17's own convention). NEXT: r19 (Web front door, read-only) is the ADMITTED NEXT ROW in the committed ordering, its dependency r15 already done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 11) 2026-12-04T13:07:52Z  human@batorfi  APPROVE (experience charter + design system)  KILN's own experience charter (.specify/memory/experience-charter.md, version 0.1.0 - 5 user types, 6 experience principles, 13 journeys mapped to 19 screens, an accessibility floor and explicit non-goals) and its companion design system (.specify/memory/design-system/, version 0.2.1 - the teal-and-sand theme, light+dark modes, tokens with a contrast registry, 7 foundations, 12 components, 5 interaction patterns) are APPROVED as they stand, satisfying EXP-6's precondition for r19 (found while preparing r19's specify: both files' own frontmatter read status: draft, blocking the web front door's screens per the constitution's Experience Charter section - 'approved and amended only by a person... amendments are taken at the Roadmap gate'). Both files' frontmatter updated in place (status: approved; approved_by: human@batorfi; approved: 2026-12-04T13:07:52Z; DSN-12 resolved). r19's own in-scope slice of the charter's 19 screens is read-only and small: S1 (Workshop overview), S3 (Coming back), S4 (Factory live, minus step-in actions) and S5 (Feature record); every other screen (gate briefs S6, the roadmap S7, knowledge S8, models/policy S9, team space S10, first run S11, the Feed S19, and the configuration-only screens S12-S18) belongs to later rows and is not approved for building now, only for the charter's own documentation purposes. No row, dependency or order changed; this is a charter/design-system amendment, not a row close. DECIDED BY: the human - P-I: no model approves KILN's own charter or design system.\n 12) 2026-12-04T18:40:00Z  human@batorfi  CLOSE r19  r19 -> 'done', outcome @PR#12 (branch 017-web-front-door-read-only; spec specs/017-web-front-door-read-only/spec.md; merged 2026-12-04T18:35:53Z, merge commit 413f28c). Delivered: the web front door runs INSIDE kiln owner (research R1) — the same Factory the Unix channel already shares, never a second process; a per-store secret lives in a new durable document (kiln.web-session, 'create from seed if absent') that survives a restart of the SAME store while a different store gets its own; every request — the page, the SSE connection's own opening request, everything — passes the identical checkRequest (Host always required, Origin only when a browser actually sends one, the secret checked last), refused identically regardless of which part failed; a new, in-memory-only, effect-mode Consumer folds every committed event into workshop/factory/features/metrics slices, registered the tested 'late consumer' way after startOwner resolves, rebuilt from seq 1 on every process start, never persisted (research R4); live push is Server-Sent Events over plain node:http (zero new dependency) — a fresh connection gets a full snapshot then the live tail, a reconnect carrying Last-Event-ID replays everything missed exactly once, a stale/unreached seq falls back to the same snapshot path never an error, proven to survive a full owner-process restart; one page serves all three in-scope screens (Workshop overview, Factory live view minus every step-in action, Feature record lookup) as regions folding the SAME SSE stream into the SAME client state — structurally unable to disagree with each other; basic metrics are a small, named set of tracked event types pre-seeded at an explicit 0 so an untouched one never reads as blank (FR-031). All 45 tasks done, no scope reduction beyond what Clarifications/Assumptions already carved out before implementation began. npm test = 1058 new + 500 legacy (30 skipped) tests, exit 0; kiln check 6/6 PASS; legacy/ tree and specs/ROADMAP.md hashes unchanged from baseline. A real /code-review high pass, run after implementation, found and fixed 5 genuine issues: the owner process leaked (never stopped) if a step after startOwner succeeded still threw; a real event-loss race in the SSE reconnect replay — a new connection was eligible for a live broadcast before its own backlog replay finished, and readRecord's real (if rare) once-per-256-event-chunk await let a live, higher-seq write land first, causing the de-dup guard to silently drop the replay's still-pending, lower-seq backlog events — fixed with a replaying flag plus a pending queue, nothing written live until replay fully drains, in order; the web server could start accepting connections before the read model's own background catch-up (Backbone.register starts it and returns at once) had finished, risking an incomplete snapshot right after a restart on a store with real history — fixed with a new waitForCaughtUp, polling the existing Backbone.status() before the server starts; a Host/Origin parser bug mangled a bracketed IPv6 loopback literal ([::1]:4100) down to '[', wrongly refusing a legitimate loopback request; and a real XSS path in the Feature record lookup's unescaped innerHTML concatenation (also present in the metrics table and the gate badge), fixed with one escapeHtml helper applied everywhere. Two pre-existing r13/r16-era security invariants were deliberately, narrowly updated, not weakened: kiln check network's allowlist mechanism now also covers a file that imports a network module to SERVE rather than only one that calls out (packages/server/src/{http,sse}.ts, both loopback-only, both named); and the r13 'the owner has zero network sockets, ever' test now requires exactly one loopback-only TCP LISTEN, proven by the named LOOPBACK_HOST constant for that one file, everything else held to the original rule unchanged. CARRIED FORWARD as decisions for a later row, not made here: (a) the SSE event-loss race fix (finding 2 above) has no dedicated regression test — reliably forcing a real commit to land inside one of readRecord's genuine but rare chunk-boundary awaits needs either an injectable/mockable reader or several hundred real events in a single test, judged disproportionate to the fix; worth revisiting if sse.ts is ever refactored for other reasons; (b) the markup is structurally correct, accessible and greyscale-safe but not checked against the design system's own token file line-by-line — visual polish, not a correctness gap; (c) CSRF protection has no mutating endpoint to defend yet (this row adds none) — the session mechanism (Host/Origin + secret) is built so r20 can add one without a redesign, per FR-004. Not in this row: S3 'Coming back'; the full OBS-1 metrics taxonomy (human-loop timing, cost, throughput, model behaviour) an older, pre-implementation design doc describes; any move, command or state-changing request of any kind (r20's); TLS or a team identity provider (r37's). Evidence: specs/017-web-front-door-read-only/{implementation-report,notes,baseline,overview,code-review}.md. NEXT: r20 (Gates on the web) is the ADMITTED NEXT ROW in the committed ordering, its dependencies r18 and r19 now both done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 13) 2026-12-07T05:59:47Z  human@batorfi  CLOSE r20  r20 -> 'done', outcome @PR#13 (branch 018-gates-on-the-web; spec specs/018-gates-on-the-web/spec.md; merged 2026-12-07T05:59:47Z, merge commit 5abc28b). Delivered: the ten-part gate brief (headline, orientation, decision, work, yardstick, evidence, risks, provenance, history, options, other actions) assembled honestly from real data only — the flow's own GateDefinition, the walk state, the record, and (for the two interface gates) a live read of the experience charter's and design system's own version frontmatter — with per-gate emphasis for the Roadmap gate (real proposal where one exists, honest 'not yet available' for profile/policy/budget/host) and the Merge gate (end-to-end story, honest 'not yet available' for knowledge), and never a recommended move, proved by a forbidden-field guard test, not by inspection alone (BRIEF-1/2/3/4/6). A move now carries stateVersion, a content hash of exactly the live facts that can change while a gate is open; decide() refuses stale on mismatch, additive to and distinguishable by shape (no winner field) from the existing lost-race/key-conflict refusals. Needs you (one inbox, three sections — waiting on you, suggestions, worth knowing — default-ordered by stakes/blocking/waiting-time, re-orderable without ever hiding an item) and the full brief/move/evidence/opinion surface reach both the browser (new Gate brief and Needs you regions on r19's existing SSE-fed page) and the kiln CLI (gate brief/move/evidence/opinion, needs, status) under identical rules (WEB-3 core, WEB-6, DIR-6, constitution IX). Evidence requests are additive, policy/budget-costed against the real kiln.config/ tree before they run, bounded by a named per-gate cap; KILN's opinion is a separate, explicitly-requested, unpersisted read, never blended into the evidence region. All 50 tasks done. A real /code-review pass, run after implementation, found and fixed 7 genuine issues: a failed/aborted evidence unit used to leave its grant's result unset forever, indistinguishable from still-running (now every terminal status is recorded); GET /needs cast its order query param with no validation, unlike the CLI's own check (both now validate against the same NEEDS_ORDERS vocabulary); moveOptions() derived 'note required' from the flow's raw rules rather than the field move.ts actually enforces (now reads g.noteRequired directly); PolicyApi.resolveModelFor re-parsed and re-validated the whole kiln.config/ tree on every call, including every brief read (now reads config-roster's already-fresh cache); the browser had no UI for requesting evidence or asking KILN's opinion, CLI-only (added, kept visually separate per BRIEF-6); two POST routes duplicated the same body-parsing try/catch (extracted to one helper); and the evidenceGrants/stateVersion trade-off (liveFactsOf keeps evidenceGrants hardcoded empty so a grant landing never makes an open gate's own stateVersion go stale — a deliberate, narrower scope than data-model.md's text, reverting it reproduces a 100%-reproducible race in feature-move.test.ts, confirmed and documented, not an oversight) was re-confirmed correct on review, not reverted. Evidence: packages/workers suite 48/48 and packages/durable suite 355/357 (the 2 non-passes confirmed pre-existing/environmental, zero diff on files involved — an r18 layering violation in seam.test.ts and a live-Ollama timeout under load in real-worker-walk.test.ts); full suite previously green at 1076/1085 with the remaining non-passes all confirmed pre-existing/environmental; quickstart.md Scenarios 1-6 run against a live kiln owner process and the real repository kiln.config/, including a real Ollama model call for Scenario 5 (more evidence) that landed a real grant end to end. Carries forward, honestly not built here: Scenario 2's exact 'a fix round completes while the same already-open gate is being read' narrative (the current gate kinds cannot reproduce it — fix rounds settle before a gate ever opens; the stale-move mechanism itself is proven generically instead); a genuine fresh-clone quickstart.md run in a brand-new checkout (every scenario instead run against the working tree's own live owner process); the Roadmap gate's 'real proposal, where one exists' path (confirmed, by reading director/src/planner.ts and store.ts directly, to have zero live producer anywhere in the system today — not a gap in this row's own tests, a gap in what the system can produce, to revisit once a later row wires a planner draft into admission). Evidence: specs/018-gates-on-the-web/{implementation-report,notes,spec,data-model,plan,tasks}.md. NEXT: r21 (Stepping in) is the ADMITTED NEXT ROW in the committed ordering, its dependency r20 now done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 14) 2026-12-08T06:02:42Z  human@batorfi  CLOSE r21 (stepping in) done, @PR#14 (merged 2026-12-08T06:02:42Z, merge commit e90f2c9). Gate log entry 14 records what was delivered: GATE-4 delegation (armed only at the Specification gate, auto-crossing Work plan through Documentation while clean, any judge's objection or a voluntary disarm ending it for good, Merge excluded unless explicitly included, a delegated approve always a distinct, correctly-attributed record); HITL-1 steering (a message reaches a running work step, recorded under the sender's name, refused by name against any judge step); HITL-2 risky-action approvals (a flagged tool call pauses for a person's allow/refuse, remembered across an owner restart, never a gate move); WEB-5 notifications (information only, never a decision, per-person gate-kind preferences); all four reaching both the CLI and the browser through the same channel contract. Evidence: 28 new/extended tests across durable, workers, server and CLI, all passing individually and together; two full six-package regression runs (789 tests) came back clean, every non-passing result checked by name against r20's own documented pre-existing/environmental issues and matching exactly; kiln check clean; a dedicated security test confirms all five new state-changing routes refuse a cookie-only secret and never trust a client-supplied actor field; the browser UI was live-tested end to end through a real Chrome session against a real running owner (delegation arm/disarm, notification preferences, gate brief/move, and judge non-steerability all confirmed with real round trips). Carries forward, honestly not built here: risky-call approval has no production tool flagged risky yet, so that mechanism is structurally complete but not organically reachable today (an accepted, honest scope limit, not a bug); one quickstart.md live-Ollama scenario step (a real reviewer's submit-verdict call combined with an armed delegation, in the same pass) was deliberately not re-run, each half already independently proven. Evidence: specs/019-stepping-in/{implementation-report,notes,spec,data-model,plan,tasks}.md. NEXT: r22 (Shaping the roadmap together) is the ADMITTED NEXT ROW in the committed ordering, its dependency r20 already done; it stays 'queued' until its own first gate opens (M4: 'active' requires a live gate); no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 15) 2026-12-08T07:30:00Z  human@batorfi  ADD-ROW r55  while answering a question about why the browser UI (packages/web/public/index.html) looks unstyled, found that KILN's own approved design system (docs/concepts/design-system.md, the teal-and-sand theme: tokens like page #F4F1EA, ink #14201F, teal accent #0F766E, and named status colours for waiting/passed/delegated/info/danger) has never actually been used by the web front door — r19, r20 and r21 each shipped real screens and regions against a small, hand-rolled, placeholder stylesheet instead (ad-hoc colours like the badge.open rule's #c99a0022, not the approved amber #FBEBCB/#8A4B04). No roadmap row claims this: EXP-6 only requires the charter and design system to be approved before the front door's screens (a timing precondition, already satisfied 2026-12-04, gate entry 11), EXP-2 is about the design system's own internal validity, and WEB-3's \"surfaces (from the mockups)\" is about which screens and regions exist, not their visual fidelity; r19's own Clarifications are explicit that row builds \"to the regions and journeys... not from scratch,\" never to the literal palette. r55 files the gap: wire the already-approved tokens, typography and status colours into the already-built screens and regions (workshop overview, factory live view, gate brief, delegation, notifications, risky-action approvals) — no new screens, no new design-system content, only the existing system applied to what r19, r20 and r21 already shipped. Answers EXP-2, EXP-6 and WEB-3 as written. Deps: r21 (done); queued immediately after r22 in the ordering — r22 stays the ADMITTED NEXT ROW, unchanged; no other row, dependency or order changed; chain_unattended=false. DRAFTED BY the build, at the human's own request; DECIDED BY: the human - P-VI/P-I - who files a row at the Roadmap gate; the human's own word in this conversation is what lands it (no pull request admits a row, only closes one).\n 16) 2026-12-09T09:36:18Z  human@batorfi  CLOSE r22 (shaping the roadmap together)  r22 -> 'done', outcome @PR#17 (branch 020-shaping-the-roadmap-together; spec specs/020-shaping-the-roadmap-together/spec.md; merged 2026-12-09T09:36:18Z, merge commit ba4484f). Delivered: the roadmap brief of the engineer's own inputs (kiln.config/roadmap-brief.md, validated like every other configuration file); a shaping session with the planner (ask/alternative, content-discipline-compliant via a new kiln.roadmap-session document plus ref/digest, reusing r18's one-shot planner step unmodified — no new interactive task kind); direct row edits and a new 'pin' marker the planner never silently changes; every roadmap version checked through checkDraft (a synthetic Draft wraps a non-draft commit so the SAME, already-tested r18 check rules apply to a pinned target exactly as a person-owned one); the Roadmap gate's stateVersion now bound to the latest passing roadmap version (approve admits exactly the version read, FR-040-045); journey coverage (EXP-5) read directly from the experience charter, never a knowledge index. Row/version/session logic lives in director (checkDraft's own layer); durable exposes it through an injected RoadmapApi port mirroring PolicyApi/WorkersApi, keeping the durable->director boundary intact. Full CLI, channel ops, and a minimal web UI (S7 Roadmap, previously a blank slate) all reach through the same channel-op pattern r19-r21 established (constitution IX). All 39 tasks done across 6 user stories. A process note, not a code finding: this branch's final implementation commit did not reach origin when PR #15 was first opened — PR #15 merged with only the spec/plan/tasks docs; the gap was found immediately after and closed by pushing the missing commit and merging it as PR #17, this entry's own outcome — the branch and its tests were never in question, only an earlier push. Test evidence (re-verified directly against this merge, not restated from an older run): kiln check 6/6 PASS; npm run test:new = 276 of 279 tests pass, the 3 non-passes confirmed pre-existing and unchanged from r21's own tree (re-run directly against the r21 merge commit e90f2c9 for comparison) — a layering module-count assertion in cli/tests/channel.test.ts (director-commands.ts's own #director/store.ts import substring-matches a regex meant for the real SQLite store, a pre-existing test over-match, not a boundary violation: kiln check boundaries itself PASSes) and two tests in cli/tests/model-commands.test.ts that depend on a real, local Ollama round trip and pass cleanly in isolation — the same load-dependent flake class r17/r20 already documented. Not built here, by this row's own Assumptions: no new interactive/conversational task kind (a shaping session is a sequence of existing one-shot planner steps, recorded together); wiring a 'split' draft into r14's split+revise Implementation-gate move (a later row's job); the knowledge index (still empty, r18's own carried-forward decision); team roadmap/quorum (r38) and bench (r35) content. Evidence: specs/020-shaping-the-roadmap-together/{spec,plan,tasks}.md. NEXT: r55 (the design system wired into the web front door, added at gate entry 15, queued immediately after r22) is the ADMITTED NEXT ROW; its dependency r21 already done; it stays 'queued' until its own first gate opens; no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 17) 2026-12-09T09:36:44Z  human@batorfi  CLOSE r55 (the design system wired into the web front door)  r55 -> 'done', outcome @PR#16 (branch 021-design-system-web-front-door; spec specs/021-design-system-web-front-door/spec.md; merged 2026-12-09T09:36:44Z, merge commit 5c3d755). Delivered: KILN's own approved teal-and-sand tokens, typography, spacing and status colours now actually used by packages/web/public/index.html's already-built screens and regions (workshop overview, factory live view, gate brief, delegation, notifications, risky-action approvals), replacing the ad-hoc placeholder CSS r19-r21 shipped with — no new screen, region or design-system content, only the existing, approved system applied to what was already built (answers EXP-2, EXP-6 and WEB-3 as entry 15 named them). Tokens hand-transcribed as CSS custom properties with no build step (decided at Clarifications: token churn does not yet justify a build dependency and seam); every ad-hoc '.badge' replaced by a status-pill (word + aria-hidden glyph, never colour alone, per foundations/color.md); native buttons in primary/secondary roles everywhere (18 buttons reclassified); the move-bar's single <select> replaced by one button per available move, per move-bar.md's own no-pre-selection rule; the Feature record's gate list rebuilt as a gate-rail of status-pills (one dot per gate, shaped and worded by its own decision state, including a danger role for a rejected gate, added beyond this row's own contract draft once the real markup needed it); dark mode automatic via prefers-color-scheme, no manual toggle (decided at Clarifications); no navigation rail introduced (decided at Clarifications: the layout foundation's fixed rail is a later, structural row's work). The design-system manifest's own implementation.tokens_build and implementation.components placeholders are now filled in, and CHANGELOG.md records the front door's first real use of version 0.2.1. All 29 tasks done across 5 user stories. Every foreground/background pairing this row uses was checked directly against the approved tokens/contrast.json registry and confirmed 'pass: true' in both light and dark modes before being used, by this row's own research, not by an automated gate — kiln/packages/web/tests/design-system.test.ts (7 tests, this package's first test file: full :root token coverage, no raw hex/system-font literal outside the token blocks, all five status-pill roles each pairing a -bg/-fg property, every glyph aria-hidden, button/focus-ring styles, the move-bar's <select> removal, dark-mode :root parity) and the pre-existing cli/tests/web-front-door.test.ts (8 tests) both run clean together (15 of 15) directly against this merge; kiln check 6/6 PASS. Not built here, by this row's own Assumptions: kiln check design-system (PRD EXP-2) — it does not exist anywhere in the codebase, this row depends only on r21, and building a DTCG-parsing, contrast-verifying checker is substantial, unrelated work, left for a later row; this row touches no data, gate, event or CLI command — a pure presentational change, CLI/browser parity unaffected since no new capability is added on either surface. Evidence: specs/021-design-system-web-front-door/{spec,plan,tasks}.md. NEXT: r23 (the factory knowledge base) is the ADMITTED NEXT ROW in the committed ordering, its dependency r20 already done; it stays 'queued' until its own first gate opens; no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 18) 2026-12-10T08:31:54Z  human@batorfi  CLOSE r23 (the factory knowledge base)  r23 -> 'done', outcome @PR#18 (branch 022-the-factory-knowledge-base; spec specs/022-the-factory-knowledge-base/spec.md; merged 2026-12-10T08:31:54Z, merge commit 13eb845). Delivered: a git-backed Obsidian vault per factory (raw/ immutable sources, pages/ the keeper's own writing, AGENTS.md/index.md/log.md, openable in Zed with no KILN-specific tooling); ingest, query and lint each a real kiln.unit task with role 'keeper'/'wiki-lint' (r18's existing walk mechanism, reused with zero changes to the engine itself); every wiki-changing operation commits an attribution-only event (wiki.ingest-started/-completed, wiki.query-answered, wiki.answer-filed, wiki.lint-finding, wiki.reverted) carrying a by actor (no Curator ACL until a later row, per Clarification); detectCuratorEdits distinguishes the keeper's own trailered commits from a human's direct vault edit (wiki.page-edited/wiki.schema-changed); the Merge gate's own brief now carries evidence.addsToKnowledge, read live from the record, never a second source of truth. T040's manual quickstart walk, including a real kill -9 mid-ingest against a live owner and a local Ollama model, found and fixed several real, previously-undetected bugs along the way: a keeper settle-timeout too short for a real multi-turn tool-calling loop; a too-small global tool-round budget; TaskApi.list() silently dropping a failed task's own error message; the keeper's prompt never naming its own tools/pages/ directory precisely enough; a retried ingest after a crash permanently stranding the original unit (fixed with a lookupIngestState classifier so a retry resumes the same unit, schedules a fresh one if it genuinely failed, or refuses if the source was already ingested, per FR-011); a markdown code-fence around the model's own final JSON; and two completeness tables (record/tests/support/examples.ts, contracts/src/events/factory-log-map.ts) missing this row's own nine wiki.* catalog types. kiln check 6/6 PASS against this merge commit; the full npm test suite reconciles cleanly — every remaining failure is a long-documented, pre-existing live-model flake, a contention artifact, or an unrelated pre-existing bug in a different row's own code/tests (director/questions.ts's layering violation; director/planner.ts's own output-read gap; channel.test.ts's own regex), none of them r23's. Evidence: specs/022-the-factory-knowledge-base/{spec,plan,tasks,implementation-report}.md. NEXT: r24 (implementation knowledge and the workshop wiki) is the ADMITTED NEXT ROW in the committed ordering, its dependency r23 now done; it stays 'queued' until its own first gate opens; no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; \n 19) 2026-12-12T18:41:33Z  human@batorfi  CLOSE r24 (implementation knowledge and the workshop wiki)  r24 -> 'done', outcome @PR#19 (branch 023-implementation-knowledge-and-the-workshop-wiki; spec specs/023-implementation-knowledge-and-the-workshop-wiki/spec.md; merged 2026-12-12T18:41:33Z, merge commit 612b591). Delivered: an automatic per-gate implementation digest (reacting to the existing gate.settled event, no new walk-engine hook) that folds a round's own record — decisions, prior rounds, fix-round verdicts, unit work, tool approvals, steering, and (for Architecture/Code-review/Verification/Merge) short labelled code excerpts from git history — into the keeper's own feature story page and whichever of technical overview/explainer/how-to its own page-type rules call for; a reference page generated deterministically from code at the Merge gate, with no model call and no kiln.unit task at all, per the row's own 'not written by the keeper' decision; a learning captured live from the event that revealed it (a failed fix round or a failed/aborted unit), proposable to the workshop wiki (kiln wiki propose) and refused outright, with nothing written anywhere, the moment any page in its citation chain is marked restricted; a second, separate workshop vault/store, pinned read-only into every factory vault's own workshop/ folder at a feature's admission, with a direct edit to that read-only copy caught by lint and reported, never silently kept (FR-043); two new lint checks (drift — a page citing code that changed since — and code-grounded-claims, by the strongest cross-family model) extending r23's existing lint pass; every gate brief, not only the Merge gate's, now shows the feature's full knowledge story — story page first, every other page labelled by type, open findings, and whether the workshop wiki has moved on since this feature's own pin — read live from already-committed events, never a second source of truth and never, anywhere, a condition any move checks (FR-053, constitution Article X). 59 of 60 tasks done; the one left open, T017, is an honest, deliberate gap (a live-model-prose claim no fake-model test can meaningfully verify; the underlying keeper.md instruction was independently confirmed present and correct). npm test (the full suite) exit 0; kiln check 6/6 PASS. Two real bugs were found and fixed before anything shipped: gate.settled's own data.key field is the MOVE's idempotency key, not the gate's own key — a genuinely different field the catalog names identically by coincidence; both new consumers that needed the gate's real key parse it from gateId itself instead, with the mistake named explicitly in comments at both sites so it is never made again. And keeper.md never instructed the model to record a code: [...] front-matter entry when citing an excerpt the digest handed it — found during a self-initiated, post-implementation audit of every FR against the actual code, since without it the drift check would never have had anything to check on a real keeper-written page in practice, even though the mechanism itself worked correctly against the generated reference page and test fixtures alike; fixed by stating the rule explicitly in the prompt (role version 5→6). A full FR-001–FR-062 audit against the implementation, run after all six user stories were otherwise complete, surfaced two apparent gaps that closer reading of the contract documents confirmed were already-documented, deliberate simplifications rather than bugs: FR-046's workshop-ops-on-a-separate-lane requirement (no second Factory/lane exists anywhere in this codebase today; contracts/workshop-wiki.md itself names the shared single-lane FIFO as the deliberate stand-in, deferred to r25's multi-factory host) and the reference page's/workshop pin's own lack of any dedicated wiki.* event (both rely purely on a git commit as their own audit record, a pattern FR-062's exact wording and contracts/workshop-wiki.md's own pin description both already sanction for 'generated/copied, not conversed' operations). FR-052's literal 'compare front-matter updated fields between the pinned copy and the live workshop vault' was deliberately simplified to a coarser, honestly-documented, event-only proxy (the feature's own admission time against any later wiki.workshop-updated event), since durable has no boundary-respecting way to read vault files directly (checks/boundaries.json forbids durable importing knowledge). Evidence: specs/023-implementation-knowledge-and-the-workshop-wiki/{spec,plan,tasks,implementation-report}.md. NEXT: r25 (one workshop, several factories) is the ADMITTED NEXT ROW in the committed ordering, its dependency r20 already done; it stays 'queued' until its own first gate opens; no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 20) 2026-12-14T08:04:56Z  human@batorfi  CLOSE r25 (one workshop, several factories)  r25 -> 'done', outcome @PR#21 (branch 024-one-workshop-several-factories; spec specs/024-one-workshop-several-factories/spec.md; merged 2026-12-14T08:04:56Z, merge commit f93bb9d). Delivered: a new workshop supervisor process, separate from any one factory (durable/src/factory.ts's 'one store, one owner' single-factory path left unchanged) — a factory registry; a shared model-pool scheduler wrapping exactly one real Residency (budget-aware admission queueing that never refuses, every waiting request re-evaluated on every release so nothing starves, no mid-generation preemption); cross-factory Needs You aggregation reusing each factory's existing person.needs channel op unmodified, finally giving the long-dormant 'by-factory' ordering real semantics; and a worktree-per-factory lifecycle with overlap detection between factories editing the same file. All durable through plain node:sqlite tables plus a JSONL event log at a new kiln.host/ directory, reusing owner-lock.ts's existing one-owner-per-store guarantee with no new lock code. Two honest architecture corrections were found and documented before anything shipped wrong: the supervisor's own storage is plain SQLite + JSONL, not a second Pi Durable store (openFactory turned out to be deeply wired to gate/walk/roadmap/wiki machinery, not a generic store-opener); and the unified supervisor channel was rehomed to packages/server/src/supervisor/, not packages/host/ as originally planned, since host and workshop are boundary-declared siblings that may never import each other while the channel's own dispatch needs both. US1 (the registry) and US2 (the shared model pool) — the row's own MVP, both built and tested end to end — plus US4 (cross-factory needs) and US5 (worktree/overlap) are complete; US3 (PPL-1, people and roles for a single user) was not started this pass, left open alongside several integration-wiring gaps (auto-registering a factory at owner startup; wiring a real kiln owner's real-workers.ts to the supervisor's shared residency; exposing the cross-factory inbox through kiln needs/the browser; the per-feature branch half of WORK-6, deliberately narrowed to worktree-per-factory only this pass) and quickstart.md's nine scenarios not yet run by hand. 32 of 49 task checklist lines done; every remaining gap is itemized, not silently dropped, in specs/024-one-workshop-several-factories/implementation-report.md. npm test (every directly new/touched file, individually, plus a near-complete full-suite run) passed; kiln check 6/6 PASS. Regression-testing this row's own changes surfaced and fixed 9 bugs in new code (documented in the implementation report) and separately turned up four genuinely pre-existing, unrelated bugs — confirmed by reproducing each identically on a clean main — three left as-is (two test false-positives dating to r18; a live-model test whose 300s timeout margin no longer clears this host's real multi-round conversation latency) and the most serious, a cleanup race in web-front-door.test.ts that can hang an entire npm test run indefinitely, filed separately as kiln#20 rather than fixed here. Evidence: specs/024-one-workshop-several-factories/{spec,plan,tasks,research,data-model,implementation-report}.md. NEXT: r26 (agents and flows) is the ADMITTED NEXT ROW in the committed ordering, both its dependencies (r18, r25) now done; it stays 'queued' until its own first gate opens; no row, dependency or order changed and no optional reshaping taken; chain_unattended=false. DRAFTED BY the build; DECIDED BY: the human - P-VI/P-I - who approved this row's closing at the Roadmap gate; the merge of the pull request that carries this entry is what lands it.\n 21) 2026-12-22T20:10:03Z  human@batorfi  ADD-ROW r59, r60  Concept Engineering joins kiln-v1 as two queued rows, placed after r34 in the committed ordering; r59 depends on r29, r33 and r34, r60 on r39, r43 and r59, and the release r32 now depends on both, which moves it later. Requirements CONC-1..16 and milestone M20 added to the PRD. r59 extends what r29 delivered: a new factory's first Roadmap gate will also need an approved vision, brief and PRD. No existing row's scope or status changed, no other dependency changed, and neither new row is started; chain_unattended=false. This log has no entries for changes made between entry 20 and this one; they are recorded in this file's prose and git history. Concept: docs/concepts/concept-engineering.md. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 22) 2026-12-25T14:50:54Z  human@batorfi  EDIT-ROW r37  Factories anywhere leaves kiln-v1 and is a kiln-v1.x row again, as it was before 2026-12-15. The release r32 no longer depends on it; r37 depends on r32 and stands right after it in the ordering. With it go HOST-2 (separate), HOST-3..7, WEB-2 (network), CFG-5, TEAM-9 (shared hosts) and the Hosts screen (S14). No other row, dependency or requirement changed: r37 was only waited for by r32, and no work on it had started. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 23) 2026-12-25T16:25:32Z  human@batorfi  ADD-ROW r61  The whole of KILN in the browser joins kiln-v1 as one queued row in six parts, after a review on 2026-12-25 found that 13 of the 21 screens still show sample data and that 15 of 33 command groups cannot be used in the browser, although the rows that were to build most of these screens are done. It depends on r26, r27, r29, r31, r33, r39, r43, r54, r56, r58 and r60, all done; the release r32 now depends on it. In the ordering it stands after r54, and r44 moves from after r43 to after r61, so that the order is r61, r44, r36, r32. Requirement WEB-7 added to the PRD. The Flows and Insights screens stay with r36 and Hosts with r37. No status and no other dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 24) 2026-12-26T11:10:17Z  human@batorfi  ADD-ROW r62  Targets and the comparison between workshops leave r36 and become one queued row of kiln-v1.x that depends on the release r32 and stands after r37 in the ordering. Decided as an answer to a question of r36's specification (specs/047-observability/spec.md, Clarifications). They are the rest of OBS-4. No other row, status or dependency changed by this entry; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 25) 2026-12-26T12:25:20Z  human@batorfi  ADD-ROW r63  KILN builds a real feature joins kiln-v1 as one queued row, placed after r36 and before the release r32 in the ordering; r32 now depends on it and waits. Work on r32 had begun with reading only, and the reading found that a feature begins only from a hand-written file, that a step is told no more than to complete its step, that the document gates have no document behind them, and that nothing commits what the workers write. The row depends on r26, r36, r60 and r61, all done. All of its work goes on one branch, 048-the-factory-flow. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 26) 2026-12-28T08:12:08Z  human@batorfi  ADD-ROW r64  Knowledge that links itself by meaning joins as one queued row, asked for after links on words (design g13) were built in r63's work on the agent files. It stands after r63 and before the release r32 in the ordering, but r32 does not depend on it: whether the release waits for it was not decided. It depends on r24 and r56, both done, and on r63. Comparing pages by meaning with a second model (embeddings) is left out until the simple way proves too weak. The PRD has no requirement for it yet: the row's specification proposes one. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 27) 2026-12-28T08:13:14Z  human@batorfi  EDIT-ROW r64  The row gets a second way to find links: a look through a whole knowledge base that runs only when an engineer asks for it, and finds new links by meaning between the pages that are there already. It takes the place of going through them once. No dependency, order or status changed. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 28) 2026-12-28T08:13:50Z  human@batorfi  EDIT-ROW r32  The release waits for r64, which is thereby a row of kiln-v1. This decides what entry 26 left open. No other dependency, order or status changed. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 29) 2026-12-28T08:17:01Z  human@batorfi  ADD-ROW r65  Clarify at the Specification gate joins kiln-v1 as one queued row: Spec Kit's speckit.clarify, started by a person at the gate, always optional. It depends on r63, stands after r64 and before r32 in the ordering, and r32 waits for it. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 30) 2026-12-28T08:17:23Z  human@batorfi  REORDER r65  Clarify at the Specification gate now stands before r64 in the ordering: it is smaller and serves every feature. The order is r63, r65, r64, r32. No dependency or status changed. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 31) 2026-12-28T15:46:26Z  human@batorfi  ADD-ROW r66  Factories that know of each other joins kiln-v1 as one queued row, for three gaps that the person named after asking how factories are kept from interfering: no early warning when two factories of one machine work in the same folders, changes that merge cleanly and still break each other, and writes to the workshop's knowledge base that take turns inside one factory only. The third was read in the code and not tried: the row begins by showing it. It depends on r25, r31, r39 and r63, all done, and on r64, stands after r64 and before r32 in the ordering, and r32 waits for it. The PRD has no requirement for the second gap yet: the row's specification proposes one. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 32) 2026-12-28T17:31:59Z  human@batorfi  MERGE  r64, knowledge that links itself by meaning, as PR #67. The trial with deepseek-v4.1-flash found 15 of 20 planted relations with 89 % of the suggestions right, in one run with the final text of the role (SC-003 wants 14 and 80 %). The last run of the suite had the 13 known failures and one more, a health check test that fails now and then on main as well; the merge was approved with that known.\n 33) 2026-12-28T17:38:27Z  human@batorfi  ADD-ROW r67  Deep research joins kiln-v1 as one queued row. The person decided: KILN's own agent researches, with Parallel for search only; a concept gets a link to research in a new version that a person approves; three lengths; and it is built now, before r66. It depends on r34, r56, r59, r60 and r64, all done, and r32 waits for it. The PRD has no requirement for it yet: the row's specification proposes one. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 34) 2026-12-28T20:34:23Z  human@batorfi  MERGE  r67, deep research, as PR #69. One short research with gemini-4-neon gave a complete page for $1.07, which the person read and found really good; two before it ended without a page and led to fixes. Merged with that known: the five researches of standard length (T038) are not done, so SC-001, SC-003 and SC-003a are open, and no research has used an academic source yet. The last run of the suite had the 13 known failures and two more under load, which pass alone.\n 35) 2026-12-28T20:48:40Z  human@batorfi  EDIT-ROW r66  The text of the row follows its approved specification (specs/052-factories-that-know-each-other): reserving files is taken out, and Architecture warns too. WORK-7 joins the PRD. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 36) 2026-12-28T22:33:51Z  human@batorfi  MERGE  r66, factories that know of each other, as PR #71. Sixteen prepared pairs of features are each said to be what they are, four processes that write 60 pages at once lose none, and all 182 crash tests pass. The last run of the suite had the 13 known failures and one more, the health check test that fails now and then on main as well (under the same load 41 of 72 runs on main, 50 of 72 here). Merged with that known: two real factories with real models side by side were not tried yet.\n 37) 2026-12-28T22:34:35Z  human@batorfi  ADD-ROW r68  KILN in Claude Code joins kiln-v1 as one queued row: a Claude Code plugin with the commands of the kiln CLI as skills. The person decided: a small set of skills by kind of work covers every command, instead of one skill for each; and Claude reads, explains and prepares, while each decision stays with the person, who confirms it themselves. It depends on r44, r61, r66 and r67, all done, stands before r32 in the ordering, and r32 waits for it. The PRD has no requirement for it yet: the row's specification proposes one. How the plugin finds an installed KILN is settled with r32, which makes KILN installable. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 38) 2026-12-29T06:45:05Z  human@batorfi  MERGE  r68, KILN in Claude Code, as PR #72. Eleven skills cover all 276 commands, and nothing that is for the person was carried out when each such command was run as Claude. With a real Claude Code on an invented workshop, 37 of 40 questions began with the right command (the goal is 36); it was 32 before the texts were changed. The last run of the suite had the 13 known failures and one more under load, which passes alone; the 182 crash tests passed before the last small fixes. Merged with that known: SC-005 needs people, SC-006 is not timed with the plugin added as the README says, and how the plugin finds an installed KILN is settled with r32.\n 39) 2026-12-29T10:14:33Z  human@batorfi  ADD-ROW r69  A live view into each step joins the roadmap as one queued row, at the person's request during the rehearsal of 2026-12-29 (\"it would be nice to peek into what is going on inside each gate's internal activities like a live view\"). In that rehearsal a worker used up its 60 replies on a task that was finished, a planner wrote 32,000 tokens that were cut off, and nobody could see either while it happened. It depends on r36 (traces) and r63 (live progress), both done, and on r32; it stands first after the release, in kiln-v1.x, because the person did not say that the release waits for it. The PRD has no requirement for it yet: the row's specification proposes one. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 40) 2026-12-29T10:18:14Z  human@batorfi  EDIT-ROW r69, r32  The live view into each step (r69) becomes part of kiln-v1: it no longer depends on r32, stands before it in the ordering, and r32 waits for it. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 41) 2026-12-29T15:52:52Z  human@batorfi  MERGE  r69, A live view into each step, as PR #74. In a trial with real models one small invented feature went from the Roadmap gate to the Merge gate for $1.14 while its steps were watched; a word said to the worker was read before its next reply, and a judge's words were held back until it had decided. Half of the words are on the screen within 1.0 s and 95 of 100 within 1.7 s, and watching makes a step no longer. Not seen with a real model: a worker near the end of its replies; no judge ran on Claude in the trial. Still open: somebody who did not build it tries it (T038, SC-008). The release r32 waits for no other row now and stays on hold until the person brings it back. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 42) 2027-01-02T09:19:15Z  human@batorfi  MERGE  r32, The release of KILN, as PR #75. The package of 0.1.1 was made from one commit and tried itself: installed on an empty account, set up, a small feature with played models from the Roadmap gate to the Merge gate, updated, taken back, removed. 190 crash tests and 42 tests of the release pass. Nothing is published with this merge: the person publishes 0.1.1 by typing its number. The acceptance of this row, a newcomer who decides their first Roadmap gate in under an hour (SC-001), is not shown yet: the person has found somebody, who begins once 0.1.1 is out (T036 to T038). All rows of kiln-v1 are done. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I.\n 43) 2027-01-02T10:15:28Z  human@batorfi  ADD-ROW  r70, The documentation of KILN, as a part of kiln-v1 after r32. Asked for on 2027-01-02, first for after the first release and then as part of it: release 0.1.1 is not published before r70 is done. Approved with its specification (specs/056-the-documentation), its structure of thirteen parts, eleven designs and the requirement DOC-1. No other row, status or dependency changed; chain_unattended=false. DRAFTED BY the assistant; DECIDED BY: the human - P-VI/P-I."
 },
 "trace": "P-VI (the Roadmap gate — gate0 — is the sole admission, human-only, always; admitted by human@batorfi 2026-10-22), P-VII (recorded), P-IX (roadmap fields)"
}
```

## Rendered table (projection of the head — a human view only)

*One explainer per row — what it delivers, its PRD requirements in full, how it is proven, the decisions that shape it —
is in [`explainers/`](./explainers/README.md).*

| id | phase | feature | deps | PRD requirements | acceptance (what proves the row) |
|----|-------|---------|------|------------------|----------------------------------|
| r12 | Foundation | **Foundations reset** | — | GATE-1/2, WORK-2, LANE-2, EVT-5 (validators), EXP-3 (flow data only) | new layout builds; legacy frozen; every ported test green; the flow data holds twelve gates and five judges; `kiln check` runs the network check |
| r42 | Durable core | **Spike: completing a waiting task from outside** | r12 | CORE-6 | go / go-with-fallback / no-go decided by a spike report; kill-at-every-step tests show one atomic move + completion, first move wins; a no-go re-opens the Roadmap gate |
| r13 | Durable core | **Durable core and the gate contract** | r12, r42 | CORE-1…5, CORE-7 (store), LANE-1 | kill the server at every step of a gate task: it resumes, waits, and settles only on a committed move |
| r14 | Durable core | **Gates as data, walked headless** | r13 | GATE-3/4/5/6, FLOW-1/2/3, FLOW-7 (default), EXP-3 | a scripted feature walks the twelve-gate flow from the CLI (two gates not applicable for a non-interface feature, recorded with their reason); `kiln check flow` refuses every invalid flow in its negative suite |
| r15 | Durable core | **The record** | r14 | EVT-1…5, EVT-3a, CORE-7 (archive; record size measured) | factory-log rebuilt byte-identical from events; the first program's committed walks (closed rows r1–r3, r7, r8) replay as streams; old event versions upcast on read |
| r16 | Workers | **Real local workers** | r13, r15 | WORK-1, 3–5, LANE-3 | a feature walks with real local workers and judges on Ollama; a crash mid-generation resumes without double-charging a tool |
| r17 | Workers | **Configuration as files** | r16 | CFG-1, 3, 4, 6 (local), 7 (roles), 8, MOD-1 (local) | a weaker judge binding is refused; a config change applies from the next step and is recorded with before/after |
| r18 | Director | **The director** | r14, r17 | DIR-1…5 | the same situation yields the same next step every time; planner drafts that fail checks never reach a person |
| r19 | Front door | **Web front door, read-only** | r15 | WEB-1, 2, 4, OBS-1 (basic), EXP-6 | a second browser tab without the secret sees nothing; a reconnect resumes from its last seq with no polling |
| r20 | Front door | **Gates on the web** | r18, r19 | BRIEF-1…4, BRIEF-6, WEB-3 (core), WEB-6, DIR-6, EXP-3 (briefs) | a person decides every gate of a real feature in the browser and from the CLI; a move on a stale state version is refused |
| r21 | Front door | **Stepping in** | r20 | HITL-1/2, GATE-4, WEB-5 | an armed tail crosses clean gates as *delegated*, and stops at the first objection; a judge cannot be steered |
| r22 | Front door | **Shaping the roadmap together** | r20 | DIR-7, EXP-5 | a roadmap shaped from inputs, conversation and pinned edits; approve admits exactly the version read |
| r55 | Front door | **The design system wired into the web front door** | r21 | EXP-2, EXP-6, WEB-3 | the web front door's screens and regions render from KILN's own approved teal-and-sand tokens, typography and status colours instead of placeholder CSS |
| r57 | Front door | **The full 19-screen frontend, mock data only** | r55 | EXP-6, WEB-3 (Must and Should) | every charter screen's real, production markup/CSS in kiln/packages/web against r55's own tokens, data behind a swappable mock interface — signs off the whole UX concept now; each real screen's own row wires in live data against this same markup, not a rebuild |
| r58 | Front door | **Serving the 20-screen frontend through kiln owner** | r57 | EXP-6, WEB-3 | kiln owner's web server serves any of r57's 20 screens as a real URL, not index.html alone; index.html's own already-real S1 is reconciled with r57's separate s1-workshop-overview.html so S1 has one live front door, not two |
| r23 | Knowledge | **The factory knowledge base** | r20 | KNOW-1 (factory), 2, 3, 4, BRIEF-5 | a wiki that opens cleanly in Obsidian and Zed; briefs cite pages and flag stale ones |
| r24 | Knowledge | **Implementation knowledge and the workshop wiki** | r23 | KNOW-1 (workshop), 5, 6 | a merged feature has a feature story grounded at a commit; a code change flags the pages it drifts |
| r56 | Knowledge | **Knowledge on the web** | r24 | WEB-3 (Should), KNOW-1…6 (read) | the Knowledge screen (S8) answers a question with citations and an honest "restricted" or "drifted" flag, read-only — the vault, not the browser, stays the source of truth. *Built wider than this at human@batorfi's request (2026-12-24): everything `kiln wiki` can do can be done on the screen, with the files still the source of truth. Open after PR #47: a person judges the ten answers of the local and of the cloud keeper (T026, T045, SC-011); an engineer who has not used the terminal tries it (T063, SC-015); nobody tried the screen with a screen reader* |
| r25 | Workshop | **One workshop, several factories** | r20 | HOST-1, HOST-2 (in-process), LANE-4, WORK-6, PPL-1 (single user) | three factories on one host share the model pool; one Needs you across them |
| r26 | Workshop | **Agents and flows** | r18, r25 | CFG-2, CFG-7 (try-runs), FLOW-4…9 | an added gate defined, checked, tried on a past feature, and chosen for one feature at the Roadmap gate |
| r27 | Workshop | **Health and broken guarantees** | r19, r15 | OBS-1 (core), OBS-3, OBS-5, OBS-6 | an injected broken guarantee is critical and recorded; a silent watcher shows *unknown*, never healthy |
| r53 | Workshop | **The Feed** | r22, r24 | FEED-1…5 | an item fed as a screenshot and a note is stored untouched, sorted into drafted destinations (only those this build has), routed by a person, and its trail shows *from your feed*; nothing is decided by feeding, and a routed item can be taken back |
| r28 | Getting started | **First run** | r17, r22, r23 | SETUP-1…11, EXP-1, EXP-2 | from install to a first Roadmap gate in under an hour on a fresh machine, nothing leaving it |
| r29 | Getting started | **New codebases** | r26, r28 | GREEN-1…5 | an empty repository reaches a merged walking skeleton that builds and passes from a clean clone |
| r30 | Getting started | **Existing codebases, part 1: profile and full scan** | r24, r28 | BROWN-1, BROWN-11 | a full scan of this repository writes module pages, a coverage report and open questions; a crash mid-scan resumes |
| r43 | Explore | **Explore space** | r30 | EXPL-1, EXPL-2 (core), EXPL-3 (ask, trace) | an explore space answers a new joiner's questions with citations and draws the architecture map — and writes nothing to the repository. *Open after PR #38: a public C# and a public Go repository checked by hand (T056), and the judged questions and the reader's test (T057)* |
| r31 | Getting started | **Existing codebases, part 2: baseline, territory, process** | r30, r21 | BROWN-2, 3, 5, 8 | a feature outside its territory is flagged at Code review; pre-existing failures never block on their own |
| r38 | Team | **Team space, part 1** | r24, r25 | TEAM-1, 2, 3, 8 | a team roadmap change takes effect only when the quorum has signed |
| r39 | Team | **Team space, part 2** | r38, r31 | TEAM-4…7, HITL-4 | overlapping claims surface at the Work plan gate; a required teammate review conditions *approve*; the Merge gate uses the code host's queue |
| r63 | The factory flow | **KILN builds a real feature** | r26, r36, r60, r61 | GATE-1…6, BRIEF-1…4, WORK-1, CFG-1, WEB-3 | a person approves a row at the Roadmap gate in the browser and the feature begins; at the Specification gate they read a real `spec.md`, comment on two requirements and see each comment answered in the next round; the feature reaches Merge with its code in commits; Now shows which gate is active and whether KILN or the person is next |
| r65 | The factory flow | **Clarify at the Specification gate** | r63 | GATE-8 | at the Specification gate a person starts the clarification, answers two questions, takes the suggested answer of a third and stops; `spec.md` holds the three under Clarifications and in the parts they change, each change is shown, and their comments and own words are still there; another feature is approved without it, and nothing asked for it. *Open: a clarification with five answers would cost about $0.90 with the standard model, nearly all of it thinking; it was not tried with a long specification or in another language* |
| r64 | Knowledge | **Knowledge that links itself by meaning** | r24, r56, r63 | KNOW-1, KNOW-3, KNOW-7 | a document is added, and its page shows at once which pages it belongs with, how and why; an older page shows the new one after a person accepted it; taking the document back takes its links back; no open page names a restricted one; an engineer asks for a look through the whole base, sees its size, model and likely cost before it begins, stops it, lets it go on, and gets a list of new links between older pages, each with its reason, to accept or turn down; one turned down does not come back at the next look; in an invented base with planted relations a stated share is found, and wrong ones are counted |
| r67 | Knowledge | **Deep research** | r34, r56, r59, r60, r64 | BENCH-4, KNOW-7, CONC-6 (beyond them; its specification proposes the requirement) | a person fills in a brief, answers two questions of the research agent, changes and approves the plan, and gets a page from the standard template that answers their three questions with a source for each statement; they have one part revised and complete it; the page stands in the workshop's knowledge base, linked to other research, and an approved concept links to it only after a person approved that version |
| r66 | Workshop | **Factories that know of each other** | r25, r31, r39, r63, r64 | WORK-6, WORK-7, TEAM-4 | two factories in one repository: the second one's Work plan gate names the first one's feature that changes the same file, and can wait for it; two features that merge without a conflict but break each other fail the tests on the combined code before either is merged, with both named; and two factories that write to the workshop's knowledge base at the same moment both succeed |
| r68 | Editor | **KILN in Claude Code** | r44, r61, r66, r67 | EDIT-9 | an engineer installs the plugin, asks in their own words what needs them, and reads a gate with Claude's help; Claude prepares the answer and cannot approve it, and the person confirms it themselves; every `kiln` command is reached by a skill, and a test fails when one is not; a restricted page is not shown to Claude |
| r69 | The factory flow | **A live view into each step** | r36, r63 | OBS-2, HITL-1 (beyond them; its specification proposes the requirement) | while a worker builds a task, a person opens the step and sees within two seconds which file it reads or changes and what it writes; they are warned before it runs out of replies, say a word to it, see when it was read, and it finishes; a judge can be watched and not spoken to; a finished step can be played again; a restricted page is not shown, and a run with the view open costs the same as one without |
| r32 | Release | **Cut the kiln-v1 release** | r21, r24, r26, r27, r29, r31, r33, r34, r36, r39, r43, r44, r45, r53, r54, r56, r57, r58, r59, r60, r61, r63, r64, r65, r66, r67, r68, r69 | §3.1 goals, M14 | a newcomer installs KILN, runs first setup on a real repository and decides its first Roadmap gate in under an hour |
| r70 | Release | **The documentation of KILN** | r32 | DOC-1 | somebody who never heard of KILN reads the first part and says what a gate is, who decides, and when they would not use it; an assistant with the bundle answers nine of ten prepared questions and names the page; a renamed command, a dead link and a lost page each make a check fail |
| r45 | Models | **Remote judges (judges-only hybrid)** | r27 | MOD-6, MOD-1 (remote), HITL-3 | a code reviewer runs on a pinned remote model; a provider outage makes the judged step wait; the egress audit lists each request with model served, provider and cost |
| r33 | Models | **Models beyond the machine** | r45 | MOD-1 (remote), MOD-2…5, HITL-3, CFG-6 (remote) | a hybrid factory's cloud judge sees only what policy allows; a local-only factory reaches nothing beyond loopback |
| r34 | Bench | **The bench, part 1: notebook and research** | — | BENCH-1…4, BENCH-7 | a notebook entry promoted to knowledge keeps its origin; research results are cited |
| r59 | Concepts | **Concept Engineering, part 1** | r29, r33, r34 | CONC-1…8, CONC-16 (CLI) | in an empty repository a person and the `concept-maker` produce an approved vision, brief and PRD with every idea's origin shown; the first Roadmap gate admits nothing before that; each public source used is cited and recorded; a `local-only` factory does the same with nothing leaving. *Open after PR #37: the reader's test (SC-014) and the search trial (T062)* |
| r60 | Concepts | **Concept Engineering, part 2** | r39, r43, r59 | CONC-9…15, CONC-16 (browser) | a concept revised during a feature leaves that feature's pinned version unchanged and flags the affected queued rows; an as-is concept set drafted from a scan labels every claim *measured* or *inferred*; a difference between concept and merged code is resolved only by a person. *Built in three parts (PR #39, #41, #43; repairs in #40 and #42). Open after PR #43: an engineer who knows a product marks how much of its as-is set is right (T056, SC-014); a small local model misses about half of the differences; nobody tried the screens with a screen reader* |
| r35 | Bench | **The bench, part 2: spikes and candidates** | r34 | BENCH-5, 6, 8, 9, 10–12 | a spike's report becomes evidence on a candidate shown at the Roadmap gate; spike code never merges. *Open after PR #48: an engineer who has not used the bench tries it (T053, SC-011); handing a spike on was not tried over a real server; no real model has done the whole walk; nobody tried the screen with a screen reader* |
| r54 | Workshop | **The Feed, the rest** | r53, r35, r39 | FEED-6, 7 | a note fed from the editor lands in the notebook labelled *fed*; one item shared to the team changes no team artifact by itself; a watched folder is off until turned on and listed in *Changes*. *Open: a person feeds from Zed itself, and somebody who has not used the Feed tries it (T041, SC-012); sharing was not tried over a real server; nobody tried the screen with a screen reader* |
| r61 | Front door | **The whole of KILN in the browser** | r26, r27, r29, r31, r33, r39, r43, r54, r56, r58, r60 | WEB-3 (rest), WEB-6, WEB-7, HOST-1, SETUP-1 (browser) | in a real factory no screen shows invented data; every waiting gate can be opened and decided in the browser, also after a restart; every `kiln` command has its place there or a stated reason why not, and a test fails when one has neither. *Built in six parts (PR #51 to #56). Open: a person who is new to KILN goes from `kiln init` to the first Roadmap gate, and someone who never used the terminal tries the browser (T072, SC-006, SC-011); a second person reads it for security; nobody tried the screens with a screen reader, and no cloud model answered from the new pages* |
| r44 | Editor | **KILN in Zed, phase 1** | r20, r24, r43 | EDIT-1, EDIT-2, EDIT-3 | every citation in a brief opens at its line in Zed; KILN tasks run from Zed; an engineer's own agent asks KILN's MCP server who is building a path, and the response is recorded |
| r36 | Observability | **Observability in full** | r27 | OBS-2, OBS-4, EVT-6, GATE-7 | one trace per feature; insights with counts and sample sizes; time travel to any moment. *Open: no program that collects traces was tried, only a played one (T042); nobody but its author read the numbers (SC-009, SC-010); nobody tried the pages with a screen reader* |
| r37 | kiln-v1.x | **Factories anywhere** | r32 | HOST-2 (separate), HOST-3…7, WEB-2 (network), CFG-5, TEAM-9 | a factory moves between hosts with handover; a network failure approves nothing |
| r62 | kiln-v1.x | **Insights, the rest: targets, and comparing workshops** | r32 | OBS-4 (targets, team comparison) | a target on how the factory works is shown beside its measure and changes nothing by itself; three workshops that agreed see ranges, and no workshop or person is ranked |
| r46 | kiln-v1.x | **Explore: as-is specifications** | r32 | EXPL-6, EXPL-7 | a module's as-is specification cites every requirement to code; a person confirms or corrects each; characterization-test proposals pin the confirmed ones |
| r47 | kiln-v1.x | **Explore: tours and archaeology** | r32 | EXPL-4, EXPL-5 | an expert-reviewed tour opens every stop at its line; recovered decisions are confirmed, corrected or rejected by a person |
| r48 | kiln-v1.x | **Explore: readiness** | r46, r35 | EXPL-8, EXPL-10 | the readiness report names candidate territories and first features with evidence and scores no person; adoption stages 0–2 are recorded |
| r49 | kiln-v1.x | **Explore: legacy languages** | r32 | EXPL-9 | a scan of a legacy-language repository reports exactly which files were parsed and which only inferred |
| r40 | kiln-v1.x | **Existing codebases, the rest** | r31, r35, r48 | BROWN-4, 6, 7, 9, 10, 12 | a rehearsal on a past change compares the judges' findings with what the team merged |
| r41 | kiln-v1.x | **New codebases, the rest** | r29, r35, r39 | GREEN-6…9 | conventions written by the skeleton are enforced from feature two; a team starts a product together |
| r50 | kiln-v1.x | **KILN in Zed, phase 2: the Agent Panel** | r32 | EDIT-4 | a full gate brief read in Zed's Agent Panel with every citation followed in the editor; a held risky action approved there |
| r51 | kiln-v1.x | **KILN in Zed, phase 3: decide where the code is** | r50 | EDIT-5, EDIT-6 | a Code review gate decided in Zed on the full brief through the same intake as the browser; a stale move from Zed is refused |
| r52 | kiln-v1.x | **KILN in Zed, phase 4: ambient and team** | r51 | EDIT-7, EDIT-8 | editing a claimed path warns in the buffer; a teammate's required review given from a shared Zed workspace is mirrored into the owner's record |

All rows: status **queued**, except **r12 — `done` (`@PR#2`, closed at the Roadmap gate of 2026-10-25)** and **r42 — `done` (`@PR#4`, verdict `go`, closed at the Roadmap gate of 2026-10-26)** and **r13 — `done` (`@PR#6`, closed at the Roadmap gate of 2026-10-27)** and **r14 — `done` (`@PR#7`, closed at the Roadmap gate of 2026-10-28)** and **r15 — `done` (`@PR#8`, closed at the Roadmap gate of 2026-10-29)** and **r16 — `done` (`@PR#9`, closed at the Roadmap gate of 2026-11-03)** and **r17 — `done` (`@PR#10`, closed at the Roadmap gate of 2026-12-03)** and **r18 — `done` (`@PR#11`, closed at the Roadmap gate of 2026-12-04)** and **r19 — `done` (`@PR#12`, closed at the Roadmap gate of 2026-12-04)**. One row = one feature through the flow (the Roadmap gate and eleven feature gates, two of them conditional); each row's Concept or Specification gate may
still split it (`split+revise` at the Implementation gate exists for exactly this).

## How the program is cut

**Principles used.** Every row ends usable and checked (PRD §11). Each row is one reviewable feature, not a milestone; the
PRD's larger milestones are split where one feature would be too big to review (M1 → r13/r14, M3 → r16/r17, M5 → r20–r22,
M7 → r23/r24, M8 → r25–r27, M13 → r34/r35, M12 → r38/r39, M15 → r30/r31/r40, M16 → r29/r41). Riskiest foundations first:
the durable gate contract (r13) and the record (r15) are what every later promise rests on — and the one unproven
primitive under the contract is spiked first (r42, id out of sequence because ids are never reused), so a no-go surfaces
before anything is built on it.

| Phase | Rows | Ends with |
|---|---|---|
| **Foundation** | r12 | the new layout with every kept rule ported and tested |
| **Durable core** | r42, r13–r15 | a feature walks the twelve-gate flow headless, survives any crash, and is fully recorded |
| **Workers** | r16–r17 | real local models doing the work and judging it, configured as files |
| **Director** | r18 | deterministic orchestration with a checked planner |
| **Front door** | r19–r22, r55, r57–r58, r61 | a person runs a real feature from the browser — gates, briefs, delegation, steering, roadmap shaping — in KILN's own design system, with a clickable mock of all 19 charter screens for sign-off, and at the end everything the terminal can do (r61) |
| **Knowledge** | r23–r24, r56, r64, r67 | a factory wiki and implementation knowledge readable in Obsidian and Zed, the Knowledge screen (S8) in the browser, pages that are linked by meaning (r64), and deep research from a brief to a cited page (r67) |
| **Workshop** | r25–r27, r53–r54, r66 | several factories, which know of each other's work (r66), added gates and flows, health with broken-guarantee signals and the Health screen (S15), and the Feed screen (S19), including its rest |
| **Getting started** | r28–r31 | the First run screen (S11) in the browser, new codebases, existing codebases with a full scan |
| **Explore and editor** | r43, r44, r68 | exploring a codebase before adopting the factory; KILN in Zed — links, tasks, vaults and a read-only MCP server; and KILN in Claude Code, a plugin with skills for every command (r68) |
| **Team** | r38–r39 | a small team of personal workshops sharing one codebase through a team space — roadmap, claims, reviews, merging — with the Team space (S10) and People (S18) screens |
| **Models** | r45, r33 | remote judges first, a pinned judges-only hybrid, then models beyond the machine for every role, with the Models & policy screen (S9) |
| **Bench** | r34–r35 | the private notebook with research steps, spikes in throwaway worktrees, and the candidate list the Roadmap gate reads, with the Bench screen (S17) |
| **Concepts** | r59–r60 | a shared, approved concept of the product and its PRD, from which the roadmap is drawn and which stays current as features ship, with the Concepts screen |
| **Observability** | r36 | per-feature traces, insights with honest numbers, time travel in the record explorer, with the Insights screen (S16) and the Flows screen (S13, unclaimed when r26 closed) |
| **The factory flow** | r63, r65, r69 | a real feature from the Roadmap gate to Merge: documents at the gates, comments on their parts, full agent files, live progress, and questions on demand that make a specification clearer (r65), and a live view into each running step (r69) |
| **Release** | r32 | **`kiln-v1`** |
| **kiln-v1.x** | r37, r40–r41, r46–r52, r62 | factories anywhere with the Hosts screen (S14) and shared hosts, targets and the comparison between workshops (r62), the rest of Explore (as-is specifications, tours, readiness, legacy languages), the rest of existing and new codebases, and KILN in Zed phases 2–4 |

**The `kiln-v1` line.** r12–r32 (with r42, r38, r39, r43, r44, r53 and, since 2026-12-15/16, r33–r36 and r54, and since 2026-12-22, r59–r60, and since 2026-12-25, r61, since 2026-12-26, r63, and since 2026-12-28, r64, r65, r66, r67 and r68, and since 2026-12-29, r69) deliver the PRD's
definition of `kiln-v1`: M0–M8 and **M12 (the team space)** plus the *Must* items of M9, M15 and M16, and M14's release. M12
joined `kiln-v1` on 2026-10-21, when a **small team** became the primary user (`user-experience.md` decision 23). The release
depends on every `kiln-v1` row (r21, r24, r26, r27, r29, r31, r33, r34, r36, r39, r43, r44, r45, r53, r54 and, through
them, the rest), matching PRD M14. r43 (the explore space) and r44 (KILN in Zed, phase 1) joined `kiln-v1` on 2026-10-22 as
the minimal parts of the Explore and editor proposals. r53 (the Feed) joined `kiln-v1` on 2026-10-25; r54, the rest of the
Feed (the destinations that need the bench, sharing and the watched inbox, FEED-6, 7), joined on 2026-12-15 — and with it,
the bench (r34, r35), which r54 already needed: team bench work (BENCH-9) is no longer deferred to `kiln-v1.x`, it ships
with the release. Factories anywhere (r37) joined with them and left again on 2026-12-25 at human@batorfi's request: in
`kiln-v1` every factory runs on its workshop's own machine, and shared hosts (TEAM-9) follow in `kiln-v1.x`. r45 (remote
judges) and r36 (observability in full) also joined on 2026-12-15, each now depending on r27 instead of on the release; r33
(models beyond the machine, which depends on r45) joined on 2026-12-16, closing the gap left when 2026-12-15's edit moved
r45 without also making r33 itself gate the release. r56 (Knowledge on the web) joined `kiln-v1` on 2026-12-16 too, as a new
row depending on the already-`done` r24 — the one screen left behind when its natural owners (r23, r24) closed without it.
r57 (the full 19-screen UX prototype) joined the same day, depending only on r55 — a mock-data, clickable walkthrough of
every charter screen for early sign-off, reused as each real screen's own row (r27, r28, r33, r35, r36, r37, r39, r53, r56)
starts its UI, rather than thrown away once the real screen ships. r59 and r60 (Concept Engineering, PRD M20) joined
`kiln-v1` on 2026-12-22 at human@batorfi's request, and the release now depends on both. r61 (the whole of KILN in the browser)
joined on 2026-12-25 at human@batorfi's request. r63 (KILN builds a real feature) joined on 2026-12-26 at human@batorfi's request, and
the release waits for it. r64 (knowledge that links itself by meaning) joined on 2026-12-28 at human@batorfi's request, and so
did r65 (clarify at the Specification gate), r66 (factories that know of each other), r67 (deep research) and r68 (KILN in Claude Code); the release waits for all five. r69 (a live view into each step) joined on 2026-12-29 at
human@batorfi's request, and the release waits for it too.

**Every mockup screen but Hosts ships with the release, not just the core ones.** Also decided 2026-12-16, at human@batorfi's own
request: the experience charter's full 19-screen UX — WEB-3's *Must (core)* screens (already built: S1, S3–S7) and its
*Should (rest)* screens alike — is now `kiln-v1`'s own commitment (except S14 Hosts, since 2026-12-25), not an optional extension left to chance. Every
previously-unclaimed or charter-deferred screen now has a named, `kiln-v1` row: S8 Knowledge → r56; S9 Models & policy →
r33; S10 Team space and S18 People → r39; S11 First run → r28 (already implied, now explicit); S13 Flows → r36 (unclaimed
when r26 closed having built only S12 Agents); S14 Hosts → r37 (`kiln-v1.x` since 2026-12-25; until then its page shows sample data, and no other screen links to it); S15 Health → r27; S16 Insights and S17 Bench → r36/r35
respectively, un-deferring `experience-charter.md`'s own prior "no wireframe: deferred" note for both (amended the same
day). Each row's own *claim* to build its screen is now set at the roadmap level; each row's own *spec* still decides the
screen's exact shape when that row is specified — the same relationship r26's spec already had with S12/S13, just resolved
the other way for every remaining screen at once.

**What became of these claims.** A review on 2026-12-25 found that not every row built the screen that is named for it above:
S2–S7, S11, S12, S15 and S20 still showed sample data, partly because a row's own specification left its screen out. **r61** built them
all, and **r36** built S13 and S16.

**After `kiln-v1`.** r37, r46–r52, r40 and r41 follow as `kiln-v1.x`. Each depends only on the release (or on its own earlier
part, or on r35 — already in `kiln-v1` since 2026-12-15 through r54), so their order can be reshaped freely at later Roadmap
gates without touching anything built before. r40 and r41 wait on r35 because their evidence comes from research and
spikes; r48 (Explore: readiness) does too, for the same reason.

## Decisions needed before rows fire

From PRD §14, placed at the row that needs them:

| Before | Decision |
|---|---|
| **r12** | ~~keep a terminal surface (the r9 work) or retire it~~ — **decided 2026-10-21: retired**; `legacy/` is frozen and retired, the terminal surface is the `kiln` CLI (PRD §14.1, WEB-6) |
| **r12 / r14** | the legacy `kiln/contracts/gate-rail.md` (old gate names, four line-of-defense roles, the 1.0.0 move table) is rewritten for constitution v2.1.0 and the decided move set — Code review `approve · revise · restart`, reject-to-earlier, five built-in judges, twelve gates with Architecture, Experience design and UI review — as r14 encodes the flow as data; `firing-ready` reads it, so it changes with its checks |
| **r28** | ~~first-run choices~~ — **decided 2026-10-21**: demo downloaded on request; 32 GB minimum, 64 GB recommended; Spec Kit upgrades offered at the Roadmap gate; other integrations coexist (SETUP-2, 7, 10) |
| **r30 / r31** | ~~scan depth, history, discussions, territory, PR edits, flaky tests~~ — **decided 2026-10-21**: deep inside the territory and a map outside; 2 years of history in detail; titles and links unless opted in; territory enforced at the tool level; teammates' PR edits recorded and re-verified; flaky tests offered as candidates (BROWN-2, 3, 5, 11) |
| **r29** | ~~starter templates, library skeleton, Decisions gate~~ — **decided 2026-10-21**: no templates; a library skeleton is build, test, CI, packaging and one public function; no built-in Decisions gate (GREEN-4, 5) |
| **r12** | ~~the legacy live-Pi tests failing on Pi 1.1.0~~ — **decided 2026-10-22**: the suite skips with a printed reason on an unmeasured Pi version; re-measuring is a legacy chore |
| **r17 / r28** | ~~Ollama `:cloud` tags under `local-only`~~ — **decided 2026-10-22**: recorded as remote and refused; `kiln doctor` checks Ollama's cloud features; the network allowlist excludes `ollama.com` (CFG-6, SETUP-2) |
| **r43 / r46–r49** | ~~Explore's open questions~~ — **decided 2026-10-22** (defaults): the explore space is its own lightweight kind; knowledge shared as the vault and through the team space; MCP access via r44; as-is specifications drift-flagged like knowledge; legacy languages chosen by demand at r49; the readiness report exportable with restricted content redacted; no separate early release (`code-exploration.md` §15) |
| **r44 / r50–r52** | ~~Zed's open questions~~ — **decided 2026-10-22** (defaults): moves from Zed in phase 3, Code review first; factory worktree for factory work, the engineer's clone for knowledge; Zed first on editor-neutral protocols; adapter identity a session token in the OS keychain; MCP only for allowed clients; browser fallback if elicitation falls short (`zed-integration.md` §12) |
| **r45** | ~~hybrid's open questions~~ — **decided 2026-10-22** (defaults): judges-only first; the planner stays local unless an Operator binds it remote; judge fallback only to a second provider of the same model; judge context = the diff, specification, design, touched files and their direct dependents' interfaces, configurable; insights show judge comparisons, never recommend; routers allowed pinned, provider identity recorded on every request (`hybrid-deployments.md` §10, `model-routers.md` §7) |
| **r42** | ~~how external completion of a waiting task is settled~~ — **decided 2026-10-21**: a time-boxed spike row before r13 with a go/no-go; default fallback an upstream proposal plus a KILN decision table in the same SQLite transaction (PRD CORE-6) |
| **r13 / r15** | ~~store lifetime~~ — **decided 2026-10-21**: one store per factory; closed features archived beside it; the record unsegmented in `kiln-v1`, measured in r15 (PRD CORE-7) |
| **r15** | ~~event schema evolution~~ — **decided 2026-10-21**: upcast on read; stored events immutable (PRD EVT-3a) |
| **r16** | ~~workspace isolation~~ — **decided 2026-10-21**: a KILN-managed worktree per factory, a branch per feature; row task cleans its branch, factory its worktree (PRD WORK-6) |
| **r16** | ~~model residency vs. harness requests~~ — **decided 2026-10-21**: every request through the lane via a KILN provider; housekeeping on the resident model (PRD LANE-3, OBS-5) |
| **r16** | ~~session reuse~~ — **decided 2026-10-21**: a fresh conversation per step; only `revise` continues one (PRD WORK-1) |
| **r18** | ~~the planner's limits~~ — **decided 2026-10-21**: strongest model by default; only proposes changes to rows the engineer wrote (PRD DIR-5) |
| **r19** | ~~user-facing words~~ — **decided 2026-10-21**: Factory / Feature / Step; *flow* = gate sequence only; people see *Knowledge*; metaphor in name and docs only (§14.5) |
| **r20** | ~~recommending a move; limits on more evidence~~ — **decided 2026-10-21**: no recommendation in the brief, only on request and labelled; more evidence additive, costed, policy-bound (§14.6, BRIEF-6) |
| **r23** | ~~wiki keeper, review age, code reproduction~~ — **decided 2026-10-21**: dedicated keeper role; 90 days or drift; short excerpts, generated reference pages; workshop wiki pinned per feature (§14.2–4) |
| **r26** | ~~added gates as arming points; `applies_when` on the diff~~ — **decided 2026-10-21**: Specification only; deterministic diff predicates; judge instruction changes need a try-run from r26 on (§14.12, CFG-7) · ~~several Deciders on one gate~~ — **decided 2026-10-21**: one decision per gate; agreement as required reviews that condition *approve* (§14.7) |
| **r33** | egress policy language and model-family identity (§14.9) |
| **r59 / r60** | authority, location, role, reach, release — **decided 2026-12-22** (`concept-engineering.md`). **Decided 2026-12-23** for r59: the vision belongs to the person who creates it; public search is Parallel Search on its EU endpoint, the default once a person accepts it (`search-providers.md`); transcripts stay private until their author deletes them; an existing PRD can be imported as a draft. **Decided 2026-12-24** for r60: only what is not restricted goes to the team, and each member's own egress policy applies; a picture is text that KILN draws itself, so no rendering tool and no image model; an ordinary concept is approved by its owner alone, the vision and the PRD by the deciders' quorum; the charter is at 0.5.0 |
| **r35** | ~~research and spike capacity on shared hosts; keeper suggestions off-switch; spike retention~~ — **decided** with r34 and on 2026-12-25: first come, first served, below feature work; the switch exists; branches of ended spikes stay until their owner deletes them (§14.11) |
| **r37** | workspace moves; workshop failover; container forms; other storage adapters (§14.8 — hosts in several workshops already answered: yes) |
| **r38** | ~~quorum rules, claim expiry, publishing levels~~ — **decided 2026-10-21**: majority quorum (rules and membership by the same quorum); activity-renewed claims, 7 days / 48 hours; coordination as a floor (§14.10) |

Decided 2026-10-21, before r14 encodes them: the flow's proposals P1–P6 (`the-flow.md` §11) are accepted and its open
questions answered (§12) — Code review offers `approve · revise · restart`, a reject may name an earlier gate at any time,
no lighter re-crossing, no Documentation skip; the move kinds stay closed. Health's director-rule question (`health.md` §15)
was decided the same day: pause-only rules written by an Operator (PRD OBS-6).

## What the Roadmap gate decided (2026-10-22)

*Approved as proposed; the items below are kept as the record of what was put to the gate.*

1. **The program** — the rows, their order and dependencies, and the `kiln-v1` line at r32.
2. **The first row** — **r12** is the admitted next row; nothing else is chained (`chain_unattended=false`). *(r12 closed `done` at PR #2, r42 at PR #4, verdict `go`, r13 at PR #6, r14 at PR #7, r15 at PR #8, r16 at PR #9, r17 at PR #10, r18 at PR #11, r19 at PR #12, r20 at PR #13, and r21 at PR #14; **r22** is the next row in the committed ordering.)*
3. ~~**The open decision before r12** — terminal surface kept or retired.~~ Decided 2026-10-21: retired; the CLI is the
   terminal surface. Also enacted before this gate: **constitution v2.0.1**, under which this program is admitted.
4. **Optional reshaping** — *not taken.* For example: pull **r27 Health** earlier (right after r19) if broken-guarantee signals should
   watch the durable core from the start; or move **r30/r31 Existing codebases** ahead of **r29 New codebases** if KILN's
   first real users bring existing repositories.

## Guardrails this program keeps

- **Admitted by a person.** `gate0.status` is `approved` with `decided_by: human@batorfi` and the time of the move; at admission no row was
  `active` or `done` (r12, r42, r13, r14, r15, r16, r17, r18, r19, r20 and r21 have since closed `done`, `@PR#2`, `@PR#4`, `@PR#6`, `@PR#7`, `@PR#8`, `@PR#9`, `@PR#10`, `@PR#11`, `@PR#12`, `@PR#13` and `@PR#14`, by human gate entries); the draft's author was not its decider.
- **History is kept.** The previous program is archived unchanged with its Gate 0 log; no closed row is rewritten.
- **Ids are unique.** New rows start at r12; `specs/001–008` stay the record of the old rows.
- **Valid by construction.** Every dependency names an existing row and appears earlier in the ordering, so the graph is
  acyclic (M1); the approved state carries a full human-decided record (M3); no row carries a gate, and only r12 carries an outcome (`@PR#2`) (M4).

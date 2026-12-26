> Status: index — **final** (2026-10-21, human@batorfi)
> Type: decision index
>
> Scope note: the one list of KILN's design decisions — what was settled when the concept set was finalized on
> 2026-10-21, and what is still open, each placed at the roadmap row that needs it. Each decision is recorded in full in
> the doc it belongs to; this page only points there. Nothing here admits a row: the program is admitted only at the
> **Roadmap gate** (`specs/ROADMAP.md`) — which admitted it on 2026-10-22.

# KILN — decisions, settled and open

## 1. Settled on 2026-10-21, 2026-10-22 and later

Decided by human@batorfi, in order of priority. The PRD (§14, and the requirement named) and the roadmap's *Decisions
needed before rows fire* table carry the same decisions.

| # | Decision | Recorded in | Row |
|---|---|---|---|
| 1 | **Constitution v2.0.1** — II every judge on the strongest model; III one lane per factory; VII the event stream is the record; VIII local by default; IX a loopback front door, never a source of truth; new X knowledge is context, XI a factory is portable, XII workshops are sovereign; the flow and roles as invariants; pinned dependencies; the closed move kinds | [constitution](../../.specify/memory/constitution.md) | before the Roadmap gate |
| 2 | The Pi-embedded terminal UI (r9) is **retired**; the `kiln` CLI is the terminal surface | PRD §14.1, WEB-6 · [user-experience](./user-experience.md) 14 | r12, r20 |
| 3 | Completing a waiting Pi Durable task from outside is settled in a **go/no-go spike** before the durable core; fallback: upstream, then a KILN decision table in the same transaction | PRD CORE-6 · [pi-durable](./pi-durable.md) §12 | r42 |
| 4 | **The move set**: Code review offers `approve · revise · restart`; a reject may name an earlier gate at any time; no lighter re-crossing; no Documentation skip; proposals P1–P6 accepted | [the-flow](./the-flow.md) §11–12 · PRD GATE-2 | r14 |
| 5 | **One store per factory**; closed features archived beside it; the record never archived and unsegmented in `kiln-v1`; telemetry 90 days | PRD CORE-7 · [the-record](./the-record.md) §18 | r13, r15 |
| 6 | Event schemas evolve by **upcasting on read**; stored events are immutable | PRD EVT-3a · [the-record](./the-record.md) §18 | r15 |
| 7 | **A KILN-managed worktree per factory, a branch per feature**; never a person's clone; the row cleans its branch, the factory its worktree | PRD WORK-6 · [web-front-door](./web-front-door.md) §12.7 | r16 |
| 8 | **Every model request goes through the lane**, harness housekeeping included; a model loaded outside KILN is a broken guarantee | PRD LANE-3, OBS-5 · [pi-durable](./pi-durable.md) §12 | r16 |
| 9 | **A fresh conversation per step**; only `revise` continues one | PRD WORK-1 · [web-front-door](./web-front-door.md) §7 | r16 |
| 10 | The planner runs on the **strongest model** by default and only **proposes** changes to the engineer's rows | PRD DIR-5 · [the-director](./the-director.md) §8 | r18 |
| 11 | **Factory, Feature, Step**; *flow* means only the gate sequence; people see **Knowledge**; the kiln metaphor stays in the name and docs | PRD §14.5 · [user-experience](./user-experience.md) 15–17 | r19 |
| 12 | The brief **never recommends a move** (KILN's opinion only when asked); more evidence is additive, costed and policy-bound | PRD BRIEF-6 · [user-experience](./user-experience.md) 18–21 | r20 |
| 13 | **One decision per gate**; agreement among several people as required reviews that condition *approve* | PRD §14.7 · [user-experience](./user-experience.md) 22 | r13, r26 |
| 14 | A **small team** is the primary user: personal workshops joined by a team space, which is part of `kiln-v1` | PRD §11 · [user-experience](./user-experience.md) 23 | r38, r39 |
| 15 | Team space: **majority quorum** (rules and membership by the same quorum); claims renewed by activity, 7 days / 48 hours; **coordination as a floor** | PRD TEAM-2…4 · [team-space](./team-space.md) 11–14 | r38, r39 |
| 16 | Knowledge: a **dedicated keeper role**; stale at 90 days or on drift; the workshop wiki pinned per feature; reference pages generated from code | PRD KNOW-2, 5, 6 · [factory-wiki](./factory-wiki.md) §14 | r23, r24 |
| 17 | Flows and agents: **Specification is the only arming point**; deterministic diff predicates in `applies_when`; judge changes need a try-run; `kiln.config/` per workshop | PRD CFG-2, CFG-7, FLOW-4 · [extensible-flow](./extensible-flow.md), [configuration](./configuration.md) | r17, r26 |
| 18 | Health: **pause-only director rules**; daily re-surfacing; per-host baselines; a standard diagnostic bundle | PRD OBS-6 · [health](./health.md) §15 | r27 |
| 19 | First run: demo **downloaded on request**; **32 GB minimum, 64 GB recommended**; Spec Kit upgrades offered at the Roadmap gate; other integrations coexist | PRD SETUP-2, 7, 10 · [first-run](./first-run.md) §15 | r28 |
| 20 | New codebases: **no starter templates**; a minimal library skeleton; no built-in Decisions gate | PRD GREEN-4, 5 · [greenfield](./greenfield.md) §17 | r29 |
| 21 | Existing codebases: **territory enforced at the tool level**; deep scan inside, a map outside; 2 years of history in detail; teammates' PR edits re-verified; flaky tests offered as candidates | PRD BROWN-2, 3, 5, 11 · [brownfield](./brownfield.md) §15 | r30, r31 |
| 22 | Experience: waiting gates **never escalate**; a **direct, plain** voice; **WCAG 2.2 AA** and localisable text; Needs you order per person; one roadmap alternative at a time | [user-experience](./user-experience.md) 24–26 · [the-director](./the-director.md) §8 | r19–r22 |
| 23 | **Proposals into the roadmap proposal** (2026-10-22): the minimal **explore space** (r43) and **KILN in Zed, phase 1** (r44) join `kiln-v1`; **remote judges** (r45) open `kiln-v1.x`; the rest of Explore (r46–r49) and Zed phases 2–4 (r50–r52) follow | PRD §6.21–6.22, MOD-6, M17, M18 · [code-exploration](./code-exploration.md) · [zed-integration](./zed-integration.md) · [hybrid-deployments](./hybrid-deployments.md) | r43–r52 |
| 24 | **Explore defaults**: the explore space is its own lightweight kind; knowledge shared as the vault and through the team space; MCP access via r44; as-is specifications drift-flagged like knowledge; legacy languages chosen by demand; the readiness report exportable with restricted content redacted; no separate early release | [code-exploration](./code-exploration.md) §15 | r43, r46–r49 |
| 25 | **Zed defaults**: moves from Zed in phase 3, Code review first; factory worktree for factory work, the engineer's clone for knowledge; Zed first on editor-neutral protocols; adapter identity a session token in the OS keychain; MCP only for allowed clients; browser fallback if elicitation falls short | [zed-integration](./zed-integration.md) §12 | r44, r50–r52 |
| 26 | **Hybrid and router defaults**: judges-only first; the planner stays local unless bound remote; judge fallback only to a second provider of the same model; judge context = diff, specification, design, touched files and their direct dependents' interfaces (configurable); insights compare judges, never recommend; routers allowed pinned, provider identity recorded on every request; router model fallback for work roles only when the policy names it | [hybrid-deployments](./hybrid-deployments.md) §10 · [model-routers](./model-routers.md) §7 · PRD MOD-6 | r45, r33 |
| 27 | **Ollama `:cloud` safeguards**: `:cloud` tags recorded as remote and refused under `local-only`; `kiln doctor` checks Ollama's cloud features; the network allowlist excludes `ollama.com` | PRD CFG-6, SETUP-2 · [model-routers](./model-routers.md) §5.6 | r17, r28 |
| 28 | **Legacy live-Pi tests**: the suite skips with a printed reason on a Pi version it has not measured (Pi 1.1.0 installed vs 0.85.1 measured) instead of failing | PRD §10.3 | r12 |
| 29 | **The Roadmap gate: the program admitted** (2026-10-22T12:20:22Z) — 41 rows, r12–r52, as proposed; `kiln-v1` = 26 rows ending with r32; r12 the admitted next row; no reshaping taken | [`specs/ROADMAP.md`](../../specs/ROADMAP.md) (`gate0`) | r12 next |
| 30 | **Concept Engineering** (2026-12-22) — approved concepts guide the roadmap and are cited as context, never a yardstick for judges; the set and PRD live in the knowledge base; required for new codebases, sized to the product; a `concept-maker` role using cloud models and public sources by policy; both rows in `kiln-v1` | [concept-engineering](./concept-engineering.md) · PRD §6.25 | r59, r60 |
| 31 | **Public search for research** (2026-12-23) — Parallel Search on its EU endpoint, `fast` mode, behind KILN's own web module; the default, accepted once per workshop by a person | [search-providers](./search-providers.md) | r59 |
| 32 | **Explore space, as built** (2026-12-23) — six parsed languages: Python, Rust, C#, Go, TypeScript and JavaScript; a question is private until its author keeps the answer; running the repository's own tests is optional and off by default | [code-exploration](./code-exploration.md) §5.4 · `specs/040-explore-space/` | r43 |
| 33 | **Spikes, as built** (2026-12-25) — every command of an agent waits for a person's yes, and there is no sandbox; spike work waits behind feature work and is limited by its time box; branches of ended spikes stay until their owner deletes them | [the-bench](./the-bench.md) §5.7, §11 · `specs/043-the-bench-part-2/` | r35 |
| 34 | **The Feed, as built** (2026-12-25) — sorting starts by itself, after feature work, on this machine unless the person allows a model elsewhere; a fed item never makes a candidate ready and is no evidence to a judge; the watched folder is only read; an item is shared only after its owner saw exactly what leaves | [the-feed](./the-feed.md) §18.1, §19 · `specs/044-the-feed-part-2/` | r54 |
| 35 | **The whole of KILN in the browser, as built** (2026-12-26) — one address for the whole workshop, passed on to the factories behind it; every command has its place there or a stated reason why not; whatever changes something, leaves this machine or costs money is shown first and done on a second yes; `kiln init` opens the browser, downloads nothing unasked, and runs the first factory until it is ended; a feature is still begun with `kiln feature admit`, and a further factory made, in a terminal | [experience-charter](./experience-charter.md) · `specs/045-kiln-in-the-browser/` | r61 |
| 36 | **KILN in Zed, phase 1, as built** (2026-12-26) — a place in the code opens in Zed only when a person presses it, and KILN says first if its lines have moved, changed or gone; work opens in the factory's copy, knowledge in the person's; other agents ask read-only over MCP, only when allowed, and each answer is recorded; that permission is consent and no wall; `kiln here` finds the factory of a folder and never guesses between two; KILN changes no setting of Zed, and adds one file to a knowledge base after a yes | [zed-integration](./zed-integration.md) · `specs/046-kiln-in-zed/` | r44 |
| 37 | **Observability, as built** (2026-12-26) — KILN shows a feature's journey and trace, insights with their counts and cases, and the record as it was at any entry, all made from the record when somebody looks; nothing in KILN acts on a number; the number of a trace is worked out and not stored; the times of tools are kept for 90 days, or as long as a person says; traces go only to a program on this machine, from a second yes on, without contents and without names of people; targets and the comparison between workshops follow the release (r62) | [insights](./insights.md) · [the-record](./the-record.md) · `specs/047-observability/` | r36 |

## 2. Still open

None of these blocks a `kiln-v1` row. Each is decided at, or measured in, the row named.

| Question | Where it is discussed | Settled at |
|---|---|---|
| How local models behave through `pi-ai` — tool calling, streaming, usage, context limits — per supported model | [pi-durable](./pi-durable.md) §12 | **measured** in r16 (readiness probes) |
| Multi-factory host sizing — memory budget, per-model concurrency, factory limit | [web-front-door](./web-front-door.md) §20 | **measured** in r25 |
| The factory-to-workshop channel and how leases survive a supervisor restart | [web-front-door](./web-front-door.md) §20 | designed in r25 |
| How many factual question templates before a question falls through to an explain step | [the-director](./the-director.md) §8 Q3 | designed in r18 |
| Egress policy language; model-family identity for cross-family judging | [web-front-door](./web-front-door.md) §20 · PRD §14.9 | r45 for judge context, r33 in full (`kiln-v1.x`) |
| How a factory's workspace moves; workshop failover; container forms; other Pi Durable storage adapters | [factories-anywhere](./factories-anywhere.md) §13 · PRD §14.8 | r37 (`kiln-v1.x`) |
| Rehearse required before Contribute, or recommended | [brownfield](./brownfield.md) §15 Q1 | r40 (`kiln-v1.x`) |
| When a greenfield factory revisits an early decision suggested by evidence | [greenfield](./greenfield.md) §17 Q4 | r41 (`kiln-v1.x`) |
| Migrating a workshop created by an earlier KILN version | [first-run](./first-run.md) §15 Q4 | the first release after `kiln-v1` |
| The design system: token transformation and specimen rendering dependencies, design-tool sync, required modes, density/locale/direction, icon licensing, non-web surfaces | [design-system](./design-system.md) §15 | the rows the Roadmap gate places it in (indicatively r28, r29, r19) |
| The experience charter and interface gates: legacy products' first charter, wireframe import and breakpoints; UI review delegation, fix rounds, thresholds and who decides | [experience-charter](./experience-charter.md) §12 · [ui-flow](./ui-flow.md) §14 | the rows the Roadmap gate places them in (indicatively r14, r18, r20, r28) |
| Concept Engineering: sets shared across egress policies, rendering and image models (who owns the vision, transcript retention and importing an existing PRD were settled by r59) | [concept-engineering](./concept-engineering.md) §21 | r60 |
| Post-merge gates and the Merge gate's authority | [extensible-flow](./extensible-flow.md) §14 Q3 · PRD §14.12 | out of scope until post-merge gates are admitted |
| A standard, content-free audit export (CloudEvents JSONL) | [the-record](./the-record.md) §18 Q3 | not yet placed |
| A mature wiki as training data for a smaller local model | [factory-wiki](./factory-wiki.md) §14 Q5 | not yet placed |
| Positioning: from "a factory *for Pi*" to "a factory *built on* Pi's durable substrate" | [web-front-door](./web-front-door.md) §20 | release messaging (r32) |

## 3. One sentence

Every decision that shapes `kiln-v1` was made by a person and is recorded where it applies; what remains open is either
measured in the row that builds it or belongs to a later horizon.

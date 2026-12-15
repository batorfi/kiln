# Contract: gate and flow definitions as files (FLOW-4, FLOW-5, FLOW-6, FLOW-7, FR-001-024)

## Loading (research.md R1)

`record/src/config/flow-files.ts` (new) reads `kiln.config/gates/*.md` and `kiln.config/flows/*.yaml`, the same
hand-edited-file discipline r17 already established for `kiln.config/agents/*.md`, into exactly the
`GateDefinition`/`FlowDefinition` shapes `contracts/src/flow/types.ts` already declares — `origin: "added"`,
`after` set from frontmatter (data-model.md §1), a flow's `gates` array built by splicing added gates into the
built-in v2 order at their own placement (data-model.md §2). No new type beyond the two additive fields
data-model.md §6 names.

## Checking (research.md R3, R11)

`kiln check flow`'s underlying `validateFlow` (`contracts/src/flow/validate.ts`) already refuses, structurally,
every rule FLOW-7 lists except one: "team-required gates present for matching features." This row adds that one
check — for every `teamRequired` gate across every LOADED flow, the flow under check either includes it or its
rule does not match the workshop's declared required-gate facts; a mismatch is `flow-required-gate-missing`,
reported in the SAME all-or-nothing pass as every other fault (FR-015).

`kiln check config`'s `checkConfig(dir, flowRoster)` call site is updated to pass a `flowRoster` that is the
UNION of the built-in flow's own roster and every loaded custom flow's own judge/producer roles (research.md
R11) — otherwise an added gate's judge could pass `kiln check flow`'s own role-existence check while silently
escaping `kiln check config`'s separate, existing judge-tier check (constitution II).

A gate or flow file that fails either check is refused outright (FR-016): nothing it would have added takes
effect, the SAME fail-closed discipline `--apply`'s own all-or-nothing pre-check already gives `kiln.config/
agents/*.md`.

## Choosing, per feature (FLOW-6, research.md R5/R6)

1. **Proposed** — the Roadmap gate's existing `AdmissionFacts` computation (paths, labels, journeys — already
   shared with the two built-in interface gates' own applicability) is reused, unchanged, to also evaluate every
   loaded flow's and added gate's `appliesWhen`/`teamRequired`, producing the factory default plus any matching
   variant, each with a stated reason (FR-020).
2. **Decided** — the person deciding the Roadmap gate accepts the proposal or picks a different configured flow;
   the choice becomes one `FlowRef` (data-model.md §3), recorded on the SAME admission event the gate already
   commits (FR-021).
3. **Pinned** — every later gate event for that feature carries that `FlowRef` plus the individual gate's own
   version (FR-022/023); a later edit to any flow or gate file never reaches a feature already admitted —
   `durable/src/gate/flow.ts`'s `vocabularyOf`/`noteRequiredOf` resolve a `"custom"` `FlowRef` through the loaded
   registry AT THE TIME they are called, but a feature's own STORED `FlowRef` names a specific `version`, so an
   edit that bumps a flow file's version produces a new, separately-addressable entry the old `FlowRef` never
   resolves to.
4. **Refined** — when a feature's own built facts later match an added gate's diff predicate (research.md R4),
   the next gate's brief says so and offers to add it; accepting is a recorded decision, appended to that
   feature's own gate list — never a silent change, never a removal of a gate already pinned (FR-024).

## What this row does not touch

The built-in v2 flow's own twelve gates, their placement, their move rules, and the existing `atUiSlot`
mechanism for the two conditional interface gates are all unchanged — every new check and every new field is
additive and reached only when a workshop actually configures a gate or flow file (FR-062). A workshop with none
configured runs `kiln check flow`/`kiln check config` exactly as it does today, and every feature is proposed and
pinned to the built-in default with no extra step to configure for that to keep working.

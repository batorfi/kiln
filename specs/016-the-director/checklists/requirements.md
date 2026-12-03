# Specification Quality Checklist: The director (row r18)

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Content Quality

- [~] No implementation details (languages, frameworks, APIs) — no language, library or wire format is named. The spec does name this repository's own existing vocabulary and mechanisms (`agents/planner.md`, `tiers.yaml`, `config-roster.ts`, `durable/src/commands.ts`'s key+requestHash discipline) because r18 is a row that explicitly builds on named, already-proven mechanisms from r13–r17 rather than inventing new ones — the Provenance section's whole point is to say what is reused, not to prescribe new implementation. Same convention r13's/r15's own checklists already accepted.
- [x] Focused on user value and business needs — each story names who needs it (an engineer configuring or reading from the planner) and why.
- [x] Written for non-technical stakeholders — within the limits of a row whose subject is an internal orchestration mechanism; the stories are told as what an engineer can observe and verify, not as code.
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain — five real scope ambiguities (which of DIR-3's six example commands this row builds; whether a roadmap proposal wires into the live Roadmap gate; which half of DIR-4's two answer paths this row builds; whether a split draft wires into r14's existing `split+revise` move; whether a knowledge index exists or is built this row) are each resolved directly in the Clarifications section, grounded in what the codebase and the roadmap row table already show, not left open.
- [x] Requirements are testable and unambiguous — each FR names an observable outcome (a check's pass/fail, a command's idempotent outcome, an answer's cited source).
- [x] Success criteria are measurable
- [~] Success criteria are technology-agnostic — SC-003 and SC-007 refer to r14's own existing test suite and `config-roster.ts`'s live resolution by name, which are this repository's existing yardsticks (the same convention r15's checklist already accepted for its own kill-point and timing references), not a new technology choice.
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded — the Provenance section and the Assumptions section both say explicitly what this row does not build (DIR-6, DIR-7, delegation arming, pause/abort, the explain-step answer path) and why, citing the roadmap row table's own dependency structure.
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [~] No implementation details leak into specification — see the Content Quality note above; existing mechanism names are cited as provenance, not prescribed as the only valid implementation.

## Notes

- `[~]` marks an item that passes with a stated caveat, matching the convention r13's/r15's own checklists already used for the same kind of "names this repo's existing mechanism by name" caveat.
- The spec's own Clarifications section narrows PRD DIR-2/DIR-3/DIR-4 considerably relative to their full text — grounded in direct evidence read from the codebase (existing CLI commands, the existing event catalog's own comments naming r21, the roadmap row table's own DIR-7/DIR-6 assignments to r22/r20) rather than guessed. Worth a second look at planning time in case any of that grounding has shifted since this spec was written.

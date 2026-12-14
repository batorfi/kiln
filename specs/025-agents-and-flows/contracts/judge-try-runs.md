# Contract: judge try-runs (CFG-7's try-run half, FLOW-8, FR-030-035)

## Running a try-run (research.md R7)

`kiln gates try <gate> --on <feature>` (new CLI command) opens the named feature's store READ-ONLY, builds the
feature's own state at the point the named gate (built-in or added) would sit, and drives
`workers/src/conversation.ts`'s existing author/judge conversation machinery against an in-memory `Services`
projection of that state — never the feature's real one. The conversation driver already separates "run the
conversation" from "commit the result to a real gate" (confirmed at `durable/src/gate/evidence.ts`'s own call
site); a try-run invokes only the first half. Its result — the same ten-part brief a decider would see — is
shown directly and stored in the workshop's own try-run record (data-model.md §4), never on the feature's own
record (FR-032).

## The judge-version gate (research.md R8)

`config-commands.ts`'s existing all-or-nothing `--apply` pre-check (`checkConfig`, unchanged in every other
respect) refuses a version bump to a JUDGE or team-shared role's instructions unless at least one `agent.try_run`
event already names that exact new version (FR-030). A PRODUCER role's version bump is unaffected — the check
looks up the role's `kind` (r17, already parsed) before deciding whether to require a prior try-run (FR-035).

This is enforced at the CONFIGURATION-CHANGE moment, not at first use: a version with no try-run never becomes
the role's current version in the first place, rather than sitting configured and failing the first time a real
gate needs it (constitution V's "nothing is ever inferred from absence" read the strict way).

## What a try-run changes

Nothing about the feature it ran against (FR-032, SC-004): no gate state, no event on that feature's own stream.
Exactly one new event, `agent.try_run` (data-model.md §4, research.md R9), committed to the workshop's own
`kiln.host/` store (r25). The try-run's own record is kept forever, alongside the role's version history, the
same "never deleted" discipline every role version already has (FR-034).

## Built-in and added gates are tried identically (FR-033)

The replay does not branch on `gate.origin` — `vocabularyOf`/the gate's own definition already carry everything
the conversation driver needs (author, judges, moves) regardless of whether the gate is one of the built-in
twelve or an added one loaded from a file (research.md R1). A gate the feature never actually crossed may still
be tried against it — the replay is not scoped to "gates this feature used," since trying a NOT-YET-ADOPTED gate
is the whole reason FLOW-8 exists.

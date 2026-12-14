# Contract: the Agents screen (S12, FR-040-044)

## Built the same way S1 and S2 already are (research.md R10)

One new `<section aria-label="Agents">` added to the same single `packages/web/public/index.html` S1 ("Workshop
overview") and S2 ("Needs you") already live in — no framework, no build step, no router, matching the file's
own existing pattern exactly. Fed by one new read-model function, `server/src/agents.ts`, mirroring
`server/src/needs.ts`'s own shape: a pure function from the config parse plus recorded events to the read model
of data-model.md §5, registered on `server/src/http.ts`'s existing flat route map. Re-fetched only on an event
that could change what it shows (a `config.changed`, `agent.version-changed`, or `agent.try_run` event) — the
same "never poll" rule S2's own client-side code already follows (constitution IX).

## What it shows (FR-040-042)

- A table of every role from `kiln.config/agents/*.md`: kind, current version, bound tier.
- Opening one role: its full version history, oldest to newest, every version still listed, never removed
  (FR-041) — reusing the SAME `agent.version-changed` events the record already keeps forever.
- From a JUDGE role's own detail view only: a control that launches `kiln gates try <gate> --on <feature>`
  (contracts/judge-try-runs.md) against a feature the person picks, and shows its result in the same screen —
  not a second code path from the CLI's own, just a browser-side call into the same command.

## What it does not do (FR-043, FR-044)

- No in-browser editing of a role's instructions or configuration — the role FILE is still the one and only
  place that changes, by hand, exactly as r17 already established; this screen only ever reads.
- No new screen for Flows (S13) — gates and flows stay configured as files and inspected through `kiln check
  flow` and the CLI, per spec Clarifications; this screen shows ROLES only.
- An unconfigured workshop (no `kiln.config/agents/` roles at all) shows an explained empty state, never an
  error — the same convention every other configuration-backed screen and check already follows.

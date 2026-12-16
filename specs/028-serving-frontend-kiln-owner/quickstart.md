# Quickstart: validating the frontend served through kiln owner

## Prerequisites

- A real `kiln owner` process against a test store (`kiln owner --store <path>`), same as any existing web
  front door walkthrough — this row has no other setup (no `kiln.config/` entry, no new CLI flag).

## Manual walkthrough — the row's own acceptance step

1. Start `kiln owner --store <test-store>`; note the printed `web: http://127.0.0.1:<port>/?secret=<token>` line
   — the exact same line the existing front door already prints.
2. In a browser, open `http://127.0.0.1:<port>/s2-needs-you.html?secret=<token>` (any screen other than S1).
   Confirm it renders exactly as it does when opened directly as a file (r57's own already-approved content) —
   same nav rail, same fixture-rendered content, no broken `shared.css` or `data/*.js` load (User Story 1).
3. From that screen's own nav rail, click "Factories" (the link to `s1-workshop-overview.html`). Confirm the
   browser lands on `/` — the real, live Workshop overview `index.html` already serves — not on a second,
   separate rendering of S1 (User Story 2).
4. Request `http://127.0.0.1:<port>/s1-workshop-overview.html?secret=<token>` directly (typed in the address
   bar). Confirm it also redirects to `/`.
5. Separately, open `kiln/packages/web/public/s1-workshop-overview.html` directly as a file (no `kiln owner`
   involved). Confirm it still renders its own full, real mock content exactly as r57 left it — the redirect in
   steps 3-4 is a `kiln owner`-only routing decision, not a change to the file itself (User Story 2, Scenario 3).
6. Attempt `http://127.0.0.1:<port>/../../etc/passwd?secret=<token>` (or any equivalent traversal attempt your
   browser/client will actually send) and `http://127.0.0.1:<port>/data/shared.js.map?secret=<token>` (a
   non-allowlisted extension that does not exist). Confirm both are a plain `404`, not a file's content and not
   a directory listing (User Story 3).
7. Confirm `index.html`'s own already-live regions (Workshop overview at `/`, Needs you, Factory live/steer,
   Roadmap, Feature record lookup, notifications) still behave exactly as before this row — no route, no
   content, no behavior changed there.

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/cli/tests/web-front-door.test.ts
node --experimental-strip-types --test packages/cli/tests/frontend-serving.test.ts
```

Expected: the existing `web-front-door.test.ts` suite still passes unmodified (SC-004 — nothing about
`index.html`'s own routes changed). The new `frontend-serving.test.ts` (contracts/frontend-serving.md) confirms,
against a real started web server: every one of the 20 screens' own paths, `shared.css`, and every `data/*.js`
file responds `200` with the correct content-type and byte-identical content to its source file, except
`/s1-workshop-overview.html` which responds `302` with `Location: /`; a request missing a valid secret is
refused `403` for a representative sample of the new routes (same as any existing route); a parent-directory
traversal attempt, a dotfile path, and a non-allowlisted extension each return `404`; and a request for
`/index.html` (the literal filename) is not separately registered (data-model.md §1's exclusion).

## Out of scope — do not expect these to exist

- Any change to a screen's own markup, CSS, or fixture content (FR-005/FR-020) — if a screen renders
  incorrectly through `kiln owner`, compare it against opening the same file directly; a difference there is a
  bug in this row's serving mechanism, never a reason to edit the screen itself.
- Live-reload of a file added after `kiln owner` started (research.md R1's accepted limitation) — restart to
  pick up a new or changed file under `public/`.
- Any live data on any of the 20 screens besides S1 — they still render their own r57-authored static fixtures;
  wiring a screen to real data is a later, screen-owning row's own job (FR-020).

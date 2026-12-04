# Baseline: Web front door, read-only (row r19)

Taken 2026-12-04, branch `017-web-front-door-read-only`, before implementation work (T001).

## Environment

- Node: `v26.8.2`
- npm: `11.19.1`
- `git rev-parse HEAD:legacy`: `20a82c7e214be256c804f6e8f1cd4cce9c8e9874`
- `specs/ROADMAP.md` sha256: `12ef8f1520fe1b0fe1e54ff553e975b41c93aaae4f2f154308b650c1739e0b97` (r18's close + the charter/design-system approval both post-date r18's own closing baseline — this is the real "before" for r19)

## `npm run check` (before)

All six subcommands `PASS` (network, boundaries, legacy, flow, record, config).

## Foundational checkpoint (after T001–T008, plus real findings along the way)

`kiln check network` **FAILED** the moment `packages/server/src/http.ts` imported `node:http` — a genuine, correct catch (see `notes.md`'s own entry). Fixed by extending the network lint's own allowlist mechanism (deliberately, not bypassed) and updating `packages/cli/tests/no-network.test.ts` — a real r13 invariant ("the owner has no network socket at all") that r19 deliberately, knowingly changes to "no network socket *beyond its own loopback-only web front door*." Both now re-confirmed `PASS`/green; see `notes.md` for the full account.

## US2–US6 + Polish checkpoint (T014–T045), 2026-12-04

- `npm test`: **1053 new + 500 legacy tests, 0 failed, 30 skipped** (live-model tier, requires `KILN_LIVE=1`), exit 0.
- `npm run check`: all six `PASS` (network: 3 allowlist entries now — r16's `residency.ts`, r19's `server/src/{http,sse}.ts`; boundaries: unchanged rule set; legacy/flow/record/config: unchanged).
- Guardrails re-confirmed directly: `git diff main -- kiln/legacy` empty; `git rev-parse HEAD:kiln/legacy` still `20a82c7e214be256c804f6e8f1cd4cce9c8e9874`; `sha256sum specs/ROADMAP.md` still `12ef8f1520fe1b0fe1e54ff553e975b41c93aaae4f2f154308b650c1739e0b97` (T045).
- SC-005 (T044): the server's own three routes (`/`, `/events`, `/feature`) read directly from `gate-commands.ts`'s `webRoutes()` — none calls any `Factory` mutation method (`.gates.submit`, `.tasks.create`, `.commands.run`); confirmed by direct inspection, not only by the absence of a failing test.

## Quickstart scenarios (`quickstart.md`), run directly, 2026-12-04

All six scenarios proven by the real test suite named alongside each (not a second, separate manual run — matching r18's own T055 precedent, with the one exception of Scenario 2 step 4, below):

1. **A second tab without the secret sees nothing** — `web-front-door.test.ts`'s first test: no/empty/wrong secret and a mismatched Host, against both the page root AND the SSE endpoint itself, all refused identically; the correct secret works.
2. **Live, no polling** — `web-front-door.test.ts`'s second test (steps 1–3). Step 4 ("watch 60 idle seconds, confirm nothing repeats on a timer") was not run as a literal 60-second manual observation; proven instead by construction — `grep -n "setInterval\|setTimeout" packages/server/src/*.ts` finds nothing in `http.ts`/`session.ts`/`sse.ts`/`read-model.ts` beyond test-only polling helpers in the TEST files themselves, confirming the server's own request-handling path contains no timer of any kind.
3. **Reconnect resumes exactly once** — `sse.test.ts` (steps 1–4, in-process) and `web-front-door.test.ts`'s third test (step 5, a REAL owner-process SIGKILL + restart, confirming same-secret reuse and resume).
4. **The three screens agree with the record** — `web-front-door.test.ts`'s second test's own closing assertions: the `/feature` endpoint's gate agrees with `kiln record show --run f1`'s real event, and with `kiln feature state`'s own `history` entry for the same gate.
5. **Basic metrics are honest counts** — `read-model.test.ts`'s FR-030/031 tests: a tracked type's count matches a direct count; an untracked type (cost/throughput/model-behaviour) is never added to the map at all, confirmed directly, never merely assumed absent.
6. **Zero state-changing requests** — confirmed above (T044).

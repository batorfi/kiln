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

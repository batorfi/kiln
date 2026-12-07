# Contract: a state-changing web request, and the CLI's equal surface

Covers FR-025–032 (WEB-2, WEB-6, constitution VIII/IX). See research.md R7/R8/R10; data-model.md §7. Extends `contracts/web-session.md` (r19) — every rule that contract states keeps holding; this one adds what a *write* needs beyond what a *read* already had.

## Every state-changing route, before anything else happens

The same check `contracts/web-session.md` already defines (loopback bind, `Host`/`Origin` match, correct secret) runs first, unchanged (FR-029). Then, **only for routes that change state** (a move, a more-evidence request, a Needs-you reorder — a reorder is a per-viewer display preference with no server-side effect beyond it, but is treated as state-changing here out of the same caution, not because it settles anything):

- the secret must have arrived by a custom request header, never by the `kiln_secret` cookie alone (FR-030, research.md R7). A request that is otherwise perfectly authenticated but carried its secret only as an ambient cookie is refused exactly as a wrong secret would be — the same generic, undifferentiated refusal `contracts/web-session.md` already establishes for every other check.
- `decidedBy` (on a move) is never read from the request body — it is derived from the session's own identity (FR-031, research.md R8). A request body that *includes* a `decidedBy` field is either ignored outright or refused as malformed (an implementation choice `/speckit-tasks` may resolve either way without changing this contract: the point is that a client-supplied value is never trusted, not which exact wire shape signals "don't try").

## The front door never decides anything itself (FR-032, constitution IX)

Every new route this row adds is a thin pass-through to the *same* owner-channel operations the CLI already uses (`gate.move` extended with `stateVersion`, the new `evidence.request`, a read-only `needs`/`status` projection) — never a second decision path, never a second copy of `move.ts`'s own rules re-implemented at the HTTP layer. A non-loopback listener, or a request missing any required check, is refused outright, exactly as r19 already established for every read route.

## The CLI as an equal surface (WEB-6)

- `kiln status` and `kiln needs` show the *same* workshop/Needs-you projections the browser renders, over the *same* owner channel, never a separately-computed view (research.md R10).
- `kiln gate brief` renders `contracts/ten-part-brief.md`'s assembled object as plain text — the same facts, the same state version, as the browser's rendering of the same gate at the same moment (User Story 2 Acceptance Scenario 1).
- `kiln gate move` is judged by the *exact* same intake (`move.ts`'s `decide()`, extended per `contracts/state-version-and-moves.md`) a browser-submitted move is — same vocabulary, same refusals, same recorded-as-seen guarantee (FR-028). The CLI is a trusted local caller (it already requires `--by` explicitly, with no session or secret concept at all, same as every existing `kiln gate`/`kiln feature` command) — the header/session-derivation rules above apply to the *web* route only; they do not, and could not meaningfully, apply to a local process talking to a Unix socket.

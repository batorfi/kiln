# Contract: serving the frontend's own files through kiln owner

## What `kiln owner` serves, beyond today's single `/` route

At startup, in addition to the existing `GET /` → `index.html` route, `webRoutes` registers:

| Path | Source file | Response |
|---|---|---|
| `/<screen-id>.html` for every screen except S1 (19 routes: `s2-needs-you.html` … `s20-records.html`) | `kiln/packages/web/public/<screen-id>.html` | `200`, that file's own bytes, `text/html; charset=utf-8` |
| `/s1-workshop-overview.html` | — (no file read) | `302 Found`, `Location: /` (data-model.md §2) |
| `/shared.css` | `kiln/packages/web/public/shared.css` | `200`, that file's own bytes, `text/css; charset=utf-8` |
| `/data/<name>.js` for every file under `public/data/` (21 routes: `shared.js` + one per screen) | `kiln/packages/web/public/data/<name>.js` | `200`, that file's own bytes, `text/javascript; charset=utf-8` |

Every path not in this fixed table — including any path containing `..`, any dotfile, any file whose extension
is not `.html`/`.js`/`.css`, and any directory — is `404`, identical to an unknown path today.

## Auth: no exception from the existing session rule

Every path above passes through `startWebServer`'s own existing `checkRequest` first, exactly like `/` does
today: a missing/wrong secret, or a wrong Host/Origin, is refused with the same generic `403` any other route
already returns. This row adds no second auth mechanism and no route-specific exception.

## What callers (the 20 screens' own markup) can rely on

A screen's own `<link rel="stylesheet" href="shared.css">` and `<script src="data/shared.js">` /
`<script src="data/<screen-id>.js">` tags resolve correctly once that screen itself was reached through
`kiln owner` at its own path — the relative URLs r57 already wrote need no change (contracts/data-source-module.md
in `specs/027-real-frontend-full/`, unmodified by this row).

## What this contract forbids

- No route here may read a file outside `kiln/packages/web/public/` (research.md R1/R4).
- No route here may serve a file whose extension is not `.html`, `.js`, or `.css` (research.md R2).
- `/s1-workshop-overview.html`'s handler may never read or return that file's own content through `kiln owner`
  — only the `302` redirect (data-model.md §2). The file itself is never deleted, renamed, or edited by this
  row; it remains fully servable by any other means (direct file open, a separate static server).
- No existing route (`/`, `/gate`, `/needs`, `/roadmap`, …) may change shape, path, or behavior.

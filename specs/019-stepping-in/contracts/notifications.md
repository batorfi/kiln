# Contract: information-only notifications

Covers FR-018–022, WEB-5, constitution V. See research.md R6; data-model.md §5.

## Setting a preference

A command `setNotifyPrefs(s, person, { notifyOn })` replaces the person's `kiln.notify-prefs` document wholesale with the given set of gate keys — idempotent, no history kept beyond the current set (a preference, not an audit trail). Naming a gate key absent from any flow this factory uses has no effect anywhere (Edge Cases) — never refused, never an error.

## Delivering a notification

When `gate.opened` commits for a gate whose `gateKey` is in the opener's intended audience's `notifyOn` set (read once, at the moment of delivery — never cached stale), the SSE hub marks that pushed event as notification-worthy; the browser page, on receiving it, surfaces it distinctly (e.g. a highlighted Needs-you row, or a client-side `Notification`, the page's own choice). The CLI's existing blocking `feature next`/`kiln needs --wait`-shaped primitive (confirmed real, `gate/tasks.ts`'s own `wait`/`decision` phase) is the equivalent terminal-side delivery — no new blocking primitive is invented.

## What a notification MUST NOT carry

No notification payload this row adds includes any field that could decide, approve, refuse, or dismiss the gate it names — only its headline and the fact that it is now open (FR-020). Acting on it still requires opening the gate's own full brief, exactly as every other move already requires (constitution V, BRIEF-2) — a notification is never itself a decision surface.

## What never changes

A gate's own waiting behavior is identical with or without any notification preference set for its kind: no escalation, no timeout, no auto-decision, ever (FR-021) — this row adds a new way to be TOLD a gate is waiting, never a new way for it to stop waiting on its own.

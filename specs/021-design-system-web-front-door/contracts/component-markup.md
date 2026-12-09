# Contract: component markup shape

Covers FR-010-011, FR-020-024. See research.md R2, R3; `components/status-pill.md`, `components/button.md`.

Every markup change below replaces an existing element in `index.html` one-for-one — no region is added, removed, or reordered. Where the script builds an element's innerHTML, the same edit updates both the CSS and the script in one pass (plan.md's own Constraints).

## status-pill (replaces every `<span class="badge X">`)

```html
<span class="status-pill status-pill--<role>">
  <span class="status-pill__glyph" aria-hidden="true"><role glyph></span>
  <span class="status-pill__word">text</span>
</span>
```

Role → existing badge → glyph:

| `<role>` | Replaces | Glyph |
|---|---|---|
| `wait` | `.badge.open` ("Gate open"), `.badge.risky` ("awaiting approval: …") | ● |
| `ok` | `.badge.idle` ("No gate waiting") | ✓ |
| `delegated` | `.badge.delegated` ("🤖 delegated") | 🤖 (kept — already the right glyph, now `aria-hidden` and in its own node instead of a bare text prefix) |
| `info` | `.badge.notify` ("🔔 notify") | 🔔 (kept, same treatment as `delegated`) |

`status-pill--<role>` sets `background: var(--color-status-<role>-bg); color: var(--color-status-<role>-fg)`. No hover state (status-pill.md: "not interactive"). `renderFactory`'s and `delegatedBadge`'s template strings change to emit this shape; no other function touches a badge.

## button (no markup change — a verification, not a rewrite)

Every existing `<button type="submit">`/`<button type="button">` already satisfies `button.md`'s anatomy. This contract's only requirement: `button.primary`/`button.secondary` CSS classes are added and applied by role — the one state-changing, irreversible action per form (Decide, Arm, Allow, Save, Ask the planner) gets `button.primary` (`--button-primary-bg`/`-fg`, filled); a secondary or cancel-shaped action (Not now, Disarm, Refuse, Look up) gets `button.secondary` (`--button-secondary-bg`/`-border`/`-fg`, outlined). Exactly one `button.primary` per `<form>` (button.md: "one primary per view" — here, per form, since each form is its own self-contained decision). Focus state: `:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }` on every button and native form control, site-wide.

## move-bar (replaces the move `<select>` in `renderGateBrief`'s move-form)

```html
<div class="move-bar" role="group" aria-label="Move">
  <button type="submit" name="kind" value="approve" class="button button--secondary">approve</button>
  <button type="submit" name="kind" value="reject" class="button button--secondary">reject</button>
  <!-- one per brief.options.available, label = a.kind, no option pre-selected or pre-focused (button.md, move-bar.md) -->
</div>
```

The submit handler reads `ev.submitter.value` (the same pattern `risky-form`'s allow/refuse buttons and `roadmap-proposal-form`'s accept/reject buttons already use elsewhere in this file) instead of `form.kind.value`. A move needing a note (`a.note === "required"`) keeps its adjacent `<input name="note">`, unchanged.

## card (wraps each `<li>` already standing alone enough to read as a unit)

`needs-list li`, `up-next li`, and each `gate-rail`-style list item get `class="card"` (`--card-bg`, `--card-border`, `--radius-lg` from `component.tokens.json`'s `card.*` aliases) in place of the current bare `border-bottom` rule. No new wrapper element — the existing `<li>` becomes the card.

## What this contract forbids

No new top-level region, no new `<section>`, no renamed `id` that the existing script does not update in the same edit, no component invented beyond what `design-system.md`'s own Inventory table lists.

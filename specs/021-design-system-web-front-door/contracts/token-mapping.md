# Contract: token to CSS custom property mapping

Covers FR-001-004, FR-030-032. See research.md R1, R4, R5, R6; data-model.md §1.

Every token this row uses becomes one CSS custom property, named `--` followed by its dotted path with `.` replaced by `-`. The light block is `:root`'s own declaration (the semantic tokens' own published values, resolved against the primitives). The dark block is the same names, inside `@media (prefers-color-scheme: dark) { :root { ... } }`, valued from `modes/dark.tokens.json`. No third block, no per-component override of these names — every component in `contracts/component-markup.md` consumes these same custom properties, never a literal value of its own.

## Color — light (`:root`)

| Custom property | Resolves to | Value |
|---|---|---|
| `--color-surface-page` | `color.sand.100` | `#F4F1EA` |
| `--color-surface-raised` | `color.white` | `#FFFFFF` |
| `--color-surface-sunken` | `color.sand.50` | `#FAF8F3` |
| `--color-surface-rail` | `color.teal.900` | `#10201F` |
| `--color-surface-rail-raised` | `color.teal.800` | `#1B3331` |
| `--color-text-primary` | `color.ink.900` | `#14201F` |
| `--color-text-secondary` | `color.ink.700` | `#2B3A38` |
| `--color-text-muted` | `color.ink.500` | `#56625F` |
| `--color-text-on-accent` | `color.white` | `#FFFFFF` |
| `--color-text-on-rail` | literal | `#E9EFEC` |
| `--color-text-muted-on-rail` | literal | `#9DB1AC` |
| `--color-text-link` | `color.teal.700` | `#0B5F58` |
| `--color-border-default` | `color.sand.300` | `#DDD7CA` |
| `--color-border-strong` | `color.sand.500` | `#7F8985` |
| `--color-action-primary` | `color.teal.600` | `#0F766E` |
| `--color-action-primary-hover` | `color.teal.700` | `#0B5F58` |
| `--color-action-subtle` | `color.teal.100` | `#DCEEEA` |
| `--color-action-on-rail` | `color.teal.400` | `#2DD4BF` |
| `--color-focus-ring` | `color.teal.600` | `#0F766E` |
| `--color-status-wait-fg` | `color.amber.700` | `#8A4B04` |
| `--color-status-wait-bg` | `color.amber.100` | `#FBEBCB` |
| `--color-status-ok-fg` | `color.green.700` | `#276B2A` |
| `--color-status-ok-bg` | `color.green.100` | `#E1F0DC` |
| `--color-status-delegated-fg` | `color.violet.700` | `#5B33B0` |
| `--color-status-delegated-bg` | `color.violet.100` | `#ECE5F9` |
| `--color-status-info-fg` | `color.blue.700` | `#1F4FB8` |
| `--color-status-info-bg` | `color.blue.100` | `#E2EAFB` |
| `--color-status-danger-fg` | `color.red.700` | `#A82A1D` |
| `--color-status-danger-bg` | `color.red.100` | `#FBE3DF` |

## Color — dark override (`@media (prefers-color-scheme: dark)`)

Same property names as above; values from `modes/dark.tokens.json` (already fully resolved, no alias chasing needed):

`--color-surface-page:#0E1A19; --color-surface-raised:#152624; --color-surface-sunken:#0B1514; --color-surface-rail:#0B1514; --color-surface-rail-raised:#1B3331; --color-text-primary:#E9EFEC; --color-text-secondary:#C9D6D2; --color-text-muted:#9DB1AC; --color-text-on-accent:#06201D; --color-text-on-rail:#E9EFEC; --color-text-muted-on-rail:#9DB1AC; --color-text-link:#2DD4BF; --color-border-default:#27403D; --color-border-strong:#5E7873; --color-action-primary:#2DD4BF; --color-action-primary-hover:#5EEAD4; --color-action-subtle:#16403B; --color-action-on-rail:#2DD4BF; --color-focus-ring:#2DD4BF; --color-status-wait-fg:#F2B24A; --color-status-wait-bg:#3A2A0E; --color-status-ok-fg:#86D08A; --color-status-ok-bg:#163019; --color-status-delegated-fg:#C2A9F5; --color-status-delegated-bg:#2A1F4A; --color-status-info-fg:#8FB0F5; --color-status-info-bg:#16284D; --color-status-danger-fg:#F59E92; --color-status-danger-bg:#4A1B16;`

## Component aliases (both modes, via the color custom properties above)

`--button-primary-bg: var(--color-action-primary); --button-primary-bg-hover: var(--color-action-primary-hover); --button-primary-fg: var(--color-text-on-accent); --button-secondary-bg: var(--color-surface-raised); --button-secondary-border: var(--color-border-strong); --button-secondary-fg: var(--color-text-primary); --card-bg: var(--color-surface-raised); --card-border: var(--color-border-default);`

## Type, spacing, radius, motion (one value each — no mode variation)

```
--font-display: Charter, "Bitstream Charter", "Iowan Old Style", Georgia, serif;
--font-sans: Inter, system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
--font-mono: ui-monospace, "DejaVu Sans Mono", "SF Mono", Menlo, monospace;
--space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px; --space-5: 20px;
--space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;
--radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px; --radius-pill: 999px;
--duration-fast: 120ms; --duration-base: 200ms;
```

`--duration-fast` backs every hover/focus color transition (`foundations/motion.md`: "durations 120ms (hover, focus)"); wrapped in `@media (prefers-reduced-motion: reduce) { * { transition-duration: 0ms !important; } }`, the foundation's own "all transitions drop to 0ms" rule.

## What this contract forbids

No literal hex value, alpha-suffixed color, or `opacity` used to signal state anywhere in `index.html`'s stylesheet outside the two blocks above. `kiln/packages/web/tests/design-system.test.ts` enforces this by scanning the file's text for a hex-color pattern outside the `:root`/`prefers-color-scheme` blocks and failing by name if one is found.

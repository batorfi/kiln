// r55: static text-scan checks against the stylesheet that all pages share (r61: shared.css) and the script that all pages share — no
// build step, no DOM rendering (plan.md's own Technical Context) — the same discipline `kiln check
// legacy/network/boundaries` already use, just scoped to this row's own token-mapping and component-
// markup contracts (specs/021-design-system-web-front-door/contracts/).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (name: string): string => readFileSync(fileURLToPath(new URL(`../public/${name}`, import.meta.url)), "utf8"); // r61: out of index.html, which holds no style and no script any more
const style = read("shared.css"), script = read("screen-kit.js"), pages = read("factory-pages.js");

const LIGHT_COLOR_PROPS = [
  "--color-surface-page", "--color-surface-raised", "--color-surface-sunken", "--color-surface-rail",
  "--color-surface-rail-raised", "--color-text-primary", "--color-text-secondary", "--color-text-muted",
  "--color-text-on-accent", "--color-text-on-rail", "--color-text-muted-on-rail", "--color-text-link",
  "--color-border-default", "--color-border-strong", "--color-action-primary", "--color-action-primary-hover",
  "--color-action-subtle", "--color-action-on-rail", "--color-focus-ring", "--color-status-wait-fg",
  "--color-status-wait-bg", "--color-status-ok-fg", "--color-status-ok-bg", "--color-status-delegated-fg",
  "--color-status-delegated-bg", "--color-status-info-fg", "--color-status-info-bg", "--color-status-danger-fg",
  "--color-status-danger-bg",
];

function extractRootBlock(css: string, afterPattern: RegExp): string {
  const m = afterPattern.exec(css);
  if (!m) return "";
  const start = m.index + m[0].length;
  let depth = 1;
  let i = start;
  for (; i < css.length && depth > 0; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") depth--;
  }
  return css.slice(start, i - 1);
}

test("T003: :root defines every light-mode custom property the token-mapping contract names", () => {
  const root = extractRootBlock(style, /:root\s*\{/);
  assert.ok(root.length > 0, ":root block not found");
  for (const name of LIGHT_COLOR_PROPS) {
    assert.match(root, new RegExp(`${name}\\s*:`), `:root is missing ${name}`);
  }
});

test("T004: no raw hex color or system-font literal remains outside the :root/dark-mode blocks", () => {
  const withoutRoot = style.replace(/:root\s*\{[\s\S]*?\n\s*\}/, "").replace(/@media \(prefers-color-scheme: dark\)[\s\S]*?\n\s*\}\s*\n\s*\}/, "");
  assert.doesNotMatch(withoutRoot, /#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{8}\b/, "a raw hex color literal remains outside the token blocks");
  assert.doesNotMatch(withoutRoot, /\bsystem-ui\b/, "a system-ui font literal remains outside the token blocks");
  assert.doesNotMatch(withoutRoot, /font-family:\s*sans-serif/, "a bare sans-serif font-family remains outside the token blocks");
});

test("T008: status-pill rules exist for every status role, each pairing a -bg/-fg custom property", () => {
  assert.match(style, /\.status-pill\s*\{/, "base .status-pill rule missing");
  for (const role of ["wait", "ok", "delegated", "info", "danger"]) {
    const rule = new RegExp(`\\.status-pill--${role}\\s*\\{([^}]*)\\}`).exec(style);
    assert.ok(rule, `.status-pill--${role} rule missing`);
    assert.match(rule![1], new RegExp(`var\\(--color-status-${role}-bg\\)`), `.status-pill--${role} missing its -bg var()`);
    assert.match(rule![1], new RegExp(`var\\(--color-status-${role}-fg\\)`), `.status-pill--${role} missing its -fg var()`);
  }
});

test("T009: every status-pill glyph is its own aria-hidden node, separate from the word", () => {
  assert.match(script, /status-pill__glyph", "aria-hidden": "true" \}, glyph\), " " \+ text/);
  for (const js of [script, pages, read("work-pages.js"), read("team-pages.js"), read("explore-pages.js")]) assert.equal((js.match(/status-pill__glyph/g) ?? []).length, js === script ? 1 : 0, "a pill is made in one place");
});

test("T014: button role classes and a site-wide focus-visible ring are defined", () => {
  assert.match(style, /\.button--primary\s*\{/);
  assert.match(style, /\.button--secondary\s*\{/);
  assert.match(style, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--color-focus-ring\)/);
});

test("T015: a move is chosen among all that stand there, not in a <select>, and none is chosen beforehand (r61 FR-021)", () => {
  assert.match(pages, /type: "radio", name: "move", value: m\.kind/); assert.match(pages, /"Choose a move first", "primary", null, \{ type: "submit", disabled: true \}/); assert.doesNotMatch(pages, /checked: (?:true|m\.)|recommend(?!s none of them)/i);
});

test("T023: the dark-mode media query redefines the same color custom-property names as :root", () => {
  const darkBlockOuter = extractRootBlock(style, /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{/);
  assert.ok(darkBlockOuter.length > 0, "prefers-color-scheme: dark block not found");
  for (const name of LIGHT_COLOR_PROPS) {
    assert.match(darkBlockOuter, new RegExp(`${name}\\s*:`), `dark :root is missing ${name}`);
  }
});

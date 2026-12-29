// r28 (US5, T050/T051/T053, SETUP-11, FR-080/081/082): `hasInterface`/`discoverCharterSignals`/
// `settleCharter`/`settleDesignSystem` are pure, no-factory file operations — every assertion here runs
// against a real, hand-built scratch directory, no mocks, same discipline as every other `server/setup/*.ts`
// test. The real commit-function coverage (`commitCharterApproved`/`commitDesignSystemApproved`) lives in
// `registry.test.ts`, beside `commitConstitutionApproved`'s own test, since all three need a real factory
// store; the real end-to-end `kiln init --no-browser` wiring lives in `cli/tests/init-commands.test.ts`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverCharterSignals, hasInterface, readExistingCharter, readExistingDesignSystem, settleCharter, settleDesignSystem } from "#server/setup/artifacts.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28artifacts-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("hasInterface is false for a repository with no frontend signal at all (FR-080's own gate; never forced for an empty repo)", () => {
  const w = world();
  try {
    writeFileSync(join(w.dir, "README.md"), "# demo\n");
    assert.equal(hasInterface(w.dir), false);
  } finally {
    w.cleanup();
  }
});

test("hasInterface is true for a conventional UI directory, and true for a .tsx file found a few directories deep", () => {
  const w = world();
  try {
    mkdirSync(join(w.dir, "public"), { recursive: true });
    assert.equal(hasInterface(w.dir), true);
  } finally {
    w.cleanup();
  }

  const w2 = world();
  try {
    mkdirSync(join(w2.dir, "src", "components"), { recursive: true });
    writeFileSync(join(w2.dir, "src", "components", "App.tsx"), "export default function App() {}\n");
    assert.equal(hasInterface(w2.dir), true);
  } finally {
    w2.cleanup();
  }
});

test("a plain page of HTML is an interface too, but not one that documents the product or that a test made", () => {
  const has = (...path: string[]): boolean => { const w = world(); try { mkdirSync(join(w.dir, ...path.slice(0, -1)), { recursive: true }); writeFileSync(join(w.dir, ...path), "<!doctype html>\n"); return hasInterface(w.dir); } finally { w.cleanup(); } };
  assert.equal(has("web", "index.html"), true); assert.equal(has("index.html"), true); for (const d of ["docs", "coverage", "tests"]) assert.equal(has(d, "index.html"), false, d);
});

test("discoverCharterSignals names only the conventional directories it actually found, never an invented one", () => {
  const w = world();
  try {
    mkdirSync(join(w.dir, "src", "components"), { recursive: true });
    assert.deepEqual(discoverCharterSignals(w.dir), ["src/components"]);
  } finally {
    w.cleanup();
  }
});

test("settleCharter writes .specify/memory/experience-charter.md; readExistingCharter is absent until it exists, then reads back exactly what was written", () => {
  const w = world();
  try {
    assert.equal(readExistingCharter(w.dir), undefined);
    settleCharter(w.dir, "discovered-confirmed", ["src/components"]);
    const text = readExistingCharter(w.dir);
    assert.ok(text?.includes("src/components"));
  } finally {
    w.cleanup();
  }
});

test("settleCharter with origin 'adopted' writes the existing text verbatim, never the generated template (same precedent as settleConstitution)", () => {
  const w = world();
  try {
    const existing = "# Our Own Charter\n\nAlready written by hand.\n";
    settleCharter(w.dir, "adopted", [], existing);
    assert.equal(readFileSync(join(w.dir, ".specify", "memory", "experience-charter.md"), "utf8"), existing);
  } finally {
    w.cleanup();
  }
});

test("settleDesignSystem writes .specify/memory/design-system/design-system.md; readExistingDesignSystem round-trips an adopted file verbatim", () => {
  const w = world();
  try {
    assert.equal(readExistingDesignSystem(w.dir), undefined);
    const existing = "# Our Own Design System\n";
    settleDesignSystem(w.dir, "adopted", [], existing);
    assert.equal(readExistingDesignSystem(w.dir), existing);
  } finally {
    w.cleanup();
  }
});

test("settleCharter/settleDesignSystem with no signals at all still write a file naming the absence plainly, never a fabricated one (FR-082)", () => {
  const w = world();
  try {
    settleCharter(w.dir, "discovered-confirmed", []);
    settleDesignSystem(w.dir, "discovered-confirmed", []);
    assert.match(readExistingCharter(w.dir) ?? "", /No existing interface signals were found/);
    assert.match(readExistingDesignSystem(w.dir) ?? "", /No existing design signals were found/);
  } finally {
    w.cleanup();
  }
});

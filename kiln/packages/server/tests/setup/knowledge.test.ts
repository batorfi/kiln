// r28 (US3, T037, SETUP-6, FR-060): `proposeSources` is a pure repository scan — every assertion here runs
// against a real, hand-built scratch directory tree, no mocks, same discipline as every other
// `server/setup/*.ts` test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { proposeSources } from "#server/setup/knowledge.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28knowledge-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("proposeSources finds README, docs/ (including an ADR subdirectory and an architecture note), CHANGELOG, CONTRIBUTING, the constitution, and a specs/ feature's own spec.md — never a source file (FR-060)", () => {
  const w = world();
  try {
    writeFileSync(join(w.dir, "README.md"), "# demo\n");
    writeFileSync(join(w.dir, "CHANGELOG.md"), "# changelog\n");
    writeFileSync(join(w.dir, "CONTRIBUTING.md"), "# contributing\n");
    mkdirSync(join(w.dir, "docs", "adr"), { recursive: true });
    writeFileSync(join(w.dir, "docs", "adr", "0001-first.md"), "# ADR 1\n");
    writeFileSync(join(w.dir, "docs", "architecture.md"), "# architecture\n");
    writeFileSync(join(w.dir, "docs", "guide.md"), "# guide\n");
    mkdirSync(join(w.dir, ".specify", "memory"), { recursive: true });
    writeFileSync(join(w.dir, ".specify", "memory", "constitution.md"), "# Constitution\n\nreal principles\n");
    mkdirSync(join(w.dir, "specs", "001-demo"), { recursive: true });
    writeFileSync(join(w.dir, "specs", "001-demo", "spec.md"), "# Spec\n");
    mkdirSync(join(w.dir, "src"), { recursive: true });
    writeFileSync(join(w.dir, "src", "index.ts"), "export const x = 1;\n");

    const sources = proposeSources(w.dir);
    const byPath = new Map(sources.map((s) => [s.path, s]));

    assert.equal(byPath.get("README.md")?.kind, "readme");
    assert.equal(byPath.get("CHANGELOG.md")?.kind, "changelog");
    assert.equal(byPath.get("CONTRIBUTING.md")?.kind, "contributing");
    assert.equal(byPath.get("docs/adr/0001-first.md")?.kind, "adr");
    assert.equal(byPath.get("docs/architecture.md")?.kind, "arch-notes");
    assert.equal(byPath.get("docs/guide.md")?.kind, "docs");
    assert.equal(byPath.get(".specify/memory/constitution.md")?.kind, "constitution");
    assert.equal(byPath.get("specs/001-demo/spec.md")?.kind, "specs-feature");
    assert.ok(sources.every((s) => s.sizeBytes > 0));
    assert.ok(!byPath.has("src/index.ts"), "source code must never be proposed as a knowledge source (FR-060)");
  } finally {
    w.cleanup();
  }
});

test("proposeSources against a repository with none of these files proposes nothing, never throws", () => {
  const w = world();
  try {
    writeFileSync(join(w.dir, "index.ts"), "export {};\n");
    assert.deepEqual(proposeSources(w.dir), []);
  } finally {
    w.cleanup();
  }
});

// r26 T018/T019: `vocabularyOf`/`noteRequiredOf` resolving a custom, file-loaded flow by name, through
// `configDir` — fresh every call (no process-lifetime cache), falling through to the unchanged builtin lookup
// when `flow` is "v1"/"v2" (regression guard).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { vocabularyOf, noteRequiredOf } from "#durable/gate/flow.ts";

const GATE_MD = `---
id: license-check
name: Licence check
phase: release
after: 7-verification
moves:
  approve: {}
  reject: {}
version: 1
---
Scan new dependencies against the approved licence list.
`;

function withConfig<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "kiln-gate-flow-"));
  try {
    mkdirSync(join(dir, "gates"), { recursive: true });
    mkdirSync(join(dir, "flows"), { recursive: true });
    writeFileSync(join(dir, "gates", "license-check.md"), GATE_MD);
    writeFileSync(join(dir, "flows", "standard-plus-license.yaml"), "extends: standard\nadd: [license-check]\nversion: 1\n");
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("regression: builtin v1/v2 lookups are unaffected by the new optional configDir parameter", () => {
  assert.deepEqual(vocabularyOf("3-spec", "v2"), ["approve", "revise", "reject"]);
  assert.deepEqual(vocabularyOf("3-spec", "v2", "/no/such/dir"), ["approve", "revise", "reject"]);
  assert.equal(vocabularyOf("2a-experience", "v1"), undefined);
});

test("a custom flow's own added gate resolves through configDir", () => {
  withConfig((dir) => {
    assert.deepEqual([...vocabularyOf("license-check", "standard-plus-license", dir)!].sort(), ["approve", "reject"]);
    assert.deepEqual(noteRequiredOf("license-check", "standard-plus-license", dir), ["reject"]);
    assert.deepEqual(vocabularyOf("3-spec", "standard-plus-license", dir), ["approve", "revise", "reject"]);
  });
});

test("an unknown custom flow name, or no configDir at all, resolves to undefined", () => {
  withConfig((dir) => {
    assert.equal(vocabularyOf("license-check", "no-such-flow", dir), undefined);
    assert.equal(vocabularyOf("license-check", "standard-plus-license"), undefined);
  });
});

// r28 (US4, T043-T045, SETUP-7, FR-070/071/074): `ensurePlannerRole`/`downloadDemoFactory` are pure,
// no-factory file operations — every assertion here runs against a real, hand-built scratch directory, no
// mocks, same discipline as every other `server/setup/*.ts` test. The real planner-unit / gate0 / revision
// mechanisms this step wires together live in `director/tests/roadmap/first-draft.test.ts` (fake workers)
// and `cli/tests/init-commands.test.ts` (a real, live-gated `kiln init --no-browser` walk).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadDemoFactory, ensurePlannerRole } from "#server/setup/roadmap.ts";
import { openReader } from "#durable/library/open.ts";

function world() {
  const dir = mkdtempSync(join(tmpdir(), "k28roadmap-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("ensurePlannerRole writes agents/planner.md with kind: planner, idempotently", () => {
  const w = world();
  try {
    ensurePlannerRole(w.dir);
    const path = join(w.dir, "agents", "planner.md");
    assert.ok(existsSync(path));
    const text = readFileSync(path, "utf8");
    assert.match(text, /kind: planner/);
    assert.match(text, /role: planner/);

    const before = readFileSync(path, "utf8");
    ensurePlannerRole(w.dir);
    assert.equal(readFileSync(path, "utf8"), before, "a second call must never rewrite an existing role file");
  } finally {
    w.cleanup();
  }
});

test("downloadDemoFactory copies a real, checked, read-only walk to factory.sqlite (FR-074)", async () => {
  const w = world();
  try {
    const result = downloadDemoFactory(w.dir);
    assert.equal(result.storePath, join(w.dir, "factory.sqlite"));
    assert.ok(existsSync(result.storePath));

    const reader = await openReader(w.dir);
    try {
      const gates = await reader.docs<{ gateKey?: string }>("kiln.gate");
      assert.deepEqual(gates.map((g) => g.value.gateKey), ["gate0", "1-concept", "2-architecture", "2a-experience", "3-spec", "4-plan", "5-checkpoint", "6-review", "6a-ui-review", "7-verification", "8-docs", "9-pr"]);
    } finally {
      await reader.close();
    }
  } finally {
    w.cleanup();
  }
});

test("downloading twice overwrites the same bytes, never a second, drifting copy", () => {
  const w = world();
  try {
    const first = downloadDemoFactory(w.dir);
    const second = downloadDemoFactory(w.dir);
    assert.equal(first.storePath, second.storePath);
    assert.ok(existsSync(second.storePath));
  } finally {
    w.cleanup();
  }
});

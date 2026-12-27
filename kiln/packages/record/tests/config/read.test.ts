// `record/src/config/read.ts` (r17, T010): parsing kiln.config/ into a ParsedConfig, and ConfigParseError on malformed input.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfig, ConfigParseError } from "#record/config/read.ts";

const FIXTURE = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url));

test("readConfig parses the valid fixture into the right shape", () => {
  const parsed = readConfig(FIXTURE);
  assert.equal(parsed.roles.size, 7); // r18: agents/planner.md joins the six r17 roles
  const worker = parsed.roles.get("worker")!;
  assert.equal(worker.role, "worker");
  assert.equal(worker.kind, "work");
  assert.deepEqual(worker.tools, ["read-file", "list-files", "find-in-files", "edit-file", "write-file"]);
  assert.equal(worker.judgesGate, null);
  assert.equal(worker.version, 1);
  assert.match(worker.systemPrompt, /KILN worker/);

  const judge = parsed.roles.get("architecture-critic")!;
  assert.equal(judge.kind, "judge");
  assert.equal(judge.judgesGate, "2-architecture");

  assert.equal(parsed.tiers["architecture-critic"], "strongest");
  assert.equal(parsed.tiers["worker"], "standard");

  assert.equal(parsed.providers.size, 1);
  assert.equal(parsed.providers.get("ollama-local")!.type, "ollama");

  assert.equal(parsed.models.size, 2);
  assert.equal(parsed.models.get("gemma4:12b")!.tier, "strongest");
});

test("a malformed YAML file throws ConfigParseError, never a bare SyntaxError", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiln-config-read-"));
  try {
    writeFileSync(join(dir, "tiers.yaml"), "worker: strongest\n  bad-indent: [unterminated\n");
    assert.throws(() => readConfig(dir), ConfigParseError);
    try {
      readConfig(dir);
      assert.fail("expected a throw");
    } catch (e) {
      assert.ok(e instanceof ConfigParseError);
      assert.ok(!(e instanceof SyntaxError));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a role file with no frontmatter markers throws ConfigParseError, naming the file", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiln-config-read-"));
  try {
    mkdirSync(join(dir, "agents"));
    writeFileSync(join(dir, "agents", "broken.md"), "no frontmatter here at all");
    assert.throws(() => readConfig(dir), (e: unknown) => e instanceof ConfigParseError && /broken\.md/.test((e as Error).message));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an empty directory parses to empty collections, not a throw (never-vacuous is check.ts's job, not read.ts's)", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiln-config-read-"));
  try {
    const parsed = readConfig(dir);
    assert.equal(parsed.roles.size, 0);
    assert.equal(parsed.models.size, 0);
    assert.deepEqual(parsed.tiers, {});
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

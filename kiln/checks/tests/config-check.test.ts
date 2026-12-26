// `kiln check config` (r17, T016): registration in checks/index.ts, and the real kiln.config/ tree at the
// repository root.
import { join } from "node:path";
import { tmpdir } from "node:os";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CHECK_NAMES, registry, runChecks } from "#checks/index.ts";
import { checkConfig } from "#checks/config.ts";

test('"config" is a registered check name, reachable from bare kiln check', () => {
  assert.ok(CHECK_NAMES.includes("config"));
  assert.ok(typeof registry.config === "function");
});

test("checkConfig() against the real repository-root kiln.config/ passes", () => {
  const r = checkConfig();
  assert.equal(r.name, "config");
  assert.equal(r.ok, true, JSON.stringify(r.failures));
});

test('running every registered check (runChecks(CHECK_NAMES)) includes "config" and it passes', () => {
  const results = runChecks(CHECK_NAMES);
  const config = results.find((r) => r.name === "config");
  assert.ok(config);
  assert.equal(config!.ok, true, JSON.stringify(config!.failures));
});

test("the real kiln check binary, run bare, prints PASS config among the others", () => {
  const kilnDir = fileURLToPath(new URL("../..", import.meta.url));
  const r = spawnSync(process.execPath, [`${kilnDir}packages/cli/src/main.ts`, "check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS config — scanned \d+ files$/m);
});

test("a designer on the model of its own critic is refused here too, and not only when KILN starts", () => {
  const dir = mkdtempSync(join(tmpdir(), "kiln-check-family-"));
  try {
    cpSync(fileURLToPath(new URL("../../../kiln.config/", import.meta.url)), dir, { recursive: true });
    assert.equal(checkConfig(dir).ok, true);
    const tiers = join(dir, "tiers.yaml"), text = readFileSync(tiers, "utf8");
    assert.match(text, /^architecture-designer: standard/m);
    writeFileSync(tiers, text.replace(/^architecture-designer: standard/m, "architecture-designer: strongest"));
    const r = checkConfig(dir);
    assert.equal(r.ok, false);
    assert.deepEqual(r.failures.map((f) => f.code), ["judge-same-family-as-author"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

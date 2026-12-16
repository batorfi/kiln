// r27 (FR-027, data-model.md §6): `kiln.config/health.yaml`'s own pause-only rules — `action` is checked
// against a closed set that never accepts anything but "pause"/"hold" (research.md R8). The read+validate
// path itself lives in `record/src/config/{read,schema}.ts` (`record` sits below `server`, checks/
// boundaries.json); this proves the REAL config-read path refuses at read time, never only in a unit test of
// `checkHealth` alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readConfig } from "#record/config/read.ts";
import { checkHealth, type Fault } from "#record/config/schema.ts";

function withConfigDir(yaml: string, run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k27-pause-rule-"));
  try {
    writeFileSync(join(dir, "health.yaml"), yaml);
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a rule whose action is \"pause\" or \"hold\" is accepted — no fault", () => {
  withConfigDir(
    "rules:\n  - name: cool-down\n    when: slow-model-load\n    action: pause\n  - name: cap-steps\n    when: orphaned-worktree\n    action: hold\n",
    (dir) => {
      const parsed = readConfig(dir);
      assert.ok(parsed.health);
      const f: Fault[] = [];
      checkHealth(parsed.health!, f);
      assert.deepEqual(f, []);
    },
  );
});

test("a rule with any other action is refused at config-read time, naming the rule's index and the illegal action (FR-027)", () => {
  withConfigDir("rules:\n  - name: skip-the-gate\n    when: gate-settled-without-move\n    action: approve\n", (dir) => {
    const parsed = readConfig(dir);
    const faults: Fault[] = [];
    checkHealth(parsed.health!, faults);
    assert.equal(faults.length, 1);
    assert.equal(faults[0].code, "health-rule-action-invalid");
    assert.match(faults[0].detail, /rules\[0\]/);
    assert.match(faults[0].detail, /"pause" or "hold"/);
  });
});

test("a rule missing name/when is refused by name, independent of its action", () => {
  withConfigDir("rules:\n  - action: pause\n", (dir) => {
    const parsed = readConfig(dir);
    const faults: Fault[] = [];
    checkHealth(parsed.health!, faults);
    const codes = faults.map((f) => f.code);
    assert.ok(codes.includes("health-rule-name-missing"));
    assert.ok(codes.includes("health-rule-when-missing"));
  });
});

test("an attempt to configure a broken-guarantee signal's severity is refused — there is no field for it (FR-011)", () => {
  withConfigDir("rules: []\nbroken_guarantee_severity: warning\n", (dir) => {
    const parsed = readConfig(dir);
    const faults: Fault[] = [];
    checkHealth(parsed.health!, faults);
    assert.equal(faults.length, 1);
    assert.equal(faults[0].code, "health-broken-guarantee-severity-configured");
  });
});

test("no health.yaml at all is valid — every default applies, no rule configured", () => {
  const dir = mkdtempSync(join(tmpdir(), "k27-pause-rule-absent-"));
  try {
    const parsed = readConfig(dir);
    assert.equal(parsed.health, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

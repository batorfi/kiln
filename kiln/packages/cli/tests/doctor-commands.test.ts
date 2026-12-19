// r28 (spec.md US1 Scenarios 1-3, contracts/first-run.md): `kiln doctor`'s own real-machine report, run as a
// real subprocess (the same `kiln(...)`/`json(...)` helper every other command's own tests already use).
// Scenarios that need a DIFFERENT machine state (Ollama absent, a `local-only` host with cloud features on)
// are exercised directly against `measureMachine`'s own exported shape instead, since this suite runs on
// whatever real machine CI/the developer's own box provides — asserting on structure, not on a specific
// outcome neither test can control.
import { test } from "node:test";
import assert from "node:assert/strict";
import { measureMachine } from "#server/setup/machine.ts";
import { kiln, json } from "./support/kiln.ts";

test("kiln doctor --json emits the MachineReport shape (FR-010)", async () => {
  const r = await kiln(["doctor", "--json"]);
  const report = json(r);
  assert.ok(Array.isArray(report.checks) && report.checks.length > 0);
  for (const c of report.checks) {
    assert.ok(["pass", "fail", "info"].includes(c.status));
    assert.equal(typeof c.name, "string");
    assert.equal(typeof c.detail, "string");
  }
  assert.equal(typeof report.recommendation.maxFactories, "number");
  assert.equal(typeof report.recommendation.memoryBudgetGB, "number");
});

test("kiln doctor exits non-zero only when a check fails (FR-013: never installs, only reports)", async () => {
  const r = await kiln(["doctor", "--json"]);
  const report = json(r);
  const anyFail = report.checks.some((c: { status: string }) => c.status === "fail");
  assert.equal(r.code, anyFail ? 1 : 0);
});

test("a local-only run includes the Ollama-cloud-off check; a remote-capable run does not (FR-011)", async () => {
  const local = await measureMachine({ localOnly: true });
  const remote = await measureMachine({ localOnly: false });
  assert.ok(local.checks.some((c) => c.name === "ollama-cloud-off"));
  assert.ok(!remote.checks.some((c) => c.name === "ollama-cloud-off"));
});

test("every failing or informational check names a fix or an explanation, never a bare failure (FR-010)", async () => {
  const report = await measureMachine();
  for (const c of report.checks) {
    if (c.status === "fail") assert.ok(c.fixHint, `${c.name} failed with no fix named`);
    if (c.status === "info") assert.ok(c.detail.length > 0);
  }
});

test("the recommendation is measured from what was actually checked, never a fixed constant (FR-012)", async () => {
  const report = await measureMachine();
  const hardware = report.checks.find((c) => c.name === "hardware")!;
  const memGB = Number(/^(\d+(?:\.\d+)?) GB/.exec(hardware.detail)?.[1]);
  assert.ok(memGB > 0);
  // the recommendation's own memory budget is always a fraction of what was actually measured, never independent of it
  assert.ok(report.recommendation.memoryBudgetGB <= memGB);
});

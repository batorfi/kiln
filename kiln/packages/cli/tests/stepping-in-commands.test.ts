// r21 (T015/T021/T030/T036): a dedicated, real-subprocess smoke test for this row's four new CLI commands
// (`kiln gate delegate arm/disarm`, `kiln unit steer`, `kiln unit decide-risky`, `kiln notify set`) — never
// exercised as the REAL `kiln` binary anywhere else (confirmed by grep before writing this): every other
// test for these reaches the factory/channel API directly, or the browser's own HTTP routes. This proves the
// CLI entry point itself (`main.ts`'s own dispatch, `cli-flags.ts`'s own parsing, the channel round trip)
// actually works end to end, matching the project's own established pattern (gate-move-flags.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kiln, json, startKilnOwner } from "./support/kiln.ts";

test("kiln notify set: a real round trip, applied unconditionally (no gate/unit needed)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k21cli-notify-"));
  const store = join(dir, "s");
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; rmSync(dir, { recursive: true, force: true }); }); // first the process, then its folder: else it writes into what is being removed, and lives on
  await owner.ready;

  const out = json(await kiln(["notify", "set", "--store", store, "--person", "human@cli", "--gates", "6-review,7-verification"]));
  assert.deepEqual(out, { status: "applied" });

  const empty = json(await kiln(["notify", "set", "--store", store, "--person", "human@cli", "--gates", ""]));
  assert.deepEqual(empty, { status: "applied" }, "an empty gate list clears the preference, never refused");
});

test("kiln gate delegate arm/disarm: a real round trip through the CLI, against a real approved Specification gate", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k21cli-delegate-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; rmSync(dir, { recursive: true, force: true }); }); // first the process, then its folder: else it writes into what is being removed, and lives on
  await owner.ready;

  const opened = json(await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:clif:3-spec:1", "--gate-key", "3-spec", "--flow", "v2", "--brief", brief, "--by", "factory"]));
  assert.equal(opened.status, "opened");
  const briefText = await kiln(["gate", "brief", "--store", store, "--gate", "gate:clif:3-spec:1"]);
  const sv = /^state-version: (.+)$/m.exec(briefText.stdout)?.[1];
  assert.ok(sv, briefText.stdout);
  const approved = json(await kiln(["gate", "move", "--store", store, "--gate", "gate:clif:3-spec:1", "--key", "m1", "--kind", "approve", "--by", "human@cli", "--brief-ref", opened.gate.briefRef, "--state-version", sv!]));
  assert.equal(approved.status, "committed", JSON.stringify(approved));

  const armed = json(await kiln(["gate", "delegate", "arm", "--store", store, "--feature", "clif", "--spec-gate", "gate:clif:3-spec:1", "--key", "arm1", "--by", "human@cli"]));
  assert.equal(armed.status, "applied");
  assert.equal(armed.armedBy, "human@cli");

  const disarmed = json(await kiln(["gate", "delegate", "disarm", "--store", store, "--feature", "clif", "--key", "disarm1", "--by", "human@cli"]));
  assert.equal(disarmed.status, "applied");

  // a second arm against the SAME already-ended delegation is refused by name — exit 0 (a refusal is an answer)
  const reArmed = json(await kiln(["gate", "delegate", "arm", "--store", store, "--feature", "clif", "--spec-gate", "gate:clif:3-spec:1", "--key", "arm2", "--by", "human@cli"]));
  assert.equal(reArmed.status, "refused");
});

test("kiln unit steer / kiln unit decide-risky: a real round trip through the CLI, refused by name against a unit that was never created", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k21cli-unit-"));
  const store = join(dir, "s");
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; rmSync(dir, { recursive: true, force: true }); }); // first the process, then its folder: else it writes into what is being removed, and lives on
  await owner.ready;

  const steered = json(await kiln(["unit", "steer", "--store", store, "--unit", "999", "--text", "hello", "--by", "human@cli"]));
  assert.equal(steered.status, "refused");

  const decided = json(await kiln(["unit", "decide-risky", "--store", store, "--unit", "999", "--call", "c1", "--tool", "t", "--decision", "allow", "--by", "human@cli"]));
  assert.equal(decided.status, "refused");
});

test("usage errors (exit 2) for the four new commands: a missing required flag, before anything is sent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k21cli-usage-"));
  try {
    const store = join(dir, "s");
    const noFeature = await kiln(["gate", "delegate", "arm", "--store", store, "--spec-gate", "g", "--key", "k", "--by", "h"], { TMPDIR: dir });
    assert.equal(noFeature.code, 2, noFeature.stderr);
    const noText = await kiln(["unit", "steer", "--store", store, "--unit", "1", "--by", "h"], { TMPDIR: dir });
    assert.equal(noText.code, 2, noText.stderr);
    const badDecision = await kiln(["unit", "decide-risky", "--store", store, "--unit", "1", "--call", "c", "--tool", "t", "--decision", "maybe", "--by", "h"], { TMPDIR: dir });
    assert.equal(badDecision.code, 2, badDecision.stderr);
    assert.match(badDecision.stderr, /--decision must be "allow" or "refuse"/);
    const noGates = await kiln(["notify", "set", "--store", store, "--person", "h"], { TMPDIR: dir });
    assert.equal(noGates.code, 2, noGates.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

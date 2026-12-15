// r26 (T020-T024, deferred-then-done — see tasks.md's own finding and its resolution): the walk ENGINE itself
// driving gate ordering off a per-feature custom flow, not just `gate.opened`'s own label (gate/flow.ts's
// narrower, already-shipped half). Confirms `walk.ts`'s `resolveFlow` actually replaces the old `FLOW()`
// hardcoding at every phase, end to end — a custom flow's own added gate is walked, in its spliced place,
// exactly like a built-in one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { drive, PLAIN, withConfiguredFactory } from "./support.ts";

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

function withConfig<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "kiln-custom-flow-walk-"));
  mkdirSync(join(dir, "gates"), { recursive: true });
  mkdirSync(join(dir, "flows"), { recursive: true });
  writeFileSync(join(dir, "gates", "license-check.md"), GATE_MD);
  writeFileSync(join(dir, "flows", "standard-plus-license.yaml"), "extends: standard\nadd: [license-check]\nversion: 1\n");
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("a feature walked under a custom flow crosses the added gate, spliced in its configured place, and ends merged", () =>
  withConfig((configDir) =>
    withConfiguredFactory(configDir, async (f) => {
      const admitted = await f.walks.admit("k1", "f-custom", { ...PLAIN, flow: "standard-plus-license" });
      assert.equal(admitted.status, "created");
      const d = await drive(f, "f-custom");
      assert.deepEqual(d.steps.map((s) => s.gateKey), ["gate0", "1-concept", "2-architecture", "3-spec", "4-plan", "5-checkpoint", "6-review", "7-verification", "license-check", "8-docs", "9-pr"]);
      assert.equal(d.last.status, "done");
    }),
  ));

test("the SAME feature name walked under the builtin v2 (no configDir) never sees the added gate", () =>
  withConfiguredFactory(join(tmpdir(), "kiln-no-such-config-dir"), async (f) => {
    const admitted = await f.walks.admit("k1", "f-plain", PLAIN);
    assert.equal(admitted.status, "created");
    const d = await drive(f, "f-plain");
    assert.ok(!d.steps.some((s) => s.gateKey === "license-check"));
    assert.equal(d.last.status, "done");
  }));

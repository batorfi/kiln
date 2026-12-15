// r26 (FLOW-6, "done right" follow-up pass, tasks.md's own finding): a feature's pinned flow is immune to a
// LATER edit (here, deletion) of the underlying gate/flow file — the engine itself (walk.ts's `flowFor`,
// reading `WalkState.pinned.flow`), AND every reader outside it (`assembleBrief`, `evidenceCostOfGateId`,
// via `gate/flow.ts`'s `pinnedFlowOfGate`, reading `WalkDoc.pinnedFlow`) all keep using the EXACT definition
// resolved at admission — never a live re-resolution that a later edit could silently change out from under
// an in-flight feature. A NEW admission under the same (now-deleted) name is refused, by name: proposeFlow's
// own default is still available, nothing hangs or throws past the admission attempt itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { approveAll, drive, PLAIN, walkTo, withConfiguredFactory } from "./support.ts";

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
  const dir = mkdtempSync(join(tmpdir(), "kiln-flow-pin-"));
  mkdirSync(join(dir, "gates"), { recursive: true });
  mkdirSync(join(dir, "flows"), { recursive: true });
  writeFileSync(join(dir, "gates", "license-check.md"), GATE_MD);
  writeFileSync(join(dir, "flows", "standard-plus-license.yaml"), "extends: standard\nadd: [license-check]\nversion: 1\n");
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("a feature already pinned to a custom flow keeps crossing its added gate, and its open gate's brief/evidence-cost still resolve, after the flow AND gate files are deleted entirely", () =>
  withConfig((dir) =>
    withConfiguredFactory(dir, async (f) => {
      await f.walks.admit("k1", "f-pinned", { ...PLAIN, flow: "standard-plus-license" });
      // pin past gate0 (the Roadmap gate) BEFORE the files vanish, so this feature's own copy is taken.
      const v = await walkTo(f, "f-pinned", "1-concept");
      assert.equal(v.openGate!.gateKey, "1-concept");

      // the edge case spec.md itself names: "What happens when a feature is pinned to a flow whose file is
      // later deleted entirely?" — delete both files outright, not merely edit them.
      rmSync(join(dir, "flows", "standard-plus-license.yaml"));
      rmSync(join(dir, "gates", "license-check.md"));

      // the open gate's full brief still resolves (gate/flow.ts's pinnedFlowOfGate reads WalkDoc.pinnedFlow,
      // never re-resolving the now-missing file) — this would have thrown before this change.
      const brief = await f.brief(v.openGate!.gateId);
      assert.ok(brief, "the brief of an already-pinned feature's open gate still resolves after its flow file is gone");

      // evidence cost for this gate resolves too, through the SAME pinned path (evidenceCostOfGateId).
      const cost = await f.evidenceCost(v.openGate!.gateId);
      assert.notEqual(cost.why, "this gate's own flow no longer resolves");

      // the walk itself still crosses the added gate, spliced in its configured place, all the way to merged —
      // the engine's own `flowFor` read `w.pinned.flow`, never the live (now-missing) file.
      const d = await drive(f, "f-pinned");
      assert.deepEqual(d.steps.map((s) => s.gateKey).filter((k) => k !== "1-concept"), ["2-architecture", "3-spec", "4-plan", "5-checkpoint", "6-review", "7-verification", "license-check", "8-docs", "9-pr"]);
      assert.equal(d.last.status, "done");
    }),
  ));

test("walk.admitted records a flowDigest alongside the flow's name, and it differs from the builtin v2's own", () =>
  withConfig((dir) =>
    withConfiguredFactory(dir, async (f) => {
      await f.walks.admit("k1", "f-custom", { ...PLAIN, flow: "standard-plus-license" });
      await drive(f, "f-custom", (g, n) => (n === 0 ? approveAll(g, n) : undefined));
      await f.walks.admit("k2", "f-plain", PLAIN);
      await drive(f, "f-plain", (g, n) => (n === 0 ? approveAll(g, n) : undefined));
      const admitted = (await f.inspect()).outbox.filter((e) => e.type === "walk.admitted");
      const byFeature = Object.fromEntries(admitted.map((e) => [e.subject, (e.data as { flowDigest?: string }).flowDigest]));
      assert.equal(typeof byFeature["f-custom"], "string");
      assert.equal(typeof byFeature["f-plain"], "string");
      assert.notEqual(byFeature["f-custom"], byFeature["f-plain"], "a flow with an added gate has different pinned content than the builtin");
    }),
  ));

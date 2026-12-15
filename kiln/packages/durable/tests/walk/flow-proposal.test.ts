// r26 (T021, FLOW-6 step 1, FR-020/FR-021): the flow PROPOSAL shown at the Roadmap gate, and the decided
// flow recorded on `walk.admitted`. `proposeFlow` is pure (contracts/flow/applicability reused directly);
// `admissionBrief` carries its output; the in-process factory test confirms the name actually lands on the
// admission event, unaffected by a later edit to the flow file (narrowed scope — see flow-proposal.ts's own
// header: NAME only, no version pinning this pass).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { flowOf } from "#contracts/flow/index.ts";
import { admissionBrief } from "#durable/walk/brief.ts";
import { proposeFlow } from "#durable/walk/flow-proposal.ts";
import { approveAll, drive, PLAIN, withConfiguredFactory } from "./support.ts";

function withConfig<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "kiln-flow-proposal-"));
  mkdirSync(join(dir, "gates"), { recursive: true });
  mkdirSync(join(dir, "flows"), { recursive: true });
  writeFileSync(
    join(dir, "gates", "license-check.md"),
    `---\nid: license-check\nname: Licence check\nphase: release\nafter: 7-verification\nmoves:\n  approve: {}\n  reject: {}\napplies_when:\n  paths: ["legal/**"]\nversion: 1\n---\nScan new dependencies against the approved licence list.\n`,
  );
  writeFileSync(join(dir, "flows", "standard-plus-license.yaml"), "extends: standard\nadd: [license-check]\nversion: 1\n");
  return fn(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const entries = async (f: Parameters<Parameters<typeof withConfiguredFactory>[1]>[0], type: string) => (await f.inspect()).outbox.filter((e) => e.type === type);

test("proposeFlow: the factory default is always proposed; a custom flow is proposed only when one of its own added gates' rule matches the facts", () =>
  withConfig(async (dir) => {
    const noMatch = proposeFlow({ paths: ["src/a.ts"] }, dir);
    assert.deepEqual(noMatch, [{ flow: "v2", reason: "the factory's default", default: true }]);

    const match = proposeFlow({ paths: ["legal/notice.txt"] }, dir);
    assert.equal(match.length, 2);
    assert.equal(match[0].flow, "v2");
    assert.equal(match[1].flow, "standard-plus-license");
    assert.match(match[1].reason, /license-check/);
    assert.equal(match[1].default, false);
  }));

test("proposeFlow: absent configDir, or no configured flows at all, proposes only the default", () => {
  assert.deepEqual(proposeFlow({ paths: ["legal/notice.txt"] }, undefined), [{ flow: "v2", reason: "the factory's default", default: true }]);
});

test("admissionBrief carries the flow proposal verbatim, defaulting to an empty list when none is given", () => {
  const flow = flowOf("v2");
  const withNone = admissionBrief(flow, "f", 1, { paths: ["src/a.ts"] }, undefined, undefined) as Record<string, unknown>;
  assert.deepEqual(withNone.flowProposal, []);
  const proposal = [{ flow: "v2", reason: "the factory's default", default: true }];
  const withSome = admissionBrief(flow, "f", 1, { paths: ["src/a.ts"] }, undefined, undefined, proposal) as Record<string, unknown>;
  assert.deepEqual(withSome.flowProposal, proposal);
});

test("the decided flow's name is recorded on walk.admitted, for a custom flow exactly as for the builtin", () =>
  withConfig((dir) =>
    withConfiguredFactory(dir, async (f) => {
      await f.walks.admit("k1", "f-custom", { ...PLAIN, flow: "standard-plus-license" });
      await drive(f, "f-custom", (g, n) => (n === 0 ? approveAll(g, n) : undefined));
      await f.walks.admit("k2", "f-plain", PLAIN);
      await drive(f, "f-plain", (g, n) => (n === 0 ? approveAll(g, n) : undefined));
      const admitted = await entries(f, "walk.admitted");
      const byFeature = Object.fromEntries(admitted.map((e) => [e.subject, (e.data as { flow?: string }).flow]));
      assert.equal(byFeature["f-custom"], "standard-plus-license");
      assert.equal(byFeature["f-plain"], "v2");
    }),
  ));

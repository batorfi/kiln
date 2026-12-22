// r29 (T024/T025, research.md R3/R7): open choices, decisions, supersession and the brief evidence they feed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { openFactory } from "#durable/factory.ts";
import type { GateSpec } from "#durable/types.ts";
import { putDecision, putOpenChoice } from "#durable/framing/docs.ts";

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });
const decide = (choiceId: string, choice: string, at: number) => ({ choiceId, choice, evidence: [{ kind: "note" as const, text: "n" }], consequences: "c", bindsConstitution: false, decidedBy: "human@z", decidedAt: at, pagePath: (id: string) => `pages/decision-${id}.md` });

async function world(run: (store: string, write: (fn: (tx: never) => Promise<unknown>) => Promise<void>) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "k29-docs-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  await f.ready;
  await f.close();
  const w = await openAdminWriter(store);
  let n = 0;
  try {
    await run(store, async (fn) => {
      const out = await w.run(`k${n++}`, "test.write", {}, async (tx) => (await fn(tx as never), { ok: true }), "human@z");
      assert.notEqual(out.status, "refused");
    });
  } finally {
    await w.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("gate0 evidence lists decided vs open choices, and never blocks admission", async () => {
  await world(async (store, write) => {
    await write(async (tx) => {
      await putOpenChoice(tx, { choiceId: "language", title: "Language", options: ["ts", "go"], listedBy: "planner" });
      await putOpenChoice(tx, { choiceId: "database", title: "Database", options: ["sqlite"], listedBy: "person" });
      await putDecision(tx, decide("language", "ts", 1));
    });
    const f = await openFactory({ store });
    try {
      await f.ready;
      assert.equal((await f.gates.open("k", spec("gate:s:gate0:1", "gate0"))).status, "opened");
      const ev = (await f.brief("gate:s:gate0:1"))!.evidence as Record<string, any>;
      assert.deepEqual(ev.openChoices.decided, [{ choiceId: "language", decisionId: "language-1" }]);
      assert.deepEqual(ev.openChoices.open, [{ choiceId: "database", title: "Database" }]);
      assert.equal(ev.productBrief, "not yet available");
    } finally {
      await f.close();
    }
  });
});

test("a second decision on the same choice supersedes the first in the same commit; exactly one stays current", async () => {
  await world(async (store, write) => {
    let first: any, second: any;
    await write(async (tx) => { first = await putDecision(tx, decide("language", "ts", 1)); });
    await write(async (tx) => { second = await putDecision(tx, decide("language", "go", 2)); });
    assert.deepEqual(first, { decisionId: "language-1", supersededId: null });
    assert.deepEqual(second, { decisionId: "language-2", supersededId: "language-1" });
    const f = await openFactory({ store });
    try {
      await f.ready;
      assert.equal((await f.gates.open("k", spec("gate:s:2-architecture:1", "2-architecture"))).status, "opened");
      const ev = (await f.brief("gate:s:2-architecture:1"))!.evidence as Record<string, any>;
      assert.deepEqual(ev.decisions.map((d: any) => [d.decisionId, d.status, d.supersededBy]), [["language-2", "current", null], ["language-1", "superseded", "language-2"]]);
    } finally {
      await f.close();
    }
  });
});

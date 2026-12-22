// r29 (T031, GREEN-5, research.md R9): the clean-clone task and the Verification refusal, end to end through the
// real walk engine under a foundation flow — and proof a standard flow never creates the task nor refuses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { CleanCloneApi, CleanCloneStep } from "#durable/types.ts";
import { CLEAN_CLONE_REFUSAL } from "#durable/gate/clean-clone-guard.ts";
import { DECIDER, PLAIN, mkMove, walkTo } from "../walk/support.ts";

const ok = (name: CleanCloneStep["name"]): CleanCloneStep => ({ name, command: "x", ok: true, exitCode: 0, tail: "" });
const bad = (name: CleanCloneStep["name"]): CleanCloneStep => ({ name, command: "x", ok: false, exitCode: 1, tail: "boom" });
const port = (steps: CleanCloneStep[], run = "c1", head: string | null = "c1"): CleanCloneApi => ({ run: async () => ({ commit: run, steps }), head: async () => head });

async function world(cleanClone: CleanCloneApi | undefined, flow: string, body: (f: Factory, store: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "k29-cc-task-"));
  const configDir = join(dir, "kiln.config");
  mkdirSync(join(configDir, "flows"), { recursive: true });
  writeFileSync(join(configDir, "flows", "foundation.yaml"), "extends: standard\nno_triage_skip: true\nverify_from_clean_clone: true\nversion: 1\n");
  const store = join(dir, "s");
  const f = await openFactory({ store, configDir, ...(cleanClone ? { cleanClone } : {}) });
  try {
    await f.ready;
    assert.equal((await f.walks.admit("k1", "skel", { ...PLAIN, flow } as never)).status, "created");
    await body(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function settled(f: Factory, kind: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    const t = (await f.tasks.list()).find((x) => x.kind === kind);
    if (t?.status === "terminal") return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`${kind} did not settle`);
}
const approveAt = async (f: Factory) => {
  const v = await walkTo(f, "skel", "7-verification");
  const g = v.openGate!;
  return { g, outcome: await f.gates.submit(g.gateId, "m-verify", await mkMove(f, g, {})) };
};

test("foundation flow: a passing clean clone at the current head is recorded, shown in the brief, and approve is accepted", async () => {
  await world(port([ok("build"), ok("test"), ok("thin-path")]), "foundation", async (f, store) => {
    const v = await walkTo(f, "skel", "7-verification");
    await settled(f, "kiln.clean-clone-verify");
    const ev = ((await f.brief(v.openGate!.gateId))!.evidence) as Record<string, any>;
    assert.equal(ev.cleanClone.result, "pass");
    assert.equal(ev.cleanClone.commit, "c1");
    const events = (await showRecord(store)).filter((e) => e.type === "skeleton.verified-from-clean-clone");
    assert.deepEqual(events.map((e) => e.data), [{ feature: "skel", commit: "c1", result: "pass" }]);
    const out = await f.gates.submit(v.openGate!.gateId, "m-ok", await mkMove(f, v.openGate!, {}));
    assert.equal(out.status, "committed");
  });
});

test("foundation flow: a failing clean clone is recorded and approve is refused with the exact detail; the gate stays open", async () => {
  await world(port([ok("build"), bad("test"), bad("thin-path")]), "foundation", async (f, store) => {
    const v = await walkTo(f, "skel", "7-verification");
    await settled(f, "kiln.clean-clone-verify");
    const out = await f.gates.submit(v.openGate!.gateId, "m-no", await mkMove(f, v.openGate!, {}));
    assert.equal(out.status, "refused");
    assert.match(JSON.stringify(out), new RegExp(CLEAN_CLONE_REFUSAL));
    assert.deepEqual((await showRecord(store)).filter((e) => e.type === "skeleton.verified-from-clean-clone").map((e) => (e.data as { result: string }).result), ["fail"]);
    assert.equal((await f.walks.next("skel")).openGate?.gateKey, "7-verification");
  });
});

test("foundation flow: a pass for an OLDER commit than the current head does not count", async () => {
  await world(port([ok("build"), ok("test"), ok("thin-path")], "c1", "c2"), "foundation", async (f) => {
    await walkTo(f, "skel", "7-verification");
    await settled(f, "kiln.clean-clone-verify");
    assert.equal((await approveAt(f)).outcome.status, "refused");
  });
});

test("foundation flow with no clean-clone port wired records a fail honestly and refuses approve — never a silent pass", async () => {
  await world(undefined, "foundation", async (f, store) => {
    await walkTo(f, "skel", "7-verification");
    await settled(f, "kiln.clean-clone-verify");
    assert.equal((await approveAt(f)).outcome.status, "refused");
    assert.equal((await showRecord(store)).filter((e) => e.type === "skeleton.verified-from-clean-clone").length, 1);
  });
});

test("a standard flow never creates the task and approve at Verification is never refused for it", async () => {
  await world(port([bad("build")]), "v2", async (f, store) => {
    const { outcome } = await approveAt(f);
    assert.equal(outcome.status, "committed");
    assert.equal((await f.tasks.list()).filter((t) => t.kind === "kiln.clean-clone-verify").length, 0);
    assert.equal((await showRecord(store)).filter((e) => e.type === "skeleton.verified-from-clean-clone").length, 0);
  });
});

test("reject at Verification is never blocked by a failing clean clone", async () => {
  await world(port([bad("build")]), "foundation", async (f) => {
    const v = await walkTo(f, "skel", "7-verification");
    await settled(f, "kiln.clean-clone-verify");
    const out = await f.gates.submit(v.openGate!.gateId, "m-rej", await mkMove(f, v.openGate!, { kind: "reject", note: "fix it", target: "7-verification" }));
    assert.notEqual(out.status, "refused", JSON.stringify(out));
  });
});

// r63 T008, T009 (FR-001, FR-003): approving the factory's Roadmap gate begins a feature, once, and each step is told what it needs. Models and copy are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { FEATURE_KILL_POINTS } from "#durable/hooks.ts";
import { drive, moveHere, rowOf, walkTo } from "./support.ts";
import { openPlayed, turnsIn } from "./support-child/feature-owner.ts";
import { approveRoadmap, decideRoadmap, openRoadmap, roadmapGate, withRows } from "./support-child/roadmap.ts";

const ROWS = [{ id: "retry", short: "Retry a payment", territory: ["src/pay/**"], serves: ["PAY-3"] }, { id: "refund", short: "Refund an order", deps: ["retry"] }, { id: "Bad Name", short: "x" }];
type Opts = Parameters<typeof openPlayed>[1];
async function shop(run: (f: Factory, dir: string) => Promise<void>, o: Opts = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63-")), f = await openPlayed(dir, o);
  try { await f.ready; await withRows(f, ROWS); await openRoadmap(f); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const events = async (f: Factory, type: string) => (await f.inspect()).outbox.filter((e) => e.type === type);
const lines = (p: string): string[] => (existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean) : []);

test("the approval makes the copy and the first steps, without a gate of the feature's own in front", () => shop(async (f, dir) => {
  assert.equal((await approveRoadmap(f, "retry", { limitUsd: 5 })).status, "committed");
  const v = await f.walks.next("retry"); assert.equal(v.openGate?.gateKey, "1-concept");
  assert.deepEqual(lines(join(dir, "copies.txt")), ["retry"]); assert.deepEqual(turnsIn(dir).map((t) => t.role), ["feature-researcher", "concept-writer"]);
  assert.deepEqual(turnsIn(dir).map((t) => (t as unknown as { workspace: string }).workspace), [join(dir, "copy/retry"), join(dir, "copy/retry")]);
  const [begun] = await events(f, "feature.begun"); assert.deepEqual([(begun!.data as any).base, (begun!.data as any).limitUsd, begun!.actor], ["c0ffee", 5, "human@anna"]);
  assert.equal((await events(f, "gate.opened")).filter((e) => /^gate:retry:gate0/.test(e.subject)).length, 0);
}));

test("killed at each point, there is one feature, one copy and one first step", async (t) => {
  const points = FEATURE_KILL_POINTS.filter((p) => ["feature.row-begin", "feature.row-after-write", "feature.copy-made", "feature.begun"].includes(p)); assert.equal(points.length, 4); // the others: spend, document-check, objections, commands and build
  await Promise.all(points.map((at) => t.test(at, async () => {
    const dir = mkdtempSync(join(tmpdir(), "k63k-"));
    try {
      const a = await openPlayed(dir); await a.ready; await withRows(a, ROWS); await openRoadmap(a); await roadmapGate(a); await a.close();
      const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, at], { encoding: "utf8", timeout: 60_000 });
      assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800)); assert.equal(readFileSync(join(dir, "killed"), "utf8"), at);
      const f = await openPlayed(dir);
      try {
        await f.ready; const v = await f.walks.next("retry"); assert.equal(v.openGate?.gateKey, "1-concept");
        assert.deepEqual(lines(join(dir, "copies.txt")), ["retry"]); assert.deepEqual(turnsIn(dir).map((x) => x.role), ["feature-researcher", "concept-writer"]);
        assert.equal((await f.tasks.list()).filter((x) => x.kind === "kiln.row").length, 1); assert.equal((await events(f, "feature.begun")).length, 1);
      } finally { await f.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  })));
});

test("killed right after the Roadmap gate opened, the task behind it goes on, and the approval still begins the feature", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63o-"));
  try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "open.committed", "open"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800));
    const f = await openPlayed(dir); try { await f.ready; await approveRoadmap(f, "retry"); assert.equal((await f.walks.next("retry")).openGate?.gateKey, "1-concept"); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("nothing begins that is not ready, not said or cannot go on, and the gate still waits", () => shop(async (f) => {
  const no = async (o: Promise<{ status: string; detail?: string }>, why: RegExp) => { const r = await o; assert.equal(r.status, "refused"); assert.match(r.detail ?? "", why); };
  const id = await roadmapGate(f);
  await no(decideRoadmap(f, {}) as never, /say which feature/); await no(approveRoadmap(f, "refund") as never, /needs retry first/); await no(approveRoadmap(f, "other") as never, /not on the roadmap/); await no(approveRoadmap(f, "Bad Name") as never, /short name/);
  await no(approveRoadmap(f, "retry", { limitUsd: -1 }) as never, /limitUsd/); assert.equal(await roadmapGate(f), id); assert.equal(await rowOf(f), undefined);
}));
test("what is missing refuses the approval in words", () => shop(async (f) => { const r = await approveRoadmap(f, "retry"); assert.match((r as { detail: string }).detail, /Spec Kit is not set up/); }, { missing: ["Spec Kit is not set up in this project"] }));

test("a copy that cannot be made is said, and the Roadmap gate opens again", () => shop(async (f) => {
  const first = await roadmapGate(f); await approveRoadmap(f, "retry"); const again = await roadmapGate(f); assert.notEqual(again, first);
  assert.match(String(((await events(f, "feature.not-begun"))[0]!.data as any).reason), /neither a main/); assert.equal((await f.walks.state("retry")).status, "failed");
}, { fails: "this project has neither a main nor a master branch to begin from" }));

test("a feature that was dropped between the approval and its beginning does not begin, and the Roadmap gate opens again", async () => {
  let look: (() => Promise<void>) | null = null;
  await shop(async (f, dir) => {
    const first = await roadmapGate(f); look = async () => { if ((await f.gates.state(first)).state === "waiting") return; look = null; await f.commands.run("drop", "roadmap.row.edit", {} as never, async (tx: any) => { (await tx.doc("kiln.roadmap-row", "retry", {})).dropped = { at: 0, when: 1, by: "human@anna", neededBy: ["refund"] }; return {} as never; }); };
    assert.equal((await approveRoadmap(f, "retry")).status, "committed"); assert.notEqual(await roadmapGate(f), first); assert.equal((await events(f, "feature.not-begun"))[0]!.data && ((await events(f, "feature.not-begun"))[0]!.data as any).reason, "it was dropped from the roadmap"); assert.deepEqual(lines(join(dir, "copies.txt")), []); assert.equal((await events(f, "walk.admitted")).length, 0);
  }, { before: async () => { await look?.(); } });
});

test("while no feature is under way the Roadmap gate waits: after a revision, after a refusal, and after a merge, when the next row is ready", () => shop(async (f, dir) => {
  const a = await roadmapGate(f); await decideRoadmap(f, { kind: "revise", note: "refunds later" }); const b = await roadmapGate(f); await decideRoadmap(f, { kind: "reject", note: "not now" }); const c = await roadmapGate(f); assert.equal(new Set([a, b, c]).size, 3);
  await approveRoadmap(f, "retry"); await assert.rejects(roadmapGate(f)); const d = await drive(f, "retry"); assert.equal(d.last.status, "done");
  assert.deepEqual(d.steps.map((s) => s.gateKey), ["1-concept", "2-architecture", "3-spec", "4-plan", "5-checkpoint", "6-review", "7-verification", "8-docs", "9-pr"]);
  assert.deepEqual(turnsIn(dir).map((t) => t.role), ["feature-researcher", "concept-writer", "architecture-designer", "architecture-critic", "spec-writer", "plan-writer", "plan-writer", "worker", "code-reviewer", "verifier", "techwriter", "pr-writer"]);
  await roadmapGate(f); assert.equal((await approveRoadmap(f, "refund")).status, "committed"); assert.equal((await f.walks.next("refund")).openGate?.gateKey, "1-concept");
}));

test("each step is told its feature, its task, the approved documents and the note, and the record has the list without any text", () => shop(async (f, dir) => {
  await approveRoadmap(f, "retry"); const v = await walkTo(f, "retry", "3-spec"); await moveHere(f, "retry", v, { kind: "revise", note: "Say how often it tries" });
  const spec = turnsIn(dir).filter((t) => t.role === "spec-writer"); assert.equal(spec.length, 2);
  for (const s of spec) { assert.match(s.brief, /Retry a payment/); assert.match(s.brief, /PAY-3/); assert.match(s.brief, /What exactly counts as done/); assert.match(s.brief, /HOW TO specify/); assert.match(s.brief, /concept\.md \(Concept, approved in round 1\)/); assert.match(s.brief, /Write only these files: specs\/001-retry\/spec\.md/); }
  assert.doesNotMatch(spec[0]!.brief, /Say how often/); assert.match(spec[1]!.brief, /Say how often it tries/); assert.match(spec[1]!.brief, /round 2/);
  const told = (await events(f, "step.told")).map((e) => e.data as any), last = told.at(-1); assert.equal(told.length, turnsIn(dir).length);
  assert.deepEqual([last.role, last.gate, last.given.map((g: any) => g.kind), last.hooksLeftOut], ["spec-writer", "3-spec", ["feature", "document", "note", "command"], ["after_specify: speckit.git.commit"]]);
  assert.doesNotMatch(JSON.stringify(told), /Retry a payment|how often|copy\/retry/);
}));

test("a feature waits in an owner that cannot work on it, and goes on in the next", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63w-"));
  try {
    const a = await openPlayed(dir); await a.ready; await withRows(a, ROWS); await openRoadmap(a); await approveRoadmap(a, "retry"); const g = (await a.walks.next("retry")).openGate!; await a.close();
    const b = await openPlayed(dir, { work: false }); await b.ready; const s = await b.brief(g.gateId), turns = turnsIn(dir).length;
    await b.gates.submit(g.gateId, "k", { kind: "approve", decidedBy: "human@anna", briefRef: g.briefRef, stateVersion: s!.stateVersion }); await new Promise((r) => setTimeout(r, 300)); assert.equal(turnsIn(dir).length, turns); await b.close();
    const c = await openPlayed(dir); await c.ready; assert.equal((await c.walks.next("retry", g.gateId)).openGate?.gateKey, "2-architecture"); await c.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("without the port the approval ends the gate only, as before; and nobody can hand in such a feature from outside", () => shop(async (f) => {
  assert.equal((await decideRoadmap(f, { admit: {} })).status, "committed"); await f.close; assert.equal(await rowOf(f), undefined);
  const r = await f.walks.admit("k", "own", { flow: "v2", facts: {}, work: { factory: "shop", title: "x", roles: {}, admission: {} } } as never); assert.equal(r.status, "refused"); assert.match((r as { detail: string }).detail, /unknown field: work/);
}, { work: false }));

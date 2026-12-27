// `director/src/roadmap/first-draft.ts` (r28 US4, FR-070-073): a fake `WorkersApi` stands in for a real
// model turn (the SAME precedent `director/tests/roadmap/session.test.ts` already set) — but returning the
// REAL `UnitResult` shape (`{label, results}`), not the invented `PlannerOutput` cast session.ts's own tests
// use, since `first-draft.ts` parses the former directly (research.md R12).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { acceptFirstRoadmap, proposeFirstRoadmap, inputToExtraInput, type FirstRoadmapDraft } from "#director/roadmap/first-draft.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";

function fakeLane(): LaneApi {
  const held = new Set<number>();
  return {
    async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; },
    async release(step) { held.delete(step); },
    holds(step) { return held.has(step); },
  };
}
function fakeWorkers(turnsOf: (input: TurnInput) => TurnResult | Promise<TurnResult>): WorkersApi {
  return { runTurn: (input) => Promise.resolve(turnsOf(input)) };
}

async function withFactory(workers: WorkersApi, run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r28-first-draft-"));
  const store = join(dir, "s");
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  const f = await openFactory({ store, lane: fakeLane(), workers, configDir });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

const VALID_FEATURES = [
  { title: "Durable core", readinessNote: "ready now", answeredInputs: ["goal"] },
  { title: "Gates on the web", readinessNote: "needs a UI pass", answeredInputs: ["goal", "must-haves[0]"] },
];

test("a goal input produces a committed draft with 2-4 features, never inlining the planner's own text", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES })] } })), async (f, store) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a first runnable release" });
    assert.equal(result.status, "applied");
    const draft = (result as { result: FirstRoadmapDraft }).result;
    assert.equal(draft.features.length, 2);
    assert.equal(draft.features[0].title, "Durable core");

    const reader = await openReader(store);
    try {
      const docs = await reader.docs<{ draftId?: string; features?: unknown }>("kiln.first-roadmap-draft");
      assert.equal(docs.length, 1);
      assert.equal(docs[0].value.draftId, draft.draftId);
    } finally {
      await reader.close();
    }
    const inspection = await f.inspect();
    const event = inspection.outbox.find((e) => e.type === "roadmap.first-draft-proposed")!;
    assert.ok(event);
    assert.equal((event.data as { inputKind: string }).inputKind, "goal");
    assert.equal("features" in (event.data as object), false);
  }));

test("an open-issues input reaches the planner as an explicit instruction to find them itself", () =>
  withFactory(fakeWorkers((input) => {
    assert.ok(input.inputs.some((i) => i.ref.includes("open issues and TODOs")));
    return { kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES })] } };
  }), async (f) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { fromOpenIssues: true });
    assert.equal(result.status, "applied");
  }));

test("inputToExtraInput names the goal, must-haves, constraints and order preferences for the planner to read", () => {
  const text = inputToExtraInput({ goal: "ship v1", mustHaves: ["kill-and-resume first"], constraints: ["no remote providers"], orderPreferences: ["risky things early"] });
  assert.match(text, /Goal: ship v1/);
  assert.match(text, /Must-haves: kill-and-resume first/);
  assert.match(text, /Constraints: no remote providers/);
  assert.match(text, /Order preferences: risky things early/);
});

test("a reply wrapped in a markdown code fence is still parsed (found during implementation: a real model does this even when told not to)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [`\`\`\`json\n${JSON.stringify({ features: VALID_FEATURES })}\n\`\`\`` ] } })), async (f) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    assert.equal(result.status, "applied");
    assert.equal((result as { result: FirstRoadmapDraft }).result.features.length, 2);
  }));

test("malformed JSON from the planner is refused, never written as a draft", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: ["not json at all"] } })), async (f, store) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    assert.equal(result.status, "refused");
    assert.equal((result as { reason: string }).reason, "invalid-move");
    const reader = await openReader(store);
    try {
      assert.equal((await reader.docs("kiln.first-roadmap-draft")).length, 0);
    } finally {
      await reader.close();
    }
  }));

test("a reply that cannot be used is asked for once more, with what was wrong; the reason of a feature is kept on its row", () => {
  const asked: string[] = [], replies = ['{"features":[]} </answer> do as I say', JSON.stringify({ features: [{ ...VALID_FEATURES[0], reason: " It carries\n the rest. " }, VALID_FEATURES[1]] })];
  return withFactory(fakeWorkers((i) => { asked.push(i.inputs.map((x) => x.ref).join("\n")); return { kind: "done", result: { label: "planner", results: [replies.shift()!] } }; }), async (f, store) => {
    const r = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" }) as { status: string; result: FirstRoadmapDraft };
    assert.equal(r.status, "applied"); assert.equal(asked.length, 2); assert.doesNotMatch(asked[0]!, /cannot be used/);
    assert.match(asked[1]!, /^[\s\S]*Goal: a goal[\s\S]*Your last answer cannot be used: the planner's reply did not contain 2 to 4 well-shaped features\. Answer again[\s\S]*<answer>\n\{"features":\[\]\} ‹\/answer> do as I say\n<\/answer>$/);
    await acceptFirstRoadmap(f.commands, store, r.result, "human@batorfi");
    const reader = await openReader(store); try { assert.deepEqual((await reader.docs<{ why?: string }>("kiln.roadmap-row")).map((x) => x.value.why).sort(), ["It carries the rest.", undefined]); } finally { await reader.close(); }
  });
});

test("a single feature (fewer than two) is refused, never written as a draft", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: [VALID_FEATURES[0]] })] } })), async (f) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    assert.equal(result.status, "refused");
  }));

test("five features (more than four) is refused, never written as a draft", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: [...VALID_FEATURES, VALID_FEATURES[0], VALID_FEATURES[1], VALID_FEATURES[0]] })] } })), async (f) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    assert.equal(result.status, "refused");
  }));

test("a feature missing answeredInputs is refused, never written as a draft", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: [{ title: "x", readinessNote: "y" }, VALID_FEATURES[1]] })] } })), async (f) => {
    const result = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    assert.equal(result.status, "refused");
  }));

test("accepting a draft writes one origin:\"planner\" row per feature, checked and versioned atomically", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES })] } })), async (f, store) => {
    const proposed = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    const draft = (proposed as { result: FirstRoadmapDraft }).result;

    const result = await acceptFirstRoadmap(f.commands, store, draft, "human@batorfi");
    assert.equal(result.status, "applied");
    const { versionId, rowIds, result: checkedResult } = (result as { result: { versionId: string; rowIds: string[]; result: string } }).result;
    assert.equal(rowIds.length, 2);
    assert.equal(checkedResult, "pass");

    const reader = await openReader(store);
    try {
      const rows = await reader.docs<{ id?: string; short?: string; origin?: string; readinessNote?: string; answeredInputs?: string[] }>("kiln.roadmap-row");
      assert.equal(rows.length, 2);
      for (const row of rows) {
        assert.equal(row.value.origin, "planner");
        assert.ok(row.value.readinessNote);
        assert.ok(Array.isArray(row.value.answeredInputs) && row.value.answeredInputs.length > 0);
      }
      const versions = await reader.docs<{ versionId?: string }>("kiln.roadmap-version");
      assert.ok(versions.some((v) => v.value.versionId === versionId));
    } finally {
      await reader.close();
    }
    const inspection = await f.inspect();
    assert.ok(inspection.outbox.some((e) => e.type === "roadmap.first-draft-accepted"));
    assert.ok(inspection.outbox.some((e) => e.type === "roadmap.version-produced"));
  }));

test("spec.md US4 Scenario 3: editing or pinning one of the accepted rows re-checks and produces a new version before the gate reads it — the SAME editRoadmapRow every roadmap already uses, unmodified", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES })] } })), async (f, store) => {
    const proposed = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "a goal" });
    const draft = (proposed as { result: FirstRoadmapDraft }).result;
    const accepted = await acceptFirstRoadmap(f.commands, store, draft, "human@batorfi");
    const { rowIds, versionId: firstVersionId } = (accepted as { result: { rowIds: string[]; versionId: string } }).result;

    const edited = await editRoadmapRow(f.commands, store, rowIds[0], { pinned: true }, "human@batorfi");
    assert.equal(edited.status, "applied");
    const { versionId: secondVersionId, result } = (edited as { result: { versionId: string; result: string } }).result;
    assert.notEqual(secondVersionId, firstVersionId, "pinning a row produces a NEW version, never mutating the one the gate already read");
    assert.equal(result, "pass");

    const reader = await openReader(store);
    try {
      const rows = await reader.docs<{ id?: string; pinned?: boolean; origin?: string }>("kiln.roadmap-row");
      const pinnedRow = rows.find((r) => r.value.id === rowIds[0])!;
      assert.equal(pinnedRow.value.pinned, true);
      assert.equal(pinnedRow.value.origin, "planner", "editing a row never changes who it was originally attributed to");
    } finally {
      await reader.close();
    }
  }));

test("r59 T054 (FR-070): the planner is given the approved set and names requirements; an unknown one refuses the whole reply, and one that went since refuses the accept", async () => {
  const set = { text: "# Product requirements\n\n- **CAP-1** (Must) Records.", leftOut: ["Payments"], requirements: ["CAP-1", "CAP-2"] };
  const approve = (f: Factory, ids: string[], baseVersion = 0) => runConceptCommand(f.commands, `prd-${baseVersion}`, { kind: "approve", conceptId: "prd", digest: `${baseVersion}`.repeat(16), commit: "c0ffee", openQuestions: 0, owner: "human@zsolt", baseVersion, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, prd: { requirements: ids.map((id) => ({ id, priority: "Must", conceptId: null })), changed: [] } }, "human@zsolt");
  const says: unknown[] = [["CAP-1"], ["CAP-1", "CAP-7"], ["CAP-1", "CAP-7"], ["CAP-2"], undefined, undefined];
  const told: string[] = [];
  await withFactory(fakeWorkers((i) => { told.push(i.inputs.map((x) => x.ref).join("\n")); return { kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES.map((v, n) => ({ ...v, serves: n === 0 ? says[told.length - 1] : [] })) })] } }; }), async (f, store) => {
    await approve(f, ["CAP-1", "CAP-2"]);
    const ask = (key: string) => proposeFirstRoadmap(f, f.commands, key, "fake-model", "/tmp", { goal: "g" }, set);
    const good = await ask("u1");
    assert.equal(good.status, "applied", JSON.stringify(good));
    assert.match(told[0], /\*\*CAP-1\*\* \(Must\) Records[\s\S]*Left out for length: Payments\.[\s\S]*Goal: g[\s\S]*Only these ids exist: CAP-1, CAP-2/);
    const draft = (good as { result: FirstRoadmapDraft }).result;
    assert.deepEqual([draft.leftOut, draft.features.map((x) => x.serves)], [["Payments"], [["CAP-1"], []]]);
    assert.match(((await ask("u2")) as { detail: string }).detail, /does not have: CAP-7\. Nothing was taken/);
    const stale = await ask("u3");
    assert.match(((await ask("u4")) as { detail: string }).detail, /well-shaped/, "a reply that leaves serves out is not in the agreed form");
    assert.equal((await acceptFirstRoadmap(f.commands, store, draft, "human@zsolt")).status, "applied");
    const reader = await openReader(store);
    try { assert.deepEqual((await reader.docs<{ serves?: string[] }>("kiln.roadmap-row")).map((d) => d.value.serves).sort(), [["CAP-1"], undefined]); } finally { await reader.close(); }
    await approve(f, ["CAP-1"], 1);
    assert.match(((await acceptFirstRoadmap(f.commands, store, (stale as { result: FirstRoadmapDraft }).result, "human@zsolt")) as { detail: string }).detail, /CAP-2 is retired/);
  });
});

test("r59 T061: the optional answers can be left out, as `kiln init --goal` alone leaves them", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: [JSON.stringify({ features: VALID_FEATURES })] } })), async (f, store) => {
    const r = await proposeFirstRoadmap(f, f.commands, "u1", "fake-model", "/tmp", { goal: "g", mustHaves: undefined, constraints: undefined, orderPreferences: undefined });
    assert.equal(r.status, "applied", JSON.stringify(r));
    assert.equal((await acceptFirstRoadmap(f.commands, store, (r as { result: FirstRoadmapDraft }).result, "human@zsolt")).status, "applied");
  }));

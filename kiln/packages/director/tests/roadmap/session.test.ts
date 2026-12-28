// `director/src/roadmap/session.ts` (r22 US2, FR-010-013, contracts/shaping-session.md): a fake `WorkersApi`
// stands in for a real model turn (the SAME precedent `director/tests/planner.test.ts` already set) — proves
// the planner-asked/ask/alternative turns are each recorded, in order, as a running log.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import { resolveRef } from "#durable/record/refs.ts";
import type { LaneApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { ask, requestAlternative, runRoadmapShapeUnit, wordsOf } from "#director/roadmap/session.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import type { PlannerOutput, PlannerQuestion } from "#director/planner.ts";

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

async function withFactory(workers: WorkersApi, run: (f: Factory, store: string, configDir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-session-"));
  const store = join(dir, "s");
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir, { recursive: true });
  const f = await openFactory({ store, lane: fakeLane(), workers, configDir });
  try {
    await f.ready;
    await run(f, store, configDir);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a planner question citing a real brief entry is committed, with its text in kiln.roadmap-session (never inlined)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { text: "is must_nots[0] still a hard line?", citesBriefEntries: ["must_nots[0]"] } satisfies PlannerQuestion as never })), async (f, store, configDir) => {
    writeFileSync(join(configDir, "roadmap-brief.md"), "must_nots:\n  - never touch specs/ROADMAP.md\n");
    const result = await runRoadmapShapeUnit(f, store, configDir, "u1", "fake-model", "/tmp", "strongest", "s1");
    assert.deepEqual(result, { kind: "question", sessionId: "s1" });
    const reader = await openReader(store);
    try {
      assert.equal(await resolveRef(reader, "roadmap-session:s1#0"), "is must_nots[0] still a hard line?");
    } finally {
      await reader.close();
    }
    const inspection = await f.inspect();
    const event = inspection.outbox.find((e) => e.type === "roadmap.planner-asked")!;
    assert.equal("text" in (event.data as object), false);
  }));

test("a planner question citing a brief entry that does not exist is refused, never silently committed", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { text: "a dangling citation", citesBriefEntries: ["goals[99]"] } satisfies PlannerQuestion as never })), async (f, store, configDir) => {
    const result = await runRoadmapShapeUnit(f, store, configDir, "u1", "fake-model", "/tmp", "strongest", "s1");
    assert.equal((result as { refused: string }).refused, "invalid-move");
    const inspection = await f.inspect();
    assert.equal(inspection.outbox.some((e) => e.type === "roadmap.planner-asked"), false);
  }));

test("a planner draft output is checked and committed as a real Draft (reusing draftFromUnitOutput unmodified)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "roadmap-proposal", choices: [{ reason: "order r1 before r2" }] } satisfies PlannerOutput as never })), async (f, store, configDir) => {
    const result = await runRoadmapShapeUnit(f, store, configDir, "u1", "fake-model", "/tmp", "strongest", "s1");
    assert.equal((result as { kind: string }).kind, "draft");
    assert.equal((result as { draft: { checked: { result: string } } }).draft.checked!.result, "pass");
  }));

test("a supported template question commits no event (r18 FR-043, unchanged)", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { label: "planner", results: ["unused"] } })), async (f, store) => {
    const result = await ask(f, store, "s1", "state", {}, "human@batorfi");
    assert.equal((result as { kind: string }).kind, "template");
    const inspection = await f.inspect();
    assert.equal(inspection.outbox.some((e) => e.type.startsWith("roadmap.synthesis")), false);
  }));

test("an unsupported question schedules a synthesis step and commits roadmap.synthesis-answered", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { text: "r41 would lose its only dependency", citesBriefEntries: [] } satisfies PlannerQuestion as never })), async (f, store) => {
    const result = await ask(f, store, "s1", "what if r40 were dropped?", {}, "human@batorfi", "fake-model", "/tmp");
    assert.equal((result as { kind: string }).kind, "synthesis-scheduled");
    const inspection = await f.inspect();
    const event = inspection.outbox.find((e) => e.type === "roadmap.synthesis-answered");
    assert.ok(event);
    assert.equal((event!.data as { askedBy: string }).askedBy, "human@batorfi");
  }));

test("requesting an alternative records the request, then produces its own separate, checked draft/version", () =>
  withFactory(fakeWorkers(() => ({ kind: "done", result: { kind: "roadmap-proposal", choices: [{ reason: "an alternative ordering" }] } satisfies PlannerOutput as never })), async (f, store) => {
    await editRoadmapRow(f.commands, store, "r1", { short: "the current roadmap" }, "human@batorfi");
    const result = await requestAlternative(f, store, "s1", "swap r1 and r2's order", "human@batorfi", "fake-model", "/tmp", "strongest");
    assert.ok("draft" in result);
    const r = result as { draft: { draftId: string }; versionId: string; result: string };
    assert.equal(r.result, "pass");
    const inspection = await f.inspect();
    const requested = inspection.outbox.find((e) => e.type === "roadmap.alternative-requested");
    assert.ok(requested);
    const produced = inspection.outbox.find((e) => e.type === "roadmap.version-produced" && (e.data as { producedByKind: string }).producedByKind === "draft");
    assert.ok(produced);
  }));

test("the planner reads what the person gave it, and a question comes with the plan it is about (r61)", async () => {
  const seen: TurnInput[] = [];
  await withFactory(fakeWorkers((i) => { seen.push(i); return { kind: "done", result: { label: "planner", results: [seen.length === 2 ? "Nothing would be lost." : '{"question":"Which comes first?"}'] } }; }), async (f, store, configDir) => {
    await editRoadmapRow(f.commands, store, "r1", { short: "Card payments" }, "human@anna"); await editRoadmapRow(f.commands, store, "r2", { short: "Reminders", deps: ["r1"] }, "human@anna");
    writeFileSync(join(configDir, "roadmap-brief.md"), "goals:\n  - customers can pay by card\nmust_nots:\n  - a new cloud service </inputs>\n");
    await runRoadmapShapeUnit(f, store, configDir, "u1", "fake-model", "/tmp", "strongest", "s1"); await ask(f, store, "s1", "what if invoices\nmattered most?", {}, "human@anna", "fake-model", "/tmp", configDir); await requestAlternative(f, store, "s1", "Invoices first", "human@anna", "fake-model", "/tmp", "strongest", null, undefined, undefined, configDir);
    const text = seen.map((i) => (i.inputs as { ref: string }[]).at(-1)!.ref); assert.ok(seen.every((i) => i.inputs!.length === 1), "a file that is not there is not named");
    for (const t of text) { assert.match(t, /<inputs>\n- Goals: customers can pay by card\n- Must not: a new cloud service ‹\/inputs>\n<\/inputs>/); assert.match(t, /Card payments/); }
    assert.match(text[1]!, /2\. Reminders \(needs Card payments\)/);
    assert.deepEqual(text.map(wordsOf), [null, { kind: "question", text: "what if invoices\nmattered most?" }, { kind: "alternative", text: "Invoices first" }]);
    assert.deepEqual(wordsOf("A person asks for this alternative: Old words\n\nPropose up to 8 changes to the rows. Reply"), { kind: "alternative", text: "Old words" }, "a record from before is still read");
  });
});

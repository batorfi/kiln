// `packages/director/src/store.ts` (r18 T019/T020): commitDraftCreated/commitDraftChecked/readDraft, against a
// real (temp-directory) factory — `director` is allowed to import `durable`'s own exported surface (`Factory`,
// `CommandApi`), never a raw `Services` object.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { commitAlternativeRequested, commitDraftChecked, commitDraftCreated, commitPlannerAsked, commitSynthesisAnswered, readDraft } from "#director/store.ts";
import { openReader } from "#durable/library/open.ts";
import { resolveRef } from "#durable/record/refs.ts";
import { newDraft } from "#contracts/director/draft.ts";

async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k18-director-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

test("commitDraftCreated stores the draft and announces it; readDraft sees it from a fresh reader", () => withFactory(async (f, store) => {
  const draft = newDraft({ kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "order matters" }] });
  const outcome = await commitDraftCreated(f.commands, draft);
  assert.equal(outcome.status, "applied");
  const read = await readDraft(store, draft.draftId);
  assert.ok(read);
  assert.equal(read!.kind, "work-plan");
  assert.equal(read!.checked, null);
}));

test("commitDraftCreated is idempotent: the same draft committed twice (same key) is a repeat, not a second event", () => withFactory(async (f, store) => {
  const draft = newDraft({ kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "order matters" }] });
  const first = await commitDraftCreated(f.commands, draft);
  const second = await commitDraftCreated(f.commands, draft);
  assert.equal(first.status, "applied");
  assert.equal(second.status, "repeat");
  const inspection = await f.inspect();
  assert.equal(inspection.outbox.filter((e) => e.type === "director.draft-created" && (e.data as { draftId: string }).draftId === draft.draftId).length, 1);
  void store;
}));

test("commitDraftChecked records the check outcome on the SAME draft document and announces it", () => withFactory(async (f, store) => {
  const draft = newDraft({ kind: "split", unit: "10", tier: "strongest", choices: [{ reason: "split by dependency boundary" }] });
  await commitDraftCreated(f.commands, draft);
  const result = { result: "fail" as const, faults: [{ code: "unresolved-role", detail: "names role ghost, not configured" }] };
  const outcome = await commitDraftChecked(f.commands, draft, result);
  assert.equal(outcome.status, "applied");
  const read = await readDraft(store, draft.draftId);
  assert.deepEqual(read!.checked, result);
  const inspection = await f.inspect();
  const checkedEvent = inspection.outbox.find((e) => e.type === "director.draft-checked");
  assert.ok(checkedEvent);
  const data = checkedEvent!.data as { result: string; faultCodes: string[] };
  assert.equal(data.result, "fail");
  assert.deepEqual(data.faultCodes, ["unresolved-role"]);
}));

test("a draft that failed its check is still stored and still readable, labelled by its own checked field — never silently omitted", () => withFactory(async (f, store) => {
  const draft = newDraft({ kind: "work-plan", unit: "11", tier: "strongest", choices: [{ reason: "x" }] });
  await commitDraftCreated(f.commands, draft);
  await commitDraftChecked(f.commands, draft, { result: "fail", faults: [{ code: "unresolved-row", detail: "names row r-ghost" }] });
  const read = await readDraft(store, draft.draftId);
  assert.equal(read!.checked!.result, "fail");
  assert.deepEqual(read!.checked!.faults, [{ code: "unresolved-row", detail: "names row r-ghost" }]);
}));

// r22 (data-model.md §6, contracts/shaping-session.md): a shaping session's own turns — the text lives in
// `kiln.roadmap-session`, never inlined on the event (FR-006).
test("commitPlannerAsked appends the question's own text and names only a ref+digest on the event", () => withFactory(async (f, store) => {
  const outcome = await commitPlannerAsked(f.commands, "s1", "why is r40 before r41?", ["must-nots[0]"]);
  assert.equal(outcome.status, "applied");
  const reader = await openReader(store);
  try {
    const text = await resolveRef(reader, "roadmap-session:s1#0");
    assert.equal(text, "why is r40 before r41?");
  } finally {
    await reader.close();
  }
  const inspection = await f.inspect();
  const event = inspection.outbox.find((e) => e.type === "roadmap.planner-asked")!;
  const data = event.data as Record<string, unknown>;
  assert.equal(data.turnRef, "roadmap-session:s1#0");
  assert.equal("question" in data, false);
  assert.deepEqual(data.citesBriefEntries, ["must-nots[0]"]);
}));

test("commitSynthesisAnswered and commitAlternativeRequested each append their own turn, independently indexed", () => withFactory(async (f, store) => {
  await commitPlannerAsked(f.commands, "s1", "first turn", []);
  await commitSynthesisAnswered(f.commands, "s1", "second turn, the answer", "human@batorfi");
  await commitAlternativeRequested(f.commands, "s1", "third turn, an alternative request", "human@batorfi", 1);
  const reader = await openReader(store);
  try {
    assert.equal(await resolveRef(reader, "roadmap-session:s1#0"), "first turn");
    assert.equal(await resolveRef(reader, "roadmap-session:s1#1"), "second turn, the answer");
    assert.equal(await resolveRef(reader, "roadmap-session:s1#2"), "third turn, an alternative request");
  } finally {
    await reader.close();
  }
  const inspection = await f.inspect();
  assert.ok(inspection.outbox.some((e) => e.type === "roadmap.synthesis-answered" && (e.data as { turnRef: string }).turnRef === "roadmap-session:s1#1"));
  const altEvent = inspection.outbox.find((e) => e.type === "roadmap.alternative-requested")!;
  assert.deepEqual(altEvent.data, { sessionId: "s1", requestedBy: "human@batorfi", estimatedUnits: 1, turnRef: "roadmap-session:s1#2", turnDigest: (altEvent.data as { turnDigest: string }).turnDigest });
}));

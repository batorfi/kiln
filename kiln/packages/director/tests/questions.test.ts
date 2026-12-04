// `packages/director/src/questions.ts` (r18 T038, User Story 5, FR-040-043): every answer traces to a real
// event or current task state, committed nothing, and an unsupported template (or a missing argument) is
// refused by name, never guessed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { answerQuestion } from "#director/questions.ts";

async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k18-questions-"));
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

async function countsAndGates(f: Factory): Promise<{ events: number; tasks: number }> {
  const inspection = await f.inspect();
  return { events: inspection.outbox.length, tasks: inspection.tasks.length };
}

test("'state' answers from current task state, citing each task, with no event committed", () => withFactory(async (f, store) => {
  const before = await countsAndGates(f);
  const answer = await answerQuestion(store, "state", {});
  assert.ok("answer" in answer);
  assert.match((answer as { answer: string }).answer, /task\(s\) known to the record/);
  const after = await countsAndGates(f);
  assert.deepEqual(after, before, "asking a question commits no event and creates no task (FR-043)");
}));

test("an unsupported template is refused by name, never guessed (FR-042)", () => withFactory(async (f, store) => {
  const answer = await answerQuestion(store, "philosophy", {});
  assert.deepEqual(answer, { refused: "unsupported-template", detail: '"philosophy" is not a supported template (state, order, history, cause); anything else needs a mechanism this row does not build (the LLM explain-step path, r20)' });
}));

test("a supported template with a missing required argument is refused by name, never guessed", () => withFactory(async (f, store) => {
  assert.deepEqual(await answerQuestion(store, "order", {}), { refused: "missing-argument", detail: '"order" needs --gate <gate-id>' });
  assert.deepEqual(await answerQuestion(store, "history", {}), { refused: "missing-argument", detail: '"history" needs --since <seq>' });
  assert.deepEqual(await answerQuestion(store, "cause", {}), { refused: "missing-argument", detail: '"cause" needs --event <seq>' });
}));

test("asking the same question twice with nothing changed in between returns the identical answer (User Story 5 AC2)", () => withFactory(async (f, store) => {
  const first = await answerQuestion(store, "state", {});
  const second = await answerQuestion(store, "state", {});
  assert.deepEqual(first, second);
}));

test("'history' cites every event committed since a given seq, by id, with no model call", () => withFactory(async (f, store) => {
  await f.tasks.create("u1", "kiln.unit", { label: "write-spec", steps: 1 } as never, { kind: "factory" });
  const before = await countsAndGates(f);
  const answer = await answerQuestion(store, "history", { since: "0" });
  assert.ok("answer" in answer);
  const a = answer as { answer: string; sources: string[] };
  assert.equal(a.sources.length, before.events);
  assert.match(a.answer, /event\(s\) committed since seq 0/);
}));

test("'cause' names the specific event or command that caused a given event", () => withFactory(async (f, store) => {
  await f.tasks.create("u1", "kiln.unit", { label: "write-spec", steps: 1 } as never, { kind: "factory" });
  const answer = await answerQuestion(store, "cause", { event: "1" });
  assert.ok("answer" in answer);
  assert.match((answer as { answer: string }).answer, /event #1 \(unit\.queued\) happened because of command "u1"/);
}));

test("'cause' against a nonexistent event seq is refused by name, never guessed", () => withFactory(async (f, store) => {
  const answer = await answerQuestion(store, "cause", { event: "999" });
  assert.deepEqual(answer, { refused: "not-found", detail: "no event at seq 999" });
}));

test("'order' names the specific gate.opened event and what caused it", () => withFactory(async (f, store) => {
  const opened = await f.gates.open("admit-1", { gateId: "gate:f:gate0:1", gateKey: "gate0", flow: "v2", brief: { kind: "roadmap" }, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const answer = await answerQuestion(store, "order", { gate: "gate:f:gate0:1" });
  assert.ok("answer" in answer);
  assert.match((answer as { answer: string }).answer, /gate "gate:f:gate0:1" opened because of command "admit-1"/);
}));

test("'order' against a gate id with no gate.opened event is refused by name, never guessed", () => withFactory(async (f, store) => {
  const answer = await answerQuestion(store, "order", { gate: "gate:f:no-such-gate:1" });
  assert.deepEqual(answer, { refused: "not-found", detail: 'no "gate.opened" event found for gate "gate:f:no-such-gate:1"' });
}));

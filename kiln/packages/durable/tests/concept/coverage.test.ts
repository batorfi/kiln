// r59 T052, T055 (FR-065, FR-071–FR-073, SC-009): coverage and readiness against counts made by hand; at the Roadmap gate they are shown, and stop nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { coverageOf, readinessOf, servesProblem, type ConceptEvidence } from "#durable/concept/coverage.ts";
import type { ConceptDocData, RequirementRecord } from "#durable/concept/documents.ts";
import type { Factory } from "#durable/factory.ts";
import type { Refusal } from "#durable/types.ts";
import { DECIDER, PLAIN, walkTo, withFactory } from "../walk/support.ts";

const req = (id: string, conceptId: string | null = null, reason?: string): RequirementRecord => ({ id, priority: "Must", conceptId, state: reason ? "deferred" : "active", ...(reason ? { reason } : {}) });
const prd = { requirements: [req("CAP-1", "capture"), req("CAP-2", "capture"), req("SYNC-1", "sync"), req("SYNC-2"), req("PAY-1", "payments", "not before spring")], highest: {}, retired: ["CAP-9"] };
const rows = [{ id: "r1", serves: ["CAP-1", "SYNC-1", "CAP-1"] }, { id: "r2", serves: ["CAP-1", "CAP-2"] }, { id: "r3" }, { id: "r4", serves: ["CAP-9"] }, { id: "r5", serves: ["PAY-1"] }];

test("five requirements, five rows: what is covered, put off, left out, and serves nothing — the same each time", () => {
  const c = coverageOf(prd, rows);
  assert.deepEqual(c, {
    covered: [{ id: "CAP-1", rows: ["r1", "r2"] }, { id: "CAP-2", rows: ["r2"] }, { id: "SYNC-1", rows: ["r1"] }],
    deferred: [{ id: "PAY-1", reason: "not before spring" }], uncovered: ["SYNC-2"], rowsServingNone: ["r3", "r4"], gone: [{ rowId: "r4", ids: ["CAP-9"] }],
  });
  assert.equal(c.covered.length + c.deferred.length + c.uncovered.length, prd.requirements.length, "each requirement is counted once");
  assert.equal(JSON.stringify(coverageOf(prd, rows)), JSON.stringify(c));
});

test("a row shows the concepts behind its requirements: approved, in draft, missing, and their open questions", () => {
  const v = { version: 1, digest: "d", commit: "c", approvedBy: "a", approvedAt: 1 };
  const concepts: ConceptDocData[] = [{ conceptId: "capture", versions: [v], openQuestions: 2 }, { conceptId: "sync", versions: [], openQuestions: 1, sharedDraft: { digest: "d", commit: "c", by: "a", at: 1 } }];
  const of = (id: string) => readinessOf(prd, concepts, rows).find((r) => r.rowId === id)!.concepts;
  assert.deepEqual(of("r1"), [{ id: "capture", status: "approved", openQuestions: 2 }, { id: "sync", status: "draft", openQuestions: 1 }]);
  assert.deepEqual([of("r3"), of("r5")], [[], [{ id: "payments", status: "missing", openQuestions: 0 }]]);
});

test("a row can name only requirements that are there", () => {
  assert.equal(servesProblem(prd, ["CAP-1", "PAY-1"]), null);
  assert.equal(servesProblem(prd, ["CAP-9", "NO-1"]), "CAP-9 is retired; NO-1 is not a requirement of the approved PRD");
  assert.match(servesProblem({ ...prd, requirements: [] }, ["CAP-1"])!, /no approved PRD/);
});

const run = (f: Factory, key: string, command: Parameters<typeof runConceptCommand>[2]) => runConceptCommand(f.commands, key, command, DECIDER);
const approvePrd = (f: Factory, requirements = [{ id: "CAP-1", priority: "Must", conceptId: null }, { id: "CAP-2", priority: "Must", conceptId: null }], baseVersion = 0) =>
  run(f, `prd-${baseVersion}`, { kind: "approve", conceptId: "prd", digest: `${baseVersion}`.repeat(16), commit: "c0ffee", openQuestions: 0, owner: DECIDER, baseVersion, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, prd: { requirements, changed: [] } });
const shown = async (f: Factory) => { const g = (await walkTo(f, "f", "gate0" as never, 1)).openGate!; return { g, brief: (await f.brief(g.gateId))! }; };

test("an earlier factory is offered a concept set at its gate until it declines, and approves either way", () => withFactory(async (f) => {
  await f.walks.admit("k1", "f", PLAIN);
  const first = (await shown(f)).brief.evidence as unknown as { concepts: ConceptEvidence };
  assert.deepEqual([first.concepts.offered, first.concepts.required, first.concepts.coverage], [true, false, null]);
  assert.equal((await run(f, "decline", { kind: "decline", conceptId: "" })).status, "applied");
  const { g, brief } = await shown(f);
  assert.equal((brief.evidence as unknown as { concepts: unknown }).concepts, "not yet available");
  assert.equal((await f.gates.submit(g.gateId, "m1", { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: brief.stateVersion, admit: {} } as never)).status, "committed");
}));

test("requirements without a row are listed at the gate, and it can be approved all the same", () => withFactory(async (f) => {
  await approvePrd(f);
  await f.walks.admit("k1", "f", PLAIN);
  const { g, brief } = await shown(f);
  const { concepts } = brief.evidence as unknown as { concepts: ConceptEvidence };
  assert.deepEqual([concepts.offered, concepts.coverage!.uncovered], [false, ["CAP-1", "CAP-2"]]);
  assert.equal((await run(f, "d1", { kind: "defer", conceptId: "prd", requirement: "CAP-2", reason: "later" })).status, "applied");
  assert.deepEqual(((await shown(f)).brief.evidence as unknown as { concepts: ConceptEvidence }).concepts.coverage!.deferred, [{ id: "CAP-2", reason: "later" }]);
  assert.equal((await f.gates.submit(g.gateId, "m1", { kind: "approve", decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: brief.stateVersion, admit: {} } as never)).status, "committed");
}));

test("putting off needs a reason and a requirement that is there; it survives the next PRD and can be taken back", () => withFactory(async (f) => {
  await approvePrd(f);
  const defer = (key: string, requirement: string, reason: string | null) => run(f, key, { kind: "defer", conceptId: "prd", requirement, reason });
  const why = async (p: ReturnType<typeof defer>) => ((await p) as Refusal).detail!;
  assert.match(await why(defer("a", "CAP-1", " ")), /say why/);
  assert.match(await why(defer("b", "CAP-7", "x")), /not a requirement/);
  assert.match(await why(defer("c", "CAP-1", null)), /is not deferred/);
  assert.equal((await defer("d", "CAP-1", "later")).status, "applied");
  assert.equal((await approvePrd(f, [{ id: "CAP-1", priority: "Should", conceptId: null }], 1)).status, "applied");
  let n = 0;
  const doc = async () => ((await f.commands.run(`read-${++n}`, "test.read", {}, async (tx) => JSON.parse(JSON.stringify(await tx.doc("kiln.prd", "prd", {}))))) as { result: { requirements: RequirementRecord[] } }).result.requirements;
  assert.deepEqual(await doc(), [{ id: "CAP-1", priority: "Should", conceptId: null, state: "deferred", reason: "later" }]);
  assert.match(await why(defer("e", "CAP-2", "x")), /is retired/);
  assert.equal((await defer("f", "CAP-1", null)).status, "applied");
  assert.deepEqual(await doc(), [{ id: "CAP-1", priority: "Should", conceptId: null, state: "active" }]);
}));

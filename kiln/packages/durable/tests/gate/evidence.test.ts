// r20 US6 (T046, BRIEF-6, data-model.md §4, contracts/more-evidence.md): "request more evidence" — named
// policy-stop refusals, additive grants (a new grant never hides or replaces a prior one), and the
// no-unit-for-this-gate-kind refusal — against a REAL factory/store, with a fake lane/workers (the SAME
// test-double shape `tests/tasks/unit-worker.test.ts` already proves the real `kiln.unit` machinery
// against) standing in for a real model conversation.
//
// Egress ("needing egress is a policy stop", BRIEF-6/HITL-3) is NOT exercised here: confirmed structurally
// unreachable today (`gate/evidence.ts`'s own header comment) — `checkConfig` already refuses a
// non-loopback provider endpoint before `kiln owner` ever starts, so no live configuration could reach this
// check and still require egress. Testing it would mean fabricating a scenario the real system can never
// produce.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { GateSpec, HealthApi, LaneApi, PolicyApi, ReviewApi, TurnInput, TurnResult, WorkersApi } from "#durable/types.ts";
import { EVIDENCE_CAP_DEFAULT } from "#durable/gate/evidence.ts";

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
const ALLOWED_MODEL = "strongest-model-v1";
function fakePolicy(resolves: string | null = ALLOWED_MODEL): PolicyApi {
  return { resolveModelFor: () => resolves };
}

async function withFactory(opts: { policy?: PolicyApi; review?: ReviewApi; health?: HealthApi; seen?: TurnInput[] }, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k20evidence-"));
  const f = await openFactory({
    store: join(dir, "s"),
    lane: fakeLane(),
    workers: fakeWorkers((input) => { opts.seen?.push(input); return { kind: "done", result: { label: input.role, results: ["a real review, gathered on request"] } }; }),
    ...(opts.review ? { review: opts.review } : {}), ...(opts.health ? { health: opts.health } : {}),
    policy: "policy" in opts ? opts.policy : fakePolicy(),
  });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

test("a gate kind with no judge has nothing to gather — both the cost estimate and a real request say so, by name", async () => {
  await withFactory({}, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fa:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const cost = await f.evidenceCost("gate:fa:gate0:1");
    assert.deepEqual(cost, { available: false, why: "no evidence-gathering unit exists for this gate kind", cost: null });

    const req = await f.requestEvidence("gate:fa:gate0:1", "ev1", "human@test", ALLOWED_MODEL, "/tmp/ws");
    assert.equal(req.status, "refused");
    assert.equal((req as { reason?: string }).reason, "invalid-move");
    assert.match((req as { detail?: string }).detail ?? "", /no evidence-gathering unit exists for this gate kind/);
  });
});

test("a model the policy does not resolve this role to is refused by name — never silently accepted", async () => {
  await withFactory({}, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fb:6-review:1", "6-review"));
    assert.equal(opened.status, "opened");
    const req = await f.requestEvidence("gate:fb:6-review:1", "ev1", "human@test", "some-other-model", "/tmp/ws");
    assert.equal(req.status, "refused");
    assert.equal((req as { reason?: string }).reason, "invalid-move");
    assert.match((req as { detail?: string }).detail ?? "", /model not allowed by policy/);
  });
});

test("no policy configured at all is the SAME honest refusal — never a silent default model", async () => {
  await withFactory({ policy: undefined }, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fc-nopolicy:6-review:1", "6-review"));
    assert.equal(opened.status, "opened");
    const req = await f.requestEvidence("gate:fc-nopolicy:6-review:1", "ev1", "human@test", ALLOWED_MODEL, "/tmp/ws");
    assert.equal((req as { reason?: string }).reason, "invalid-move");
    assert.match((req as { detail?: string }).detail ?? "", /model not allowed by policy/);
  });
});

test("the cost estimate names the SAME model a real request is checked against — one source, never two", async () => {
  await withFactory({}, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fd:6-review:1", "6-review"));
    assert.equal(opened.status, "opened");
    const cost = await f.evidenceCost("gate:fd:6-review:1");
    assert.deepEqual(cost, { available: true, cost: { model: ALLOWED_MODEL, estimatedUnits: 1 } });
  });
});

test("a grant commits additively — a new one never hides or replaces a prior one; the budget cap refuses by name once reached", async () => {
  await withFactory({}, async (f) => {
    const gateId = "gate:fe:6-review:1";
    const opened = await f.gates.open("k1", spec(gateId, "6-review"));
    assert.equal(opened.status, "opened");

    for (let i = 0; i < EVIDENCE_CAP_DEFAULT; i++) {
      const req = await f.requestEvidence(gateId, `ev${i}`, "human@test", ALLOWED_MODEL, "/tmp/ws");
      assert.equal(req.status, "applied", `grant ${i} should commit`);
    }
    // every grant so far must still be there — additive, never replaced (FR-017) — proved via the live brief's own `evidence.granted`, the SAME facts a move's state version is bound to.
    const brief = await f.brief(gateId);
    const granted = (brief!.evidence as { granted: { requestId: string }[] }).granted;
    assert.deepEqual(granted.map((g) => g.requestId), Array.from({ length: EVIDENCE_CAP_DEFAULT }, (_, i) => `ev${i}`));

    const overBudget = await f.requestEvidence(gateId, "ev-over", "human@test", ALLOWED_MODEL, "/tmp/ws");
    assert.equal(overBudget.status, "refused");
    assert.equal((overBudget as { reason?: string }).reason, "invalid-move");
    assert.match((overBudget as { detail?: string }).detail ?? "", /budget cap reached/);
    // the refusal itself writes nothing: the cap-reached attempt never appears among the grants
    const afterRefusal = await f.brief(gateId);
    assert.equal((afterRefusal!.evidence as { granted: unknown[] }).granted.length, EVIDENCE_CAP_DEFAULT);
  });
});

test("a granted request schedules a real kiln.unit of the gate's own judge role and attaches its result once it settles", async () => {
  await withFactory({}, async (f) => {
    const gateId = "gate:ff:6-review:1";
    const opened = await f.gates.open("k1", spec(gateId, "6-review"));
    assert.equal(opened.status, "opened");
    const req = await f.requestEvidence(gateId, "ev1", "human@test", ALLOWED_MODEL, "/tmp/ws");
    assert.equal(req.status, "applied");
    const result = (req as { result: { unit: number; settledWithin: boolean } }).result;
    assert.equal(result.settledWithin, true, "the fake worker settles instantly — well inside the wait bound");

    const unit = (await f.tasks.list()).find((t) => t.id === result.unit)!;
    assert.equal(unit.kind, "kiln.unit");
    assert.equal(unit.status, "terminal");

    const brief = await f.brief(gateId);
    const grant = (brief!.evidence as { granted: { requestId: string; result?: { unit: number } }[] }).granted.find((g) => g.requestId === "ev1")!;
    assert.equal(grant.result?.unit, result.unit, "the grant's own result names the SAME unit the request scheduled");
  });
});

test("T042: KILN's own opinion is a SEPARATE call — never part of a brief, never merged into its evidence", async () => {
  await withFactory({}, async (f) => {
    const gateId = "gate:fg:6-review:1";
    const opened = await f.gates.open("k1", spec(gateId, "6-review"));
    assert.equal(opened.status, "opened");
    const asked = await f.askOpinion(gateId, "ask1", ALLOWED_MODEL, "/tmp/ws");
    assert.equal((asked as { status: string }).status, "asked");
    const opinion = (asked as { opinion: { kind: string; text: string; askedAt: number } }).opinion;
    assert.equal(opinion.kind, "planner-opinion");
    assert.equal(opinion.text, "a real review, gathered on request");

    // never part of the brief, and never merged into its evidence (BRIEF-6, full-brief.test.ts's own recursive scan already proves "opinion" can never appear in assembleBrief()'s shape at all)
    const brief = await f.brief(gateId);
    assert.ok(!("opinion" in (brief!.evidence as object)));
    assert.ok(!JSON.stringify(brief).includes("planner-opinion"));
  });
});

test("asking about a gate that does not exist is refused by name, never a silent empty opinion", async () => {
  await withFactory({}, async (f) => {
    const asked = await f.askOpinion("gate:nope:6-review:1", "ask1", ALLOWED_MODEL, "/tmp/ws");
    assert.equal((asked as { status: string }).status, "refused");
    assert.equal((asked as { reason?: string }).reason, "unknown-gate");
  });
});

test("a judge that a person asks for is given the same files as the walk's own, and its cost is counted under the feature (r45 FR-010)", async () => {
  const seen: TurnInput[] = [], review: ReviewApi = { start: async () => null, materialFor: async (feature, workspace, from) => ({ files: ["src/a.ts"], text: `${feature} ${workspace} ${from}` }) };
  await withFactory({ review, seen }, async (f) => {
    await f.gates.open("k1", spec("gate:fj:6-review:1", "6-review"));
    assert.equal((await f.requestEvidence("gate:fj:6-review:1", "ev1", "human@test", ALLOWED_MODEL, "/tmp/ws")).status, "applied");
    assert.equal(seen[0]!.brief, "fj /tmp/ws null"); assert.deepEqual([...seen[0]!.judgeContextAllowlist!], ["/tmp/ws/src/a.ts"]); assert.equal(seen[0]!.row, "fj");
  });
});

test("while a budget holds the feature, no judge runs, not even when a person asks (r45 FR-020)", async () => {
  const seen: TurnInput[] = [];
  await withFactory({ seen, health: { shouldHold: () => "pause", reportBrokenGuarantee: () => {} } }, async (f) => {
    await f.gates.open("k1", spec("gate:fk:6-review:1", "6-review"));
    const req = await f.requestEvidence("gate:fk:6-review:1", "ev1", "human@test", ALLOWED_MODEL, "/tmp/ws");
    assert.equal(req.status, "refused"); assert.match((req as { detail?: string }).detail ?? "", /held just now/); assert.equal(seen.length, 0);
  });
});

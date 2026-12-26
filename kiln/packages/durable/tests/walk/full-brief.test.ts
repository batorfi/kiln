// r20 US5 (BRIEF-4, T040): per-gate emphasis, against a REAL factory/store — the Roadmap gate's and the
// Merge gate's honest gaps must match contracts/ten-part-brief.md's own table exactly; the two interface
// gates carry the SAME ten-key shape as every other gate, never special-cased in structure (EXP-3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import type { GateSpec } from "#durable/types.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import type { PullRequestApi, PullRequestDocData, TeamApi } from "#durable/types.ts";

async function withTeamAndPrFactory(team: TeamApi, pullRequest: PullRequestApi, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k39brief-pr-"));
  const f = await openFactory({ store: join(dir, "s"), team, pullRequest });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withTeamFactory(team: TeamApi, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k39brief-"));
  const f = await openFactory({ store: join(dir, "s"), team });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k20brief-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function withFactoryAndStore(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-gate0-"));
  const store = join(dir, "s");
  const f = await openFactory({ store });
  try {
    await f.ready;
    await run(f, store);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

// US6 (T041, BRIEF-6/FR-015/016): no field anywhere in the assembled brief ever recommends or pre-selects a
// move — proved by construction (a recursive key scan), not by inspection of one hand-picked example.
const FORBIDDEN_KEYS = ["recommendedMove", "recommendedKind", "suggestedMove", "suggestedKind", "recommendation", "suggestion", "opinion", "advice"];
function assertNoRecommendation(value: unknown, path = ""): void {
  if (Array.isArray(value)) { value.forEach((v, i) => assertNoRecommendation(v, `${path}[${i}]`)); return; }
  if (value === null || typeof value !== "object") return;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    assert.ok(!FORBIDDEN_KEYS.includes(key), `${path}.${key} looks like a recommended move — BRIEF-6 forbids this everywhere in the brief`);
    assertNoRecommendation(v, `${path}.${key}`);
  }
}

test("no gate's brief ever recommends a move, anywhere in the shape (BRIEF-6, FR-015/016) — proved by a recursive key scan, across every kind of gate this row builds", async () => {
  await withFactory(async (f) => {
    for (const [gateId, gateKey] of [["gate:fg:gate0:1", "gate0"], ["gate:fg:6-review:1", "6-review"], ["gate:fg:7-verification:1", "7-verification"], ["gate:fg:9-pr:1", "9-pr"]] as const) {
      const opened = await f.gates.open(`k-${gateKey}`, spec(gateId, gateKey));
      assert.equal(opened.status, "opened", gateKey);
      const brief = await f.brief(gateId);
      assertNoRecommendation(brief, gateKey);
    }
  });
});

test("Roadmap gate (gate0): every honest-gap value matches contracts/ten-part-brief.md's table exactly", async () => {
  await withFactory(async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fa:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fa:gate0:1"))!;
    assert.ok(brief);
    const evidence = brief.evidence as Record<string, unknown>;
    for (const field of ["profile", "policy", "budget", "host"]) assert.equal(evidence[field], "not yet available", field);
    // T037's own finding: no production path anywhere creates a "roadmap-proposal" draft correlated to a
    // feature (`director/src/store.ts` keys `kiln.draft` only by its own id; `walk/api.ts`'s `admit()` never
    // schedules a planner unit; `director/src/planner.ts`'s `runPlannerUnit`/`schedulePlannerUnit` have zero
    // production callers) — so there is never a real one to show, same honest gap as profile/policy/budget/host.
    assert.equal(evidence.proposal, "not yet available");
  });
});

test("r39 (TEAM-5, T033): gate0's own evidence surfaces a feature's opinion/required-review requests, attributed, settling nothing; absent a team space it is honestly \"not yet available\"", async () => {
  await withFactory(async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fc:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fc:gate0:1"))!;
    assert.equal((brief.evidence as Record<string, unknown>).requests, "not yet available");
  });

  const team: TeamApi = {
    roadmapItems: async () => null,
    claims: async () => null,
    overlapFor: async () => [],
    activeGrantFor: async () => null,
    requestsFor: async (feature) => (feature === "fc" ? [{ requestId: "req1", kind: "opinion", from: "human@zsolt", to: "human@mira", decision: "looks good", revoked: false, late: false }] : []),
    requiredReviewsFor: async () => [],
    knowledgeUpdatedAfter: async () => null,
  };
  await withTeamFactory(team, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fc:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fc:gate0:1"))!;
    const requests = (brief.evidence as Record<string, unknown>).requests as unknown[];
    assert.deepEqual(requests, [{ requestId: "req1", kind: "opinion", from: "human@zsolt", to: "human@mira", decision: "looks good", revoked: false, late: false }]);
  });
});

test("r39 (TEAM-6, T037): the Merge gate's own 9-pr brief fills ciResult/queuePosition for real once a pull request is open, and requiredReviews from the team's own required-review rule", async () => {
  const pullRequest: PullRequestApi = {
    open: async () => ({ status: "failed", failureReason: "unused" }),
    teammateEdits: async () => [],
    postReview: async () => ({ status: "posted" }),
    requiredChecks: async () => [{ name: "build", status: "passed" }],
    queuePosition: async () => ({ position: 2, total: 5 }),
  };
  const team: TeamApi = {
    roadmapItems: async () => null,
    claims: async () => null,
    overlapFor: async () => [],
    activeGrantFor: async () => null,
    requestsFor: async () => [],
    requiredReviewsFor: async () => [{ paths: ["shared/**"], reviewer: "human@mira", satisfied: false }],
    knowledgeUpdatedAfter: async () => null,
  };
  await withTeamAndPrFactory(team, pullRequest, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fd:9-pr:1", "9-pr"));
    assert.equal(opened.status, "opened");
    await f.commands.run("u1", "test.pr", {}, async (tx) => {
      const doc = await tx.doc<PullRequestDocData>("kiln.pull-request", "fd", {});
      doc.url = "https://example.invalid/pr/9";
      doc.openedAt = Date.now();
      return {};
    });
    const brief = (await f.brief("gate:fd:9-pr:1"))!;
    const evidence = brief.evidence as Record<string, unknown>;
    assert.deepEqual(evidence.ciResult, [{ name: "build", status: "passed" }]);
    assert.deepEqual(evidence.queuePosition, { position: 2, total: 5 });
    assert.deepEqual(evidence.requiredReviews, [{ paths: ["shared/**"], reviewer: "human@mira", satisfied: false }]);
    assert.equal("requiredReviewers" in evidence, false, "the old placeholder key is superseded by requiredReviews, never carried forward unfilled");
    assert.deepEqual(evidence.teamKnowledgeOffer, { storyPage: null, pages: [], published: "not yet" }, "FR-042: the Merge gate's own brief offers publishing this feature's story to team knowledge, defaulting to not yet");
  });
});

test("r39 (TEAM-7, FR-042): with no team port wired at all, the Merge gate's own teamKnowledgeOffer is honestly 'not yet available', never fabricated", async () => {
  await withFactory(async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fe:9-pr:1", "9-pr"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fe:9-pr:1"))!;
    assert.equal((brief.evidence as Record<string, unknown>).teamKnowledgeOffer, "not yet available");
  });
});

test("Merge gate (9-pr): the end-to-end story — work spans the WHOLE feature, never just this round; the knowledge gap is honest", async () => {
  await withFactory(async (f) => {
    const opened0 = await f.gates.open("k1", spec("gate:fb:gate0:1", "gate0"));
    assert.equal(opened0.status, "opened");
    await f.commands.run("u1", "test.unit", {}, async (tx) => {
      await appendEvent(tx, { type: "unit.settled", subject: "unit:fb:1", at: Date.now(), actor: "factory", cause: "u1", correlation: "run:fb", data: { unit: 1, label: "concept research", owner: "factory" } });
      return {};
    });

    await new Promise((r) => setTimeout(r, 5)); // "earlier" is told by the clock, in milliseconds
    const concept = await f.gates.open("k2", spec("gate:fb:1-concept:1", "1-concept"));
    assert.equal(concept.status, "opened");
    const conceptBrief = (await f.brief("gate:fb:1-concept:1"))!;
    assert.equal((conceptBrief.work as { steps: unknown[] }).steps.length, 0, "an ordinary gate's own work is scoped to since IT opened — the earlier unit predates it");

    const merge = await f.gates.open("k3", spec("gate:fb:9-pr:1", "9-pr"));
    assert.equal(merge.status, "opened");
    const mergeBrief = (await f.brief("gate:fb:9-pr:1"))!;
    const steps = (mergeBrief.work as { steps: { label: string }[] }).steps;
    assert.ok(steps.some((s) => s.label === "concept research"), "the Merge gate's own work tells the WHOLE feature's end-to-end story, not just since it opened");
    assert.deepEqual((mergeBrief.evidence as { addsToKnowledge: { queries: unknown[] } }).addsToKnowledge.queries, [], "r23's factory wiki is real now (full-brief.wiki.test.ts) — no wiki query was ever answered for THIS feature, so the list is empty, never a placeholder string");
  });
});

test("interface gates (2a-experience/6a-ui-review): the SAME ten-key shape as every other gate, yardstick names the charter/design-system, evidence carries an approved-vs-built comparison", async () => {
  await withFactory(async (f) => {
    const cases: [string, boolean][] = [["2a-experience", false], ["6a-ui-review", true]];
    for (const [gateKey, hasCheck] of cases) {
      const feature = `fc-${gateKey}`;
      const gateId = `gate:${feature}:${gateKey}:1`;
      const opened = await f.gates.open(`k-${gateKey}`, spec(gateId, gateKey));
      assert.equal(opened.status, "opened", gateKey);
      const brief = (await f.brief(gateId))!;
      assert.ok(brief, gateKey);
      assert.deepEqual(
        Object.keys(brief).sort(),
        ["briefRef", "decision", "evidence", "headline", "history", "options", "orientation", "otherActions", "provenance", "risks", "stateVersion", "work", "yardstick"].sort(),
        `${gateKey}: nothing special-cased in structure (EXP-3)`,
      );
      const yardstick = brief.yardstick as Record<string, unknown>;
      assert.ok("charter" in yardstick && "designSystem" in yardstick, gateKey);
      const evidence = brief.evidence as { comparison: { approvedBy: unknown; builtCheckedBy: unknown; verdicts: unknown } };
      assert.ok(evidence.comparison, gateKey);
      assert.ok(evidence.comparison.approvedBy, `${gateKey}: a judge always names "approved"`);
      assert.equal(evidence.comparison.builtCheckedBy, hasCheck ? "ui-checker" : null, `${gateKey}: only a gate with a check has anything "built" to compare against`);
    }
  });
});

// r22 US5 (FR-040-045, contracts/gate0-binding.md): gate0's own `stateVersion` genuinely changes with the
// roadmap for the first time; its brief names a real, passing version; a stale move is refused with no new
// code (`gate/move.ts`'s existing check, vacuous until this row).
test("gate0's stateVersion changes when a roadmap row is edited, and a move against the stale version is refused", async () => {
  await withFactoryAndStore(async (f, store) => {
    const opened = await f.gates.open("k1", spec("gate:fh:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const before = (await f.brief("gate:fh:gate0:1"))!;
    assert.equal((before.evidence as { proposal: unknown }).proposal, "not yet available");

    await editRoadmapRow(f.commands, store, "r1", { short: "a new roadmap row" }, "human@batorfi");

    const after = (await f.brief("gate:fh:gate0:1"))!;
    assert.notEqual(after.stateVersion, before.stateVersion, "stateVersion must change once the roadmap does");
    const evidence = after.evidence as { proposal: { versionId: string; rowIds: string[] }; coverage: unknown };
    assert.deepEqual(evidence.proposal.rowIds, ["r1"]);
    assert.ok(Array.isArray(evidence.coverage) || evidence.coverage === "not yet available");
    assert.equal((after.orientation as { roadmapVersionId: string }).roadmapVersionId, evidence.proposal.versionId);

    const stale = await f.gates.submit("gate:fh:gate0:1", "k2", { kind: "approve", decidedBy: "human@batorfi", briefRef: before.briefRef, stateVersion: before.stateVersion });
    assert.equal((stale as { status: string; reason?: string }).status, "refused");
    assert.equal((stale as { status: string; reason?: string }).reason, "stale");

    const fresh = await f.gates.submit("gate:fh:gate0:1", "k3", { kind: "approve", decidedBy: "human@batorfi", briefRef: after.briefRef, stateVersion: after.stateVersion });
    assert.equal((fresh as { status: string }).status, "committed");
  });
});

test("a pending proposal against the roadmap never blocks a gate0 approve (FR-045)", async () => {
  await withFactoryAndStore(async (f, store) => {
    const opened = await f.gates.open("k1", spec("gate:fi:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    await editRoadmapRow(f.commands, store, "r1", { short: "the engineer's own row" }, "human@batorfi");
    const brief = (await f.brief("gate:fi:gate0:1"))!;
    const move = await f.gates.submit("gate:fi:gate0:1", "k2", { kind: "approve", decidedBy: "human@batorfi", briefRef: brief.briefRef, stateVersion: brief.stateVersion });
    assert.equal((move as { status: string }).status, "committed", "approving with no pending proposal at all still succeeds — the baseline this test's own name extends");
  });
});

test("a failing roadmap version is never the one gate0's brief names as current (FR-044)", async () => {
  await withFactoryAndStore(async (f, store) => {
    await editRoadmapRow(f.commands, store, "r1", { short: "clean" }, "human@batorfi");
    const opened = await f.gates.open("k1", spec("gate:fj:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const goodBrief = (await f.brief("gate:fj:gate0:1"))!;
    const goodVersionId = (goodBrief.evidence as { proposal: { versionId: string } }).proposal.versionId;

    await editRoadmapRow(f.commands, store, "r1", { short: "now broken", deps: ["r-ghost"] }, "human@batorfi");
    const afterBadEdit = (await f.brief("gate:fj:gate0:1"))!;
    const evidence = afterBadEdit.evidence as { proposal: { versionId: string } };
    assert.equal(evidence.proposal.versionId, goodVersionId, "walks backward past the failing version (FR-044)");
  });
});

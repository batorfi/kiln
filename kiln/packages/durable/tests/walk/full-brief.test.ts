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

test("Merge gate (9-pr): the end-to-end story — work spans the WHOLE feature, never just this round; the knowledge gap is honest", async () => {
  await withFactory(async (f) => {
    const opened0 = await f.gates.open("k1", spec("gate:fb:gate0:1", "gate0"));
    assert.equal(opened0.status, "opened");
    await f.commands.run("u1", "test.unit", {}, async (tx) => {
      await appendEvent(tx, { type: "unit.settled", subject: "unit:fb:1", at: Date.now(), actor: "factory", cause: "u1", correlation: "run:fb", data: { unit: 1, label: "concept research", owner: "factory" } });
      return {};
    });

    const concept = await f.gates.open("k2", spec("gate:fb:1-concept:1", "1-concept"));
    assert.equal(concept.status, "opened");
    const conceptBrief = (await f.brief("gate:fb:1-concept:1"))!;
    assert.equal((conceptBrief.work as { steps: unknown[] }).steps.length, 0, "an ordinary gate's own work is scoped to since IT opened — the earlier unit predates it");

    const merge = await f.gates.open("k3", spec("gate:fb:9-pr:1", "9-pr"));
    assert.equal(merge.status, "opened");
    const mergeBrief = (await f.brief("gate:fb:9-pr:1"))!;
    const steps = (mergeBrief.work as { steps: { label: string }[] }).steps;
    assert.ok(steps.some((s) => s.label === "concept research"), "the Merge gate's own work tells the WHOLE feature's end-to-end story, not just since it opened");
    assert.equal((mergeBrief.evidence as { addsToKnowledge: unknown }).addsToKnowledge, "not yet available", "r23's factory wiki does not exist yet");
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

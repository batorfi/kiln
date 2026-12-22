// r38 (US5, T033, data-model.md §9, FR-035): gate0's own `evidence.teamRoadmap` — "not yet available" with
// no team port wired (the SAME honest-gap shape `profile`/`policy`/`budget`/`host` already use), and the
// REAL, current team-roadmap items once one is. A separate file from `full-brief.test.ts`'s own (this row's
// own name, not `gate-extensions.test.ts` — that filename already belongs to an unrelated r14 test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { GateSpec, TeamApi } from "#durable/types.ts";

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

async function withFactory(team: TeamApi | undefined, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k38-gate0-team-"));
  const f = await openFactory({ store: join(dir, "s"), team });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("gate0's brief carries evidence.teamRoadmap: \"not yet available\" with no team port wired — byte-identical honest-gap shape to today's", async () => {
  await withFactory(undefined, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fa:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fa:gate0:1"))!;
    const evidence = brief.evidence as Record<string, unknown>;
    assert.equal(evidence.teamRoadmap, "not yet available");
  });
});

const NO_TEAM_DATA = { claims: async () => null, overlapFor: async () => [], activeGrantFor: async () => null, requestsFor: async () => [], requiredReviewsFor: async () => [], knowledgeUpdatedAfter: async () => null };

test("gate0's brief shows the subscribed team roadmap's own real, current items once a team port is wired", async () => {
  const team: TeamApi = { roadmapItems: async () => [{ id: "shared-1", short: "a team-roadmap item", deps: [] }], ...NO_TEAM_DATA };
  await withFactory(team, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fb:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fb:gate0:1"))!;
    const evidence = brief.evidence as Record<string, unknown>;
    assert.deepEqual(evidence.teamRoadmap, [{ id: "shared-1", short: "a team-roadmap item", deps: [] }]);
  });
});

test("gate0's brief reads \"not yet available\" when a team port is wired but this workshop has joined no team space (roadmapItems resolves null)", async () => {
  const team: TeamApi = { roadmapItems: async () => null, ...NO_TEAM_DATA };
  await withFactory(team, async (f) => {
    const opened = await f.gates.open("k1", spec("gate:fc:gate0:1", "gate0"));
    assert.equal(opened.status, "opened");
    const brief = (await f.brief("gate:fc:gate0:1"))!;
    const evidence = brief.evidence as Record<string, unknown>;
    assert.equal(evidence.teamRoadmap, "not yet available");
  });
});

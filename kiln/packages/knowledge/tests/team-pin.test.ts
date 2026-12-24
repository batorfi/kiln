// `packages/knowledge/src/team-pin.ts` (r39, TEAM-7): the SAME `workshop-pin.test.ts` structure, one tier up
// — against a REAL throwaway team-knowledge directory and factory vault, never mocked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { briefRef } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { addRawSource, commitUnitWork, ensureVault } from "#knowledge/vault.ts";
import { makeTeamPinConsumer } from "#knowledge/team-pin.ts";

async function withTwoVaults(run: (f: Factory, vaultPath: string, teamKnowledgePath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k39-team-pin-"));
  const vaultPath = join(dir, "vault");
  const teamKnowledgePath = join(dir, "team-knowledge");
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await ensureVault(vaultPath);
    await run(f, vaultPath, teamKnowledgePath);
  } finally {
    await f.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

async function settleAdmission(f: Factory, gateId: string): Promise<void> {
  const brief = { title: "a brief" };
  const opened = await f.gates.open("o1", { gateId, gateKey: "gate0", flow: "v2", brief, openedBy: "factory" });
  assert.equal(opened.status, "opened");
  const shown = await f.brief(gateId);
  const outcome = await f.gates.submit(gateId, "m1", { kind: "approve", decidedBy: "human@test", briefRef: briefRef(brief), stateVersion: shown!.stateVersion } as never);
  assert.equal(outcome.status, "committed");
}

test("the pin consumer copies the team's own knowledge pages into the factory vault's own team/ at admission", () =>
  withTwoVaults(async (f, vaultPath, teamKnowledgePath) => {
    await ensureVault(teamKnowledgePath);
    await addRawSource(teamKnowledgePath, "s1", "# a team fact\n");
    await commitUnitWork(teamKnowledgePath, "1", ["raw/s1.md"], "ingest: s1");

    const gateId = "gate:feat1:gate0:1";
    await settleAdmission(f, gateId);
    const consumer = makeTeamPinConsumer(vaultPath, teamKnowledgePath);
    const settled = { type: "gate.settled", subject: gateId, data: { key: "gate0" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);

    assert.equal(readFileSync(join(vaultPath, "team", "raw", "s1.md"), "utf8"), "# a team fact\n");
  }));

test("redelivering the same admission's gate.settled pins exactly once (effect-mode idempotency)", () =>
  withTwoVaults(async (f, vaultPath, teamKnowledgePath) => {
    await ensureVault(teamKnowledgePath);
    const gateId = "gate:feat1:gate0:1";
    await settleAdmission(f, gateId);
    const consumer = makeTeamPinConsumer(vaultPath, teamKnowledgePath);
    const settled = { type: "gate.settled", subject: gateId, data: { key: "gate0" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    const { execSync } = await import("node:child_process");
    const firstLog = execSync("git log --oneline", { cwd: vaultPath }).toString();
    await consumer.deliver!([settled], new AbortController().signal);
    const secondLog = execSync("git log --oneline", { cwd: vaultPath }).toString();
    assert.equal(firstLog, secondLog, "a redelivery must never produce a second pin commit");
  }));

test("the signed concept pages in team/concepts stay as they are: the copy neither removes them nor brings any", () =>
  withTwoVaults(async (f, vaultPath, teamKnowledgePath) => {
    await ensureVault(teamKnowledgePath);
    for (const [at, text] of [[join(vaultPath, "team", "concepts"), "checked"], [join(teamKnowledgePath, "concepts"), "not checked"], [join(teamKnowledgePath, "concept", "capture"), "not checked"], [join(vaultPath, "team", "raw"), "old"]] as const) { mkdirSync(at, { recursive: true }); writeFileSync(join(at, "capture.md"), text); }
    await settleAdmission(f, "gate:feat1:gate0:1");
    await makeTeamPinConsumer(vaultPath, teamKnowledgePath).deliver!([{ type: "gate.settled", subject: "gate:feat1:gate0:1", data: { key: "gate0" } } as never], new AbortController().signal);
    assert.equal(readFileSync(join(vaultPath, "team", "concepts", "capture.md"), "utf8"), "checked");
    assert.deepEqual([existsSync(join(vaultPath, "team", "concept")), existsSync(join(vaultPath, "team", "raw", "capture.md"))], [false, false]);
  }));

test("a gate.settled for a gate other than gate0 is never pinned", () =>
  withTwoVaults(async (_f, vaultPath, teamKnowledgePath) => {
    await ensureVault(teamKnowledgePath);
    await addRawSource(teamKnowledgePath, "s1", "# a team fact\n");
    await commitUnitWork(teamKnowledgePath, "1", ["raw/s1.md"], "ingest: s1");
    const consumer = makeTeamPinConsumer(vaultPath, teamKnowledgePath);
    const settled = { type: "gate.settled", subject: "gate:feat1:9-pr:1", data: { key: "9-pr" } } as never;
    await consumer.deliver!([settled], new AbortController().signal);
    assert.ok(!existsSync(join(vaultPath, "team")), "only gate0 (admission) settling pins the team's own knowledge");
  }));

test("teamNewerVersionExists flips true only once the live team knowledge has moved on since this feature's own pinned copy was taken", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-team-pin-brief-"));
  try {
    let movedOn = false;
    const team = {
      roadmapItems: async () => null,
      claims: async () => null,
      overlapFor: async () => [],
      activeGrantFor: async () => null,
      requestsFor: async () => [],
      requiredReviewsFor: async () => [],
      knowledgeUpdatedAfter: async () => movedOn,
    } as never;
    const f = await openFactory({ store: join(dir, "s"), team });
    try {
      await f.ready;
      const gateId = "gate:feat1:gate0:1";
      await settleAdmission(f, gateId);
      // gate0 has now settled; a later gate's own brief is what actually reads `addsToKnowledgeOf` against a
      // real admittedAt (gate0's own brief, once settled, no longer exists to re-read).
      const nextGateId = "gate:feat1:1-concept:1";
      const opened = await f.gates.open("o2", { gateId: nextGateId, gateKey: "1-concept", flow: "v2", brief: { title: "next" }, openedBy: "factory" } as never);
      assert.equal(opened.status, "opened");
      const before = await f.brief(nextGateId);
      assert.equal((before!.evidence as { addsToKnowledge: { teamNewerVersionExists: boolean } }).addsToKnowledge.teamNewerVersionExists, false);
      movedOn = true;
      const after = await f.brief(nextGateId);
      assert.equal((after!.evidence as { addsToKnowledge: { teamNewerVersionExists: boolean } }).addsToKnowledge.teamNewerVersionExists, true);
    } finally {
      await f.close().catch(() => {});
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a team without any page yet is pinned as empty, and no git repository is made in its folder (r60 stage 3, R21)", () =>
  withTwoVaults(async (_f, vaultPath, teamKnowledgePath) => {
    const consumer = makeTeamPinConsumer(vaultPath, teamKnowledgePath);
    for (const n of [1, 1, 2]) await consumer.deliver!([{ type: "gate.settled", subject: `gate:feat${n}:gate0:1`, data: {} } as never], new AbortController().signal);
    assert.ok(!existsSync(teamKnowledgePath));
    const { execSync } = await import("node:child_process");
    assert.equal(execSync("git log --oneline --grep=team-pin", { cwd: vaultPath }).toString().trim().split("\n").length, 2, "one commit for each admission");
  }));

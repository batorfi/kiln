// r39 (TEAM-6, T038): `kiln.pull-request-review` — created unconditionally alongside `kiln.pull-request-open`
// at the Merge gate's own 9-pr approve (`walk/walk.ts`), but tested directly here via `tx.createTask` plus a
// short poll for `"terminal"` — the SAME convention `record/archive.test.ts`'s own `until(...)` helper already
// follows for a factory-owned, no-`needsLane` task that runs on the store's own background scheduler, not
// synchronously within the commit that creates it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { PullRequestApi, PullRequestDocData, TeamApi } from "#durable/types.ts";

async function withFactory(team: TeamApi | undefined, pullRequest: PullRequestApi | undefined, run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k39-pr-review-task-"));
  const f = await openFactory({ store: join(dir, "s"), team, pullRequest });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function writePrDoc(f: Factory, feature: string, url: string): Promise<void> {
  await f.commands.run("pr-doc", "test.pr", {}, async (tx) => {
    const doc = await tx.doc<PullRequestDocData>("kiln.pull-request", feature, {});
    doc.url = url;
    doc.openedAt = Date.now();
    return {};
  });
}

/** Creates the task via `tx.createTask` directly, the SAME call `walk.ts`'s own `consume()` makes — never the
 * public `f.tasks.create`, whose own `TaskKindName` union is deliberately narrower (`kiln.pull-request-open`/
 * `kiln.baseline-refresh`/`kiln.rebase` are absent from it too; every factory-owned task created alongside a
 * gate decision goes through `tx.createTask`, not the public API). */
async function createReviewTask(f: Factory, feature: string): Promise<number> {
  const result = await f.commands.run("create-review-task", "test.create-pr-review", {}, async (tx) => ({ id: await tx.createTask("kiln.pull-request-review", { feature } as never, { kind: "factory" }) }));
  return (result as { status: "applied"; result: { id: number } }).result.id;
}

async function until(cond: () => boolean | Promise<boolean>, what: string, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}
async function terminalTask(f: Factory, id: number): Promise<Awaited<ReturnType<Factory["tasks"]["list"]>>[number] | undefined> {
  await until(async () => (await f.tasks.list()).find((t) => t.id === id)?.status === "terminal", `task ${id} to go terminal`);
  return (await f.tasks.list()).find((t) => t.id === id);
}

test("posts a review and commits pull-request.review-posted once an approved required-review request exists for this feature", async () => {
  const pullRequest: PullRequestApi = {
    open: async () => ({ status: "failed", failureReason: "unused" }),
    teammateEdits: async () => [],
    postReview: async () => ({ status: "posted" }),
    requiredChecks: async () => [],
    queuePosition: async () => "no-queue",
  };
  const team: TeamApi = {
    roadmapItems: async () => null,
    claims: async () => null,
    overlapFor: async () => [],
    activeGrantFor: async () => null,
    requestsFor: async (feature) => (feature === "f" ? [{ requestId: "req1", kind: "required-review", from: "human@zsolt", to: "human@mira", decision: "approve", revoked: false, late: false }] : []),
    requiredReviewsFor: async () => [], knowledgeUpdatedAfter: async () => null,
  };
  await withFactory(team, pullRequest, async (f) => {
    await writePrDoc(f, "f", "https://example.invalid/pr/1");
    const id = await createReviewTask(f, "f");
    const task = await terminalTask(f, id);
    assert.equal(task?.status, "terminal");
    assert.deepEqual(task?.outcome, { status: "completed", result: { posted: true } });
  });
});

test("posts nothing, commits no event, when no approved required-review request exists for this feature", async () => {
  const pullRequest: PullRequestApi = {
    open: async () => ({ status: "failed", failureReason: "unused" }),
    teammateEdits: async () => [],
    postReview: async () => ({ status: "posted" }),
    requiredChecks: async () => [],
    queuePosition: async () => "no-queue",
  };
  const team: TeamApi = {
    roadmapItems: async () => null,
    claims: async () => null,
    overlapFor: async () => [],
    activeGrantFor: async () => null,
    requestsFor: async () => [],
    requiredReviewsFor: async () => [], knowledgeUpdatedAfter: async () => null,
  };
  await withFactory(team, pullRequest, async (f) => {
    await writePrDoc(f, "f", "https://example.invalid/pr/1");
    const id = await createReviewTask(f, "f");
    const task = await terminalTask(f, id);
    assert.deepEqual(task?.outcome, { status: "completed", result: { posted: false } });
  });
});

test("is a no-op, with no pull request or team port wired at all — the SAME 'absent degrades to never acting' discipline every other optional port follows", async () => {
  await withFactory(undefined, undefined, async (f) => {
    const id = await createReviewTask(f, "f");
    const task = await terminalTask(f, id);
    assert.deepEqual(task?.outcome, { status: "completed", result: { posted: false } });
  });
});

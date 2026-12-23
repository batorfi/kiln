// `director/src/roadmap/rows.ts` (r22 US3, FR-020-022): a direct row edit takes effect immediately and
// produces its own checked version, atomically, against a real factory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { openReader } from "#durable/library/open.ts";
import { connect } from "#durable/channel/client.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { allRoadmapRows, allRoadmapVersions } from "#director/roadmap/versions.ts";
import { commitDraftCreated, writeProposedContent } from "#director/store.ts";
import { newDraft } from "#contracts/director/draft.ts";

async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r22-rows-"));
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

test("a brand-new row is created with origin person, lastChangedBy person, and produces a passing version", () => withFactory(async (f, store) => {
  const outcome = await editRoadmapRow(f.commands, store, "candidate-1", { short: "a new row", deps: [] }, "human@batorfi");
  assert.equal(outcome.status, "applied");
  const result = (outcome as { result: { versionId: string; result: string } }).result;
  assert.equal(result.result, "pass");
  const rows = await allRoadmapRows(store);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.origin, "person");
  assert.equal(rows[0]!.lastChangedBy, "person");
  const versions = await allRoadmapVersions(store);
  assert.equal(versions.length, 1);
  assert.deepEqual(versions[0]!.rowIds, ["candidate-1"]);
}));

test("editing an existing row never changes its own origin, but does change lastChangedBy and content (FR-020)", () => withFactory(async (f, store) => {
  await editRoadmapRow(f.commands, store, "r1", { short: "v1" }, "director"); // planner-ish actor name, origin stays whatever was first set
  await editRoadmapRow(f.commands, store, "r1", { short: "v2 edited directly" }, "human@batorfi");
  const rows = await allRoadmapRows(store);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.origin, "person"); // set once, at creation — never changes
  assert.equal(rows[0]!.short, "v2 edited directly");
  assert.equal(rows[0]!.lastChangedBy, "person");
}));

test("pinning is the same primitive and itself produces a new version (Edge Cases)", () => withFactory(async (f, store) => {
  await editRoadmapRow(f.commands, store, "r1", { short: "x" }, "human@batorfi");
  const before = await allRoadmapVersions(store);
  await editRoadmapRow(f.commands, store, "r1", { pinned: true }, "human@batorfi");
  const after = await allRoadmapVersions(store);
  assert.equal(after.length, before.length + 1);
  const rows = await allRoadmapRows(store);
  assert.equal(rows[0]!.pinned, true);
}));

test("a direct edit is never blocked by a check — even one that fails the version still takes effect (FR-020)", () => withFactory(async (f, store) => {
  const outcome = await editRoadmapRow(f.commands, store, "r1", { short: "names a ghost", deps: ["r-ghost"] }, "human@batorfi");
  assert.equal(outcome.status, "applied");
  assert.equal((outcome as { result: { result: string } }).result.result, "fail");
  const rows = await allRoadmapRows(store);
  assert.equal(rows.length, 1); // the row exists, despite the version failing
  assert.deepEqual(rows[0]!.deps, ["r-ghost"]);
}));

test("a direct edit writes the row's own content into kiln.draft-target at roadmap-row:<id> (the same ref a proposal digest-checks)", () => withFactory(async (f, store) => {
  await editRoadmapRow(f.commands, store, "r1", { short: "content for a proposal to target" }, "human@batorfi");
  const reader = await openReader(store);
  try {
    const target = await reader.snapshot<{ content: string | null }>("kiln.draft-target", "roadmap-row:r1");
    assert.ok(target?.content);
    assert.ok(target!.content!.includes("content for a proposal to target"));
  } finally {
    await reader.close();
  }
}));

test("a real planner proposal against a direct-edit row works end to end through decideProposal, unmodified (r18, research.md R4)", () => withFactory(async (f, store) => {
  await editRoadmapRow(f.commands, store, "r1", { short: "the engineer's own row" }, "human@batorfi");
  const reader = await openReader(store);
  const before = await reader.snapshot<{ content: string | null }>("kiln.draft-target", "roadmap-row:r1");
  await reader.close();
  const originalDigest = sha256Hex(before!.content!);
  const { ref: proposedRef, digest: proposedDigest } = await writeProposedContent(f.commands, "a planner's proposed tweak");

  const draft = newDraft({
    kind: "roadmap-proposal",
    unit: "9",
    tier: "strongest",
    choices: [{ reason: "propose a tweak" }],
    proposals: [{ proposalId: "pending", targetRef: "roadmap-row:r1", originalDigest, proposedRef, proposedDigest, reason: "tidy the wording", decision: "pending" }],
  });
  draft.proposals[0]!.proposalId = `${draft.draftId}:0`;
  await commitDraftCreated(f.commands, draft);

  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-accept-row", draft.draftId, draft.proposals[0]!.proposalId, "accepted", "human@batorfi");
    assert.equal(outcome.status, "applied");
  } finally {
    client.close();
  }
  const after = await openReader(store);
  try {
    const target = await after.snapshot<{ content: string }>("kiln.draft-target", "roadmap-row:r1");
    assert.equal(target!.content, "a planner's proposed tweak");
  } finally {
    await after.close();
  }
  // decideProposal (r18) never itself produces a kiln.roadmap-version — that is a deliberate, documented
  // follow-up step (research.md R3/versions-and-journey-coverage.md), not something this accept call does.
  assert.equal((await allRoadmapVersions(store)).length, 1); // only the editRoadmapRow call above produced one
}));

const approvePrd = (f: Factory, ids: string[], baseVersion = 0) => runConceptCommand(f.commands, `prd-${baseVersion}`, { kind: "approve", conceptId: "prd", digest: `${baseVersion}`.repeat(16), commit: "c0ffee", openQuestions: 0, owner: "human@zsolt", baseVersion, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, prd: { requirements: ids.map((id) => ({ id, priority: "Must", conceptId: null })), changed: [] } }, "human@zsolt");
test("r59 T053 (FR-070, R11): a row names requirements that exist; unknown and retired ones are refused; rows without any keep the digest they had", () => withFactory(async (f, store) => {
  const edit = (patch: object) => editRoadmapRow(f.commands, store, "r1", patch, "human@zsolt");
  const why = async (patch: object) => ((await edit(patch)) as { detail?: string }).detail!;
  const digest = async () => (await allRoadmapVersions(store)).sort((a, b) => a.at! - b.at!).at(-1)!.rowDigests!.r1;
  assert.equal((await edit({ short: "a row", deps: [] })).status, "applied");
  const before = await digest();
  assert.equal(before, sha256Hex(canonicalJson({ short: "a row", deps: [], pinned: false, origin: "person" })), "as every version before r59 has it");
  assert.match(await why({ serves: ["CAP-1"] }), /no approved PRD/);
  await approvePrd(f, ["CAP-1", "CAP-2"]);
  await approvePrd(f, ["CAP-1"], 1);
  assert.match(await why({ serves: ["CAP-1", "CAP-2", "CAP-3"] }), /CAP-2 is retired; CAP-3 is not a requirement/);
  assert.equal((await allRoadmapRows(store))[0].serves, undefined, "a refused edit changes nothing");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await edit({ serves: ["CAP-1", "CAP-1"] })).status, "applied");
  assert.deepEqual((await allRoadmapRows(store))[0].serves, ["CAP-1"]);
  assert.notEqual(await digest(), before);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await edit({ serves: [] })).status, "applied");
  assert.equal(await digest(), before);
}));

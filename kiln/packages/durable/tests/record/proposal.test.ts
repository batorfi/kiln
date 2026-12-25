// `durable/src/record/proposal.ts` (r18 T028, research R8, contracts/director-proposal.md): the owner's
// `proposal.decide` channel op, exercised through a REAL channel (in-process `openFactory` + `f.serve()` +
// `connect()`), never a raw `Services` call — the same surface a separate CLI process would actually use.
// Test files are excluded from `checks/boundaries.ts`'s scan (research confirmed directly: `networkScanFiles`
// skips `tests/`), so this file freely uses `director`'s own helpers to build fixtures — `durable`'s own SOURCE
// still never imports `director` anywhere (store.ts/factory.ts/channel/* only ever call into `durable`'s own
// `record/proposal.ts`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { connect } from "#durable/channel/client.ts";
import { openReader } from "#durable/library/open.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { commitDraftCreated, seedDraftTarget, writeProposedContent } from "#director/store.ts";
import { newDraft, type DraftProposal } from "#contracts/director/draft.ts";

// code review finding: reuse the production hash, never a locally re-implemented one — if `canonical.ts`'s
// own hashing convention ever changes, a duplicate here would silently drift instead of failing loudly.
const sha256 = sha256Hex;

async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k18-proposal-"));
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

async function makeProposalDraft(f: Factory, targetRef: string, originalContent: string, proposedContent: string): Promise<{ draftId: string; proposal: DraftProposal }> {
  await seedDraftTarget(f.commands, targetRef, originalContent);
  const { ref, digest } = await writeProposedContent(f.commands, proposedContent);
  const proposal: DraftProposal = {
    proposalId: "", // filled in after the draft id is known
    targetRef,
    originalDigest: sha256(originalContent),
    proposedRef: ref,
    proposedDigest: digest,
    reason: "test proposal",
    decision: "pending",
  };
  const draft = newDraft({ kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "x" }], proposals: [{ ...proposal, proposalId: "pending" }] });
  draft.proposals[0].proposalId = `${draft.draftId}:0`;
  await commitDraftCreated(f.commands, draft);
  return { draftId: draft.draftId, proposal: draft.proposals[0] };
}

test("accepting a pending proposal applies exactly the target it names and commits director.proposal-decided", () => withFactory(async (f, store) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:accept-test", "original text", "proposed text");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-accept-1", draftId, proposal.proposalId, "accepted", "human@test");
    assert.equal(outcome.status, "applied");
    const reader = await openReader(store);
    try {
      const target = await reader.snapshot<{ content: string }>("kiln.draft-target", "row:accept-test");
      assert.equal(target!.content, "proposed text");
    } finally {
      await reader.close();
    }
    const inspection = await f.inspect();
    const decided = inspection.outbox.find((e) => e.type === "director.proposal-decided");
    assert.ok(decided);
    assert.deepEqual(decided!.data, { proposalId: proposal.proposalId, draftId, decision: "accepted", decidedBy: "human@test" });
  } finally {
    client.close();
  }
}));

test("rejecting a pending proposal leaves the target unchanged and records the decline", () => withFactory(async (f, store) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:reject-test", "original text", "proposed text");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-reject-1", draftId, proposal.proposalId, "rejected", "human@test");
    assert.equal(outcome.status, "applied");
    const reader = await openReader(store);
    try {
      const target = await reader.snapshot<{ content: string }>("kiln.draft-target", "row:reject-test");
      assert.equal(target!.content, "original text");
    } finally {
      await reader.close();
    }
  } finally {
    client.close();
  }
}));

test("the identical accept request (same key) retried returns repeat, with no second effect (FR-021, SC-004)", () => withFactory(async (f) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:repeat-test", "original text", "proposed text");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const first = await client.decideProposal("k-repeat-1", draftId, proposal.proposalId, "accepted", "human@test");
    const second = await client.decideProposal("k-repeat-1", draftId, proposal.proposalId, "accepted", "human@test");
    assert.equal(first.status, "applied");
    assert.equal(second.status, "repeat");
    const inspection = await f.inspect();
    assert.equal(inspection.outbox.filter((e) => e.type === "director.proposal-decided").length, 1);
  } finally {
    client.close();
  }
}));

test("accepting against a target whose live content changed since the draft is refused 'stale', never applied over the newer value (Edge Cases, FR-021)", () => withFactory(async (f, store) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:stale-test", "original text", "proposed text");
  // the engineer edits the row directly, through their own normal path (here: re-seeding), AFTER the draft
  await seedDraftTarget(f.commands, "row:stale-test", "someone edited this already");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-stale-1", draftId, proposal.proposalId, "accepted", "human@test");
    assert.equal(outcome.status, "refused");
    assert.equal((outcome as { reason: string }).reason, "stale");
    const reader = await openReader(store);
    try {
      const target = await reader.snapshot<{ content: string }>("kiln.draft-target", "row:stale-test");
      assert.equal(target!.content, "someone edited this already", "the newer value must survive the refused accept, untouched");
    } finally {
      await reader.close();
    }
    // r61: declining it changes nothing in the row, so a draft that is out of date does not wait for ever
    assert.equal((await client.decideProposal("k-stale-2", draftId, proposal.proposalId, "rejected", "human@test")).status, "applied");
  } finally {
    client.close();
  }
}));

test("deciding an already-decided proposal with a DIFFERENT key is refused by name, never retried automatically", () => withFactory(async (f) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:already-decided", "original text", "proposed text");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const first = await client.decideProposal("k-already-1", draftId, proposal.proposalId, "accepted", "human@test");
    assert.equal(first.status, "applied");
    const second = await client.decideProposal("k-already-2", draftId, proposal.proposalId, "rejected", "human@test");
    assert.equal(second.status, "refused");
    assert.equal((second as { reason: string }).reason, "invalid-move");
  } finally {
    client.close();
  }
}));

test("a nonexistent proposal (or draft) is refused by name, never silently treated as a no-op", () => withFactory(async (f) => {
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-missing-1", "no-such-draft", "no-such-proposal", "accepted", "human@test");
    assert.equal(outcome.status, "refused");
    assert.equal((outcome as { reason: string }).reason, "invalid-move");
  } finally {
    client.close();
  }
}));

// code review findings, both CONFIRMED and fixed directly in proposal.ts:

test("accepting a proposal whose proposedRef blob was never written is refused by name, never applied as empty content", () => withFactory(async (f, store) => {
  await seedDraftTarget(f.commands, "row:dangling-ref", "original text");
  // a dangling proposedRef — a well-formed "config-blob:<sha256>" string, but nothing ever wrote that blob
  // (e.g. a planner's own structured output naming a ref it never actually produced)
  const danglingDigest = sha256("never written");
  const draft = newDraft({
    kind: "work-plan", unit: "9", tier: "strongest", choices: [{ reason: "x" }],
    proposals: [{ proposalId: "pending", targetRef: "row:dangling-ref", originalDigest: sha256("original text"), proposedRef: `config-blob:${danglingDigest}`, proposedDigest: danglingDigest, reason: "t", decision: "pending" }],
  });
  draft.proposals[0].proposalId = `${draft.draftId}:0`;
  await commitDraftCreated(f.commands, draft);
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-dangling-1", draft.draftId, draft.proposals[0].proposalId, "accepted", "human@test");
    assert.equal(outcome.status, "refused");
    assert.equal((outcome as { reason: string }).reason, "invalid-move");
    const reader = await openReader(store);
    try {
      const target = await reader.snapshot<{ content: string }>("kiln.draft-target", "row:dangling-ref");
      assert.equal(target!.content, "original text", "a refused accept must never wipe the target's content to empty");
    } finally {
      await reader.close();
    }
  } finally {
    client.close();
  }
}));

test("a target whose live content is legitimately the empty string is not mistaken for a missing (stale) target", () => withFactory(async (f) => {
  const { draftId, proposal } = await makeProposalDraft(f, "row:legitimately-empty", "", "proposed text");
  const channel = await f.serve();
  const client = await connect(channel.socketPath);
  try {
    const outcome = await client.decideProposal("k-empty-1", draftId, proposal.proposalId, "accepted", "human@test");
    assert.equal(outcome.status, "applied", "an unchanged, legitimately-empty target must not be refused as stale");
  } finally {
    client.close();
  }
}));

// `packages/team/src/quorum.ts` (r38 T014, data-model.md §5, spec.md US4 Scenarios 1-5): propose/vote/count/
// expire over a fixture team-space directory — no git involved (that is `git.test.ts`'s own job; `publish.ts`'s
// end-to-end flow is `subscribe-publish.test.ts`'s).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair } from "#team/keys.ts";
import { contentDigest, ensureSkeleton, readProposal, readRoadmapHead, writeMember, writeProposal, writeRoadmapHead, type RoadmapHead } from "#team/repository.ts";
import { apply, checkQuorum, defaultQuorum, propose, vote, PROPOSAL_EXPIRY_MS } from "#team/quorum.ts";

function withRepo(run: (repoPath: string, keys: Record<string, { publicKeyPem: string; privateKeyPem: string }>) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "k38-quorum-"));
  try {
    ensureSkeleton(dir);
    const keys: Record<string, ReturnType<typeof generateKeyPair>> = { a: generateKeyPair(), b: generateKeyPair(), c: generateKeyPair() };
    for (const id of ["a", "b", "c"]) writeMember(dir, id, { publicKeyPem: keys[id].publicKeyPem, joinedAt: new Date(0).toISOString() });
    const head: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: defaultQuorum(3), items: [] };
    writeRoadmapHead(dir, head);
    run(dir, keys);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("defaultQuorum is a strict majority — 1 of 1, 2 of 2, 2 of 3, 3 of 4, 3 of 5", () => {
  assert.equal(defaultQuorum(1), 1);
  assert.equal(defaultQuorum(2), 2);
  assert.equal(defaultQuorum(3), 2);
  assert.equal(defaultQuorum(4), 3);
  assert.equal(defaultQuorum(5), 3);
});

test("a proposal signed by fewer than quorum changes nothing; at quorum it takes effect, attributed to every signer", () => withRepo((repoPath, keys) => {
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [{ id: "x", short: "a new item", deps: [] }] };
  const result = propose(repoPath, "roadmap", content, "a");
  assert.ok("proposalId" in result);
  const proposalId = (result as { proposalId: string }).proposalId;

  vote(repoPath, proposalId, "a", keys.a.privateKeyPem);
  let outcome = checkQuorum(repoPath, proposalId);
  assert.equal(outcome.status, "pending");

  vote(repoPath, proposalId, "b", keys.b.privateKeyPem);
  outcome = checkQuorum(repoPath, proposalId);
  assert.equal(outcome.status, "effective");
  assert.deepEqual((outcome as { signedBy: string[] }).signedBy.sort(), ["a", "b"]);
  if (outcome.status === "effective") apply(repoPath, outcome);
}));

test("a late edit to a proposal's own content invalidates every signature already cast on the prior content", () => withRepo((repoPath, keys) => {
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] };
  const { proposalId } = propose(repoPath, "roadmap", content, "a") as { proposalId: string };
  vote(repoPath, proposalId, "a", keys.a.privateKeyPem);

  // simulate an edit: re-propose the SAME id with different content (a real workflow would refuse a second
  // propose with the same id — this test reaches straight into repository.ts to produce the edited-content
  // case research.md's own Edge Cases names, without needing a dedicated "edit" command of its own).
  const edited: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [{ id: "y", short: "snuck in after a's vote", deps: [] }] };
  const prior = readProposal(repoPath, proposalId)!;
  writeProposal(repoPath, proposalId, { ...prior, content: edited, contentDigest: contentDigest(edited) });

  vote(repoPath, proposalId, "b", keys.b.privateKeyPem);
  const outcome = checkQuorum(repoPath, proposalId);
  // a's own signature was over the PRIOR digest — it no longer verifies against the edited content, so only
  // b's counts: one signature, short of quorum 2.
  assert.equal(outcome.status, "pending");
  assert.deepEqual((outcome as { signedBy: string[] }).signedBy, ["b"]);
}));

test("a proposal unsigned-enough at exactly fourteen days is marked expired; a later vote still changes nothing", () => withRepo((repoPath, keys) => {
  const start = 1_000_000_000_000;
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] };
  const { proposalId } = propose(repoPath, "roadmap", content, "a", () => start) as { proposalId: string };
  vote(repoPath, proposalId, "a", keys.a.privateKeyPem, () => start + 1000);

  const justBefore = checkQuorum(repoPath, proposalId, () => start + PROPOSAL_EXPIRY_MS - 1);
  assert.equal(justBefore.status, "pending");

  const atExpiry = checkQuorum(repoPath, proposalId, () => start + PROPOSAL_EXPIRY_MS);
  assert.equal(atExpiry.status, "expired");

  // a late-arriving second signature does not revive it.
  vote(repoPath, proposalId, "b", keys.b.privateKeyPem, () => start + PROPOSAL_EXPIRY_MS + 500);
  const afterLateVote = checkQuorum(repoPath, proposalId, () => start + PROPOSAL_EXPIRY_MS + 1000);
  assert.equal(afterLateVote.status, "expired");
}));

test("a proposal to change the decider list or quorum itself is checked against the quorum in effect BEFORE the change", () => withRepo((repoPath, keys) => {
  // starting quorum is 2-of-3; this proposal would both admit a 4th member and raise quorum to 3 — but it is
  // checked against the CURRENT 2-of-3 rule, not the 3-of-4 rule its own content proposes.
  const content: RoadmapHead = { deciders: ["a", "b", "c", "d"], revoked: [], quorum: 3, items: [] };
  const { proposalId } = propose(repoPath, "roadmap", content, "a") as { proposalId: string };
  vote(repoPath, proposalId, "a", keys.a.privateKeyPem);
  vote(repoPath, proposalId, "b", keys.b.privateKeyPem);
  const outcome = checkQuorum(repoPath, proposalId);
  assert.equal(outcome.status, "effective"); // 2 of the PRIOR 3 deciders — meets the prior 2-of-3 rule
}));

test("a vote already cast by a member later revoked no longer counts toward reaching quorum", () => withRepo((repoPath, keys) => {
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] };
  const { proposalId } = propose(repoPath, "roadmap", content, "a") as { proposalId: string };
  vote(repoPath, proposalId, "a", keys.a.privateKeyPem);
  vote(repoPath, proposalId, "c", keys.c.privateKeyPem);
  assert.equal(checkQuorum(repoPath, proposalId).status, "effective");

  // revoke c AFTER both votes were cast, before anyone applied the outcome — a roadmap-head change, not a
  // direct member-file write (repository.ts's own Member/RoadmapHead comments).
  const head = { ...readRoadmapHead(repoPath), revoked: ["c"] };
  writeRoadmapHead(repoPath, head);

  const outcome = checkQuorum(repoPath, proposalId);
  assert.equal(outcome.status, "pending");
  assert.deepEqual((outcome as { signedBy: string[] }).signedBy, ["a"]);
}));

test("propose refuses a proposer who is not a current decider", () => withRepo((repoPath) => {
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] };
  const result = propose(repoPath, "roadmap", content, "nobody");
  assert.ok("refused" in result);
}));

// `packages/team/src/quorum.ts` (r38 T014, data-model.md §5, spec.md US4 Scenarios 1-5): propose/vote/count/
// expire over a fixture team-space directory — no git involved (that is `git.test.ts`'s own job; `publish.ts`'s
// end-to-end flow is `subscribe-publish.test.ts`'s).
import { test } from "node:test";
import assert from "node:assert/strict";
import { contentDigest, listVotes, readProposal, writeProposal, writeVote, type Proposal, type RoadmapHead, type RulesHead } from "#team/repository.ts";
import { apply, baseOf, checkQuorum, defaultQuorum, propose, vote, PROPOSAL_EXPIRY_MS } from "#team/quorum.ts";
import { needTrust } from "#team/trust.ts";
import { withTeam, type Keys } from "./support.ts";

/** Deciders a, b, c with a quorum of 2; d is a member and no decider. */
const withRepo = (run: (repoPath: string, keys: Keys) => void): Promise<void> => withTeam(["a", "b", "c", "d"], { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] }, run);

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
  writeProposal(repoPath, { ...prior, content: { ...edited, keys: (prior.content as RoadmapHead).keys } });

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
  const rules: RulesHead = { rules: [{ kind: "protected-path", path: "shared/**", owner: "a" }] };
  const { proposalId } = propose(repoPath, "rules", rules, "a") as { proposalId: string };
  vote(repoPath, proposalId, "a", keys.a.privateKeyPem);
  vote(repoPath, proposalId, "c", keys.c.privateKeyPem);
  assert.equal(checkQuorum(repoPath, proposalId).status, "effective");

  const revoke = propose(repoPath, "roadmap", { deciders: ["a", "b", "c"], revoked: ["c"], quorum: 2, items: [] }, "a") as { proposalId: string };
  for (const id of ["a", "b"]) vote(repoPath, revoke.proposalId, id, keys[id].privateKeyPem);
  apply(repoPath, checkQuorum(repoPath, revoke.proposalId) as never);

  const outcome = checkQuorum(repoPath, proposalId);
  assert.equal(outcome.status, "pending");
  assert.deepEqual((outcome as { signedBy: string[] }).signedBy, ["a"]);
}));

test("propose refuses a proposer who is not a current decider", () => withRepo((repoPath) => {
  const content: RoadmapHead = { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] };
  const result = propose(repoPath, "roadmap", content, "nobody");
  assert.ok("refused" in result);
}));

// ---- r60 stage 3 (R23) ----
const rulesOf = (path: string): RulesHead => ({ rules: [{ kind: "protected-path", path, owner: "a" }] });
const agree = (repoPath: string, keys: Keys, target: "roadmap" | "rules", content: RoadmapHead | RulesHead): string => {
  const { proposalId } = propose(repoPath, target, content, "a") as { proposalId: string };
  for (const id of ["a", "b"]) assert.deepEqual(vote(repoPath, proposalId, id, keys[id].privateKeyPem), { voted: true });
  return proposalId;
};
const why = (repoPath: string, id: string): string => { const o = checkQuorum(repoPath, id); assert.equal(o.status, "void"); return (o as { why: string }).why; };

test("content changed after the vote is not agreed, whatever the proposal says about itself", () => withRepo((repoPath, keys) => {
  const id = agree(repoPath, keys, "rules", rulesOf("a/**"));
  assert.equal(checkQuorum(repoPath, id).status, "effective");
  const p = readProposal(repoPath, id)!;
  writeProposal(repoPath, { ...p, content: rulesOf("b/**"), contentDigest: contentDigest(p.content), eligibleDeciders: ["d"], requiredQuorum: 0 } as Proposal);
  assert.equal(checkQuorum(repoPath, id).status, "pending");
}));

test("a vote counts for one proposal only: not under another id, not for a later state, not when it is made younger", () => withRepo((repoPath, keys) => {
  const first = agree(repoPath, keys, "rules", rulesOf("a/**"));
  const p = readProposal(repoPath, first)!;
  const votes = listVotes(repoPath, first);
  apply(repoPath, checkQuorum(repoPath, first) as never);
  assert.match(why(repoPath, first), /in force already/);

  // the rules go back to what they were; the first proposal would fit their text again, but not their state
  const back = agree(repoPath, keys, "rules", { rules: [] });
  apply(repoPath, checkQuorum(repoPath, back) as never);
  assert.match(why(repoPath, first), /changed since it was proposed/);

  const copy = { ...p, id: "p-copy", base: baseOf(needTrust(repoPath), "rules") };
  writeProposal(repoPath, copy);
  for (const [id, v] of votes) writeVote(repoPath, "p-copy", id, v);
  assert.equal((checkQuorum(repoPath, "p-copy") as { signedBy: string[] }).signedBy.length, 0);

  const open = agree(repoPath, keys, "rules", rulesOf("c/**"));
  writeProposal(repoPath, { ...readProposal(repoPath, open)!, proposedAt: new Date(Date.now() + 1000).toISOString() });
  assert.equal(checkQuorum(repoPath, open).status, "pending");
}));

test("a proposal of the first form counts for nothing and says what to do", () => withRepo((repoPath) => {
  writeProposal(repoPath, { id: "p-old", target: "rules", content: rulesOf("a/**"), contentDigest: "x", proposedBy: "a", proposedAt: new Date().toISOString(), eligibleDeciders: ["d"], requiredQuorum: 1 } as unknown as Proposal);
  assert.match(why(repoPath, "p-old"), /proposed again/);
}));

test("a member who is no decider can neither vote nor be counted, and a decider only with the key the team knows", () => withRepo((repoPath, keys) => {
  const { proposalId } = propose(repoPath, "rules", rulesOf("a/**"), "a") as { proposalId: string };
  assert.match((vote(repoPath, proposalId, "d", keys.d.privateKeyPem) as { refused: string }).refused, /not a current decider/);
  assert.match((vote(repoPath, proposalId, "b", keys.d.privateKeyPem) as { refused: string }).refused, /not the one the team knows/);
}));

test("a quorum below a majority, or above the number of deciders, is refused", () => withRepo((repoPath) => {
  for (const quorum of [0, 1, 4]) assert.match((propose(repoPath, "roadmap", { deciders: ["a", "b", "c"], revoked: [], quorum, items: [] }, "a") as { refused: string }).refused, /quorum/);
}));

test("an agreed key does not change, also not by a proposal", () => withRepo((repoPath, keys) => {
  const id = agree(repoPath, keys, "roadmap", { deciders: ["a", "b", "c"], revoked: [], quorum: 2, items: [] });
  const p = readProposal(repoPath, id)!;
  writeProposal(repoPath, { ...p, content: { ...p.content, keys: { ...(p.content as RoadmapHead).keys, c: "0".repeat(64) } } as RoadmapHead });
  assert.match(why(repoPath, id), /agreed key/);
}));

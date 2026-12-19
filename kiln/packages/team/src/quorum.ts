// `packages/team/src/quorum.ts` (r38, data-model.md §5, FR-030-037): propose/vote/count/expire — the team
// roadmap's and team rules' own change mechanism. Pure logic over `repository.ts`'s own read/write; no git, no
// signing of its own (the caller already holds a signature when it calls `vote`, having produced it via
// `keys.ts`). A proposal takes effect the MOMENT enough current, non-revoked deciders' signatures exist — this
// module decides that moment; it never schedules or waits for one.
import {
  contentDigest, listMembers, listVotes, readProposal, readRoadmapHead, readRulesHead, writeProposal, writeRoadmapHead, writeRulesHead, writeVote,
  type Proposal, type RoadmapHead, type RulesHead,
} from "./repository.ts";
import { sign, verify } from "./keys.ts";

export const PROPOSAL_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000;

/** The majority-of-N default (FR-032) — never settable lower by any team; a proposal to raise it above a
 * majority is an ordinary roadmap-head edit like any other, checked no differently by this module. */
export function defaultQuorum(deciderCount: number): number {
  return Math.ceil((deciderCount + 1) / 2);
}

export interface ProposeResult {
  proposalId: string;
}

/** Records a new proposal — naming exactly what would change and who proposed it (FR-030) — refusing a
 * proposer who is not, at this exact moment, a current decider. `now` is injectable for tests (expiry math). */
export function propose(repoPath: string, target: "roadmap" | "rules", content: RoadmapHead | RulesHead, proposedBy: string, now: () => number = Date.now): ProposeResult | { refused: string } {
  const roadmap = readRoadmapHead(repoPath);
  if (!roadmap.deciders.includes(proposedBy) || roadmap.revoked.includes(proposedBy)) {
    return { refused: `"${proposedBy}" is not a current roadmap decider — only a current decider may propose a ${target} change` };
  }
  const proposalId = `p-${now()}-${Math.random().toString(36).slice(2, 8)}`;
  const proposal: Proposal = {
    target,
    content,
    contentDigest: contentDigest(content),
    proposedBy,
    proposedAt: new Date(now()).toISOString(),
    eligibleDeciders: roadmap.deciders,
    requiredQuorum: roadmap.quorum,
  };
  writeProposal(repoPath, proposalId, proposal);
  return { proposalId };
}

/** Signs and records `memberId`'s own vote on `proposalId` — the signature is over the proposal's own exact
 * `contentDigest` (FR-034: a later edit to the content invalidates every signature already cast on the prior
 * one, since the digest itself would then differ and `checkQuorum` below only ever counts a signature that
 * still verifies against the CURRENT digest). Refuses a vote from someone who is not a current member. */
export function vote(repoPath: string, proposalId: string, memberId: string, privateKeyPem: string, now: () => number = Date.now): { voted: true } | { refused: string } {
  const proposal = readProposal(repoPath, proposalId);
  if (!proposal) return { refused: `no open proposal "${proposalId}"` };
  const member = listMembers(repoPath).get(memberId);
  const revoked = readRoadmapHead(repoPath).revoked.includes(memberId);
  if (!member || revoked) return { refused: `"${memberId}" is not a current, non-revoked member` };
  const signature = sign(privateKeyPem, proposal.contentDigest);
  writeVote(repoPath, proposalId, memberId, { signature, votedAt: new Date(now()).toISOString() });
  return { voted: true };
}

export type QuorumOutcome =
  | { status: "effective"; proposal: Proposal; signedBy: string[] }
  | { status: "pending"; signedBy: string[]; needed: number }
  | { status: "expired" };

/** The one place a proposal's own fate is decided (FR-031, FR-033): counts only signatures that (a) come
 * from a member who was a decider WHEN THIS PROPOSAL OPENED (`proposal.eligibleDeciders`, a snapshot — never
 * `roadmap.md`'s own current `deciders`, which may already equal the proposal's own CONTENT by the time this
 * runs again later, e.g. `subscribe.ts`'s own re-verification after the content has already landed on disk;
 * reading current `deciders` there would be circular) and is not revoked RIGHT NOW (`roadmap.revoked` IS read
 * live — spec.md US4 Scenario 6 — revocation is deliberately the one thing a snapshot must not freeze) and
 * (b) still verifies against the proposal's own CURRENT `contentDigest` (FR-034). The quorum threshold is the
 * SAME snapshot's own `requiredQuorum` — "the quorum in effect before the change" (FR-031) by construction,
 * including for a proposal that would itself change that very field. */
export function checkQuorum(repoPath: string, proposalId: string, now: () => number = Date.now): QuorumOutcome {
  const proposal = readProposal(repoPath, proposalId);
  if (!proposal) throw new Error(`no proposal "${proposalId}"`);
  const revoked = readRoadmapHead(repoPath).revoked;
  const members = listMembers(repoPath);
  const votes = listVotes(repoPath, proposalId);
  const validSigners = proposal.eligibleDeciders
    .map((id) => {
      const m = members.get(id);
      const v = votes.get(id);
      if (!m || revoked.includes(id) || v === undefined || !verify(m.publicKeyPem, proposal.contentDigest, v.signature)) return undefined;
      return { id, votedAt: v.votedAt };
    })
    .filter((x): x is { id: string; votedAt: string } => x !== undefined)
    .sort((a, b) => Date.parse(a.votedAt) - Date.parse(b.votedAt));

  // FR-033: once fourteen days have passed with quorum not yet reached, the proposal is DONE, permanently —
  // this row tells "reached before the mark" from "only reached after" by the actual vote that completed the
  // threshold, not by whatever the signature count happens to be at the moment of THIS call, so a vote that
  // only arrives after the mark can never retroactively make an already-expired proposal effective.
  if (validSigners.length >= proposal.requiredQuorum) {
    const reachedAt = Date.parse(validSigners[proposal.requiredQuorum - 1].votedAt);
    if (reachedAt - Date.parse(proposal.proposedAt) < PROPOSAL_EXPIRY_MS) {
      return { status: "effective", proposal, signedBy: validSigners.map((s) => s.id) };
    }
    return { status: "expired" };
  }
  const age = now() - Date.parse(proposal.proposedAt);
  if (age >= PROPOSAL_EXPIRY_MS) return { status: "expired" };
  return { status: "pending", signedBy: validSigners.map((s) => s.id), needed: proposal.requiredQuorum };
}

/** Applies an `"effective"` outcome's own content as `roadmap.md`'s or `rules.md`'s new state — the caller's
 * own job to have confirmed `checkQuorum` actually returned `"effective"` first; this function trusts its
 * argument rather than re-deriving it, so it can be called exactly once, right after the check that decided
 * it, with no second read racing a concurrent change in between. */
export function apply(repoPath: string, outcome: { status: "effective"; proposal: Proposal; signedBy: string[] }): { file: string } {
  if (outcome.proposal.target === "roadmap") return { file: writeRoadmapHead(repoPath, outcome.proposal.content as RoadmapHead) };
  return { file: writeRulesHead(repoPath, outcome.proposal.content as RulesHead) };
}

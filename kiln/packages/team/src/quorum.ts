// `packages/team/src/quorum.ts` (r38, data-model.md §5, FR-030-037; r60 stage 3, R23): propose, vote, count, expire: how the team roadmap and the team rules change. No git here. A proposal takes effect the
// moment enough current deciders have signed it. Who the deciders are, how many it takes, and what the proposal replaces is read from the state this workshop has accepted (`trust.ts`), never from the proposal itself.
import { canonicalJson } from "#durable/canonical.ts";
import { headOf, isConceptProposal, misfit, needsOf } from "./concepts.ts";
import { conceptProblem, contentDigest, headProblem, listVotes, readProposal, writeProposal, writeRoadmapHead, writeRulesHead, writeVote, type ConceptContent, type OwnerContent, type Proposal, type RoadmapHead, type RulesHead } from "./repository.ts";
import { fingerprint, publicOf, sign, verify } from "./keys.ts";
import { decidersOf, isRevoked, needTrust, own, writeTrust, type TeamState } from "./trust.ts";

export const PROPOSAL_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000;

/** The majority-of-N default (FR-032), and the least a team may set. */
export function defaultQuorum(deciderCount: number): number {
  return Math.ceil((deciderCount + 1) / 2);
}

/** What a proposal to change `target` has to build on. */
export const baseOf = (s: TeamState, target: "roadmap" | "rules"): string => contentDigest(target === "roadmap" ? s.roadmap : s.rules);

/** What a vote signs (R23): everything that makes the proposal this one and no other. The digest is computed from the content here, so content changed after the vote no longer fits the signature. */
export function voteText(p: Proposal, votedAt: string): string {
  return canonicalJson({ form: 2, id: p.id, target: p.target, base: p.base, digest: contentDigest(p.content), proposedBy: p.proposedBy, proposedAt: p.proposedAt, votedAt });
}

/** Records a new proposal (FR-030), refused unless its proposer is a decider now. The fingerprint of each new decider's key is added, so that the vote is on the key as well as on the name. */
export function propose(repoPath: string, target: "roadmap" | "rules", content: RoadmapHead | RulesHead, proposedBy: string, now: () => number = Date.now): { proposalId: string } | { refused: string } {
  const trust = needTrust(repoPath);
  if (!decidersOf(trust).includes(proposedBy)) return { refused: `"${proposedBy}" is not a current roadmap decider — only a current decider may propose a ${target} change` };
  const problem = headProblem(target, content);
  if (problem) return { refused: problem };
  const { from: _from, ...rest } = content;
  let next: RoadmapHead | RulesHead = rest as RulesHead;
  if (target === "roadmap") {
    const head = rest as RoadmapHead;
    const keys: Record<string, string> = { ...trust.roadmap.keys };
    for (const id of head.deciders) {
      const key = own(trust.members, id);
      if (!key) return { refused: `"${id}" is not a known member: they join first, and this workshop fetches ("kiln team subscribe")` };
      if (!own(keys, id)) keys[id] = fingerprint(key)!;
    }
    const heads = Object.fromEntries(Object.keys(trust.concepts ?? {}).sort().map((c) => [c, headOf(trust, c)])), { concepts: _before, ...plain } = head;
    next = { ...plain, keys, ...(Object.keys(heads).length > 0 ? { concepts: heads } : {}) };
  }
  const id = `p-${now()}-${Math.random().toString(36).slice(2, 8)}`;
  writeProposal(repoPath, { form: 2, id, target, base: baseOf(trust, target), content: next, proposedBy, proposedAt: new Date(now()).toISOString() });
  return { proposalId: id };
}

/** r60 stage 3 (FR-071): a version of a shared concept, or another owner for one. Any current member may propose it; whose signatures it takes, the rules say (`concepts.ts`). */
export function proposeConcept(repoPath: string, target: "concept" | "concept-owner", content: ConceptContent | OwnerContent, proposedBy: string, now: () => number = Date.now): { proposalId: string } | { refused: string } {
  const trust = needTrust(repoPath);
  if (!own(trust.members, proposedBy) || isRevoked(trust, proposedBy)) return { refused: `"${proposedBy}" is not a current, non-revoked member` };
  const id = `p-${now()}-${Math.random().toString(36).slice(2, 8)}`, p: Proposal = { form: 2, id, target, base: headOf(trust, content.concept), content, proposedBy, proposedAt: new Date(now()).toISOString() };
  const problem = conceptProblem(target, content) ?? misfit(p, trust);
  if (problem) return { refused: problem };
  writeProposal(repoPath, p);
  return { proposalId: id };
}

export type QuorumOutcome =
  | { status: "effective"; proposal: Proposal; signedBy: string[] }
  /** `asked`: whose signature is still needed. */
  | { status: "pending"; signedBy: string[]; needed: number; asked: string[] }
  | { status: "expired" }
  /** It is in force already, or it can never be. */
  | { status: "void"; why: string };

/** Why nobody can vote on this proposal, whoever signed it. */
function voidBecause(p: Proposal | undefined, id: string, s: TeamState): string | undefined {
  if (!p) return "it cannot be read";
  if (p.form !== 2) return "it was made by an earlier KILN, whose votes could be moved to another text: it has to be proposed again";
  if (p.id !== id) return "it is filed under another proposal's name";
  if (isConceptProposal(p)) return misfit(p, s);
  if ((p.target === "roadmap" ? s.roadmap : s.rules).from === id) return "it is in force already";
  if (p.base !== baseOf(s, p.target)) return `the team ${p.target} has changed since it was proposed: it has to be proposed again`;
  const problem = headProblem(p.target, p.content);
  if (problem) return problem;
  if (p.target === "roadmap") {
    const next = p.content as RoadmapHead;
    if (next.deciders.some((d) => !own(next.keys, d))) return "it names a decider without their key";
    if (Object.entries(s.roadmap.keys ?? {}).some(([m, k]) => own(next.keys, m) !== k)) return "it changes an agreed key: who needs a new key joins under a new name";
  }
  return undefined;
}

/** Signs `memberId`'s vote. Refused for a proposal that cannot take effect, for somebody who is no decider now, and when this workshop knows another key for a new decider than the proposal names. */
export function vote(repoPath: string, proposalId: string, memberId: string, privateKeyPem: string, now: () => number = Date.now, /** Digest of the content the person was shown: a fetch may have put another one in its place since. */ shown?: string): { voted: true } | { refused: string } {
  const trust = needTrust(repoPath);
  const proposal = readProposal(repoPath, proposalId);
  if (!proposal) return { refused: `no open proposal "${proposalId}"` };
  if (shown !== undefined && contentDigest(proposal.content) !== shown) return { refused: `the text of "${proposalId}" is not the one that was shown: read it again` };
  const why = voidBecause(proposal, proposalId, trust);
  if (why) return { refused: why };
  if (isRevoked(trust, memberId) || !own(trust.members, memberId)) return { refused: `"${memberId}" is not a current, non-revoked member` };
  if (!isConceptProposal(proposal) && !decidersOf(trust).includes(memberId)) return { refused: `"${memberId}" is not a current decider` };
  if (fingerprint(publicOf(privateKeyPem)) !== fingerprint(own(trust.members, memberId)!)) return { refused: `the key on this machine is not the one the team knows for "${memberId}"` };
  if (proposal.target === "roadmap") {
    for (const [id, key] of Object.entries((proposal.content as RoadmapHead).keys ?? {})) {
      const seen = own(trust.members, id);
      if (seen && fingerprint(seen) !== key) return { refused: `the proposal names another key for "${id}" than this workshop knows: ask them which one is theirs` };
    }
  }
  const votedAt = new Date(now()).toISOString();
  writeVote(repoPath, proposalId, memberId, { signature: sign(privateKeyPem, voteText(proposal, votedAt)), votedAt });
  return { voted: true };
}

/** The one place a proposal's fate is decided (FR-031, FR-033): only a vote of somebody who is a decider in `state` counts, signed with their accepted key over exactly this proposal, and the quorum is
 * `state`'s, which is the one in force before the change. For a concept, any current member's signature is read, and `needsOf` says whether they are enough. `unsent`: votes that have not reached the team yet count for nothing. `state` is what this workshop has accepted, unless a fetch is following several changes one after another. */
export function checkQuorum(repoPath: string, proposalId: string, now: () => number = Date.now, state: TeamState = needTrust(repoPath), unsent: ReadonlySet<string> = new Set()): QuorumOutcome {
  const proposal = readProposal(repoPath, proposalId);
  const why = voidBecause(proposal, proposalId, state);
  if (why || !proposal) return { status: "void", why: why ?? "it cannot be read" };
  const votes = listVotes(repoPath, proposalId);
  const concept = isConceptProposal(proposal);
  const signed = (concept ? Object.keys(state.members).filter((id) => !isRevoked(state, id)) : decidersOf(state))
    .filter((id) => !unsent.has(`proposals/${proposalId}/votes/${id}.sig`))
    .flatMap((id) => {
      const key = own(state.members, id);
      const agreed = own(state.roadmap.keys, id);
      const v = votes.get(id);
      return key && (!agreed || agreed === fingerprint(key)) && v && Number.isFinite(Date.parse(v.votedAt)) && verify(key, voteText(proposal, v.votedAt), v.signature) ? [{ id, at: Date.parse(v.votedAt) }] : [];
    })
    .sort((a, b) => a.at - b.at);
  // T108: a proposal says itself who made it, so their signature has to be there. Whether they have been revoked since is another question
  if (concept) { const by = proposal.proposedBy, key = own(state.members, by), v = votes.get(by); if (!key || !v || !verify(key, voteText(proposal, v.votedAt), v.signature)) return { status: "void", why: `${by} did not sign it, although it says so` }; }
  const opened = Date.parse(proposal.proposedAt);
  const names = signed.map((s) => s.id);
  const enough = (n: number): boolean => (concept ? needsOf(proposal, state, names.slice(0, n)).met : n >= state.roadmap.quorum);
  let done = 0;
  while (done < signed.length && !enough(done)) done++;
  // FR-033: what counts is the vote that completed the quorum, not the count today: one that came after the fourteen days never revives a proposal
  if (done > 0 && enough(done)) return signed[done - 1].at - opened < PROPOSAL_EXPIRY_MS ? { status: "effective", proposal, signedBy: names } : { status: "expired" };
  if (!(now() - opened < PROPOSAL_EXPIRY_MS)) return { status: "expired" };
  if (concept) { const { needed, asked } = needsOf(proposal, state, names); return { status: "pending", signedBy: names, needed, asked }; }
  return { status: "pending", signedBy: names, needed: state.roadmap.quorum, asked: decidersOf(state).filter((d) => !names.includes(d)) };
}

/** The head an agreed proposal puts in force. */
export const headAfter = <T extends RoadmapHead | RulesHead>(p: Proposal): T => ({ ...p.content, from: p.id }) as unknown as T;

/** Puts an `"effective"` outcome in force here: in what this workshop has accepted, and in the file the next publish sends. The caller has just had it from `checkQuorum`. */
export function apply(repoPath: string, outcome: { status: "effective"; proposal: Proposal; signedBy: string[] }): { file: string } {
  const trust = needTrust(repoPath);
  if (isConceptProposal(outcome.proposal)) throw new Error("a concept comes into force with the publication that brings it, never by this"); // subscribe.ts
  if (outcome.proposal.target === "roadmap") trust.roadmap = headAfter(outcome.proposal);
  else trust.rules = headAfter(outcome.proposal);
  const file = outcome.proposal.target === "roadmap" ? writeRoadmapHead(repoPath, trust.roadmap) : writeRulesHead(repoPath, trust.rules);
  writeTrust(repoPath, trust);
  return { file };
}

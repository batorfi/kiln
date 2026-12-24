// `packages/team/src/subscribe.ts` (r38, data-model.md §6, FR-020-022; r60 stage 3, R23): fetches the team space and decides what of it this workshop goes by. The start is what was accepted before
// (`trust.ts`); a change counts only when the deciders of that state agreed to it, and several changes in one fetch are followed one after another. What does not follow is not used, and is named at every fetch until it is gone.
// Appends no event itself: the caller (`cli/src/team-commands.ts`) does.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { plainKind } from "#durable/plain-path.ts";
import { acceptedActs } from "./acts.ts";
import type { Claim } from "./claims.ts";
import { aboutOf, exchanged, headOf, isConceptProposal, needsOf, publishedStep, stepAfter, stepsOf, withStep, type ConceptStep, type PageCheck } from "./concepts.ts";
import { bring, clone, linksIn, pendingFiles, unpushedFiles, type Brought, type Keep } from "./git.ts";
import { fingerprint } from "./keys.ts";
import { checkQuorum, headAfter } from "./quorum.ts";
import { contentDigest, listMembers, listProposals, readProposal, readRoadmapHead, readRulesHead, type ConceptContent, type Proposal, type RoadmapHead, type RulesHead } from "./repository.ts";
import type { Request } from "./requests.ts";
import { confirmed, isRevoked, needTrust, own, readTrust, writeTrust, type TeamState, type Trust } from "./trust.ts";

export interface Found {
  /** The agreed changes that were followed, in order. */
  followed: { target: "roadmap" | "rules"; proposalId: string; contentDigest: string; signedBy: string[] }[];
  /** r60 stage 3: versions and owners of shared concepts that came into force, in order. */
  concepts: { step: ConceptStep; signedBy: string[] }[];
  /** Members seen for the first time; joining grants nothing by itself (FR-012). */
  newMembers: string[];
  newlyRevoked: string[];
  /** What is not used, and why (FR-021). */
  mismatches: string[];
  claimsChanged: { added: Claim[]; updated: Claim[] };
  requestsAdded: Request[];
}
export type SubscribeResult =
  /** Fetched, but nobody here has confirmed who decides in this team, so nothing is used yet. */
  | { status: "unconfirmed"; saved?: string }
  | { status: "conflict"; files: string[] }
  | ({ status: "accepted"; saved?: string } & Found);

/** Follows the agreed changes from the accepted state on; changes `t`. */
function follow(repoPath: string, t: Trust, mismatches: string[], concepts: () => void = () => {}): Found["followed"] {
  const followed: Found["followed"] = [];
  const ids = listProposals(repoPath);
  const resultOf = (p: Proposal): string => contentDigest(headAfter(p));
  // two changes agreed on the same state: the one that what is published now came from goes on
  const leadsToPublished = (p: Proposal): boolean => {
    let at: string | undefined = (() => { try { return (p.target === "roadmap" ? readRoadmapHead(repoPath) : readRulesHead(repoPath)).from; } catch { return undefined; } })();
    for (const seen = new Set<string>(); at !== undefined && !seen.has(at); ) {
      if (at === p.id) return true;
      seen.add(at);
      const base: string | undefined = readProposal(repoPath, at)?.base;
      at = ids.find((id) => { const q = readProposal(repoPath, id); return q !== undefined && q.target === p.target && resultOf(q) === base; });
    }
    return false;
  };
  for (;;) {
    concepts(); // first: they were agreed under the roadmap and the rules of now, which the next change may replace
    const agreed = ids.flatMap((id) => { const o = checkQuorum(repoPath, id, Date.now, t); return o.status === "effective" && !isConceptProposal(o.proposal) ? [o] : []; });
    const pick = (target: Proposal["target"]) => { const of = agreed.filter((o) => o.proposal.target === target); return of.length > 1 ? of.find((o) => leadsToPublished(o.proposal)) : of[0]; };
    // the rules first: they were agreed by the deciders of now, whom a roadmap change may replace
    const next = pick("rules") ?? pick("roadmap");
    if (!next) {
      if (agreed.length > 0) mismatches.push(`the deciders agreed to more than one change of the same state (${agreed.map((o) => o.proposal.id).join(", ")}): none of them is used until one is published, or a new one is agreed`);
      return followed;
    }
    const p = next.proposal;
    if (p.target === "roadmap") t.roadmap = headAfter<RoadmapHead>(p);
    else t.rules = headAfter<RulesHead>(p);
    followed.push({ target: p.target as "roadmap" | "rules", proposalId: p.id, contentDigest: contentDigest(p.content), signedBy: next.signedBy });
    settleKeys(repoPath, t);
  }
}
/** Follows what was agreed about shared concepts (r60 stage 3, R20). Nothing counts before it has reached the team: `unsent` are the files that have not. `end` is the state this fetch leads to. */
function conceptsFollower(repoPath: string, t: Trust, end: TeamState, page: PageCheck, unsent: ReadonlySet<string>, found: Found["concepts"], refused: Map<string, string>): () => void {
  const ids = listProposals(repoPath).filter((id) => { const p = readProposal(repoPath, id); return p !== undefined && isConceptProposal(p) && !unsent.has(`proposals/${id}/proposal.json`); });
  /** Who was revoked is looked at afterwards (`vouched`): here their signatures are still read. */
  const agreedIn = (s: TeamState) => ids.flatMap((id) => { const o = checkQuorum(repoPath, id, Date.now, { ...s, roadmap: { ...s.roadmap, revoked: [] } }, unsent); return o.status === "effective" ? [o] : []; });
  const conceptOf = (p: Proposal): string => (p.content as ConceptContent).concept;
  /** Signed by somebody who is revoked by the end of this fetch: when they signed, a signature does not prove. It counts when the deciders named it in the roadmap that revoked them, or when others who are still members built on it. */
  const vouched = (s: TeamState, p: Proposal, signedBy: string[], seen: ReadonlySet<string> = new Set()): boolean => {
    if (needsOf(p, s, signedBy.filter((id) => !isRevoked(end, id))).met) return true;
    if (seen.has(p.id)) return false;
    const after: TeamState = { ...s, concepts: withStep(s, stepAfter(p, s)) }, later: TeamState = { ...after, roadmap: end.roadmap, rules: end.rules };
    if (own(end.roadmap.concepts, conceptOf(p)) === headOf(after, conceptOf(p))) return true;
    return [...agreedIn(after), ...agreedIn(later)].some((o) => conceptOf(o.proposal) === conceptOf(p) && vouched(after, o.proposal, o.signedBy, new Set([...seen, p.id])));
  };
  return () => {
    for (;;) {
      let moved = false;
      const by = Map.groupBy(agreedIn(t), (o) => conceptOf(o.proposal));
      for (const [concept, any] of by) {
        const all = any.filter((x) => vouched(t, x.proposal, x.signedBy));
        if (all.length === 0) { refused.set(concept, `"${concept}" was changed by somebody who was revoked (${any.map((x) => x.proposal.id).join(", ")}): it is used only when somebody who is still a member builds on it`); continue; }
        const next = stepsOf(t, concept).length + 1, named = publishedStep(repoPath, concept, next)?.proposal;
        const o = all.length > 1 ? all.find((x) => x.proposal.id === named) : all[0];
        if (!o) { refused.set(concept, `"${concept}" was changed twice from the same version (${all.map((x) => x.proposal.id).join(", ")}): neither is used until one of them is published as the next one`); continue; }
        const why = o.proposal.target === "concept" ? page(o.proposal.content as ConceptContent, aboutOf(o.proposal, t)) : undefined;
        if (why) { refused.set(concept, `the agreed page of "${concept}" (${o.proposal.id}) is not used: ${why}`); continue; }
        const step = stepAfter(o.proposal, t);
        t.concepts = withStep(t, step);
        refused.delete(concept);
        found.push({ step, signedBy: o.signedBy });
        moved = true;
      }
      if (!moved) return;
    }
  };
}
/** A key the deciders agreed wins over one this workshop happened to see first, when the team space has it. */
function settleKeys(repoPath: string, t: Trust): void {
  const members = listMembers(repoPath);
  for (const [id, agreed] of Object.entries(t.roadmap.keys ?? {})) {
    const seen = own(t.members, id);
    const there = members.get(id)?.publicKeyPem;
    if ((!seen || fingerprint(seen) !== agreed) && there && fingerprint(there) === agreed) t.members[id] = there;
  }
}

/** Looks at the working copy as it stands and moves the accepted state on. `me` is this workshop's own member: its own acts are no news. Without `page`, nobody can say whether a concept's page is one, so no new version is used. */
export async function accept(repoPath: string, me: string, page?: PageCheck): Promise<Found> {
  const t = needTrust(repoPath);
  const mismatches: string[] = [];
  const newMembers: string[] = [];
  const members = listMembers(repoPath);
  const revokedBefore = t.roadmap.revoked;
  for (const [id, m] of members) {
    if (own(t.members, id) !== undefined) continue;
    const alike = Object.keys(t.members).find((k) => k.toLowerCase() === id.toLowerCase());
    if (!fingerprint(m.publicKeyPem)) mismatches.push(`the key of the new member "${id}" is no key`);
    else if (alike) mismatches.push(`the new member "${id}" has the name of "${alike}" in other letters`);
    else { t.members[id] = m.publicKeyPem; newMembers.push(id); }
  }
  const concepts: Found["concepts"] = [], refused = new Map<string, string>(), end = structuredClone(t);
  follow(repoPath, end, []);
  const unsent = new Set([...(await pendingFiles(repoPath)), ...(await unpushedFiles(repoPath))]);
  const followed = follow(repoPath, t, mismatches, page && conceptsFollower(repoPath, t, end, page, unsent, concepts, refused));
  mismatches.push(...refused.values());
  settleKeys(repoPath, t);
  for (const [id, key] of Object.entries(t.members)) {
    const m = members.get(id);
    const agreed = own(t.roadmap.keys, id);
    if (agreed && agreed !== fingerprint(key)) mismatches.push(`the key of "${id}" is not the one the deciders agreed: nothing they sign counts`);
    else if (!m) mismatches.push(`the member file of "${id}" is gone or cannot be read: the key accepted before stays in use`);
    else if (fingerprint(m.publicKeyPem) !== fingerprint(key)) mismatches.push(`the key of "${id}" was exchanged in the team space: the one accepted before stays in use`);
  }
  for (const [file, read, inForce] of [["roadmap.md", readRoadmapHead, t.roadmap], ["rules.md", readRulesHead, t.rules]] as const) {
    let same = false;
    try { same = contentDigest(read(repoPath)) === contentDigest(inForce); } catch { /* it cannot be read, so it is not what was agreed */ }
    if (!same) mismatches.push(`${file} is not what the deciders agreed: the last agreed one stays in use`);
  }
  if (plainKind(repoPath, "proposals") === "folder") for (const id of readdirSync(join(repoPath, "proposals"))) if (!readProposal(repoPath, id)) mismatches.push(`the proposal ${JSON.stringify(id)} cannot be read`);
  for (const f of await linksIn(repoPath)) mismatches.push(`${JSON.stringify(f)} is a link: it is never followed`);

  mismatches.push(...exchanged(repoPath, t));

  const acts = acceptedActs(repoPath, t);
  const added = (act: string): boolean => own(t.acts, act) === undefined;
  const changed = (act: string, signature: string): boolean => !added(act) && own(t.acts, act) !== signature;
  const theirs = acts.claims.filter((c) => c.workshop !== me);
  const found: Found = {
    followed,
    concepts,
    newMembers,
    newlyRevoked: t.roadmap.revoked.filter((id) => !revokedBefore.includes(id)),
    mismatches: [...mismatches, ...acts.refused],
    claimsChanged: { added: theirs.filter((c) => added(`claim "${c.claimId}"`)), updated: theirs.filter((c) => changed(`claim "${c.claimId}"`, c.signature)) },
    requestsAdded: acts.requests.filter((r) => r.from !== me && added(`request "${r.requestId}"`)),
  };
  writeTrust(repoPath, { ...t, acts: acts.signatures, notUsed: found.mismatches });
  return found;
}

/** A person takes the state shown as `code` as the one to go by. */
export function confirm(repoPath: string, code: string, by: string): Trust | { refused: string } {
  const t = confirmed(repoPath, code, by);
  if ("refused" in t) return t;
  const acts = acceptedActs(repoPath, t);
  const trust = { ...t, acts: acts.signatures, notUsed: acts.refused };
  writeTrust(repoPath, trust);
  return trust;
}

/** For a publication that had to fetch first (R24): why it must not go on, if so. */
export const mayStillPublish = (repoPath: string, me: string): string | undefined => (isRevoked(needTrust(repoPath), me) ? `"${me}" was revoked by the team: nothing was published` : undefined);

/** Fetches (the first time: clones) and accepts what holds. */
export async function subscribe(remote: string, repoPath: string, me: string, keep?: Keep, page?: PageCheck): Promise<SubscribeResult> {
  if (!existsSync(repoPath)) await clone(remote, repoPath);
  const brought: Brought = await bring(repoPath, keep);
  if (brought.status === "conflict") return brought;
  const saved = brought.saved ? { saved: brought.saved } : {};
  if (!readTrust(repoPath)) return { status: "unconfirmed", ...saved };
  return { status: "accepted", ...saved, ...(await accept(repoPath, me, page)) };
}

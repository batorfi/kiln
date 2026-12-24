// `packages/team/src/subscribe.ts` (r38, data-model.md §6, FR-020-022; r60 stage 3, R23): fetches the team space and decides what of it this workshop goes by. The start is what was accepted before
// (`trust.ts`); a change counts only when the deciders of that state agreed to it, and several changes in one fetch are followed one after another. What does not follow is not used, and is named at every fetch until it is gone.
// Appends no event itself: the caller (`cli/src/team-commands.ts`) does.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { plainKind } from "#durable/plain-path.ts";
import { acceptedActs } from "./acts.ts";
import type { Claim } from "./claims.ts";
import { bring, clone, linksIn, type Brought, type Keep } from "./git.ts";
import { fingerprint } from "./keys.ts";
import { checkQuorum, headAfter } from "./quorum.ts";
import { contentDigest, listMembers, listProposals, readProposal, readRoadmapHead, readRulesHead, type Proposal, type RoadmapHead, type RulesHead } from "./repository.ts";
import type { Request } from "./requests.ts";
import { confirmed, isRevoked, needTrust, own, readTrust, writeTrust, type Trust } from "./trust.ts";

export interface Found {
  /** The agreed changes that were followed, in order. */
  followed: { target: "roadmap" | "rules"; proposalId: string; contentDigest: string; signedBy: string[] }[];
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
function follow(repoPath: string, t: Trust, mismatches: string[]): Found["followed"] {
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
    const agreed = ids.flatMap((id) => { const o = checkQuorum(repoPath, id, Date.now, t); return o.status === "effective" ? [o] : []; });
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
    followed.push({ target: p.target, proposalId: p.id, contentDigest: contentDigest(p.content), signedBy: next.signedBy });
    settleKeys(repoPath, t);
  }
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

/** Looks at the working copy as it stands and moves the accepted state on. `me` is this workshop's own member: its own acts are no news. */
export async function accept(repoPath: string, me: string): Promise<Found> {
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
  const followed = follow(repoPath, t, mismatches);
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

  const acts = acceptedActs(repoPath, t);
  const added = (act: string): boolean => own(t.acts, act) === undefined;
  const changed = (act: string, signature: string): boolean => !added(act) && own(t.acts, act) !== signature;
  const theirs = acts.claims.filter((c) => c.workshop !== me);
  const found: Found = {
    followed,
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
export async function subscribe(remote: string, repoPath: string, me: string, keep?: Keep): Promise<SubscribeResult> {
  if (!existsSync(repoPath)) await clone(remote, repoPath);
  const brought: Brought = await bring(repoPath, keep);
  if (brought.status === "conflict") return brought;
  const saved = brought.saved ? { saved: brought.saved } : {};
  if (!readTrust(repoPath)) return { status: "unconfirmed", ...saved };
  return { status: "accepted", ...saved, ...(await accept(repoPath, me)) };
}

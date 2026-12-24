// r60 stage 3 (T105, T106; FR-055, FR-070–FR-075): what the Concepts screen and *Needs you* are shown of a team. From what this workshop fetched last: looking asks no network and changes nothing. What another member wrote
// is data here and text on the screen.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NeedsYouItem } from "#durable/types.ts";
import { inForce, readConcepts } from "#durable/concept/documents.ts";
import { readLinks, VIEW_WORDS } from "#knowledge/concepts/links.ts";
import { joinDraft, parsePage } from "#knowledge/concepts/page.ts";
import { linkName } from "#record/config/concept-paths.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { aboutOf, byDeciders, isConceptProposal, lastStep, needsOf, pageText, revisionsNow, stepsOf } from "#team/concepts.ts";
import { checkQuorum, PROPOSAL_EXPIRY_MS, type QuorumOutcome } from "#team/quorum.ts";
import { contentDigest, isName, listProposals, listVotes, readProposal, type ConceptContent, type OwnerContent, type Proposal } from "#team/repository.ts";
import { decidersOf, isRevoked, readTrust, type Trust } from "#team/trust.ts";
import { age, checkPage, contributorsOf, readsTeam, teamOf, toShare, type Team } from "./concept-team.ts";
import { changesBetween, partsOf } from "./concept-view.ts";
import type { Ctx } from "./concept-service.ts";

const trustOf = (repoPath: string): Trust | undefined => (existsSync(repoPath) ? readTrust(repoPath) : undefined);
/** Whether this member's signature is one that is still asked for. A page's own owner is never the other member who reviews it. */
export function waitsFor(member: string, p: Proposal, o: QuorumOutcome, s: Trust): boolean {
  if (o.status !== "pending" || o.signedBy.includes(member)) return false;
  return o.asked.includes(member) || (o.asked.includes("any other member") && !isRevoked(s, member) && (lastStep(s, (p.content as ConceptContent).concept)?.owner ?? p.proposedBy) !== member);
}
const whatOf = (p: Proposal): { concept: string; version?: number; to?: string } => (p.target === "concept" ? { concept: (p.content as ConceptContent).concept, version: (p.content as ConceptContent).version } : { concept: (p.content as OwnerContent).concept, to: (p.content as OwnerContent).to });
interface Open { id: string; concept: string; version?: number; to?: string; by: string; at: string; asked: string[]; yours: boolean; signed: boolean }
function openOnes(repoPath: string, member: string, trust: Trust): Open[] {
  return listProposals(repoPath).flatMap((id) => {
    const p = readProposal(repoPath, id);
    if (!p || !isConceptProposal(p)) return [];
    const o = checkQuorum(repoPath, id, undefined, trust);
    return o.status === "pending" ? [{ id, ...whatOf(p), by: p.proposedBy, at: p.proposedAt, asked: o.asked, yours: waitsFor(member, p, o, trust), signed: o.signedBy.includes(member) }] : [];
  });
}

export interface TeamView { member: string; reads: "own" | "team"; confirmed: boolean; deciders: string[]; quorum: number; newest: string; concepts: { name: string; version: number; owner: string; ownerLeft: boolean; byDeciders: boolean; revising: { member: string; since: string; base: number }[] }[]; proposals: Open[] }
/** Null: this workshop is in no team. */
export async function seeTeam(c: Ctx): Promise<TeamView | null> {
  if (c.place.space || !readTeamConfig(c.place.configDir)) return null;
  const t = teamOf(c), trust = trustOf(t.repoPath), reads = (await readsTeam(c)) ? "team" as const : "own" as const;
  if (!trust) return { member: t.member, reads, confirmed: false, deciders: [], quorum: 0, newest: "", concepts: [], proposals: [] };
  const revising = revisionsNow(t.repoPath, trust);
  return {
    member: t.member, reads, confirmed: true, deciders: decidersOf(trust), quorum: trust.roadmap.quorum, newest: age(trust), proposals: openOnes(t.repoPath, t.member, trust),
    concepts: Object.keys(trust.concepts ?? {}).sort().map((name) => { const x = lastStep(trust, name)!; return { name, version: x.version, owner: x.owner, ownerLeft: isRevoked(trust, x.owner), byDeciders: byDeciders(name), revising: revising.filter((r) => r.concept === name).map((r) => ({ member: r.member, since: r.since, base: r.base })) }; }),
  };
}

/** One proposal, to read and to sign. The digest is of the whole content: what is signed is what was shown. */
export function seeProposal(c: Ctx, id: string): object | null {
  const t: Team = teamOf(c), trust = trustOf(t.repoPath), p = trust && isName(id) ? readProposal(t.repoPath, id) : undefined;
  if (!trust || !p || !isConceptProposal(p)) return null;
  const o = checkQuorum(t.repoPath, id, undefined, trust), { concept } = whatOf(p), last = lastStep(trust, concept), done = stepsOf(trust, concept).some((x) => x.proposal === id), votes = listVotes(t.repoPath, id);
  const signedBy = "signedBy" in o ? o.signedBy : [], asked = o.status === "pending" ? o.asked : [];
  const base = {
    id, target: p.target, ...whatOf(p), by: p.proposedBy, at: p.proposedAt, lapses: new Date(Date.parse(p.proposedAt) + PROPOSAL_EXPIRY_MS).toISOString(), state: done ? "in force" : o.status === "effective" ? "signed" : o.status, why: !done && o.status === "void" ? o.why : null,
    digest: contentDigest(p.content), you: t.member, signed: signedBy.includes(t.member), yours: waitsFor(t.member, p, o, trust), asked, signatures: signedBy.map((m) => ({ member: m, at: votes.get(m)?.votedAt ?? null })),
    /** Of these, any that make the number up. */ quorum: byDeciders(concept) || p.target === "concept-owner" ? { needed: trust.roadmap.quorum, of: decidersOf(trust).length } : null, owner: last?.owner ?? p.proposedBy, ownerLeft: last ? isRevoked(trust, last.owner) : false, inForce: last?.version ?? 0,
  };
  if (p.target === "concept-owner") return base;
  const content = p.content as ConceptContent, bad = checkPage(content, aboutOf(p, trust));
  if (bad) return { ...base, bad }; // a text that may not be here is not shown either
  const next = parsePage(content.text)!, before = stepsOf(trust, concept).filter((x) => x.version < next.version).at(-1), was = before && pageText(t.repoPath, before), old = was ? parsePage(was) : null;
  return {
    ...base, title: next.title, from: old?.version ?? 0, parts: partsOf(next.body, next.ideas), oneSentence: next.oneSentence, contributors: contributorsOf(next), ...changesBetween(old ? joinDraft(old) : "", joinDraft(next), [...(old?.ideas ?? []), ...next.ideas]),
    says: [VIEW_WORDS[next.view ?? "to-be"], ...(next.departsFrom ? [`departs from ${next.departsFrom}`] : []), ...(next.experience ? ["an experience concept"] : []), ...(next.interface === undefined ? [] : [next.interface ? "the product has an interface" : "the product has no interface"])],
  };
}

/** What this factory could place in the team's set, each with what would go with it, or why it may not go. */
export async function seeShareable(c: Ctx): Promise<object> {
  const t = teamOf(c), trust = trustOf(t.repoPath);
  if (!trust) throw new Error("this workshop has not confirmed who decides in the team yet. That is done in a terminal");
  const records = (await readConcepts(c.place.writer.snapshot, "own")).filter((r) => { const v = inForce(r); return v && !v.page && !lastStep(trust, r.conceptId); });
  const concepts = await Promise.all(records.map(async (r) => {
    const s = await toShare(c, t, r), base = { name: r.conceptId, version: inForce(r)!.version, byDeciders: byDeciders(r.conceptId) };
    return "no" in s ? { ...base, title: r.conceptId, no: s.no } : { ...base, title: s.page.title, digest: s.content.digest, contributors: contributorsOf(s.page), links: [...new Set(readLinks(s.page.body).map((l) => l.name))], parts: partsOf(s.page.body, s.page.ideas), oneSentence: s.page.oneSentence };
  }));
  return { member: t.member, reads: (await readsTeam(c)) ? "team" : "own", quorum: trust.roadmap.quorum, deciders: decidersOf(trust), concepts, linkNames: Object.fromEntries(records.map((r) => [r.conceptId, linkName(r.conceptId)])), inTeam: Object.keys(trust.concepts ?? {}).map(linkName) };
}

/** Beside an approval: whose signatures it takes, with this member's own given. Null: the factory reads its own set. */
export async function approvalInTeam(c: Ctx, name: string): Promise<object | null> {
  if (!(await readsTeam(c))) return null;
  const t = teamOf(c), trust = trustOf(t.repoPath);
  if (!trust) return null;
  const n = needsOf({ target: "concept", content: { concept: name }, proposedBy: t.member } as unknown as Proposal, trust, [t.member]);
  return { member: t.member, owner: lastStep(trust, name)?.owner ?? t.member, byDeciders: byDeciders(name), quorum: trust.roadmap.quorum, enough: n.met, asked: n.asked, revising: revisionsNow(t.repoPath, trust).filter((r) => r.concept === name && r.member !== t.member).map((r) => ({ member: r.member, since: r.since })) };
}

/** FR-055: a signature or a review that is asked of this person. That somebody revises a concept is news and never waits. A team space that cannot be read keeps no gate from being seen. */
export function teamNeeds(hostDir: string, configDir: string): NeedsYouItem[] {
  try {
    const config = readTeamConfig(configDir), repoPath = join(hostDir, "team-space"), trust = config && trustOf(repoPath);
    if (!config || !trust) return [];
    return openOnes(repoPath, String(config.memberId), trust).filter((p) => p.yours).map((p) => ({
      section: "waiting-on-you", headline: `${p.to === undefined ? `Read and sign: ${p.concept}, version ${p.version}` : `Read and sign: ${p.to} as the owner of ${p.concept}`}, proposed by ${p.by}`, blocks: null, stakes: 0, blockingOthers: false, waitingSince: Date.parse(p.at) || 0, proposalId: p.id,
    }));
  } catch { return []; }
}

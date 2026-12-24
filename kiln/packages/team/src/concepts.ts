// `packages/team/src/concepts.ts` (r60 stage 3, R20; FR-070–FR-074): the team's concept set. Every change of a concept — a version, or another owner — is a signed proposal (`quorum.ts`), and what the rules ask for
// decides whose signatures it takes: the owner's, a reviewer's, or the deciders'. The changes of one concept form a chain: each says which one it follows, so a page or a step exchanged later fits nowhere.
// `knowledge/concept/<id>/<n>.json` is step n, `<version>.md` the page, both written once a proposal is agreed: a workshop that joins later begins from them, after a person confirmed. This module knows
// nothing of what a page says; whether it is a concept page at all is for its caller to check (`PageCheck`).
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { plainKind, readPlainFile, writePlainFile } from "#durable/plain-path.ts";
import { fingerprint, publicOf, sign, verify } from "./keys.ts";
import { contentDigest, isName, isText, namesIn, readJson, readProposal, type ConceptContent, type OwnerContent, type Proposal, type TeamRule } from "./repository.ts";
import { decidersOf, isRevoked, needTrust, own, type TeamState } from "./trust.ts";

export const CONCEPT_DIR = "knowledge/concept";
export const REVISION_DIR = "concept-revisions";
/** Who brings a version, and whose concept it is. */
export interface About { by: string; owner: string }
/** Whether a page says what its proposal claims, and may be shared; a text says why not. */
export type PageCheck = (c: ConceptContent, about: About) => string | undefined;
export const aboutOf = (p: Proposal, s: TeamState): About => ({ by: p.proposedBy, owner: lastStep(s, (p.content as ConceptContent).concept)?.owner ?? p.proposedBy });

/** One agreed change of a concept. All of it follows from the proposal and the step before, so every workshop writes the same. */
export interface ConceptStep {
  concept: string;
  step: number;
  /** What it follows (`headOf`). */
  base: string;
  proposal: string;
  kind: "version" | "owner";
  by: string;
  at: string;
  /** After this step. */
  owner: string;
  /** The version in force after this step; its page has these digests. */
  version: number;
  digest: string;
  page: string;
}
export const stepsOf = (s: TeamState, concept: string): ConceptStep[] => own(s.concepts, concept) ?? [];
export const lastStep = (s: TeamState, concept: string): ConceptStep | undefined => stepsOf(s, concept).at(-1);
const digestOf = (concept: string, last: ConceptStep | undefined): string => contentDigest(last ?? { concept, nothing: true });
/** What the next change of this concept has to build on. */
export const headOf = (s: TeamState, concept: string): string => digestOf(concept, lastStep(s, concept));
/** FR-071: these two change by the team's quorum. */
export const byDeciders = (concept: string): boolean => concept === "vision" || concept === "prd";
export const isConceptProposal = (p: Proposal): p is Proposal & { target: "concept" | "concept-owner"; content: ConceptContent | OwnerContent } => p.target === "concept" || p.target === "concept-owner";

/** Why this change does not fit the state, whoever signed it. */
export function misfit(p: Proposal, s: TeamState): string | undefined {
  const { concept } = p.content as ConceptContent, last = lastStep(s, concept);
  if (stepsOf(s, concept).some((x) => x.proposal === p.id)) return "it is in force already";
  if (p.base !== headOf(s, concept)) return `"${concept}" has changed in the team since it was proposed`;
  if (p.target === "concept-owner") {
    const { to } = p.content as OwnerContent;
    if (!last) return `the team has no concept "${concept}"`;
    if (to === last.owner) return `it is ${JSON.stringify(to)}'s already`;
    if (!own(s.members, to) || isRevoked(s, to)) return `${JSON.stringify(to)} is no current member`;
    return undefined;
  }
  const { version } = p.content as ConceptContent;
  if (version !== (last?.version ?? 0) + 1) return `it calls itself version ${version}, and the team is at ${last?.version ?? 0}`;
  return undefined;
}

export interface Needs { met: boolean; /** Whose signature is still needed, in words where it may be anybody's. */ asked: string[]; needed: number }
const reviews = (s: TeamState, concept: string): Extract<TeamRule, { kind: "concept-review" }>[] => s.rules.rules.filter((r): r is Extract<TeamRule, { kind: "concept-review" }> => r.kind === "concept-review" && (r.concepts.length === 0 || r.concepts.includes(concept)));
/** Whether these members' signatures are enough for this change (FR-071). */
export function needsOf(p: Proposal, s: TeamState, signed: string[]): Needs {
  const { concept } = p.content as ConceptContent, last = lastStep(s, concept), deciders = decidersOf(s), quorum = s.roadmap.quorum;
  const decided = deciders.filter((d) => signed.includes(d)).length >= quorum, undecided = deciders.filter((d) => !signed.includes(d));
  if (p.target === "concept-owner") {
    const met = decided || (signed.includes(last!.owner) && !isRevoked(s, last!.owner));
    return { met, asked: met ? [] : undecided, needed: quorum };
  }
  if (byDeciders(concept)) return { met: decided, asked: decided ? [] : undecided, needed: quorum };
  // whoever brings a concept to the team is its first owner
  const owner = last?.owner ?? p.proposedBy, asked: string[] = signed.includes(owner) ? [] : [owner];
  let needed = 1;
  for (const r of reviews(s, concept)) {
    needed = 2;
    // nobody reviews what is their own
    if (r.reviewer !== undefined && r.reviewer !== owner) { if (!signed.includes(r.reviewer)) asked.push(r.reviewer); } else if (!signed.some((x) => x !== owner)) asked.push("any other member");
  }
  return { met: asked.length === 0, asked: [...new Set(asked)], needed };
}
export const stepAfter = (p: Proposal, s: TeamState): ConceptStep => {
  const { concept } = p.content as ConceptContent, last = lastStep(s, concept), shared = { concept, step: (last?.step ?? 0) + 1, base: p.base, proposal: p.id, by: p.proposedBy, at: p.proposedAt };
  if (p.target === "concept-owner") return { ...shared, kind: "owner", owner: (p.content as OwnerContent).to, version: last!.version, digest: last!.digest, page: last!.page };
  const c = p.content as ConceptContent;
  return { ...shared, kind: "version", owner: last?.owner ?? p.proposedBy, version: c.version, digest: c.digest, page: sha256Hex(c.text) };
};
export const withStep = (s: TeamState, x: ConceptStep): Record<string, ConceptStep[]> => ({ ...s.concepts, [x.concept]: [...stepsOf(s, x.concept), x] });

// ── what stands in the team space ──
export const stepFile = (concept: string, step: number): string => `${CONCEPT_DIR}/${concept}/${step}.json`;
export const pageFile = (concept: string, version: number): string => `${CONCEPT_DIR}/${concept}/${version}.md`;
const render = (x: ConceptStep): string => JSON.stringify(x, null, 2) + "\n";
const isStep = (x: Record<string, unknown> | undefined): boolean => x !== undefined && ["concept", "base", "proposal", "by", "at", "owner", "digest", "page"].every((k) => isText(x[k])) && (x.kind === "version" || x.kind === "owner") && Number.isInteger(x.step) && Number.isInteger(x.version);
/** Which proposal the team space names as this step of the concept. */
export const publishedStep = (repoPath: string, concept: string, step: number): ConceptStep | undefined => { const x = readJson(repoPath, stepFile(concept, step)); return isStep(x) ? (x as unknown as ConceptStep) : undefined; };
/** Each concept as the team space tells it: as far as its steps follow one another. */
export function publishedConcepts(repoPath: string): Record<string, ConceptStep[]> {
  const out: Record<string, ConceptStep[]> = {};
  if (plainKind(repoPath, CONCEPT_DIR) !== "folder") return out;
  for (const concept of readdirSync(join(repoPath, CONCEPT_DIR)).filter(isConceptName).sort()) {
    const steps: ConceptStep[] = [];
    for (;;) {
      const x = publishedStep(repoPath, concept, steps.length + 1), last = steps.at(-1);
      if (!x || x.concept !== concept || x.step !== steps.length + 1 || x.base !== digestOf(concept, last) || x.version !== (last?.version ?? 0) + (x.kind === "version" ? 1 : 0) || (x.kind === "owner" && !last)) break;
      steps.push(x);
    }
    if (steps.length > 0) out[concept] = steps;
  }
  return out;
}
export const isConceptName = (id: string): boolean => /^[a-z0-9][a-z0-9-]{0,60}$/.test(id);

/** The page of an agreed version, letter for letter; `undefined` when nothing in the team space has that text any more. */
export function pageText(repoPath: string, x: ConceptStep): string | undefined {
  const file = readPlainFile(repoPath, pageFile(x.concept, x.version));
  if (file !== undefined && sha256Hex(file) === x.page) return file;
  const p = readProposal(repoPath, x.proposal), text = p?.target === "concept" ? (p.content as ConceptContent).text : undefined;
  return text !== undefined && sha256Hex(text) === x.page ? text : undefined;
}
/** Writes the steps and pages the team space lacks; with `restore`, also in place of what somebody exchanged. Returns the files. The next publication sends them. */
export function writeSteps(repoPath: string, s: TeamState, restore = false): string[] {
  const out: string[] = [];
  const put = (rel: string, text: string | undefined): void => {
    if (text === undefined) return;
    const there = plainKind(repoPath, rel);
    if (there === "nothing" || (restore && there === "file" && readPlainFile(repoPath, rel) !== text)) { writePlainFile(repoPath, rel, text); out.push(rel); }
  };
  for (const steps of Object.values(s.concepts ?? {})) for (const x of steps) { put(stepFile(x.concept, x.step), render(x)); if (x.kind === "version") put(pageFile(x.concept, x.version), pageText(repoPath, x)); }
  return out;
}
/** What the team space says of an agreed step or page, and is not so. A file that is only missing is put back with the next publication. */
export function exchanged(repoPath: string, s: TeamState): string[] {
  const out: string[] = [];
  for (const steps of Object.values(s.concepts ?? {})) for (const x of steps) {
    const [step, page] = [stepFile(x.concept, x.step), pageFile(x.concept, x.version)];
    if (plainKind(repoPath, step) !== "nothing" && readPlainFile(repoPath, step) !== render(x)) out.push(`${step} is not what was agreed: the one accepted before stays in use`);
    if (x.kind !== "version") continue;
    const text = readPlainFile(repoPath, page);
    if (plainKind(repoPath, page) !== "nothing" && (text === undefined || sha256Hex(text) !== x.page)) out.push(`${page} is not the page that was agreed: the one accepted before stays in use`);
    else if (text === undefined && pageText(repoPath, x) === undefined) out.push(`the agreed page ${page} is gone from the team space`);
  }
  return out;
}

// ── who is revising what (FR-072) ──
export const REVISION_ENDS_MS = 14 * 24 * 60 * 60 * 1000;
export interface Revision { concept: string; member: string; /** The version it was begun from; 0: the team has none. */ base: number; since: string }
const revisionText = (r: Revision): string => canonicalJson({ revision: 1, concept: r.concept, member: r.member, base: r.base, since: r.since });
const revisionFile = (concept: string, member: string): string => `${REVISION_DIR}/${concept}--${member}.json`;
/** The name and nothing of the draft. */
export function announceRevision(repoPath: string, r: Omit<Revision, "since">, privateKeyPem: string, now: () => number = Date.now): string {
  if (!isConceptName(r.concept) || !isName(r.member)) throw new Error(`"${r.concept}" cannot be announced`);
  const full: Revision = { concept: r.concept, member: r.member, base: r.base, since: new Date(now()).toISOString() }, rel = revisionFile(r.concept, r.member);
  writePlainFile(repoPath, rel, JSON.stringify({ ...full, signature: sign(privateKeyPem, revisionText(full)) }, null, 2) + "\n");
  return rel;
}
/** Returns the file when there was one. */
export function endRevision(repoPath: string, concept: string, member: string): string | undefined {
  const rel = revisionFile(concept, member);
  if (plainKind(repoPath, rel) !== "file") return undefined;
  rmSync(join(repoPath, rel));
  return rel;
}
/** Only what the member signed, who is still one, and for fourteen days. */
export function revisionsNow(repoPath: string, s: TeamState = needTrust(repoPath), now: () => number = Date.now): Revision[] {
  return namesIn(repoPath, REVISION_DIR, ".json").flatMap((name) => {
    const x = readJson(repoPath, `${REVISION_DIR}/${name}.json`);
    if (!x || !isText(x.concept) || !isText(x.member) || !Number.isInteger(x.base) || !isText(x.since) || !isText(x.signature) || !isConceptName(x.concept) || name !== `${x.concept}--${x.member}`) return [];
    const r: Revision = { concept: x.concept, member: x.member, base: x.base as number, since: x.since }, key = own(s.members, r.member), age = now() - Date.parse(r.since);
    return key && !isRevoked(s, r.member) && age < REVISION_ENDS_MS && age > -60 * 60 * 1000 && verify(key, revisionText(r), x.signature) ? [r] : [];
  });
}
export const isMyKey = (s: TeamState, member: string, privateKeyPem: string): boolean => { const key = own(s.members, member); return key !== undefined && fingerprint(publicOf(privateKeyPem)) === fingerprint(key); };

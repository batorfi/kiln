// `packages/team/src/trust.ts` (r60 stage 3, R23): what this workshop has accepted of the team space: the members' keys, and the roadmap and rules in force. It stands in a file of this machine's own
// beside the working copy (`<host-dir>/team-trust.json`), because every member can write to the team's repository, so the repository cannot vouch for itself. Everything that reads the team space reads through here.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { publishedConcepts, writeSteps, type ConceptStep } from "./concepts.ts";
import { fingerprint, short, grouped } from "./keys.ts";
import { contentDigest, headProblem, isObject, isText, listMembers, readRoadmapHead, readRulesHead, writeMember, writeRoadmapHead, writeRulesHead, readMember, type RoadmapHead, type RulesHead } from "./repository.ts";

export interface TeamState {
  /** Each member's public key (PEM), as this workshop first accepted it. */
  members: Record<string, string>;
  roadmap: RoadmapHead;
  rules: RulesHead;
  /** r60 stage 3 (R20): the agreed changes of each shared concept, in order. Absent before a team shares any. */
  concepts?: Record<string, ConceptStep[]>;
}
export interface Trust extends TeamState {
  form: 1;
  confirmedBy: string;
  confirmedAt: string;
  /** The signature of each claim, request and answer that was accepted: what a member signed before they were revoked stays good, what appears later does not. */
  acts: Record<string, string>;
  /** What the last fetch refused, for the screen. */
  notUsed: string[];
}

export class NotConfirmed extends Error {
  override name = "NotConfirmed";
  constructor() {
    super(`this workshop has not confirmed who decides in this team yet, so nothing from the team space is used: run "kiln team trust"`);
  }
}

/** Own keys only: a member may well be called "constructor". */
export const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);

/** `<host-dir>/team-space` → `<host-dir>/team-trust.json`. */
export const trustPath = (repoPath: string): string => join(dirname(repoPath), `${basename(repoPath).replace(/-space$/, "")}-trust.json`);

/** `undefined` when nothing was confirmed yet. A file that cannot be read is an error, never "nothing confirmed": the next step would be to confirm whatever stands in the team space. */
export function readTrust(repoPath: string): Trust | undefined {
  const path = trustPath(repoPath);
  if (!existsSync(path)) return undefined;
  const t: unknown = (() => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } })();
  if (!isObject(t) || t.form !== 1 || !isObject(t.members) || !isObject(t.acts) || !Array.isArray(t.notUsed) || (t.concepts !== undefined && !(isObject(t.concepts) && Object.values(t.concepts).every(Array.isArray))) || headProblem("roadmap", t.roadmap) || headProblem("rules", t.rules)) throw new Error(`${path} is damaged, so nothing from the team space is used. Move it away, then run "kiln team trust" and confirm again`);
  return t as unknown as Trust;
}
export function needTrust(repoPath: string): Trust {
  const t = readTrust(repoPath);
  if (!t) throw new NotConfirmed();
  return t;
}
export function writeTrust(repoPath: string, trust: Trust): void {
  const path = trustPath(repoPath);
  writeFileSync(`${path}.partial`, JSON.stringify(trust, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  renameSync(`${path}.partial`, path);
}

export const isRevoked = (s: TeamState, id: string): boolean => s.roadmap.revoked.includes(id);
/** The deciders whose votes count now. */
export const decidersOf = (s: TeamState): string[] => s.roadmap.deciders.filter((d) => !isRevoked(s, d));

/** What the team space says now, or why it cannot be taken as a first state. */
export function publishedState(repoPath: string): { state: TeamState } | { problem: string } {
  try {
    const state: TeamState = { members: Object.fromEntries([...listMembers(repoPath)].filter(([, m]) => fingerprint(m.publicKeyPem)).map(([id, m]) => [id, m.publicKeyPem])), roadmap: readRoadmapHead(repoPath), rules: readRulesHead(repoPath) };
    const concepts = publishedConcepts(repoPath);
    if (Object.keys(concepts).length > 0) state.concepts = concepts;
    const problem = headProblem("roadmap", state.roadmap) ?? headProblem("rules", state.rules);
    if (problem) return { problem: `the team space cannot be confirmed: ${problem}` };
    for (const id of state.roadmap.deciders) {
      const key = own(state.members, id);
      if (!key) return { problem: `the team space cannot be confirmed: there is no key for its decider "${id}"` };
      const agreed = own(state.roadmap.keys, id);
      if (agreed && agreed !== fingerprint(key)) return { problem: `the team space cannot be confirmed: the key of "${id}" is not the one the deciders agreed` };
    }
    return { state };
  } catch (e) {
    return { problem: (e as Error).message };
  }
}
/** Changes with anything that is confirmed, so that a person confirms what they were shown and nothing else. */
export const stateCode = (s: TeamState): string => grouped(contentDigest({ members: s.members, roadmap: s.roadmap, rules: s.rules, ...(Object.keys(s.concepts ?? {}).length > 0 ? { concepts: s.concepts } : {}) }).slice(0, 32)); // a member chooses their own key, and could look for two states with one code: twice as long as the code of a key
/** Whether two states have the same people, roadmap and rules. A concept agreed by votes that came together only here has no file in the team space yet, which is no disagreement. */
export const sameTeam = (a: TeamState, b: TeamState): boolean => stateCode({ ...a, concepts: undefined }) === stateCode({ ...b, concepts: undefined });
export const shortKey = (s: TeamState, id: string): string => { const key = own(s.members, id); return key ? short(fingerprint(key) ?? "") : "no key"; };

/** Takes the state shown as `code` as the one to go by from here on. The caller fills `acts` (`subscribe.ts`). */
export function confirmed(repoPath: string, code: string, by: string, now: () => number = Date.now): Trust | { refused: string } {
  const p = publishedState(repoPath);
  if ("problem" in p) return { refused: p.problem };
  if (stateCode(p.state) !== code) return { refused: `"${code}" is not the code of what the team space says now: look at it again with "kiln team trust"` };
  return { form: 1, confirmedBy: by, confirmedAt: new Date(now()).toISOString(), ...p.state, acts: {}, notUsed: [] };
}

/** Writes the accepted roadmap, rules and keys back over what stands in the working copy; the next publish sends them. Returns the files that differed. */
export function putBack(repoPath: string): string[] {
  const t = needTrust(repoPath);
  const out: string[] = [];
  const differs = (read: () => unknown, accepted: unknown): boolean => { try { return contentDigest(read()) !== contentDigest(accepted); } catch { return true; } };
  if (differs(() => readRoadmapHead(repoPath), t.roadmap)) out.push(writeRoadmapHead(repoPath, t.roadmap));
  if (differs(() => readRulesHead(repoPath), t.rules)) out.push(writeRulesHead(repoPath, t.rules));
  for (const [id, publicKeyPem] of Object.entries(t.members)) {
    const m = readMember(repoPath, id);
    if (!isText(m?.publicKeyPem) || fingerprint(m.publicKeyPem) !== fingerprint(publicKeyPem)) out.push(writeMember(repoPath, id, { publicKeyPem, joinedAt: m?.joinedAt || t.confirmedAt }));
  }
  out.push(...writeSteps(repoPath, t, true));
  return out;
}

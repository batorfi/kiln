// r35 (FR-040 to FR-046, R9, R10): a candidate is a possible feature of one factory. What it holds, how well founded it is, and which others it resembles. Pure: what is said of a page comes from whoever read it.
export const CANDIDATE_STATES = ["open", "proposed", "on-roadmap", "merged", "closed"] as const;
export type CandidateState = (typeof CANDIDATE_STATES)[number];
export const CANDIDATE_FROM = ["note", "research", "spike", "page", "feed", "gap", "person"] as const;
export type CandidateFrom = (typeof CANDIDATE_FROM)[number];
export type SpikeAnswer = "yes" | "no" | "partly";
/** `proof`: the evidence that a person says proved it. None: unproven. */
export interface Assumption { text: string; proof?: string }
/** `ref`: a page that others can read, as `factory/exports`, or a result that was shared with the team in one version, as `shared/ann--n-1@2`. Its origin and maturity are read from the page each time and never kept here (data-model.md). */
export interface Evidence { ref: string; says: string; answer?: SpikeAnswer; by: string; at: number }
/** What its owner linked: a key that only their private store can lead back, and what it took. */
export interface LinkedWork { kind: "research" | "spike"; minutes: number; usd: number }
export interface Candidate {
  id: string; name: string; sentence: string; assumptions: Assumption[]; evidence: Evidence[]; from: CandidateFrom; by: string; at: number; state: CandidateState;
  /** The candidate it was merged into. */ into?: string; /** Its row; while it is proposed, the proposal that waits for a person. */ row?: string; /** Why it was closed, by whom and when. */ closed?: { because: string; by: string; at: number };
  /** Why it was opened again, the last time. */ reopened?: { because: string; by: string; at: number };
  /** Somebody other than its proposer has added to it or changed it. */ others: boolean;
  /** Goes up with every act but a new total of work. */ version: number;
  work: Record<string, LinkedWork>;
}
export const MOST = { name: 80, sentence: 300, assumption: 300, assumptions: 12, says: 300, evidence: 50, because: 500 } as const;

/** `seen`: the digest of the candidate as the person saw it. */
export type CandidateCommand =
  | { kind: "propose"; id: string; name: string; sentence: string; assumptions: string[]; from: CandidateFrom }
  | { kind: "evidence"; id: string; seen: string; ref: string; says: string; answer?: SpikeAnswer; /** The assumptions it proves, in their words. */ proves: string[] }
  | { kind: "edit"; id: string; seen: string; name?: string; sentence?: string; /** All of them, as they should be. */ assumptions?: string[]; /** Unproven again. */ unproven?: string[]; /** Evidence that is taken off. */ without?: string[] }
  | { kind: "merge"; id: string; seen: string; into: string; intoSeen: string }
  | { kind: "close" | "reopen"; id: string; seen: string; because: string }
  | { kind: "to-roadmap"; id: string; seen: string; /** Requirements of the approved PRD. */ serves: string[] }
  | { kind: "work"; id: string; key: string; work: LinkedWork };

/** What KILN found out about one piece of evidence just now. */
export interface Standing { ref: string; found: boolean; /** Why it is not there, when more is known than that. */ gone?: string; origins: readonly string[]; maturity: string | null; /** The code it describes. `unknown`: it cannot be told. */ drifted: "no" | "yes" | "unknown"; contradicted: "no" | "yes" | "unknown"; answer?: SpikeAnswer }
export type ReadinessWord = "ready" | "thin" | "unknown";
export interface Readiness { word: ReadinessWord; /** A whole sentence. */ because: string; /** Assumptions without a proof that still stands. */ unproven: string[]; /** Evidence that does not count, and why. */ discounted: { ref: string; why: string }[] }

/** Why a piece of evidence cannot be relied on now. Null: it counts. */
export function whyNot(s: Standing): string | null {
  if (!s.found) return s.gone ?? "the page is not there any more";
  if (s.contradicted === "yes") return "another page contradicts it";
  if (s.drifted === "yes") return "the code it describes has changed";
  if (s.contradicted === "unknown") return "it cannot be told whether another page contradicts it";
  return s.drifted === "unknown" ? "it cannot be told whether the code it describes has changed" : null;
}
const strong = (s: Standing): string | null => (s.origins.includes("spike-measured") ? "measured in a spike" : s.maturity === "validated" || s.maturity === "decided" ? s.maturity : null);
const count = (n: number, one: string, many: string): string => (n === 1 ? one : `${n} ${many}`);

/** FR-043: by this rule and never by a model. It informs, and decides nothing. */
export function readiness(assumptions: readonly Assumption[], evidence: readonly Standing[]): Readiness {
  const discounted = evidence.flatMap((s) => { const why = whyNot(s); return why === null ? [] : [{ ref: s.ref, why }]; }), counts = evidence.filter((s) => whyNot(s) === null), holds = new Set(counts.map((s) => s.ref));
  const unproven = assumptions.filter((a) => a.proof === undefined || !holds.has(a.proof)).map((a) => a.text), is = (word: ReadinessWord, because: string): Readiness => ({ word, because, unproven, discounted });
  if (evidence.length === 0) return is("unknown", "Unknown, because there is no evidence yet.");
  if (counts.length === 0) return is("thin", `Thin, because ${evidence.length === 1 ? `its only evidence does not count: ${discounted[0]!.why}` : "none of its evidence counts now"}.`);
  // a "no" is evidence too, and "ready" would hide it (R10)
  if (counts.some((s) => s.answer === "no")) return is("thin", "Thin, because a spike answered no.");
  const how = counts.map(strong).find((x) => x !== null);
  if (!how) return is("thin", `Thin, because nothing was measured or validated${unproven.length > 0 ? `, and ${count(unproven.length, "one assumption is", "assumptions are")} unproven` : ""}.`);
  if (unproven.length > 0) return is("thin", `Thin, because ${count(unproven.length, "one assumption is", "assumptions are")} unproven.`);
  return is("ready", `Ready, because it was ${how}${assumptions.length === 0 ? ". It names no assumption" : " and none of its assumptions is unproven"}.`);
}

/** The answer that stands at the top of a spike's report, as KILN writes it. */
export function answerIn(page: string): SpikeAnswer | undefined {
  const m = /^# [^\n]*\n+\*\*(Yes|No|Partly)\.\*\*[^\n]*\n+Judged by: /m.exec(page.replace(/\r\n/g, "\n"));
  return m ? (m[1]!.toLowerCase() as SpikeAnswer) : undefined;
}

const COMMON = new Set("a an and are as at be by can for from has have in into is it its of on or our so that the their them they this to we when which who will with all every any each more than people person".split(" "));
const words = (t: string): Set<string> => new Set(t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !COMMON.has(w)).map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)));
const shared = (a: Set<string>, b: Set<string>, least: number): boolean => { const [few, many] = a.size <= b.size ? [a, b] : [b, a], n = [...few].filter((w) => many.has(w)).length; return few.size >= least && n * 2 >= few.size && n > 0; };
/** Those that may mean the same: half the words of the shorter name, or of the shorter sentence, stand in the other. A hint for a person, so it is broad. */
export function similarTo<T extends Pick<Candidate, "name" | "sentence">>(c: Pick<Candidate, "name" | "sentence">, others: readonly T[]): T[] {
  const n = words(c.name), s = words(c.sentence);
  return others.filter((o) => shared(n, words(o.name), 1) || shared(s, words(o.sentence), 3));
}

/** FR-045: totals, without anybody's name. */
export function workDone(work: Record<string, LinkedWork>): { research: number; spikes: number; minutes: number; usd: number } {
  const all = Object.values(work);
  return { research: all.filter((w) => w.kind === "research").length, spikes: all.filter((w) => w.kind === "spike").length, minutes: Math.round(all.reduce((n, w) => n + w.minutes, 0)), usd: Math.round(all.reduce((n, w) => n + w.usd, 0) * 100) / 100 };
}

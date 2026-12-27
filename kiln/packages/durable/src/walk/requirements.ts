// r63 T035 (US5, FR-021): what Verification says about each requirement: proven, failed or not proven, and what shows it. The verifier judges; KILN looks whether what it names is there. Pure.
// A requirement about which the verifier says nothing is not proven, and "proven" without any output of KILN is not proven either: nobody has seen it work.
import { partsOf } from "#contracts/documents/parts.ts";
import type { JudgeFinding, UnitResult } from "../types.ts";
import type { Objection } from "./objections.ts";
import type { ProofDocData } from "./proof.ts";

/** `for-person`: only of a success criterion that no command can show. It holds nothing up. */
export type RequirementIs = "proven" | "failed" | "not-proven" | "for-person";
export interface RequirementState { id: string; /** What it asks for, in the words of the specification. */ asks: string; state: RequirementIs; /** In the verifier's words, or in KILN's. */ shows: string; places?: JudgeFinding["places"]; /** The command whose output shows it. */ command?: string; /** KILN says so and not the verifier. */ byKiln?: true }
/** `kiln.requirement-state`, by feature and commit. */
export interface RequirementStateDocData { feature?: string; commit?: string; gate?: string; round?: number; list?: RequirementState[]; at?: number }

/** FR-7 and FR-007 are the same requirement. */
export const sameId = (id: string): string => id.toUpperCase().replace(/-0+(?=\d)/, "-");
const SILENT = "The verifier said nothing about it.";
/** Of the one objection about all requirements that were left out. */
export const UNSAID = "unsaid";
const LEADING = /^\W{0,6}((?:FR|SC)-\d{1,5})\b/i;
/** The requirement that a finding is about: it begins with its number. */
export const aboutOf = (text: string): string | null => { const m = LEADING.exec(text); return m ? sameId(m[1]!) : null; };
const numbered = (spec: string, like: RegExp): { id: string; asks: string }[] => partsOf(spec).filter((p) => p.kind === "item" && like.test(p.id ?? "")).map((p) => ({ id: p.id!, asks: p.text.replace(/\s+/g, " ").trim().slice(0, 600) }));
/** Every requirement of the approved specification. */
export const requirementsOf = (spec: string): { id: string; asks: string }[] => numbered(spec, /^FR-\d+$/i);
/** What the verifier judges: the requirements, then the success criteria. */
export const judgedOf = (spec: string): { id: string; asks: string }[] => [...requirementsOf(spec), ...numbered(spec, /^SC-\d+$/i)];
export const isCriterion = (id: string): boolean => /^SC-/i.test(id);
/** "2 requirements", "one success criterion", or both. */
const counted = (ids: readonly string[]): string => [[ids.filter((x) => !isCriterion(x)).length, "requirement", "requirements"], [ids.filter(isCriterion).length, "success criterion", "success criteria"]].filter(([n]) => n !== 0).map(([n, one, more]) => (n === 1 ? `one ${one}` : `${n} ${more}`)).join(" and ");

export function statesOf(spec: string, r: Pick<UnitResult, "verdict" | "findings" | "requirements">, proof: Pick<ProofDocData, "runs"> | null): RequirementState[] {
  const said = new Map((r.requirements ?? []).map((x) => [sameId(x.id), x])), found = new Map((r.findings ?? []).flatMap((f) => { const id = aboutOf(f.text); return id ? [[id, f] as const] : []; })), ran = (proof?.runs ?? []).filter((x) => x.kind === "check").map((x) => x.text);
  return judgedOf(spec).map(({ id, asks }): RequirementState => {
    const x = said.get(sameId(id)), f = found.get(sameId(id)), places = x?.places ?? f?.places, base = { id, asks, ...(places?.length ? { places } : {}) };
    if (!x) return f ? { ...base, state: "not-proven", shows: f.text } : { ...base, state: "not-proven", shows: SILENT, byKiln: true };
    const command = x.command && ran.includes(x.command) ? x.command : x.command === undefined && ran.length === 1 ? ran[0] : undefined, shows = x.shows?.trim() || f?.text || "";
    if (x.state === "for-person") {
      const no = !isCriterion(id) ? "The verifier leaves it to a person. That is possible only for a success criterion." : f ? `The verifier leaves it to a person and objects to it: ${f.text}` : !shows ? "The verifier leaves it to a person and does not say why no command can show it." : null;
      return no ? { ...base, state: "not-proven", shows: no, byKiln: true } : { ...base, state: "for-person", shows };
    }
    if (x.state !== "proven") return { ...base, state: x.state, shows: shows || "The verifier did not say why.", ...(command ? { command } : {}) };
    // it counts as proven only where something shows it that KILN itself has run
    const why = f ? `The verifier calls it proven and objects to it: ${f.text}` : ran.length === 0 ? "KILN ran no command at this commit, so nothing shows it." : x.command !== undefined && !command ? `The verifier names a command that KILN did not run: ${x.command.slice(0, 200)}` : !shows && !places?.length ? "The verifier did not say what shows it." : null;
    return why ? { ...base, state: "not-proven", shows: why, byKiln: true } : { ...base, state: "proven", shows, ...(command ? { command } : {}) };
  });
}

/** The judgment as the list of objections takes it: one for each requirement that is not proven, so that a person says why they accept it. What is proven by now is settled. */
export function judgedBy(states: readonly RequirementState[], before: readonly Objection[], gate: string, r: Pick<UnitResult, "verdict" | "note" | "findings" | "earlier">): Pick<UnitResult, "verdict" | "note" | "findings" | "earlier"> {
  const of = new Map(states.map((x) => [sameId(x.id), x])), known = before.filter((o) => o.gate === gate && o.requirement && o.state !== "settled"), quiet = states.filter((x) => x.byKiln && x.shows === SILENT), fine = (x: RequirementState): boolean => x.state === "proven" || x.state === "for-person", left = states.filter((x) => !fine(x) && !quiet.includes(x));
  // about the ones that it left out there is one objection, not one for each: nobody can repair them, and the verifier has to say something first
  const unsaid = `The verifier said nothing about ${counted(quiet.map((x) => x.id))}, so ${quiet.length === 1 ? "it is" : "they are"} not proven: ${quiet.map((x) => x.id).join(", ")}.`;
  const rest = (r.findings ?? []).filter((f) => { const id = aboutOf(f.text); return id === null || !of.has(id); });
  const again = known.filter((o) => o.state === "open").flatMap((o): NonNullable<UnitResult["earlier"]> => {
    if (o.requirement === UNSAID) return [{ n: o.n, state: o.text === unsaid ? "stays" : "settled" }]; const x = of.get(sameId(o.requirement!)); if (!x) return []; return quiet.includes(x) ? [{ n: o.n, state: "stays", why: x.shows }] : [{ n: o.n, state: fine(x) ? "settled" : "stays", ...(!fine(x) ? { why: x.shows } : {}) }];
  });
  // a person's yes to what could not be proven does not cover that it fails now
  const fresh = left.filter((x) => !known.some((o) => sameId(o.requirement!) === sameId(x.id) && (o.state === "open" || !(o.unproven === "not-proven" && x.state === "failed"))));
  const findings: JudgeFinding[] = [...rest, ...fresh.map((x): JudgeFinding => ({ text: aboutOf(x.shows) === sameId(x.id) ? x.shows : `${x.id} ${x.state === "failed" ? "failed" : "is not proven"}: ${x.shows}`, basis: ["specification"], ...(x.places ? { places: x.places } : {}), requirement: x.id, unproven: x.state as "failed" | "not-proven" })), ...(quiet.length > 0 && !known.some((o) => o.requirement === UNSAID && o.text === unsaid) ? [{ text: unsaid, basis: ["specification" as const], requirement: UNSAID, unproven: "not-proven" as const }] : [])];
  // its approval still settles what is about no requirement
  const earlier = [...(r.earlier ?? []).filter((e) => !again.some((x) => x.n === e.n)), ...again]; if (r.verdict === "approve") for (const o of before) if (o.gate === gate && o.state === "open" && !o.requirement && !o.none && !earlier.some((x) => x.n === o.n)) earlier.push({ n: o.n, state: "settled" });
  return { ...r, verdict: findings.length > 0 || again.some((x) => x.state === "stays") ? "objection" : r.verdict, findings, earlier };
}

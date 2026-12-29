// r68 T011 (FR-011, research R3): what a command says about itself before anybody agrees. It is asked for by running the command without a yes, where that shows everything and does nothing, so the words and amounts are those of the command and of its page.
// Whether a command is on these lists was read in its code. One that begins without a yes, such as `concept as-is` with a model of this machine, must never be on `LOOKS`.
import { filled, type Meant } from "./command-list.ts";

/** They take `--yes`. A confirmed step is run with it, because the person has just said it. */
const SURE = new Set(["gate approve", "gate revise", "gate reject", "gate clarify", "gate commands", "feature go-on", "feature publish", "feature merge", "agent allow", "agent change", "team research", "team share", "candidate merge", "candidate to-roadmap", "candidate to-team",
  "concept as-is", "concept opinion", "concept setup", "concept team", "concept forget", "explore tests", "explore remove", "feed route", "feed share", "feed settings", "wiki file", "wiki links", "spike ask", "spike hand-on", "spike forget", "trace export", "trace keep"]);
export const takesYes = (m: Meant): boolean => SURE.has(m.name ?? "") && !(m.name === "wiki links" && m.rest[0] !== "look");

const value = (rest: readonly string[], o: string): string | undefined => { const i = rest.indexOf(`--${o}`); return i === -1 ? undefined : rest[i + 1]; };
/** Without a yes they show what they would do, and do nothing. */
const LOOKS: Record<string, (rest: readonly string[]) => boolean> = {
  "gate approve": () => true, "gate revise": () => true, "gate reject": () => true, "agent allow": () => true, "agent change": () => true, "team share": () => true, "team research": (r) => r[0] === "say", "candidate merge": () => true, "candidate to-roadmap": () => true, "candidate to-team": () => true,
  "concept opinion": (r) => !r.includes("--last") && !r.includes("--take"), "concept team": (r) => r[0] === "share", "explore tests": () => true, "explore remove": () => true, "feed share": () => true, "feed route": (r) => ["candidate", "gate-evidence", "step-question"].includes(value(r, "destination") ?? ""),
  "wiki links": (r) => r[0] === "look", "spike forget": () => true,
};
export const shows = (m: Meant): boolean => LOOKS[m.name ?? ""]?.(m.rest) ?? false;
/** What a reading command says of the thing it is about. If that is something else by the time of the yes, the step is of an older state. */
const STATE: Record<string, string> = {
  "research approve": "research plan {1}", "research confirm": "research plan {1}", "research complete": "research read {1}", "concept approve": "concept show {1}", "concept share": "concept show {1}", "roadmap proposal": "roadmap proposals", "director accept": "roadmap proposals", "wiki links": "wiki links",
};
const PASSED = ["store", "in", "host-dir", "config-dir", "by", "vault"];
/** The command to run for it, or null: nothing is known that could change. */
export function stateOf(m: Meant): string[] | null {
  const say = STATE[m.name ?? ""]; if (say === undefined || shows(m)) return null; const words = filled(say, m.rest); if (words.includes("…")) return null;
  return [...words.split(" "), ...PASSED.flatMap((o) => { const v = value(m.rest, o); return v === undefined ? [] : [`--${o}`, v]; })];
}
/** Without its last words, which say how to agree in a terminal. */
export const withoutHowTo = (text: string): string => { const parts = text.trimEnd().split(/\n(?=(?:Nothing (?:was|has|is)|To (?:do|send|agree|accept|allow) ))/); return (parts.length > 1 ? parts.slice(0, -1).join("\n") : /^Nothing (?:was|has)/.test(parts[0]!) ? "" : parts[0]!).trim(); };
/** The refusal that means: all is in order, and only the yes is missing. */
export const ONLY_YES = /nobody can be asked here/;

const TEXTS: Record<string, string> = { note: "Note", accept: "Why an objection is accepted", looked: "What was looked at", text: "Text", because: "Reason", answer: "Answer", hint: "Hint", sentence: "Sentence", say: "Words", says: "What it says", again: "What should be other" };
/** What Claude wrote for the person, each with its place. */
export function textsOf(m: Meant): { at: string; text: string }[] {
  const out: { at: string; text: string }[] = [], words: string[] = [];
  for (let i = 0; i < m.rest.length; i++) { const a = m.rest[i]!; if (!a.startsWith("--")) { words.push(a); continue; } const n = a.slice(2), v = m.rest[i + 1]; if (Object.hasOwn(TEXTS, n) && v !== undefined && !v.startsWith("--")) { out.push({ at: TEXTS[n]!, text: v }); i++; } else if (v !== undefined && !v.startsWith("--")) i++; }
  return [...words.filter((w) => /\s/.test(w)).map((text) => ({ at: "Text", text })), ...out];
}

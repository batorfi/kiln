// r43 T039 (FR-021 to FR-023, research.md R8, R9, data-model.md §4): a model's reply, checked without a model. A claim stands only with a quotation that KILN finds in what this question read, at that commit; the lines are KILN's. Any label or line
// number in the reply is ignored. This shows that the place says it, not that the conclusion is right: the answer says that too.
import type { SourceRow } from "#bench/store.ts";
import { visible } from "#bench/web.ts";
import type { Correction } from "#scan/corrections.ts";
import { passageOf } from "#scan/pages.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { lookUp } from "./facts.ts";
import { whatIs, type Material } from "./sources.ts";

export type Cited =
  | { file: string; from: number; to: number; commit: string; digest: string }
  | { commit: string; subject: string }
  | { page: string; from: number; to: number }
  | { correction: string; page: string; by: string };
export type ClaimLabel = "measured" | "inferred" | "from a person";
export interface Claim { text: string; label: ClaimLabel; citations: Cited[]; state: "confirmed" | "not confirmed"; /** Why it is not. */ why?: string; /** Of a correction: what it takes the place of. */ replaces?: string; /** Of a trace: what the step does, and to what. */ step?: { does?: string; target?: string }; /** Of a trace: nothing in the code leads to this step. */ gap?: string; /** Of a trace: the call that leads to the next step. */ leads?: true }
export interface Reply { answer: string; claims: Record<string, unknown>[]; unknown: string[] }

const said = (v: unknown): string => (typeof v === "string" ? withholdSecrets(visible(v).replace(/\s+/g, " ").trim()).text : "");
/** JSON as models write it: `\$` and `\d` are no escapes in JSON, but it is plain what is meant. */
function loose(text: string): unknown {
  try { return JSON.parse(text); } catch { return JSON.parse(text.replace(/\\(\\|["/bfnrt]|u[0-9a-fA-F]{4}|.)/g, (all, c: string) => (/^(\\|["/bfnrt]|u.{4})$/.test(c) ? all : /\w/.test(c) ? `\\\\${c}` : c))); }
}
/** Null when it is not in the agreed form. */
export function parseReply(text: string): Reply | null {
  try {
    const a = loose(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>;
    if (typeof a.answer !== "string" || [a.claims, a.steps].some((x) => x !== undefined && !Array.isArray(x))) return null;
    const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []);
    return { answer: said(a.answer), claims: ((a.claims ?? a.steps ?? []) as unknown[]).filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null).slice(0, 20), unknown: list(a.unknown).map(said).filter(Boolean) };
  } catch {
    return null;
  }
}

/** What only marks a comment or a word, and says nothing: `//`, `#`, `*` or `>` before a line, and backticks. Put spaces in their place, so every line stays where it is. */
const unmarked = (text: string): string => text.replace(/^([ \t]*)(\/\/[/!]*|#+(?=\s)|\*(?=\s)|\/\*+|>(?=\s))/gm, (_, space: string, mark: string) => space + " ".repeat(mark.length)).replace(/`/g, "");
/** Where `quote` stands in `text`, counted in lines from 1: exactly, or else but for the marks that a model leaves out when it copies a comment. */
export const linesOf = (text: string, quote: string): { from: number; to: number } | null => standing(text, quote) ?? standing(unmarked(text), unmarked(quote));
/** With any run of spaces and line ends read as one space. */
function standing(text: string, quote: string): { from: number; to: number } | null {
  const wanted = quote.replace(/\s+/g, " ").trim(), at: number[] = [];
  let flat = "", line = 1;
  for (const c of text) {
    if (/\s/.test(c)) { if (flat !== "" && !flat.endsWith(" ")) { flat += " "; at.push(line); } if (c === "\n") line++; continue; }
    flat += c;
    for (let i = 0; i < c.length; i++) at.push(line);
  }
  const i = wanted === "" ? -1 : flat.indexOf(wanted);
  return i === -1 ? null : { from: at[i], to: at[i + wanted.length - 1] };
}
/** Enough of a text to be told from any other: two words or a whole line, and not only brackets. */
export function saysSomething(quote: string, text: string): boolean {
  const q = quote.replace(/\s+/g, " ").trim(), words = q.match(/[\p{L}\p{N}_]+/gu) ?? [];
  return words.join("").length >= 3 && ((words.length >= 2 && q.length >= 8) || text.split("\n").some((l) => l.trim() === q));
}
const quoteOf = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === "string").join("\n") : typeof v === "string" ? v : "").replace(/^\s*```\w*\n|\n```\s*$/g, "");
const numberOf = (v: unknown): number => Number(/\d+/.exec(String(v ?? "").replace(/^\[?S?/i, ""))?.[0] ?? 0);

async function cite(m: Material, row: SourceRow, quote: string, corrections: Correction[]): Promise<Cited | null> {
  const here = linesOf(row.text, quote);
  if (!here || !saysSomething(quote, row.text)) return null;
  const { name, first } = whatIs(row), from = here.from + first - 1, to = here.to + first - 1;
  if (row.type === "code") {
    // Once more, in the commit itself and not in what was saved.
    const [exact, shown] = await Promise.all([m.exact(name), m.text(name)]);
    if (exact === null || shown === null || !linesOf(shown.split("\n").slice(from - 1, to).join("\n"), quote)) return null;
    const { digest } = passageOf(name, exact, from, to);
    return { file: name, from, to, commit: m.commit, digest };
  }
  if (row.type === "commit") return { commit: row.commit ?? /^Commit (\w+)/.exec(row.text)?.[1] ?? name, subject: row.text.split("\n").find((l, i) => i > 0 && l.trim() !== "")?.trim() ?? "" };
  if (row.type === "page") return { page: name, from, to };
  const c = corrections.find((x) => x.id === name);
  return c ? { correction: c.id, page: c.page, by: c.by } : null;
}
export const claimOf = (c: Correction): Claim => ({ text: withholdSecrets(c.text).text, label: "from a person", citations: [{ correction: c.id, page: c.page, by: c.by }], state: "confirmed", replaces: withholdSecrets(c.replaces).text });

export interface Checking { material: Material; /** What this question read, in the order of its numbers. */ read: SourceRow[]; corrections: Correction[]; /** Shown whatever the reply says. */ always: Correction[] }
export async function checkReply(reply: Reply, c: Checking): Promise<Claim[]> {
  const out: Claim[] = c.always.map(claimOf);
  for (const raw of reply.claims) {
    const named = c.read[numberOf(raw.source) - 1], quote = quoteOf(raw.quote), text = said(raw.text);
    if (raw.fact !== undefined) {
      const k = await lookUp(c.material, raw.fact, named?.type === "code" ? whatIs(named).name : undefined);
      if (k) out.push({ text: withholdSecrets(k.text).text, label: "measured", state: "confirmed", citations: await Promise.all(k.places.map(async (p) => ({ ...p, commit: c.material.commit, digest: passageOf(p.file, (await c.material.exact(p.file)) ?? "", p.from, p.to).digest }))) });
    }
    if (text === "") continue;
    let found: Cited[] | null = null;
    const pieces = quote.split(/\n\s*(?:\.{3}|…)\s*\n/).slice(0, 5); // with something left out between them: each piece has to stand
    // The number may be wrong and the quotation right: then the place is where the words are.
    for (const row of [...(named ? [named] : []), ...c.read.filter((r) => r !== named)]) { const all = await Promise.all(pieces.map((p) => cite(c.material, row, p, c.corrections))); if (all.every((x) => x !== null)) { found = all; break; } }
    const person = found?.find((x) => "correction" in x);
    if (person) { const id = person.correction; out.push(claimOf(c.corrections.find((x) => x.id === id)!)); continue; } // in the person's words, not the model's
    out.push(found ? { text, label: "inferred", citations: found, state: "confirmed" } : { text, label: "inferred", citations: [], state: "not confirmed", why: quote.trim() === "" ? "it came without a quotation" : c.read.some((r) => linesOf(r.text, quote)) ? "the quoted text is too short to show anything" : "the quoted text was not found" });
  }
  const seen = new Set<string>();
  return out.filter((x) => { const k = `${x.state} ${x.text}`; return seen.has(k) ? false : seen.add(k); });
}

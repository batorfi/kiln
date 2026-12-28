// r34 T035 (FR-038, FR-039): the researcher's answer, checked. A reference is kept only if this conversation read that source; a quotation only if the source contains it. What is left
// without a source says so. The check shows that a source was READ, not that it supports the finding: that stays the reader's judgement, and the draft says it.
import { visible } from "./web.ts";
import type { SourceRow } from "./store.ts";

export interface Finding { text: string; sources: number[]; quote?: string; removed: boolean }
export interface Answer { /** The answer itself, in a few sentences. Absent when the model gave none. */ short?: string; findings: Finding[]; /** So many findings came after the most that are shown. */ leftOut?: number; confidence: string; why: string; notFound: string[] }

const line = (v: unknown): string => (typeof v === "string" ? visible(v).replace(/\s+/g, " ").trim() : "");
/** Text a model wrote, for a file its owner opens in an editor that may render it: nothing in it is loaded. An image address could carry what the model has read to a site, without a click. */
export const inert = (s: string): string => visible(s).replace(/!(?=\[)/g, "\\!").replace(/<(?=[a-z/!?])/gi, "\\<");
const plain = (s: string): string => s.replace(/\s+/g, " ").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim().toLowerCase();

/** The answer's JSON, or null when it is not in the agreed form. */
function parse(answer: string): Record<string, unknown> | null {
  const [from, to] = [answer.indexOf("{"), answer.lastIndexOf("}")];
  try {
    const a = JSON.parse(answer.slice(from, to + 1)) as Record<string, unknown>;
    return a && Array.isArray(a.findings) ? a : null;
  } catch {
    return null;
  }
}

/** The numbers one reference means. A model may give the exact name of what it read instead of its number; a digit inside a name is not a number. 0 is a source there is not. */
function cited(reference: string, read: SourceRow[]): number[] {
  if (reference === "") return [];
  const named = read.flatMap((r, i) => ([r.ref, r.ref.replace(/, lines \d+-\d+$/, ""), r.url].includes(reference) ? [i + 1] : []));
  if (named.length > 0) return named;
  const numbers = reference.match(/(?<![\w:./-])S\d+(?![\w-])/gi) ?? (/[:/]/.test(reference) ? [] : reference.match(/(?<![\w-])\d+(?![\w-])/g)) ?? [];
  return numbers.length > 0 ? numbers.map((n) => Number(n.replace(/s/i, ""))) : [0];
}

/** What a person reads of one answer. */
export const MOST_FINDINGS = 8;
export function checkAnswer(answer: string, read: SourceRow[], most = Infinity): Answer | null {
  const a = parse(answer);
  if (!a) return null;
  const findings = (a.findings as unknown[]).flatMap((f): Finding[] => {
    const raw = typeof f === "string" ? { text: f } : ((f ?? {}) as Record<string, unknown>);
    let text = line(raw.text);
    if (text === "") return [];
    const claimed = [...(Array.isArray(raw.sources) ? raw.sources : [raw.sources]).flatMap((s) => (typeof s === "string" || typeof s === "number" ? cited(String(s).trim(), read) : [])), ...[...text.matchAll(/\[S(\d+)\]/g)].map((m) => Number(m[1]))];
    text = text.replace(/\s*\[S\d+(?:\s*,\s*S?\d+)*\]/g, "");
    let sources = [...new Set(claimed)].filter((n) => n >= 1 && n <= read.length);
    let removed = sources.length < new Set(claimed).size;
    const quote = line(raw.quote);
    let kept: string | undefined;
    if (quote) {
      const holding = sources.filter((n) => plain(read[n - 1].text).includes(plain(quote)));
      if (holding.length > 0) { kept = quote; sources = holding.concat(sources.filter((n) => !holding.includes(n))); } else removed = true;
    }
    // words in quotation marks inside the finding are a quotation too
    for (const m of text.matchAll(/["“]([^"”]{12,})["”]/g)) {
      if (!sources.some((n) => plain(read[n - 1].text).includes(plain(m[1])))) { text = text.replace(m[0], "(a quotation that no source contains was removed)"); removed = true; }
    }
    return [{ text, sources, ...(kept ? { quote: kept } : {}), removed }];
  });
  const confidence = line(typeof a.confidence === "object" && a.confidence ? (a.confidence as Record<string, unknown>).level : a.confidence);
  const why = line(typeof a.confidence === "object" && a.confidence ? (a.confidence as Record<string, unknown>).why : a.why);
  // the short answer cites nothing itself: it rests on the findings, and a quotation in it has to stand in something that was read
  const short = line(a.answer).replace(/\s*\[S\d+(?:\s*,\s*S?\d+)*\]/g, "").replace(/["“]([^"”]{12,})["”]/g, (m, q: string) => (read.some((r) => plain(r.text).includes(plain(q))) ? m : "(a quotation that no source contains was removed)"));
  return { ...(short ? { short } : {}), findings: findings.slice(0, most), ...(findings.length > most ? { leftOut: findings.length - most } : {}), confidence, why, notFound: (Array.isArray(a.notFound) ? a.notFound : []).map(line).filter(Boolean) };
}

/** Findings, and not one of them rests on something that was read: a small model answers from the lines a search showed it. Worth asking once more. */
export const citesNothing = (a: Answer): boolean => a.findings.length > 0 && a.findings.every((f) => f.sources.length === 0);

export interface DraftParts {
  question: string;
  answer: Answer | null;
  /** The answer as it came, when it was not in the agreed form twice. */
  unread?: string;
  read: SourceRow[];
  refused: { what: string; why: string }[];
  incomplete?: string;
}
const nameOf = (s: SourceRow): string => `${s.url ?? s.ref}${s.commit ? `, at ${s.commit.slice(0, 12)}` : ""}${s.url ? `, read ${new Date(s.readAt).toISOString().slice(0, 10)}, copy: bench/web/${/^web:(w-[0-9a-f]+)/.exec(s.ref)?.[1] ?? "?"}.txt` : ""}`;

export function renderDraft(p: DraftParts): string {
  const out = [`# ${p.question.replace(/\s+/g, " ").trim()}`, ""];
  if (p.incomplete) out.push(`> **Incomplete**: ${p.incomplete}.`, "");
  if (p.answer?.short) out.push("## In short", "", `${inert(p.answer.short)}${p.answer.findings.some((f) => f.sources.length > 0) ? "" : " *no source*"}`, "");
  out.push("## Findings", "");
  const cited = new Set(p.answer?.findings.flatMap((f) => f.sources) ?? []);
  for (const f of p.answer?.findings ?? []) {
    out.push(`- ${inert(f.text)} ${f.sources.length > 0 ? f.sources.map((n) => `[S${n}]`).join(" ") : "*no source*"}`);
    if (f.quote) out.push(`  > ${inert(f.quote)}`);
    if (f.removed) out.push("  *(a reference or quotation that did not match what was read was removed)*");
  }
  if (!p.answer?.findings.length) out.push(p.unread ? "The answer was not in the agreed form, so nothing in it could be checked. *no source*" : "None.");
  if (p.answer?.leftOut) out.push("", `${p.answer.leftOut} more ${p.answer.leftOut === 1 ? "finding was" : "findings were"} left out: a draft has at most ${MOST_FINDINGS}.`);
  if (p.unread) out.push("", ...inert(p.unread).trim().split("\n").map((l) => `> ${l}`));
  if (p.answer) out.push("", "## Confidence", "", inert([p.answer.confidence || "not stated", p.answer.why].filter(Boolean).join(" — ")));
  const section = (title: string, lines: string[]): void => { if (lines.length > 0) out.push("", `## ${title}`, "", ...lines.map((l) => `- ${inert(l)}`)); };
  section("Not found", p.answer?.notFound ?? []);
  section("Could not read", [...new Set(p.refused.map((r) => `${r.what}: ${r.why}`))]);
  out.push("", "## Sources", "", ...(p.read.length > 0 ? ["Each reference was checked: that source was read. Whether it supports the finding is for you to judge.", ""] : []));
  for (const [i, s] of p.read.entries()) out.push(`- [S${i + 1}] ${nameOf(s)}${cited.has(i + 1) ? "" : " (read, not cited)"}`);
  if (p.read.length === 0) out.push("- nothing was read");
  return `${out.join("\n")}\n`;
}

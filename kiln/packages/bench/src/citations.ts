// r34 T035 (FR-038, FR-039): the researcher's answer, checked. A reference is kept only if this conversation read that source; a quotation only if the source contains it. What is left
// without a source says so. The check shows that a source was READ, not that it supports the finding: that stays the reader's judgement, and the draft says it.
import type { SourceRow } from "./store.ts";

export interface Finding { text: string; sources: number[]; quote?: string; removed: boolean }
export interface Answer { findings: Finding[]; confidence: string; why: string; notFound: string[] }

const line = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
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

export function checkAnswer(answer: string, read: SourceRow[]): Answer | null {
  const a = parse(answer);
  if (!a) return null;
  const findings = (a.findings as unknown[]).flatMap((f): Finding[] => {
    const raw = typeof f === "string" ? { text: f } : ((f ?? {}) as Record<string, unknown>);
    let text = line(raw.text);
    if (text === "") return [];
    const claimed = [...(Array.isArray(raw.sources) ? raw.sources : [raw.sources]).flatMap((s) => (typeof s === "string" || typeof s === "number" ? (String(s).match(/\d+/g) ?? []) : [])), ...[...text.matchAll(/\[S(\d+)\]/g)].map((m) => m[1])].map(Number);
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
  return { findings, confidence, why, notFound: (Array.isArray(a.notFound) ? a.notFound : []).map(line).filter(Boolean) };
}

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
  out.push("## Findings", "");
  const cited = new Set(p.answer?.findings.flatMap((f) => f.sources) ?? []);
  for (const f of p.answer?.findings ?? []) {
    out.push(`- ${f.text} ${f.sources.length > 0 ? f.sources.map((n) => `[S${n}]`).join(" ") : "*no source*"}`);
    if (f.quote) out.push(`  > ${f.quote}`);
    if (f.removed) out.push("  *(a reference or quotation that did not match what was read was removed)*");
  }
  if (!p.answer?.findings.length) out.push(p.unread ? "The answer was not in the agreed form, so nothing in it could be checked. *no source*" : "None.");
  if (p.unread) out.push("", ...p.unread.trim().split("\n").map((l) => `> ${l}`));
  if (p.answer) out.push("", "## Confidence", "", [p.answer.confidence || "not stated", p.answer.why].filter(Boolean).join(" — "));
  const section = (title: string, lines: string[]): void => { if (lines.length > 0) out.push("", `## ${title}`, "", ...lines.map((l) => `- ${l}`)); };
  section("Not found", p.answer?.notFound ?? []);
  section("Could not read", [...new Set(p.refused.map((r) => `${r.what}: ${r.why}`))]);
  out.push("", "## Sources", "", "Each reference was checked: that source was read. Whether it supports the finding is for you to judge.", "");
  for (const [i, s] of p.read.entries()) out.push(`- [S${i + 1}] ${nameOf(s)}${cited.has(i + 1) ? "" : " (read, not cited)"}`);
  if (p.read.length === 0) out.push("- nothing was read");
  return `${out.join("\n")}\n`;
}

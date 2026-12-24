// r34 T005 (BENCH-7, data-model.md §5, research.md R11): the two labels every knowledge page carries — where it came from (`origins`) and how settled it is
// (`maturity`). Pure: text in, text out. It lives in `record` so `durable` (briefs) and `knowledge` (writing) read them the same way.
// A missing or unrecognised value reads as "not labelled" — never as a guess. Only these four keys are ever rewritten; every other line of a page is kept as it was.
import { parse as parseYaml } from "yaml";

export const ORIGINS = ["external", "factory-produced", "human research", "research step", "spike-measured"] as const;
export type Origin = (typeof ORIGINS)[number];
/** Lowest first. */
export const MATURITIES = ["exploratory", "validated", "decided"] as const;
export type Maturity = (typeof MATURITIES)[number];

export interface PageLabels {
  origins: Origin[];
  maturity: Maturity;
  /** What a person checked a `validated` page against. */
  checkedAgainst?: string;
  promotedFrom?: string[];
}

export const NOT_LABELLED = "not labelled";
const KEYS = ["origins", "maturity", "checked-against", "promoted-from"];
const FRONT = /^---\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m;

function split(text: string): { front: string; body: string } | null {
  const m = FRONT.exec(text);
  return m && m.index === 0 ? { front: m[1], body: text.slice(m[0].length) } : null;
}

/** r56: the properties at the top of a page, and what is wrong with them. Such a page is still shown, with this beside it. */
export function readFront(text: string): { data: Record<string, unknown>; problem?: string } {
  const t = text.replace(/^\uFEFF/, "");
  if (!/^---[ \t]*\r?\n/.test(t)) return { data: {} };
  const page = split(t);
  if (!page) return { data: {}, problem: "the properties at the top of this file do not end" };
  try { const d = parseYaml(page.front) as unknown; return typeof d === "object" && d !== null && !Array.isArray(d) ? { data: d as Record<string, unknown> } : d === null ? { data: {} } : { data: {}, problem: "the properties at the top of this file are not names with values" }; } catch (e) { const line = (e as { linePos?: { line: number }[] }).linePos?.[0]?.line; return { data: {}, problem: `the properties at the top of this file are broken${line ? ` (line ${line + 1})` : ""}` }; }
}

/** The page's labels, or null when it is not labelled: no front matter, unreadable front matter, no recognised origin, or no recognised maturity. */
export function readPageLabels(text: string): PageLabels | null {
  const page = split(text);
  if (!page) return null;
  let data: unknown;
  try {
    data = parseYaml(page.front);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;
  const origins = Array.isArray(d.origins) ? ORIGINS.filter((o) => (d.origins as unknown[]).includes(o)) : [];
  const maturity = MATURITIES.find((m) => m === d.maturity);
  if (origins.length === 0 || (d.origins as unknown[]).length !== new Set(origins).size || !maturity) return null;
  const from = Array.isArray(d["promoted-from"]) ? d["promoted-from"].filter((x): x is string => typeof x === "string") : [];
  return { origins, maturity, ...(typeof d["checked-against"] === "string" ? { checkedAgainst: d["checked-against"] } : {}), ...(from.length > 0 ? { promotedFrom: from } : {}) };
}

/** Labels for a page that existed before and is being updated. `before` is null when it was not labelled: its older text is of unknown standing, so the result is `exploratory`. */
export function combinePageLabels(before: PageLabels | null, added: PageLabels): PageLabels {
  const origins = ORIGINS.filter((o) => added.origins.includes(o) || before?.origins.includes(o));
  const maturity = before ? MATURITIES[Math.min(MATURITIES.indexOf(before.maturity), MATURITIES.indexOf(added.maturity))] : "exploratory";
  const checked = [before, added].find((l) => l?.maturity === maturity && l.checkedAgainst)?.checkedAgainst;
  const promotedFrom = [...new Set([...(before?.promotedFrom ?? []), ...(added.promotedFrom ?? [])])];
  return { origins, maturity, ...(checked && maturity !== "exploratory" ? { checkedAgainst: checked } : {}), ...(promotedFrom.length > 0 ? { promotedFrom } : {}) };
}

/** `text` with exactly these labels. Any earlier value of the four keys — a model's own claim included — is replaced. */
export function writePageLabels(text: string, labels: PageLabels): string {
  if (labels.origins.length === 0) throw new Error("a page needs at least one origin");
  if (labels.maturity === "validated" && !labels.checkedAgainst) throw new Error("a validated page must name what it was checked against");
  const page = split(text);
  const kept: string[] = [];
  let dropping = false;
  for (const line of page && page.front !== "" ? page.front.split(/\r?\n/) : []) {
    const key = /^(?:"([^"]+)"|'([^']+)'|([^\s#:-][^:]*?))\s*:(?:\s|$)/.exec(line);
    if (key) dropping = KEYS.includes(key[1] ?? key[2] ?? key[3]);
    else if (dropping && /^\S/.test(line) && !/^-(\s|$)/.test(line)) dropping = false; // a list item may sit at the key's own indentation; anything else unindented is not part of the value
    if (!dropping) kept.push(line);
  }
  const list = (xs: string[]): string => `[${xs.map((x) => JSON.stringify(x)).join(", ")}]`;
  kept.push(`origins: ${list(labels.origins)}`, `maturity: ${labels.maturity}`);
  if (labels.checkedAgainst) kept.push(`checked-against: ${JSON.stringify(labels.checkedAgainst)}`);
  if (labels.promotedFrom?.length) kept.push(`promoted-from: ${list(labels.promotedFrom)}`);
  return `---\n${kept.join("\n")}\n---\n${page ? page.body : text}`;
}

/** One line for a citation: "human research, research step · exploratory", or "not labelled". */
export const describePageLabels = (labels: PageLabels | null): string => (labels ? `${labels.origins.join(", ")} · ${labels.maturity}` : NOT_LABELLED);

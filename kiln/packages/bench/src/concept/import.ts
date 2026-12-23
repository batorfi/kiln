// r59 T034 (FR-044, FR-055, research.md R10): a PRD or concept somebody already has, as text for a draft. It approves nothing, and what it says is material. Requirement ids that are unique stay; the others
// are given a new number, and both are shown. Pure.
import type { Part } from "#durable/concept/documents.ts";
import { withoutIds } from "#knowledge/concepts/blocks.ts";
import { numberRequirements, PRIORITIES, readRequirements, type Given } from "#knowledge/concepts/prd.ts";

export interface Imported { text: string; kept: string[]; renumbered: { from: string; to: string }[] }
const ID = /([A-Z][A-Z0-9]{1,9})-(\d+)/.source;
const LINE = new RegExp(`^\\s*[-*+]\\s+(?:\\[[ xX]\\]\\s+)?(?:\\*\\*|__)?${ID}(?:\\*\\*|__)?\\s*[:.–—-]?\\s*(?:\\*\\*|__)?\\s*(.*)$`);
const ROW = new RegExp(`^\\s*\\|\\s*(?:\\*\\*)?${ID}(?:\\*\\*)?\\s*\\|(.*)\\|\\s*$`);
const RULE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
const priority = (s: string): string | undefined => PRIORITIES.find((p) => new RegExp(`^\\(?${p}(?: have)?\\)?$`, "i").test(s.replace(/[*_]/g, "").trim()));

interface Found { area: string; n: string; priority?: string; text: string; under: string }
function requirement(area: string, n: string, rest: string, cells: string[] | null, under: string): Found {
  if (cells) {
    const p = cells.map(priority).find((x) => x !== undefined);
    return { area, n, priority: p, text: cells.filter((c) => priority(c) === undefined && c !== "").join(" — "), under };
  }
  const m = /^\((must|should|could|won't)(?: have)?\)[:.]?\s*([\s\S]*)$/i.exec(rest) ?? null;
  const end = m ? null : /^([\s\S]*?)\s*[([](must|should|could|won't)(?: have)?[)\]]\.?$/i.exec(rest);
  return { area, n, priority: priority(m?.[1] ?? end?.[2] ?? ""), text: (m?.[2] ?? end?.[1] ?? rest).trim(), under };
}

function requirementsOf(markdown: string): string {
  const lines = markdown.split("\n");
  const out: string[] = [];
  const found: Found[] = [];
  let [heading, fence, inside] = ["", false, false]; // inside: below "## Requirements"
  let at = -1;
  const show = (r: Found): string => `- **${r.area}-${r.n}**${r.priority ? ` (${r.priority})` : ""} ${r.text}`;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    const h = fence ? null : /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (h) {
      heading = h[2];
      if (h[1].length <= 2) { inside = h[1].length === 2 && /^requirements$/i.test(heading); if (inside) at = out.length + 1; }
    }
    const [item, row] = fence ? [null, null] : [LINE.exec(l), ROW.exec(l)];
    if (!item && !row) { out.push(l); if (inside) at = out.length; continue; }
    let rest = (item ?? row)![3];
    if (item) while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1]) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(lines[i + 1])) rest += ` ${lines[++i].trim()}`;
    if (row) while (out.length > 0 && (RULE.test(out.at(-1)!) || (/^\s*\|/.test(out.at(-1)!) && i > 1 && RULE.test(lines[i - 1])))) out.pop(); // the table's own head
    const r = requirement((item ?? row)![1], (item ?? row)![2], rest, row ? rest.split(/(?<!\\)\|/).map((c) => c.trim()) : null, heading);
    if (inside) { out.push(show(r)); at = out.length; } else found.push(r);
  }
  if (found.length === 0) return out.join("\n");
  // requirements that stood elsewhere come together below one heading, under the one they had
  const block = [...Map.groupBy(found, (r) => r.under)].flatMap(([under, rs]) => ["", ...(under ? [`### ${under}`, ""] : []), ...rs.map(show)]);
  if (at === -1) out.push("", "## Requirements", ...block); else out.splice(at, 0, ...block, "");
  // a heading that only held them is empty now
  return out.filter((l, i) => {
    const h = /^(#{2,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (!h || !found.some((r) => r.under === h[2]) || (h[1] === "###" && block.includes(l) && out.lastIndexOf(l) === i)) return true;
    const next = out.slice(i + 1).find((x) => x.trim() !== "");
    return next !== undefined && !/^#{1,6}\s/.test(next);
  }).join("\n").replace(/\n{3,}/g, "\n\n");
}

export function importText(source: string, part: Part, given: Given): Imported {
  const plain = withoutIds(source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---(?:\n|$)/, "")).trim();
  if (part !== "prd") return { text: `${plain}\n`, kept: [], renumbered: [] };
  const text = requirementsOf(plain);
  const number = (id: string): string => id.replace(/-0+(?=\d)/, "-");
  const used = new Set(given.retired.map(number));
  const lost: { from: string; line: number }[] = [];
  const kept: string[] = [];
  const lines = text.split("\n").map((l, line) => {
    const m = /^- \*\*([A-Z][A-Z0-9]{1,9})-(\d+)\*\*/.exec(l);
    if (!m) return l;
    const id = `${m[1]}-${m[2]}`;
    if (!used.has(number(id))) { used.add(number(id)); kept.push(id); return l; }
    lost.push({ from: id, line });
    return l.replace(`**${id}**`, `**${m[1]}**`);
  });
  const numbered = numberRequirements(lines.join("\n"), given);
  const now = numbered.split("\n");
  return { text: `${numbered.trim()}\n`, kept, renumbered: lost.map(({ from, line }) => ({ from, to: /\*\*([^*]+)\*\*/.exec(now[line])![1] })) };
}
export const requirementCount = (text: string): number => readRequirements(text).length;

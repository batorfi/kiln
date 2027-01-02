// r70 T003, T028 (FR-010, FR-026, FR-027): what a page of the documentation may not have. The tests use it, and a release is not made with such a page.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parse } from "yaml";
import { notKnown } from "../packages/cli/src/help.ts";
import { usageOf } from "../packages/cli/src/usage-lines.ts";

export const SITE = join(import.meta.dirname, "../../docs/site"), TYPES = ["Explanation", "Guide", "Tutorial", "Story", "Reference"];
/** The pages below a folder, without those that only the website uses. */
export const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^_|^assets$/.test(e.name) ? [] : files(join(dir, e.name))) : e.name.endsWith(".md") && !e.name.startsWith("_") ? [join(dir, e.name)] : []));
const words = (line: string): string[] => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]!);
/** The name that the website gives a heading. */
export const nameOf = (h: string): string => h.toLowerCase().replace(/[^\w\- ]/g, "").trim().replaceAll(" ", "-");
export interface Page { at: string; text: string }

/** Everything that is wrong with one page, in words. `titles`: the titles of all pages. */
export function wrong({ at, text }: Page, titles: string[]): string[] {
  const out: string[] = [], m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text); if (!m) return ["it has no fields at its head"];
  const f = parse(m[1]!) as Record<string, unknown>, body = m[2]!, plain = body.replace(/```[\s\S]*?```/g, ""), first = at === "index.md";
  for (const k of ["type", "title", "description", "nav_order", "tags"]) if (f[k] === undefined) out.push(`it has no ${k}`); if (!TYPES.includes(String(f.type))) out.push(`there is no type ${String(f.type)}`); if (String(f.description).length > 180) out.push("its description is too long");
  if (at.includes("/")) { if (!titles.includes(String(f.parent))) out.push(`there is no part ${String(f.parent)}`); if (!Number.isInteger(f.minutes)) out.push("it does not say how long it takes"); if (!["draft", "stable"].includes(String(f.status))) out.push("it does not say whether it is settled"); } if (f.before !== undefined && !titles.includes(String(f.before))) out.push(`there is no page ${String(f.before)} to read before`);
  if (!first) { if (/\{\{|\{%/.test(body)) out.push("the website would take a part of it for its own"); if (!body.includes(`\n# ${String(f.title)}\n`)) out.push("its heading is not its title"); }
  for (const [, picture, to] of plain.matchAll(/(!?)\[(?:[^\]]*)\]\(([^)\s]+)\)/g)) { if (/^https:/.test(to!)) continue; if (/^http:/.test(to!)) { out.push(`${to} is not protected`); continue; } const [file, part] = to!.split("#"), there = file ? join(SITE, dirname(at), file) : join(SITE, at);
    if (!existsSync(there)) out.push(`${to} leads nowhere`); else if (part && ![...readFileSync(there, "utf8").matchAll(/^#+ (.+)$/gm)].some((h) => nameOf(h[1]!) === part)) out.push(`${to}: the page has no such part`); }
  for (const [, alt] of plain.matchAll(/!\[([^\]]*)\]/g)) if (alt!.length < 40) out.push("a picture is not told in words");
  if (/^\*\*(Careful|Invented|What this shows)/m.test(body)) out.push("a callout is no quotation, so it has no colour");
  const lines = [...[...body.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap((x) => x[1]!.trim().split("\n")), ...[...plain.matchAll(/`(kiln [^`\n]+)`/g)].map((x) => x[1]!)].filter((l) => l.startsWith("kiln "));
  // help is asked for of every command
  for (const l of lines) { const [, ...b] = words(l), a = (b[0] === "help" ? b.slice(1) : b).filter((x) => x !== "--help"); if (l === "kiln --version" || a.length === 0) continue; const usage = notKnown(a) === null ? usageOf(a.filter((x) => !x.startsWith("-"))) : null; if (!usage) { out.push(`there is no "${l}"`); continue; } for (const o of a.filter((x) => x.startsWith("--"))) if (!usage.includes(o)) out.push(`"${l}": there is no ${o}`); }
  const used = new Set([...plain.replace(/^\[\^[^\]]+\]:.*$/gm, "").matchAll(/\[\^([\w-]+)\]/g)].map((x) => x[1]!)), told = new Set([...body.matchAll(/^\[\^([\w-]+)\]:/gm)].map((x) => x[1]!)), named = new Map(((f.sources ?? []) as { id: string; resource: string }[]).map((s) => [s.id, s.resource]));
  for (const id of new Set([...used, ...told, ...named.keys()])) if (!used.has(id) || !told.has(id) || !named.has(id)) out.push(`the source ${id} is not at all three places: in the text, below it, and at its head`); else if (!body.split("\n").some((l) => l.startsWith(`[^${id}]:`) && l.includes(named.get(id)!))) out.push(`the source ${id} has another address below the text`);
  if (/\/Users\/|\bsk-[a-z]+-|[\w.]+@[\w-]+\.(?:com|org|net)/.test(text)) out.push("it holds something private"); return out;
}
export const pagesIn = (site: string): Page[] => files(site).map((p) => ({ at: relative(site, p), text: readFileSync(p, "utf8") }));
export const fieldsOf = (text: string): Record<string, unknown> => parse(/^---\n([\s\S]*?)\n---/.exec(text)![1]!) as Record<string, unknown>;
/** Everything that is wrong with all pages of this repository. */
export function faults(): string[] { const pages = pagesIn(SITE), titles = pages.map((p) => String(fieldsOf(p.text).title)); return pages.flatMap((p) => wrong(p, titles).map((w) => `${p.at}: ${w}`)); }

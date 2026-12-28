// r56 (specs/042-knowledge-on-the-web, research R1): what of a knowledge base stays on this machine. A page is restricted when it is marked, or when a source it names is. In `record`, so that `workers`, which sends the requests, asks
// it by itself: a rule that each caller has to remember is forgotten by the next one. Until 2026-12-24 nothing held a restricted page back from a keeper whose model runs elsewhere.
import { existsSync, realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { parse as parseYaml } from "yaml";

interface Front { restricted: boolean; sources: string[] }
/** What a page says of itself. Front matter that does not end cannot be read, and then nobody can say that the page may leave. */
function frontOf(text: string): Front {
  const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!/^---[ \t]*\n/.test(t)) return { restricted: false, sources: [] };
  const block = /^---[ \t]*\n([\s\S]*?)(?:^|\n)---[ \t]*(?:\n|$)/.exec(t)?.[1];
  if (block === undefined) return { restricted: true, sources: [] };
  let data: unknown;
  try { data = parseYaml(block); } catch { return { restricted: /^\s*["']?restricted["']?\s*:(?!\s*["']?(?:false|no)["']?\s*$)/im.test(block), sources: [...(/^sources:\s*\[(.*)\]\s*$/m.exec(block)?.[1] ?? "").split(",")].map(nameOf).filter(Boolean) }; }
  const d = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  const mark = Object.entries(d).find(([k]) => k.toLowerCase() === "restricted")?.[1];
  const open = mark === undefined || mark === null || mark === false || (typeof mark === "string" && /^(?:false|no|)$/i.test(mark.trim()));
  // `[[page]]` without quotes is a list in a list to YAML
  return { restricted: !open, sources: [d.sources ?? []].flat(3).filter((x): x is string => typeof x === "string").map(nameOf).filter(Boolean) };
}
/** The name a link means, however it is written: `[[a|b]]`, `pages/a.md`, `"a"`. */
const nameOf = (link: string): string => link.trim().replace(/^["']|["']$/g, "").replace(/^\[\[|\]\]$/g, "").split(/[|#]/)[0].trim().replace(/\.md$/i, "").split("/").at(-1)!.toLowerCase();
export const isMarkedRestricted = (text: string): boolean => frontOf(text).restricted;

export interface Restricted { /** Paths inside the knowledge base. */ paths: Set<string>; /** Their names and titles, in small letters. */ names: Set<string>; /** Of a page that is not marked itself: the page that closed it. */ because: Map<string, string> }
const NOTES = new Set(["index.md", "log.md"]);
/** All that is restricted in a knowledge base, read from its files now. */
export async function restrictedIn(vault: string): Promise<Restricted> {
  const found = await readdir(vault, { recursive: true, withFileTypes: true }).catch(() => []);
  const paths = found.filter((e) => e.isFile() && /\.md$/i.test(e.name)).map((e) => relative(vault, join(e.parentPath, e.name)).split(sep).join("/")).filter((p) => !p.split("/").some((x) => x.startsWith(".")) && !NOTES.has(basename(p)) && basename(p) !== "AGENTS.md");
  const pages = new Map<string, Front & { text: string }>();
  for (let i = 0; i < paths.length; i += 64) await Promise.all(paths.slice(i, i + 64).map(async (p) => { const text = await readFile(join(vault, p), "utf8").catch(() => null); pages.set(p, text === null ? { restricted: true, sources: [], text: "" } : { ...frontOf(text), text }); }));
  const byName = Map.groupBy(pages.keys(), nameOf), closed = new Set([...pages].filter(([, f]) => f.restricted).map(([p]) => p));
  const because = new Map<string, string>();
  for (let grew = closed.size > 0; grew; ) {
    grew = false;
    for (const [p, f] of pages) if (!closed.has(p)) { const by = f.sources.flatMap((s) => byName.get(s) ?? []).find((x) => closed.has(x)); if (by !== undefined) { closed.add(p); because.set(p, by); grew = true; } }
  }
  // the material a restricted page was made from. It does not close other pages made from it: they were written to be open
  for (const p of [...closed]) for (const link of [...pages.get(p)!.sources, ...[...pages.get(p)!.text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => nameOf(m[1]))]) for (const x of byName.get(link) ?? []) if (x.startsWith("raw/") && !closed.has(x)) { closed.add(x); because.set(x, p); }
  const titles = [...closed].flatMap((p) => { const t = pages.get(p)!.text, h = /^#\s+(.+?)\s*$/m.exec(t)?.[1] ?? /^title:\s*["']?(.+?)["']?\s*$/m.exec(t)?.[1]; return h ? [h.toLowerCase()] : []; });
  return { paths: closed, names: new Set([...[...closed].map(nameOf), ...titles]), because };
}

const real = (abs: string): string => { try { return realpathSync.native(abs); } catch { const up = dirname(abs); return up === abs ? abs : join(real(up), basename(abs)); } };
/** The knowledge base a file is in: the nearest folder above it with an index beside its pages or sources. */
export function vaultOf(abs: string): { vault: string; path: string } | null {
  const at = real(abs);
  for (let dir = dirname(at); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "index.md")) && (existsSync(join(dir, "pages")) || existsSync(join(dir, "raw")))) return { vault: dir, path: relative(dir, at).split(sep).join("/") };
    if (dirname(dir) === dir) return null;
  }
}

/** Whether a text names something restricted. */
export function speaksOf(r: Pick<Restricted, "names">): (text: string) => boolean {
  const names = [...r.names].map((n) => new RegExp(`(?<![\\p{L}\\p{N}_-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_-])`, "iu"));
  return (text) => names.some((n) => n.test(text));
}
/** Which lines of an index or a log speak of something restricted, with what is indented below them. */
function closedLines(lines: string[], r: Restricted): boolean[] {
  const closed = speaksOf(r);
  const deep = (l: string): number => /^\s*/.exec(l)![0].length;
  let under = -1;
  return lines.map((l) => {
    if (under >= 0 && l.trim() !== "" && deep(l) > under) return true;
    under = closed(l) ? deep(l) : -1;
    return under >= 0;
  });
}
export const WITHHELD = "withheld: this is marked restricted, or rests on something that is. It stays on this machine, and you run elsewhere. Go on without it, and do not write about it";

/** Asks once for each knowledge base, for as long as one request is put together. */
export function gatekeeper(): {
  /** What a model elsewhere may see of a file: its text, or null. */
  seen(abs: string, text: string): Promise<string | null>;
  /** What becomes of the file when such a model writes it: nothing, because it never saw what is there, or its text with the lines it was not shown. */
  written(abs: string, text: string): Promise<string | null>;
} {
  const known = new Map<string, Promise<Restricted>>();
  const of = (vault: string): Promise<Restricted> => { let r = known.get(vault); if (!r) known.set(vault, (r = restrictedIn(vault))); return r; };
  return {
    async seen(abs, text) {
      const at = vaultOf(abs);
      if (!at) return text;
      if (!NOTES.has(at.path) && isMarkedRestricted(text)) return null; // it was, when it was read
      const r = await of(at.vault);
      if (r.paths.has(at.path)) return null;
      if (!NOTES.has(at.path) || r.names.size === 0) return text;
      const lines = text.split("\n"), out = closedLines(lines, r);
      return lines.filter((_, i) => !out[i]).join("\n");
    },
    async written(abs, text) {
      const at = vaultOf(abs);
      if (!at) return text;
      const r = await of(at.vault);
      if (r.paths.has(at.path)) return null;
      if (!NOTES.has(at.path) || r.names.size === 0) return text;
      const was = ((await readFile(real(abs), "utf8").catch(() => "")) || "").split("\n"), out = closedLines(was, r), now = text.split("\n");
      let before: string | undefined;
      was.forEach((l, i) => {
        if (!out[i]) { if (l.trim() !== "") before = l; return; }
        if (now.includes(l)) { before = l; return; }
        const after = before === undefined ? -1 : now.lastIndexOf(before);
        if (after >= 0) now.splice(after + 1, 0, l); else if (now.at(-1) === "") now.splice(-1, 0, l); else now.push(l);
        before = l;
      });
      return now.join("\n");
    },
  };
}

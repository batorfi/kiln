// r43 T041 (FR-027, research.md R11): what a person corrected on a page. Each correction is a file of its own in the knowledge base (`raw/corrections/`), and every write of the page puts it back: on top, as *from a person*, with the
// statement it replaces struck out wherever that still stands. So a later scan cannot take it away, and a disagreement between the scan and the person is visible on the page.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { readVaultFile } from "#knowledge/vault.ts";

export interface Correction { id: string; /** Relative to the knowledge base. */ page: string; replaces: string; text: string; by: string; at: string }
export const correctionSlug = (id: string): string => `corrections/${id}`;

export async function readCorrections(vaultPath: string, page?: string): Promise<Correction[]> {
  const names = await readdir(join(vaultPath, "raw", "corrections")).catch(() => [] as string[]);
  const all = await Promise.all(names.filter((n) => n.endsWith(".md") && !n.startsWith(".")).map(async (n) => JSON.parse((await readVaultFile(vaultPath, `raw/corrections/${n}`))!) as Correction));
  return inForce(all.filter((c) => page === undefined || c.page === page).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1)));
}
/** In order of time. A correction that a later one replaces no longer counts. */
const inForce = (all: Correction[]): Correction[] => all.filter((c, i) => !all.slice(i + 1).some((later) => later.page === c.page && c.text.includes(later.replaces)));

const working = new Map<string, Promise<unknown>>();
/** One change to a knowledge base at a time in this process: a page that a scan writes and a correction a person makes at that moment do not undo each other. */
export function alone<T>(vaultPath: string, change: () => Promise<T>): Promise<T> {
  const p = (working.get(vaultPath) ?? Promise.resolve()).then(change, change);
  working.set(vaultPath, p.catch(() => {}));
  return p;
}

const BEGIN = "<!-- corrections -->", END = "<!-- end of corrections -->";
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();
/** The page as it was written, without any correction. */
export function withoutCorrections(text: string, all: Correction[]): string {
  const from = text.indexOf(BEGIN), to = text.indexOf(END);
  let out = from !== -1 && to > from ? text.slice(0, from) + text.slice(to + END.length).replace(/^\n+/, "") : text;
  for (const c of all) out = out.replaceAll(`~~${c.replaces}~~`, () => c.replaces); // a function: `$&` in the text is only text
  return out;
}
/** `text` is a whole page, front matter included. */
export function withCorrections(text: string, all: Correction[]): string {
  if (all.length === 0) return text;
  let body = withoutCorrections(text, all);
  const lines: string[] = [];
  for (const c of all) {
    const front = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(body)?.[0] ?? "", rest = body.slice(front.length), stands = rest.includes(c.replaces);
    if (stands) body = front + rest.replaceAll(c.replaces, () => `~~${c.replaces}~~`);
    lines.push(`> **${oneLine(c.text)}** [from a person]`, `> Corrected by ${c.by} on ${c.at.slice(0, 10)}. ${stands ? "It counts for more than the statement struck out below, which KILN or a model still makes" : `The statement it replaces no longer stands here: "${oneLine(c.replaces)}"`}.`, "");
  }
  const title = /^# .*$/m.exec(body), at = title ? title.index + title[0].length : (/^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(body)?.[0].length ?? 0);
  return `${body.slice(0, at)}\n\n${BEGIN}\n${lines.join("\n").trimEnd()}\n${END}\n\n${body.slice(at).replace(/^\n+/, "")}`;
}

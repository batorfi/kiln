// r56 (FR-026, research R3): what a question to the knowledge base may read: the pages of the bases it names, by the names of the listing. It can only read. A page that is restricted is not sent to a model elsewhere, not even its name,
// and that it was held back is kept, so that the answer can say so.
import { join } from "node:path";
import type { SourceReader } from "#durable/types.ts";
import { likelyIn, likelyPart, listPages, searchIn, type Base, type Entry } from "#knowledge/find.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { pages } from "../sources.ts";
import type { BenchStore } from "../store.ts";

export const HELD = "restricted";
const LISTED = 200, HITS = 15, MOST_FRONT = 8;
export const refOf = (e: Pick<Entry, "scope" | "name">): string => `${e.scope}:${e.name}`;
/** The pages that were read, whole or in part, in the order they were first read. */
export const readBy = (store: BenchStore, sessionId: string): string[] => [...new Set(store.sources(sessionId).map((s) => s.ref.replace(/, lines \d+-\d+$/, "")))];
export const heldFrom = (store: BenchStore, sessionId: string): string[] => store.refusals(sessionId).filter((r) => r.why === HELD).map((r) => r.what);

export interface Shelf { all: Entry[]; closed(e: Entry): boolean }
/** The pages as they are now, and which of them stay on this machine. */
export async function shelfOf(bases: readonly Base[]): Promise<Shelf> {
  const [all, marks] = await Promise.all([listPages(bases), Promise.all(bases.map(async (b) => [b.scope, (await restrictedIn(b.path)).paths] as const))]), of = new Map(marks);
  return { all, closed: (e) => isMarkedRestricted(e.text) || of.get(e.scope)?.has(e.path) === true };
}
interface Keeping { store: BenchStore; sessionId: string; /** The model does not run on this machine. */ elsewhere: boolean; /** Of one part of a page, in signs. */ part?: number }
const material = (ref: string, about: string, text: string, first: number, last: number, more: string): string => `${ref}, lines ${first}-${last}${more}${about ? ` (${about})` : ""}\n<material>\n${text.replaceAll("</material", "<\\/material")}\n</material>`;
function open(k: Keeping, e: Entry, page: number): string {
  const parts = pages(e.text, k.part), p = parts[page - 1], ref = refOf(e);
  if (!p) throw new Refused(`${ref} has ${parts.length} page${parts.length === 1 ? "" : "s"}`);
  k.store.addSource({ sessionId: k.sessionId, type: "page", ref: `${ref}, lines ${p.first}-${p.last}`, text: p.text });
  return material(ref, describePageLabels(readPageLabels(e.text)), p.text, p.first, p.last, parts.length > 1 ? `, page ${page} of ${parts.length}` : "");
}
class Refused extends Error {}

/** The best pages for the question's words, each with the part that has most to do with them, in at most `room` signs. Worked out again in every round, so the same ones as long as the files are. */
export function firstPages(k: Keeping, shelf: Shelf, question: string, room: number): string[] {
  const out: string[] = []; let left = room;
  for (const e of likelyIn(shelf.all, question)) {
    if (k.elsewhere && shelf.closed(e)) { k.store.addRefusal(k.sessionId, refOf(e), HELD); continue; }
    if (out.length === MOST_FRONT || left < 500) continue; // the rest is only looked through for what is held back
    const parts = pages(e.text, k.part), n = likelyPart(parts.map((p) => p.text), question);
    if (parts[n].text.length > left) continue;
    const text = open(k, e, n + 1); left -= text.length; out.push(text);
  }
  return out;
}

export function knowledgeReader(k: Keeping, shelf: () => Promise<Shelf>, over: boolean): SourceReader {
  let now: Promise<Shelf> | undefined;
  const run = async (tool: string, a: Record<string, unknown>): Promise<string> => {
    if (over) throw new Refused("you have read enough: answer now with what you have");
    const { all, closed } = await (now ??= shelf()), stays = (e: Entry): boolean => k.elsewhere && closed(e), here = all.filter((e) => a.scope === undefined || e.scope === a.scope);
    if (tool === "list-sources") {
      const names = here.filter((e) => !stays(e)).map(refOf).filter((n) => typeof a.prefix !== "string" || n.startsWith(a.prefix) || n.slice(n.indexOf(":") + 1).startsWith(a.prefix));
      return names.length === 0 ? "there are no such pages" : names.slice(0, LISTED).join("\n") + (names.length > LISTED ? `\n… and ${names.length - LISTED} more: use a prefix or search-sources` : "");
    }
    if (tool === "search-sources") {
      const words = String(a.query ?? ""), found = searchIn(here, words, here.length).hits.map((h) => ({ e: h.entry, around: h.around.map((x) => x.text) })), hits = found.length > 0 ? found : likelyIn(here, words).map((e) => ({ e, around: [] as string[] }));
      for (const h of hits) if (stays(h.e)) k.store.addRefusal(k.sessionId, refOf(h.e), HELD);
      const open = hits.filter((h) => !stays(h.e));
      return open.length === 0 ? "no page has these words" : `${open.slice(0, HITS).map((h) => [`${refOf(h.e)}: ${h.e.title}`, ...h.around.map((x) => `  ${x}`)].join("\n")).join("\n")}${open.length > HITS ? `\n… and ${open.length - HITS} more pages` : ""}\n(read-source a name before you cite it)`;
    }
    if (tool !== "read-source") throw new Refused("there is no such tool");
    const ref = String(a.ref ?? "").replace(/^\[\[|\]\]$/g, "").trim(), e = all.find((x) => refOf(x) === ref) ?? one(all.filter((x) => x.name === ref));
    if (e && stays(e)) k.store.addRefusal(k.sessionId, refOf(e), HELD);
    if (!e || stays(e)) throw new Refused(`there is no page "${ref.slice(0, 120)}": use a name from list-sources or search-sources`); // the same words for both: that there is such a page stays here too
    const page = a.page === undefined ? 1 : Number(a.page);
    if (!Number.isInteger(page) || page < 1) throw new Refused("pages are numbered from 1");
    return open(k, e, page);
  };
  return {
    async call(tool, args, signal) {
      try { return { content: await run(tool, args), isError: false }; } catch (e) {
        if (signal.aborted) throw e;
        return { content: `${tool}: ${e instanceof Refused ? e.message : "it could not be read"}`, isError: true };
      }
    },
  };
}
const one = <T>(xs: T[]): T | undefined => (xs.length === 1 ? xs[0] : undefined);
/** Where the shared knowledge of a team is, below a workshop's host folder. */
export const teamKnowledge = (hostDir: string): string => join(hostDir, "team-space", "knowledge");

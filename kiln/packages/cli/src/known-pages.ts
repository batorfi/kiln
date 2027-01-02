// r70: what the knowledge bases say about a feature, for the step that gathers what is known before the concept. Found by words on this machine, without a model. Until 2027-01-02 no agent at a gate was given anything of what its factory had written down.
import type { KnownPage } from "#durable/types.ts";
import { pages } from "#bench/sources.ts";
import { shelfOf } from "#bench/knowledge/reader.ts";
import { likelyIn, likelyPart, telling, type Base, type Entry } from "#knowledge/find.ts";
import { withoutRelated } from "#knowledge/related/section.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";

/** Few pages, and short ones: the step has to read the project beside them. In signs. */
export const MOST_KNOWN = 4, ROOM = 12_000, PART = 4_000;
const FRONT = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
/** One common word proves nothing: a page has to share two words that say something, or all when there is only one. */
function fits(e: Entry, words: ReadonlySet<string>): boolean { const has = new Set(telling(`${e.title} ${e.text.replace(FRONT, "")}`)); return [...words].filter((w) => has.has(w)).length >= Math.min(2, words.size); }
/** `elsewhere`: the model of the step does not run on this machine, so what is restricted stays here, and not even its name is told. */
export async function knownFor(bases: readonly Base[], o: { feature: string; words: string; elsewhere: boolean }): Promise<KnownPage[]> {
  const words = new Set(telling(o.words)); if (bases.length === 0 || words.size === 0) return [];
  const shelf = await shelfOf(bases), out: KnownPage[] = []; let room = ROOM;
  // what KILN writes about this very feature says nothing that the step does not know
  const mine = (e: Entry): boolean => e.scope === "factory" && (e.name === o.feature || e.name.startsWith(`${o.feature}-`));
  for (const e of likelyIn(shelf.all.filter((x) => !mine(x) && !(o.elsewhere && shelf.closed(x))), o.words)) {
    if (out.length === MOST_KNOWN) break; if (!fits(e, words)) continue;
    const parts = pages(withoutRelated(e.text).replace(FRONT, ""), PART).map((p) => p.text), text = parts[likelyPart(parts, o.words)]?.trim() ?? ""; if (text === "" || text.length > room) continue;
    room -= text.length; out.push({ name: `${e.scope}:${e.name}`, title: e.title, says: describePageLabels(readPageLabels(e.text)), text, ...(parts.length > 1 ? { cut: true as const } : {}) });
  }
  return out;
}

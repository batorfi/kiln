// r54 T034 (FR-031): whether a text that somebody fed repeats a restricted page. An item has no list of sources, as a note has: it can be copied from anywhere. So its words are compared with those of the restricted pages.
// Ten words that follow each other are enough. A page in other words is not found; that is what the look before sharing is for.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";

const RUN = 10;
const wordsOf = (t: string): string[] => t.replace(/^\uFEFF?---\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
function runsOf(t: string): Set<string> { const w = wordsOf(t), out = new Set<string>(); for (let i = 0; i + RUN <= w.length; i++) out.add(w.slice(i, i + RUN).join(" ")); return out; }
/** The page it repeats, by its name, or null. `page`: where it was fed. */
export async function wordsOfRestricted(vaults: readonly string[], text: string, page: string | null): Promise<string | null> {
  if (isMarkedRestricted(text)) return "a page that is marked as restricted";
  const runs = runsOf(text), whole = wordsOf(text).join(" "), on = page?.toLowerCase().split(" — ").at(-1)!.trim();
  for (const vault of vaults) {
    const { paths, names } = await restrictedIn(vault);
    if (on !== undefined && names.has(on)) return page;
    for (const p of paths) {
      const words = wordsOf(await readFile(join(vault, p), "utf8").catch(() => "")), name = p.split("/").at(-1)!.replace(/\.md$/i, "");
      for (let i = 0; i + RUN <= words.length; i++) if (runs.has(words.slice(i, i + RUN).join(" "))) return name;
      if (words.length >= 4 && words.length < RUN && ` ${whole} `.includes(` ${words.join(" ")} `)) return name; // a page that is shorter than that, whole
    }
  }
  return null;
}

// r60 (FR-025, research.md R9): whether the lines that a statement cites still stand in a newer commit, at their old place or another. Read from git each time: a page is never changed for it.
import { VIEW_WORDS } from "#knowledge/concepts/links.ts";
import { parsePage, type ConceptPage } from "#knowledge/concepts/page.ts";
import { currentCommit, git } from "./git.ts";
import { passageOf, passageStands } from "./pages.ts";

export type ClaimState = "same" | "changed" | "cannot tell";
export interface CodePlaceRef { ref: string; at: string }
export const placeOf = (ref: string): { file: string; from: number; to: number } | null => { const m = /^(.+):(\d+)(?:-(\d+))?$/.exec(ref); return m ? { file: m[1], from: Number(m[2]), to: Number(m[3] ?? m[2]) } : null; };

/** Asks git once for each file of each commit. */
export function changedSince(code: string, commit: string): (citations: CodePlaceRef[]) => Promise<ClaimState> {
  const known = new Map<string, Promise<boolean>>(), files = new Map<string, Promise<string | null>>();
  const has = (c: string): Promise<boolean> => { let p = known.get(c); if (!p) known.set(c, (p = /^[0-9a-f]{7,64}$/.test(c) ? git(code, ["cat-file", "-e", `${c}^{commit}`]).then(() => true, () => false) : Promise.resolve(false))); return p; };
  const read = (c: string, file: string): Promise<string | null> => { const k = `${c}:${file}`; let p = files.get(k); if (!p) files.set(k, (p = git(code, ["show", "--no-textconv", k]).catch(() => null))); return p; };
  return async (citations) => {
    let unsure = !(await has(commit));
    for (const c of unsure ? [] : citations) {
      const place = placeOf(c.ref);
      if (!place) continue; // a page on the web is no code
      const then = (await has(c.at)) ? await read(c.at, place.file) : null;
      if (then === null) { unsure = true; continue; }
      if (!passageStands(passageOf(place.file, then, place.from, place.to), await read(commit, place.file))) return "changed";
    }
    return unsure ? "cannot tell" : "same";
  };
}

export interface Standing { changed: string[]; cannotTell: string[] }
/** The ideas of an as-is page whose code has changed since it was read. `commit` absent: compared with the repository as it is now. */
export async function standingOf(page: Pick<ConceptPage, "view" | "ideas">, code: string, commit?: string): Promise<Standing> {
  const out: Standing = { changed: [], cannotTell: [] }, read = page.view === "as-is" ? page.ideas.filter((i) => i.origins.some((o) => o.kind === "code")) : [];
  if (read.length === 0) return out;
  const now = commit ?? (await currentCommit(code).catch(() => "")), stateOf = changedSince(code, now);
  for (const i of read) { const s = await stateOf(i.citations); if (s === "changed") out.changed.push(i.id); else if (s === "cannot tell") out.cannotTell.push(i.id); }
  return out;
}
const some = (ids: string[]): string => (ids.length > 6 ? `${ids.slice(0, 6).join(", ")} and ${ids.length - 6} more` : ids.join(", "));
export const describeStanding = (s: Standing): string => [...(s.changed.length > 0 ? [`the code behind ${some(s.changed)} has changed since`] : []), ...(s.cannotTell.length > 0 ? [`it cannot be told whether the code behind ${some(s.cannotTell)} has changed`] : [])].join("; ");
/** Of any page's text, what is to be said wherever it is cited: "as it is; the code behind i3 has changed since". Empty for a page that is no concept. */
export async function sayStanding(text: string, code: string): Promise<string> {
  const page = parsePage(text);
  return page ? [VIEW_WORDS[page.view ?? "to-be"], describeStanding(await standingOf(page, code))].filter(Boolean).join("; ") : "";
}

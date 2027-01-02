// r32 T030 (FR-031, FR-032), and what the person asked for on 2027-01-02: one file tells the users of every version, `RELEASE-NOTES.md` at the top of the repository. The release on GitHub, `kiln update` and the page of the version take their words from it, so they cannot say different things.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "#record/release.ts";
import { NotMade } from "./make.ts";

export const NOTES = join(import.meta.dirname, "../../RELEASE-NOTES.md");
export interface Notes { news: string[]; checks: { name: string; said: string }[]; wrong: string[]; /** Of the versions before: which are not to be used any more, and why. */ withdrawn: Record<string, string>; text: string }
const TELLS = ["Before you update", "New", "Changed", "Put right"], ENDS = ["Checked", "Known to be wrong"], MOST = 30, LONGEST = 300; // what an update shows of it: a longer one would be cut there without a word
export interface Part { version: string; withdrawn: string | null; lists: Record<string, string[]>; text: string }
const newer = (a: string, b: string): number => { const [x, y] = [a, b].map((v) => { const [n, pre] = v.split(/-(.*)/); return { n: n!.split(".").map(Number), pre }; }) as [{ n: number[]; pre?: string }, { n: number[]; pre?: string }]; for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i]! - y.n[i]!; return x.pre === y.pre ? 0 : x.pre === undefined ? 1 : y.pre === undefined ? -1 : x.pre.localeCompare(y.pre, "en", { numeric: true }); };
/** Every version of the file, newest first, and "Next". What is not written as it should be is said, and not guessed. */
export function partsIn(file: string): Part[] {
  const all = file.replace(/<!--[\s\S]*?-->/g, "").split(/^## /m).slice(1).map((s): Part => {
    const [head = "", ...rest] = s.split("\n"), version = head.trim(), body = rest.join("\n").trim(); if (version !== "Next" && !VERSION.test(version)) throw new NotMade(`RELEASE-NOTES.md: "${version}" is no version and not "Next"`);
    const lists: Record<string, string[]> = {}; for (const p of body.split(/^### /m).slice(1)) { const [name = "", ...l] = p.split("\n"); if (![...TELLS, ...ENDS].includes(name.trim())) throw new NotMade(`RELEASE-NOTES.md, ${version}: there is no part "${name.trim()}". There are ${[...TELLS, ...ENDS].join(", ")}`); if (lists[name.trim()]) throw new NotMade(`RELEASE-NOTES.md, ${version}: "${name.trim()}" stands twice`);
      const own = l.map((x) => x.trim()).filter(Boolean), odd = own.find((x) => !x.startsWith("- ")); if (odd !== undefined) throw new NotMade(`RELEASE-NOTES.md, ${version}, ${name.trim()}: "${odd.slice(0, 60)}" is no line of a list`); lists[name.trim()] = own.map((x) => x.slice(2).trim());
      const long = lists[name.trim()]!.find((x) => x.length > LONGEST); if (long) throw new NotMade(`RELEASE-NOTES.md, ${version}: "${long.slice(0, 60)}…" is longer than ${LONGEST} letters`); if (own.length === 0) throw new NotMade(`RELEASE-NOTES.md, ${version}: "${name.trim()}" is empty`); }
    return { version, withdrawn: /^\*\*Withdrawn:\*\* (.+)$/m.exec(body)?.[1]?.trim() ?? null, lists, text: body };
  });
  if (all.filter((p) => p.version === "Next").length !== 1 || all[0]!.version !== "Next") throw new NotMade('RELEASE-NOTES.md begins with "## Next"'); const out = all.slice(1); for (let i = 1; i < out.length; i++) if (newer(out[i - 1]!.version, out[i]!.version) <= 0) throw new NotMade(`RELEASE-NOTES.md: ${out[i]!.version} stands below ${out[i - 1]!.version}. The newest is at the top, and each one stands once`);
  return all;
}
/** What goes with this version. Without what was checked and what is wrong there is no release. */
export function notesOf(version: string, file = readFileSync(NOTES, "utf8")): Notes {
  const all = partsIn(file), p = all.find((x) => x.version === version); if (!p || version === "Next") throw new NotMade(`RELEASE-NOTES.md says nothing of ${version} yet. First: npm run release -- notes ${version}`); if (p.withdrawn !== null) throw new NotMade(`RELEASE-NOTES.md says that ${version} was withdrawn`);
  const news = TELLS.flatMap((t) => (p.lists[t] ?? []).map((l) => (t === "Before you update" ? `${t}: ${l}` : l))); if (news.length === 0) throw new NotMade(`RELEASE-NOTES.md does not say what ${version} brings`); for (const e of ENDS) if (!p.lists[e]) throw new NotMade(`RELEASE-NOTES.md, ${version}: the part "${e}" is missing`);
  if (news.length > MOST || p.lists[ENDS[1]!]!.length > MOST) throw new NotMade(`RELEASE-NOTES.md, ${version}: more than ${MOST} lines. Nobody reads them`);
  return { news, wrong: p.lists[ENDS[1]!]!, withdrawn: Object.fromEntries(all.flatMap((x) => (x.withdrawn === null ? [] : [[x.version, x.withdrawn]]))), text: p.text.replace(/^### /gm, "## "), checks: p.lists[ENDS[0]!]!.map((l) => { const i = l.indexOf(": "); if (i < 1 || /@|TODO/.test(l)) throw new NotMade(`RELEASE-NOTES.md, ${version}: "${l}" does not say what came of it, as in "Crash tests: 190 passed"`); return { name: l.slice(0, i), said: l.slice(i + 2) }; }) };
}
/** "Next" becomes this version, and an empty one begins. What is still to be said stands there as a question. */
export function nextBecomes(version: string, file: string): string {
  if (!VERSION.test(version)) throw new NotMade(`"${version}" is no number of a release, such as 0.1.2`); const all = partsIn(file), next = all[0]!, last = all[1]; if (Object.keys(next.lists).length === 0) throw new NotMade('there is nothing under "Next", so there is nothing to release'); if (last && newer(version, last.version) <= 0) throw new NotMade(`${last.version} is there already, and ${version} is not newer`);
  const at = file.search(/^## Next$/m), end = at + "## Next".length, rest = file.slice(end), stop = rest.search(/^## /m), body = (stop < 0 ? rest : rest.slice(0, stop)).trim(), after = stop < 0 ? "" : rest.slice(stop), asked = ENDS.filter((e) => !next.lists[e]).map((e) => `### ${e}\n- ${e === "Checked" ? "Whole suite: TODO" : "TODO"}`).join("\n\n");
  return `${file.slice(0, end)}\n\nNothing yet.\n\n## ${version}\n\n${body}${asked ? `\n\n${asked}` : ""}\n\n${after}`;
}

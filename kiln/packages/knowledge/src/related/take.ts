// r64 (FR-010, research R6): taking back an addition takes its relations with it. Which lines go is worked out here, beside the files; `take-back.ts` puts them into its one plan and its one commit.
import type { Links } from "../take-back.ts";
import { committedVaultFile, vaultFileAt } from "../vault.ts";
import { seenFrom, type Place } from "./decide.ts";
import { readRelated, withLine, withoutLines, type RelatedLine } from "./section.ts";
import { linkTo, named, viewOf, type View } from "./view.ts";

const nameOfPath = (path: string): string => path.replace(/^pages\//, "").replace(/\.md$/, "");
export function linksToTake(p: Omit<Place, "at">): Links {
  let v: View, back = new Map<string, RelatedLine[]>();
  return {
    first: async (goes, changed, commit) => {
      v = await viewOf(p.vaults, p.scope, p.storeDir); back = new Map();
      const gone = new Set(goes.map(nameOfPath)), later = new Set(changed.map(nameOfPath)), out = new Map<string, string>(), lines = new Map<string, { other: string; line: RelatedLine }[]>();
      for (const d of v.docs.values()) for (const name of d.lines ?? []) {
        const { phrase, other } = seenFrom(d, name);
        if (!gone.has(name) && !gone.has(other) && !later.has(name)) continue; // a page of this addition, one that leads to it, or one that it changed: there a line would count as a later change
        lines.set(name, [...(lines.get(name) ?? []), { other, line: { phrase, link: linkTo(v, other) ?? other, reason: d.reason ?? "" } }]);
      }
      for (const [name, all] of lines) {
        const path = v.pages.get(name)?.path, was = path && (await committedVaultFile(v.vault, path)); if (!path || !was) continue;
        const then = gone.has(name) || !later.has(name) ? [] : readRelated((await vaultFileAt(v.vault, commit, path)) ?? "").lines.map((l) => named(v, l.link)), mine = all.filter((m) => gone.has(m.other) || !then.includes(m.other)); // a line that was there already with this addition is no later change
        const text = withoutLines(was, (l) => mine.some((m) => named(v, l.link) === m.other), v.read.get(name)?.ended);
        if (text === was) continue;
        out.set(path, text);
        if (!gone.has(name)) back.set(path, mine.filter((m) => !gone.has(m.other)).map((m) => m.line));
      }
      return out;
    },
    then: (path, text) => (back.get(path) ?? []).reduce((t, line) => withLine(t, line)?.text ?? t, text),
  };
}

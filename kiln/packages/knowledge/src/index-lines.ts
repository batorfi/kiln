// The list of all pages, `index.md`. KILN keeps it: a keeper finds out from it what is there already, and did not add its own pages to it.
import { createHash } from "node:crypto";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { linksIn, pageParts } from "./page-parts.ts";
import { commitUnitWork, committedVaultFile, gitWith, inTurn, readVaultFile, writeVaultFile } from "./vault.ts";

/** The list with a line for the page, or null when one names it already. A page that may not leave this machine is there by its name alone. */
export function withIndexLine(index: string, page: string, text: string): string | null {
  const name = page.replace(/^pages\//, "").replace(/\.md$/, "");
  if (index.includes(`[[${name}]]`) || index.includes(`[[${name}|`) || index.includes(`(${page})`) || index.includes(`(${name}.md)`)) return null;
  const title = isMarkedRestricted(text) ? name : /^# (.*)$/m.exec(text)?.[1]?.trim() || name;
  return `${index.replace(/\n*$/, "\n")}${/\n[-*] [^\n]*\n*$/.test(index) ? "" : "\n"}- [[${name}]]: ${title}\n`;
}
export const nameInIndex = (vaultPath: string, page: string): Promise<void> => inTurn(vaultPath, async () => {
  const text = await readVaultFile(vaultPath, page), index = text === undefined ? null : withIndexLine((await readVaultFile(vaultPath, "index.md")) ?? "# Index\n", page, text);
  if (index !== null) await writeVaultFile(vaultPath, "index.md", index);
});

const leaf = (link: string): string => link.split("/").at(-1)!.replace(/\.md$/i, "").toLowerCase();
/** The pages that a list names, by the last part of their name. */
export const namedIn = (index: string): Set<string> => new Set([...linksIn(pageParts(index)), ...[...index.matchAll(/\]\(([^)\s]+\.md)\)/g)].map((m) => m[1])].map(leaf));
/** r66 (FR-020): two factories that wrote at the same moment lost lines of the list before there were turns. Pages that KILN committed and that its list does not name are added, in one commit of their own.
 * What a scan wrote has a list of its own, and concepts have theirs. A line that a person took out stays out, and a list that a person is changing is left alone until the next time. */
export const completeIndex = (vaultPath: string): Promise<{ added: string[]; commit: string | null }> => inTurn(vaultPath, async () => {
  const none = { added: [], commit: null }, ask = async (...a: string[]): Promise<string> => { const r = await gitWith(vaultPath, a); return r.code === 0 ? r.out : ""; };
  const was = await committedVaultFile(vaultPath, "index.md"); if (was === null || was !== (await readVaultFile(vaultPath, "index.md"))) return none;
  const named = namedIn(was), missing = (await ask("ls-tree", "-r", "-z", "--name-only", "HEAD", "pages")).split("\0").filter((p) => /\.md$/i.test(p) && !p.startsWith("pages/codebase/") && !isConceptPath(p) && !named.has(leaf(p)));
  const added: string[] = [], byKiln = async (...a: string[]): Promise<boolean | null> => { const out = await ask("log", "--format=%x01%(trailers:key=kiln-unit,valueonly)", ...a); return out === "" ? null : (out.split("\x01")[1] ?? "").trim() !== ""; };
  let index = was;
  for (const p of missing) {
    const text = await readVaultFile(vaultPath, p), name = p.slice("pages/".length, -3);
    if (text === undefined || !(await byKiln("--diff-filter=A", "-1", "--", p)) || (await byKiln("-1", `-S[[${name}]]`, "--", "index.md")) === false) continue;
    const next = withIndexLine(index, p, text); if (next !== null) { index = next; added.push(p); }
  }
  if (added.length === 0) return none;
  await writeVaultFile(vaultPath, "index.md", index);
  return { added, commit: await commitUnitWork(vaultPath, `index-${createHash("sha256").update(index).digest("hex").slice(0, 16)}`, ["index.md"], `the list of pages: ${added.length} added that were missing`) };
});

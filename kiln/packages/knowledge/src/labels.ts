// r34 T022 (FR-023, FR-060, research.md R11): KILN — never the model — puts a page's labels on it, after the page is written and before its one commit. What a model claimed is replaced.
// The page's earlier labels are read from the last COMMIT, not from the file, so doing this again after a kill gives the same result.
import { lstat, realpath } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { combinePageLabels, readPageLabels, writePageLabels, type Origin, type PageLabels } from "#record/config/page-labels.ts";
import { committedVaultFile, readVaultFile, writeVaultFile } from "./vault.ts";

export interface Stamp {
  labels: PageLabels;
  /** The material may not leave this vault: neither may a page that now contains it. */
  restricted?: boolean;
}
const isPage = (p: string): boolean => /^pages\/(?:[^/\\]+\/)*[^/\\]+\.md$/.test(p) && !p.split("/").includes("..");

/** What each route's pages say of themselves (research.md R11). A promotion's come from its notes; a recorded decision's and a brief's are the person's own. */
export const ROUTE_LABELS = {
  ingest: { origins: ["external"], maturity: "exploratory" },
  /** The digest of a gate a person approved, and the reference page made from the merged code. */
  approved: { origins: ["factory-produced"], maturity: "decided" },
  /** A learning, a filed answer, a scan page, and the digest of a gate that was not approved. */
  factory: { origins: ["factory-produced"], maturity: "exploratory" },
  person: { origins: ["human research"], maturity: "decided" },
} as const satisfies Record<string, { origins: readonly Origin[]; maturity: PageLabels["maturity"] }>;
export const routeLabels = (route: keyof typeof ROUTE_LABELS): PageLabels => ({ origins: [...ROUTE_LABELS[route].origins], maturity: ROUTE_LABELS[route].maturity });
/** For a page KILN writes whole: nothing of an earlier version is left in it, so nothing is combined. */
export const labelled = (text: string, route: keyof typeof ROUTE_LABELS): string => writePageLabels(text, routeLabels(route));

/** A regular file inside this vault: not a link, nor under one that leads out. */
async function ownFile(vaultPath: string, path: string): Promise<boolean> {
  try {
    const [root, folder] = await Promise.all([realpath(vaultPath), realpath(dirname(join(vaultPath, path)))]);
    return (folder === root || folder.startsWith(root + sep)) && (await lstat(join(vaultPath, path))).isFile();
  } catch {
    return false;
  }
}

/** `text` marked `restricted: true` in its front matter. */
export function markRestricted(text: string): string {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!front) return `---\nrestricted: true\n---\n${text}`;
  const kept = front[1].split(/\r?\n/).filter((l) => !/^restricted\s*:/.test(l));
  return `---\n${["restricted: true", ...kept].join("\n")}\n---${text.slice(front[0].length)}`;
}

/** Labels each of `pages` that is a page of this vault. Returns those it labelled. */
export async function stampPages(vaultPath: string, pages: string[], stamp: Stamp): Promise<string[]> {
  const done: string[] = [];
  for (const page of new Set(pages)) {
    if (!isPage(page) || !(await ownFile(vaultPath, page))) continue;
    const text = (await readVaultFile(vaultPath, page))!;
    const before = await committedVaultFile(vaultPath, page);
    const next = writePageLabels(text, before === null ? stamp.labels : combinePageLabels(readPageLabels(before), stamp.labels));
    await writeVaultFile(vaultPath, page, stamp.restricted ? markRestricted(next) : next);
    done.push(page);
  }
  return done;
}

const namesOf = (name: string): string[] => {
  const bare = name.replace(/^\[\[(.*?)(\|.*)?\]\]$/, "$1");
  return [bare, `${bare}.md`, `pages/${bare}`, `pages/${bare}.md`];
};

/** The names a model gave what it wrote, as the paths they have: models leave out the folder or the extension. The vault's own index and log may be among them. A name that is no file here is left out. */
export async function pagePaths(vaultPath: string, names: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const name of names) {
    for (const p of namesOf(name)) {
      if (!(isPage(p) || p === "index.md" || p === "log.md") || !(await ownFile(vaultPath, p))) continue;
      out.push(p);
      break;
    }
  }
  return [...new Set(out)];
}

/** The labels a page has in the last COMMIT — so a claim a model left in the working copy is never shown. `null`: not labelled, or no such page. A factory's copy of a workshop page counts. */
export async function committedLabels(vaultPath: string, name: string): Promise<PageLabels | null> {
  for (const p of namesOf(name)) {
    if (!isPage(p.replace(/^workshop\//, ""))) continue;
    const text = await committedVaultFile(vaultPath, p);
    if (text !== null) return readPageLabels(text);
  }
  return null;
}

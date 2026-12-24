// r59 (research.md R5, R20, R21): the concept set as it is in force — read from the commits the factory's record names, never from the files on disk — and what KILN writes from it: the map, and the
// set's lines in the vault's index.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { inForce, readConcepts, type Snapshot } from "#durable/concept/documents.ts";
import { CONCEPT_MAP, conceptPage, draftPage, linkName, pageOfConcept } from "#record/config/concept-paths.ts";
import { restrictedIn } from "#record/config/restricted.ts";
import { committedVaultFile, listVaultFiles, readVaultFile, vaultFileAt, writeVaultFile } from "../vault.ts";
import { parseBlocks } from "./blocks.ts";
import { indexLines, renderMap, withIndexLines, type SetPage } from "./links.ts";
import { parsePage, type ConceptPage } from "./page.ts";

export const asSetPage = (p: ConceptPage, part: SetPage["part"], path: string, status: SetPage["status"]): SetPage => ({ conceptId: p.concept, part, path, status, version: p.version, owner: p.owner, title: p.title, body: p.body, oneSentence: p.oneSentence, ...(p.view ? { view: p.view } : {}), ...(p.departsFrom ? { departsFrom: p.departsFrom } : {}) });

/** One version of a concept, as it was approved. A brief from before concepts existed has no commit on record: its page is read as last committed. */
export async function versionText(vault: string, path: string, commit: string): Promise<string | null> {
  return commit ? vaultFileAt(vault, commit, path) : committedVaultFile(vault, path);
}
/** r56 (R1): the set as a model may be told of it. A concept can be worked on with a model elsewhere, so what is restricted is not among what it is told, wherever that model runs. */
export const openSet = async (vault: string, read: Snapshot): Promise<SetPage[]> => { const [set, closed] = await Promise.all([loadSet(vault, read), restrictedIn(vault)]); return set.filter((p) => !closed.paths.has(p.path)); };
export async function loadSet(vault: string, read: Snapshot): Promise<SetPage[]> {
  const out: SetPage[] = [];
  for (const c of await readConcepts(read)) {
    const v = inForce(c);
    if (v?.page && !c.sharedDraft) continue; // it stands on another concept's page, which is here already
    const add = (text: string | null, path: string, status: SetPage["status"]): void => {
      if (text === null) return; // another vault's concept, or one whose history was removed
      const page = parsePage(text), view = page?.view ?? c.view;
      const own = page ?? { title: parseBlocks(text).title || linkName(c.conceptId), body: text.replace(/^---\n[\s\S]*?\n---\n/, "").trim(), oneSentence: "" };
      out.push({ conceptId: c.conceptId, part: c.part, path, status, version: v?.version ?? 0, owner: c.owner, title: own.title, body: own.body, oneSentence: own.oneSentence, ...(view ? { view } : {}), ...(page?.departsFrom ? { departsFrom: page.departsFrom } : {}) });
    };
    if (v && !v.page) { const path = pageOfConcept({ ...c, id: c.conceptId }); add(await versionText(vault, path, v.commit), path, "approved"); }
    if (c.sharedDraft) { const path = draftPage(c.conceptId, v !== undefined); add(await vaultFileAt(vault, c.sharedDraft.commit, path), path, "draft"); }
  }
  return out;
}

export async function writePage(vault: string, path: string, text: string): Promise<void> {
  await mkdir(dirname(join(vault, path)), { recursive: true });
  await writeVaultFile(vault, path, text);
}
/** Writes the map and the index for this set. Returns the files that say something new. */
export async function writeOverview(vault: string, set: SetPage[]): Promise<string[]> {
  const changed: string[] = [];
  const index = (await readVaultFile(vault, "index.md")) ?? "# Index\n";
  for (const [path, before, after] of [[CONCEPT_MAP, await readVaultFile(vault, CONCEPT_MAP), renderMap(set)], ["index.md", index, withIndexLines(index, indexLines(set))]] as const) {
    if (before === after) continue;
    await writePage(vault, path, after);
    changed.push(path);
  }
  return changed;
}
/** After a keeper's work: its index says of the concept set what the record says. A vault without concepts is left alone. */
export async function restoreConcepts(vault: string, read: Snapshot): Promise<void> {
  const set = await loadSet(vault, read);
  if (set.length > 0) await writeOverview(vault, set);
}

const leaf = (path: string): string => path.split("/").at(-1)!.replace(/\.md$/, "");
/** Every page of the vault by the name a link uses, and the file that already has this concept's name, if another has. */
export async function namesInVault(vault: string, conceptId: string, part: SetPage["part"], view?: "as-is"): Promise<{ names: string[]; takenBy?: string }> {
  const { raw, pages } = await listVaultFiles(vault);
  const files = [...raw.map((r) => `raw/${r}`), ...pages.map((p) => `pages/${p}`)].filter((f) => f.endsWith(".md"));
  const own = [conceptPage(conceptId, part, view), draftPage(conceptId, false), draftPage(conceptId, true)];
  const wanted = [linkName(conceptId), `${linkName(conceptId)}-draft`].map((n) => n.toLowerCase());
  const reserved = part === "doc" && ["concept-map", "product-brief", "index", "log", "agents"].includes(conceptId) ? "a page KILN writes" : undefined;
  const takenBy = reserved ?? files.find((f) => !own.includes(f) && wanted.includes(leaf(f).toLowerCase()));
  return { names: files.map(leaf), ...(takenBy ? { takenBy } : {}) };
}

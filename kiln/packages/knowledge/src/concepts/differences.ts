// r60 T045 (research.md R13): the page of a difference — the sentence, the code and, once a person decided, what they said. KILN writes it; it is under `pages/concept/`, which no model's tool may change. It never
// changes a concept's page. The record has the ids and the state; here are the words.
import type { Difference } from "#durable/concept/differences.ts";
import { DIFFERENCE_FOLDER } from "#record/config/concept-paths.ts";
import { commitUnitWork, ensureVault, readVaultFile, inTurn } from "../vault.ts";
import { VIEW_WORDS } from "./links.ts";
import { writePage } from "./set.ts";

export interface DifferenceWords { /** By concept and idea: `capture#i4`. The page's own words. */ sentences: Record<string, string>; quote: string; /** The model's one sentence. */ why: string }
export const differencePage = (id: string): string => `${DIFFERENCE_FOLDER}${id}.md`;
const DECISION = "## Decision";
const fence = (text: string): string => "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
const line = (text: string): string => text.replace(/\s+/g, " ").trim();

export function renderDifference(d: Pick<Difference, "id" | "concepts" | "places" | "commit" | "feature">, w: DifferenceWords): string {
  const f = fence(w.quote), [p] = d.places;
  return [
    "---", "type: concept-difference", `difference: ${d.id}`, `feature: ${JSON.stringify(d.feature)}`, `commit: ${d.commit.slice(0, 12)}`, "status: open", "---", `# Difference ${d.id}`, "",
    "*Inferred: a model compared merged code with the concept. KILN checked that both passages exist, and not that they contradict each other.*", "",
    "## The concept says", "", ...d.concepts.flatMap((c) => c.ideas.flatMap((i) => [`> ${line(w.sentences[`${c.id}#${i.id}`] ?? "")}`, "", `[[${c.id}]], version ${c.version}, idea ${i.id} (${VIEW_WORDS[c.view ?? "to-be"]})`, ""])),
    "## The code has", "", `${p.file}:${p.from}${p.to === p.from ? "" : `-${p.to}`}, at ${d.commit.slice(0, 12)}`, "", f, w.quote, f, "", "## Why this may be a difference", "", line(w.why) || "The model gave no reason.", "",
  ].join("\n");
}
export interface Decided { how: "revise" | "propose" | "accept"; by: string; day: string; reason: string }
const HOW = { revise: "The concept is to be revised.", propose: "A feature that changes the code was proposed.", accept: "The difference stays as it is." };
/** The page with a person's decision under it. Doing it again gives the same page. */
export function withDecision(text: string, d: Decided): string {
  const at = text.indexOf(`\n${DECISION}\n`), before = (at === -1 ? text : text.slice(0, at)).trimEnd();
  return `${before.replace(/^status: .*$/m, "status: resolved")}\n\n${DECISION}\n\n${HOW[d.how]} ${d.by}, ${d.day}.${d.reason === "" ? "" : `\n\n${d.reason.trim()}`}\n`;
}
/** Of a page: the first sentence of the concept, the code and the reason, for a list. */
export function wordsOn(text: string): { sentence: string; why: string } {
  return { sentence: /^> (.*)$/m.exec(text)?.[1] ?? "", why: /## Why this may be a difference\n\n(.*)$/m.exec(text)?.[1] ?? "" };
}
export const readDifferencePage = (vault: string, id: string): Promise<string | undefined> => readVaultFile(vault, differencePage(id));
/** One commit of the vault for all of them; the same `unit` again is the commit that was made. */
export async function writeDifferences(vault: string, unit: string, pages: { id: string; text: string }[], summary: string): Promise<void> {
  if (pages.length === 0) return;
  await ensureVault(vault);
  await inTurn(vault, async () => {
    for (const p of pages) await writePage(vault, differencePage(p.id), p.text);
    await commitUnitWork(vault, unit, pages.map((p) => differencePage(p.id)), summary);
  });
}

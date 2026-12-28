// r56 (FR-010 to FR-013, research R5): what is to be said of a page wherever it is named: on the screen, among hits, in an answer, in a gate brief and in the terminal. One judgement, read from the files each time.
// What `scan` can tell (pages of a scan, concepts) comes in as `judges`, because this package may not import it.
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { WikiFindingDocData } from "#durable/types.ts";
import { isMarkedRestricted, restrictedIn } from "#record/config/restricted.ts";
import { currentCommit } from "./code.ts";
import { readPageLabels } from "#record/config/page-labels.ts";
import { driftOf, dueText } from "./lint.ts";
import { committedVaultFile, lastPageCommits, listVaultFiles } from "./vault.ts";

export type FlagName = "restricted" | "drifted" | "due" | "contradicted" | "orphaned";
/** Only what is so, or cannot be told. A page without flags has not been approved by anybody (FR-012). */
export interface Flag { flag: FlagName; state: "yes" | "unknown"; reason: string }
export interface Judges {
  /** Of a page that a scan wrote: undefined when it names no commit. `head` is the repository's commit now. */
  scanned?(page: string, head: string): Promise<{ drifted: boolean; why?: string; unsure?: true } | undefined>;
  /** Of a concept that says how the code is: the ideas whose code changed, and those of which it cannot be told. */
  standing?(text: string): Promise<{ changed: string[]; cannotTell: string[] }>;
}
export interface FlagSources {
  /** The product's repository, or null when there is none here. */
  code: string | null;
  /** Null: they could not be read, and then nobody can say that a page is not contradicted. Left out: not asked. */
  findings?: readonly WikiFindingDocData[] | null;
  reviewAfterDays?: { exploratory: number; validated: number };
  judges?: Judges;
  /** False for a folder without an index of its own, such as the team's: there "no page leads to it" says nothing. */
  linked?: boolean;
  now?: number;
}
export const FLAG_WORDS: Record<FlagName, string> = { restricted: "Restricted", drifted: "Drifted", due: "Due for review", contradicted: "Contradicted", orphaned: "Orphaned" };
export const sayFlag = (f: Flag): string => `${f.state === "unknown" ? `${FLAG_WORDS[f.flag]}: unknown` : FLAG_WORDS[f.flag]} (${f.reason})`;

/** The name that a link means, in small letters: `[[a|b]]`, `[[folder/a#part]]`. */
const linked = (text: string): string[] => [...text.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1].split(/[|#]/)[0].trim().split("/").at(-1)!.replace(/\.md$/i, "").toLowerCase());
const nameOf = (page: string): string => basename(page).replace(/\.md$/i, "").toLowerCase();
const once = <T>(make: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | undefined; return () => (p ??= make()); };

/** For one look at a knowledge base: what concerns all pages is read once, and only when it is asked for. */
export function flagsIn(vault: string, src: FlagSources): { of(page: string): Promise<Flag[]> } {
  const closed = once(() => restrictedIn(vault)), head = once(async () => (src.code === null ? null : await currentCommit(src.code).catch(() => null)));
  const commits = once(async () => new Map((await lastPageCommits(vault)).map((c) => [c.page, c.at]))), days = src.reviewAfterDays ?? { exploratory: 30, validated: 180 };
  async function late(page: string): Promise<string | null> {
    const at = (await commits()).get(page), age = at === undefined ? 0 : ((src.now ?? Date.now()) - at) / 86_400_000;
    return age < Math.min(days.exploratory, days.validated) ? null : dueText(page, readPageLabels((await committedVaultFile(vault, page)) ?? "")?.maturity, age, days);
  }
  // who leads to a name: any page but itself, or the index
  const leading = once(async () => {
    const by = new Map<string, Set<string>>(), files = ["index.md", ...(await listVaultFiles(vault)).pages.filter((p) => /\.md$/i.test(p)).map((p) => `pages/${p}`)];
    for (let i = 0; i < files.length; i += 64) await Promise.all(files.slice(i, i + 64).map(async (f) => { for (const n of linked(await readFile(join(vault, f), "utf8").catch(() => ""))) { let s = by.get(n); if (!s) by.set(n, (s = new Set())); s.add(f); } }));
    return by;
  });
  async function drift(page: string, text: string): Promise<Flag | null> {
    const changed: string[] = [], unsure: string[] = [], now = await head();
    for (const d of await driftOf(page, text, src.code ?? "", now)) (d.unknown ? unsure : changed).push(d.unknown ? `it cannot be told whether ${d.path} has changed since ${d.citedCommit.slice(0, 7)}` : `${d.path} has changed since ${d.citedCommit.slice(0, 7)}`);
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
    if (/^commit: \S+$/m.test(front)) {
      const s = now === null ? undefined : await src.judges?.scanned?.(page, now);
      if (s === undefined) unsure.push("the code it was made from cannot be read here"); else if (s.drifted) (s.unsure ? unsure : changed).push(s.why ?? "the repository has newer commits");
    }
    const st = await src.judges?.standing?.(text);
    if (st && st.changed.length > 0) changed.push(`the code behind ${st.changed.join(", ")} has changed`);
    if (st && st.cannotTell.length > 0) unsure.push(`it cannot be told whether the code behind ${st.cannotTell.join(", ")} has changed`);
    return changed.length > 0 ? { flag: "drifted", state: "yes", reason: changed.join("; ") } : unsure.length > 0 ? { flag: "drifted", state: "unknown", reason: unsure.join("; ") } : null;
  }
  return {
    async of(page) {
      const text = await readFile(join(vault, page), "utf8").catch(() => null), out: Flag[] = [];
      if (text === null) return out;
      const r = await closed();
      if (r.paths.has(page)) { const by = r.because.get(page); out.push({ flag: "restricted", state: "yes", reason: isMarkedRestricted(text) || by === undefined ? "it is marked so" : `it rests on ${nameOf(by)}, which is` }); }
      const d = await drift(page, text);
      if (d) out.push(d);
      const against = (src.findings ?? []).filter((f) => f.status === "open" && (f.kind ? f.kind === "contradiction" : /contradict/i.test(f.text ?? "")) && (f.page === page || (f.text ?? "").includes(page) || linked(f.text ?? "").includes(nameOf(page))));
      if (src.findings === null) out.push({ flag: "contradicted", state: "unknown", reason: "the open findings cannot be read" });
      if (against.length > 0) out.push({ flag: "contradicted", state: "yes", reason: against.map((f) => f.text).join("; ") });
      const old = await late(page);
      if (old) out.push({ flag: "due", state: "yes", reason: old.replace(`${page} is `, "it is ") });
      if (src.linked !== false && page.startsWith("pages/") && ![...((await leading()).get(nameOf(page)) ?? [])].some((f) => f !== page)) out.push({ flag: "orphaned", state: "yes", reason: "no other page leads to it" });
      return out;
    },
  };
}

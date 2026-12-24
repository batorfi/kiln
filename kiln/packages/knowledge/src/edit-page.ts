// r56 (FR-067 to FR-071): a page a person writes or corrects. It is one commit under their name; what somebody else changed meanwhile is never overwritten; and KILN sets the labels, not the text.
import { lstat, mkdir, realpath, rm } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { isConceptPath } from "#record/config/concept-paths.ts";
import { combinePageLabels, readFront, readPageLabels, writePageLabels, type Origin } from "#record/config/page-labels.ts";
import { secretAt } from "./concepts/approve.ts";
import { MOST_BYTES } from "./document.ts";
import { digestOfPage, whyNotNamed } from "./file-answer.ts";
import { pageNamed, listPages, type Scope } from "./find.ts";
import { detectCuratorEdits } from "./operations.ts";
import { commitPersonsPage, committedVaultFile, ensureVault, inTurn, readVaultFile, writeVaultFile } from "./vault.ts";

/** `code`: what a surface does with it. `now`: the page as it is, when it was changed meanwhile. */
export interface NotSaved { code: "not-here" | "not-found" | "taken" | "changed" | "too-large" | "secret" | "refused"; why: string; line?: number; now?: { text: string; digest: string } }
export interface Saved { page: string; name: string; commit: string; digest: string }
const no = (code: NotSaved["code"], why: string, more: Partial<NotSaved> = {}): NotSaved => ({ code, why, ...more });

/** Where a page that cannot be changed here is changed, or null. */
export function changedElsewhere(scope: Scope, path: string): string | null {
  if (scope === "team") return "the team's pages are changed in the factory they came from, and published again: kiln team knowledge publish";
  if (path.startsWith("raw/")) return "this is a source: it stays as it was given. Correct the pages made from it";
  if (path.startsWith("workshop/")) return "this is a copy of a page of the workshop: change it in the workshop's knowledge";
  if (!path.startsWith("pages/")) return "KILN keeps this file itself";
  if (isConceptPath(path)) return "this is a concept: it is changed and approved on the Concepts screen, or with kiln concept";
  return null;
}
const inside = async (vault: string, path: string): Promise<boolean> => { try { const [root, folder] = await Promise.all([realpath(vault), realpath(dirname(join(vault, path)))]); return folder === root || folder.startsWith(root + sep); } catch { return false; } };
const plainFile = (vault: string, path: string): Promise<boolean> => lstat(join(vault, path)).then((s) => s.isFile(), () => false);

/** The Markdown of a page as it is on disk, with the digest that saving it needs. */
export async function pageSource(vault: string, scope: Scope, name: string): Promise<{ path: string; text: string; digest: string } | NotSaved> {
  const e = pageNamed(await listPages([{ scope, path: vault }]), scope, name);
  if (!e) return no("not-found", `there is no page "${name.slice(0, 80)}"`);
  const elsewhere = changedElsewhere(scope, e.path);
  if (elsewhere) return no("not-here", elsewhere);
  if (!(await plainFile(vault, e.path)) || !(await inside(vault, e.path))) return no("not-here", `${e.path} is a link to another file: change that one`);
  const text = (await readVaultFile(vault, e.path)) ?? "";
  return { path: e.path, text, digest: digestOfPage(text) };
}

/** What will be in the file: the person's words, with the labels KILN gives them. */
export function asWritten(text: string, before: string | null, by: string, origin: Origin = "human research"): string {
  const mine = { origins: [origin], maturity: "exploratory" as const }, clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n*$/, "\n"), who = `${before === null ? "written-by" : "changed-by"}: ${JSON.stringify(by)}`;
  const labelled = writePageLabels(clean, before === null ? mine : combinePageLabels(readPageLabels(before), mine)), end = labelled.indexOf("\n---\n", 3), kept = labelled.slice(4, end).split("\n").filter((l) => !(before === null ? /^(?:written|changed)-by\s*:/ : /^changed-by\s*:/).test(l));
  return `---\n${[...kept, who].join("\n")}${labelled.slice(end)}`;
}

/** Without a `digest`: a new page. `origin` is another than the person's own only for a document that is kept as it is. */
export async function savePage(f: Pick<Factory, "commands">, vault: string, scope: "factory" | "workshop", a: { name: string; text: string; digest?: string; origin?: Origin }, by: string): Promise<Saved | NotSaved> {
  if (Buffer.byteLength(a.text) > MOST_BYTES) return no("too-large", "a page can have at most 1 MB");
  if (a.text.replace(/^---\n[\s\S]*?\n---(?:\n|$)/, "").trim() === "") return no("refused", "the page is empty");
  const front = readFront(a.text.replace(/\r\n?/g, "\n")), secret = secretAt(a.text), person = actorFor(by);
  if (front.problem) return no("refused", front.problem);
  if (secret) return no("secret", `line ${secret.line} holds what looks like a password or a key (${secret.pattern}): take it out. Nothing was saved`, { line: secret.line });
  await ensureVault(vault);
  await detectCuratorEdits(f.commands, vault);
  const result = await inTurn(vault, async (): Promise<Saved | NotSaved> => {
    let path: string, before: string | null = null;
    if (a.digest === undefined) {
      const why = await whyNotNamed(vault, scope, a.name);
      if (why) return no(why.startsWith("there is a") ? "taken" : "refused", why.replace(", and filing never changes one", ""));
      path = `pages/${a.name}.md`;
      await mkdir(join(vault, "pages"), { recursive: true });
      if (!(await inside(vault, path)) || (await lstat(join(vault, path)).then(() => true, () => false))) return no("taken", `there is a file ${path} already`);
    } else {
      const now = await pageSource(vault, scope, a.name);
      if ("code" in now) return now;
      ({ path } = now); before = now.text;
      if (now.digest !== a.digest) return no("changed", "this page was changed meanwhile. Nothing was overwritten", { now: { text: now.text, digest: now.digest } });
      if ((await committedVaultFile(vault, path)) !== now.text) return no("refused", `${path} has changes that are not committed: commit or undo them first`);
    }
    const text = asWritten(a.text, before, person, a.origin);
    if (before !== null && withoutMark(text) === withoutMark(before)) return no("refused", "nothing was changed");
    await writeVaultFile(vault, path, text);
    try {
      return { page: path, name: path.slice("pages/".length, -3), commit: await commitPersonsPage(vault, path, person, `${before === null ? "write" : "change"} ${path}, by ${person}`), digest: digestOfPage(text) };
    } catch (e) { // the file as it was: a page that is on disk and in no commit would be somebody's to clear up
      if (before !== null) await writeVaultFile(vault, path, before); else await rm(join(vault, path), { force: true });
      throw e;
    }
  });
  if (!("code" in result)) await detectCuratorEdits(f.commands, vault); // recorded as an edit in an ordinary editor is
  return result;
}
const withoutMark = (text: string): string => text.replace(/^(?:changed-by|origins|maturity|checked-against)\s*:.*\n/gm, "");

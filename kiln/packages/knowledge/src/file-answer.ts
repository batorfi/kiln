// r56 (FR-030 to FR-032, FR-035, research R4): an answer a person files as a page. KILN writes the page, not the model: it says what was asked, what was answered, which pages it was drawn from, which model wrote it and who filed it.
import { readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { createHash } from "node:crypto";
import type { Factory } from "#durable/factory.ts";
import type { FiledAnswer } from "#durable/types.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { ORIGINS, writePageLabels, type Origin } from "#record/config/page-labels.ts";
import { linksIn, pageParts } from "./page-parts.ts";
import { lastName, listPages, type Scope } from "./find.ts";
import { markRestricted, routeLabels } from "./labels.ts";
import { detectCuratorEdits, type WikiRefusal } from "./operations.ts";
import { commitAnswerFiled } from "./store.ts";
import { commitUnitWork, ensureVault, findCommitForUnit, readVaultFile, vaultFileAt, writeVaultFile, inTurn } from "./vault.ts";

export interface Drawn { scope: Scope; page: string; title: string; origins: readonly Origin[] }
export interface AnswerPage { into: Scope; question: string; answer: string; drawn: Drawn[]; by: string; model: string; restricted: boolean }
const PLACES: Record<Scope, string> = { factory: "this factory", workshop: "the workshop", team: "the team" };
export const digestOfPage = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 16);
const short = (s: string, most: number): string => { const one = s.replace(/\s+/g, " ").trim(); return one.length <= most ? one : `${one.slice(0, most - 1).replace(/\s\S*$/, "")}…`; };

/** The same words for the same answer: no date is in it, the commit has that. */
export function composeAnswerPage(a: AnswerPage): string {
  const mine = a.drawn.filter((d) => d.scope === a.into), names = new Set(mine.map((d) => lastName(d.page)));
  // a link works inside one knowledge base only: what is in another one is named
  const answer = a.answer.replace(/\[\[([^\]\n]+)\]\]/g, (link, inner: string) => (names.has(lastName(inner.split(/[|#]/)[0].trim())) ? link : (inner.split("|")[1] ?? inner)));
  const front = [`title: ${JSON.stringify(short(a.question, 80))}`, `sources: [${a.drawn.map((d) => JSON.stringify(d.scope === a.into ? lastName(d.page) : `${d.scope}:${lastName(d.page)}`)).join(", ")}]`, `filed-by: ${JSON.stringify(actorFor(a.by))}`, `written-by: ${JSON.stringify(a.model)}`];
  const from = a.drawn.map((d) => (d.scope === a.into ? `- [[${lastName(d.page)}]]` : `- ${d.title} (${PLACES[d.scope]}, ${d.page})`));
  const body = `---\n${front.join("\n")}\n---\n# ${short(a.question, 200)}\n\n${a.question.trim().length > 200 ? `${a.question.trim()}\n\n` : ""}${answer.trim()}\n\n## Drawn from\n\n${from.join("\n")}\n\nWritten by the model ${a.model} from these pages, and filed by ${actorFor(a.by).replace(/^human@/, "")}.\n`;
  const own = routeLabels("factory"), text = writePageLabels(body, { ...own, origins: ORIGINS.filter((o) => own.origins.includes(o) || a.drawn.some((d) => d.origins.includes(o))) });
  return a.restricted ? markRestricted(text) : text;
}

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
/** Why this name cannot be used, or null. No name is used twice in a knowledge base, in whatever folder: a link means one page. */
export async function whyNotNamed(vault: string, scope: Scope, name: string, text?: string): Promise<string | null> {
  if (!NAME.test(name)) return `"${name.slice(0, 80)}" cannot be the name of a page: use small letters, digits and hyphens, at most 80`;
  if (["index", "log", "agents", "concept-map"].includes(name)) return `"${name}" is a name KILN uses itself`;
  const taken = (await listPages([{ scope, path: vault }])).find((e) => lastName(e.name).toLowerCase() === name);
  // one file name in the whole knowledge base (its AGENTS.md): or a link to a source would open the page
  if (!taken && (await readdir(join(vault, "raw"), { recursive: true }).catch(() => [] as string[])).some((p) => p.toLowerCase().endsWith(".md") && basename(p).toLowerCase() === `${name}.md`)) return `there is a source "${name}" already: choose another name`;
  return !taken || (text !== undefined && taken.path === `pages/${name}.md` && taken.text === text) ? null : `there is a page "${name}" already (${taken.path}), and filing never changes one: choose another name`;
}

/** Page, line in the index and commit, then the record. Doing it again after a kill ends in the same one page and one event. */
export async function fileAnswer(f: Factory, vault: string, scope: "factory" | "workshop", a: FiledAnswer, by: string): Promise<{ page: string; commit: string } | WikiRefusal> {
  const refuse = (detail: string): WikiRefusal => ({ refused: "invalid-move", detail });
  if (!/^s-[0-9a-f]{10}$/.test(a.session) || digestOfPage(a.text) !== a.digest) return refuse("this is not the page that was shown");
  const unit = `answer-${a.session}`, path = `pages/${a.name}.md`;
  await ensureVault(vault);
  await detectCuratorEdits(f.commands, vault);
  const commit = await inTurn(vault, async () => {
    let commit = await findCommitForUnit(vault, unit);
    const why = commit ? null : await whyNotNamed(vault, scope, a.name, a.text);
    if (why) return refuse(why);
    if (commit && (await vaultFileAt(vault, commit, path)) !== a.text) return refuse("this answer was filed already, under another name or with other words");
    if (!commit) {
      await writeVaultFile(vault, path, a.text);
      const index = (await readVaultFile(vault, "index.md")) ?? "# Index\n";
      if (!linksIn(pageParts(index)).some((l) => lastName(l) === a.name)) await writeVaultFile(vault, "index.md", `${index.replace(/\n*$/, "\n")}${/\n[-*] [^\n]*\n*$/.test(index) ? "" : "\n"}- [[${a.name}]]: ${/^# (.*)$/m.exec(a.text)?.[1] ?? a.name}\n`);
      commit = await commitUnitWork(vault, unit, [path, "index.md"], `file answer: ${a.name}`);
    }
    return commit;
  });
  if (commit !== null && typeof commit !== "string") return commit;
  if (!commit) return refuse("the page was written, and its commit is missing: file it again");
  const done = await commitAnswerFiled(f.commands, { unit, page: a.name, commit, by: actorFor(by), digest: a.digest, scope, ...(a.feature ? { feature: a.feature } : {}) }, actorFor(by));
  return done.status === "refused" ? refuse(done.detail ?? done.reason) : { page: path, commit };
}

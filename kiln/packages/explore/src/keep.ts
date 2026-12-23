// r43 T041 (FR-026, FR-027, research.md R11): an answer that a person keeps becomes a page of the space's knowledge base; a statement that a person corrects stays corrected. Page, index line and commit come first, the event last, and each is
// keyed by what it is about: done again after a kill, it finds what is there. Until it is kept, nothing of a question is here.
import { readdir, rename, writeFile, mkdir } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { appendEvent } from "#durable/record/append.ts";
import type { Factory } from "#durable/factory.ts";
import { inert } from "#bench/citations.ts";
import { sha256 } from "#bench/store.ts";
import { labelled } from "#knowledge/labels.ts";
import { addRawSource, commitUnitWork, ensureVault, readVaultFile } from "#knowledge/vault.ts";
import { alone, correctionSlug, readCorrections, withCorrections, withoutCorrections, type Correction } from "#scan/corrections.ts";
import { passageLines } from "#scan/pages.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { confirmed, digestOf, openPrivate, questionNamed, type Answer } from "./ask.ts";
import type { Cited, Claim } from "./claims.ts";
import { ExploreError } from "./clone.ts";
import type { Space } from "./space.ts";
import { drawn } from "./trace.ts";

/** `path:line`, or what else is cited. */
export const placeOf = (c: Cited): string => ("file" in c ? `${c.file}:${c.from === c.to ? c.from : `${c.from}-${c.to}`}` : "correction" in c ? `corrected by ${c.by}, on the page ${basename(c.page, ".md")}` : "page" in c ? `the page ${c.page}, line ${c.from}` : `commit ${c.commit.slice(0, 8)}: ${c.subject}`);

async function pagePaths(vault: string): Promise<string[]> {
  const root = join(vault, "pages"), all = await readdir(root, { withFileTypes: true, recursive: true }).catch(() => []);
  return all.filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => join(e.parentPath, e.name).slice(vault.length + 1));
}
/** What the record calls a page. A kept answer is named after its question, which no event may hold, so it goes by its digest there. */
const recorded = (path: string, digest: string | undefined): string => (path.startsWith("pages/answers/") ? `answer:${digest ?? "unknown"}` : path);
/** Whole or not at all: a page that a kill cut short would look finished. */
export async function put(vault: string, path: string, text: string): Promise<void> {
  const full = join(vault, path), partial = join(dirname(full), `.${basename(full)}.partial`);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(partial, text, "utf8");
  await rename(partial, full);
}
const titled = (question: string): string => { const t = withholdSecrets(question).text.replace(/[\\/:*?"<>|#^[\]`\n]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, ""); return (t.length <= 70 ? t : t.slice(0, 70).replace(/\s\S*$/, "")).replace(/[. ]+$/, "") || "answer"; };

function page(s: Space, question: string, a: Answer, o: { by: string; at: string; digest: string }): string {
  const places = a.claims.flatMap((c) => c.citations).filter((c): c is Extract<Cited, { file: string }> => "file" in c), passages = [...new Map(places.map((c) => [`${c.file}:${c.from}-${c.to}`, { file: c.file, from: c.from, to: c.to, digest: c.digest }])).values()];
  const cited = (c: Cited): string => ("page" in c && !("correction" in c) ? `[[${c.page}]], line ${c.from}` : "file" in c ? `\`${placeOf(c)}\`` : inert(placeOf(c)));
  const line = (c: Claim): string => `- ${inert(c.text)} [${c.label}]\n${c.citations.map((x) => `  - ${cited(x)}`).join("\n")}${c.replaces ? `\n  - in place of: ${inert(c.replaces)}` : ""}`;
  const doubted = a.claims.filter((c) => c.state === "not confirmed"), t = a.trace;
  /** The steps in order, numbered; the calls between them are KILN's own lines. */
  const steps = (): string[] => { let n = 0; return confirmed(a).map((c) => (c.step ? `${c.gap ? `- *Gap*: ${inert(c.gap)}\n` : ""}${++n}. ${c.step.does ? `**${c.step.does}**${c.step.target ? ` ${inert(c.step.target)}` : ""}: ` : ""}${line(c).slice(2).replace(/\n  - /g, "\n   - ")}` : line(c))); };
  const section = (title: string, lines: string[]): string => (lines.length ? `\n## ${title}\n\n${lines.join("\n")}\n` : "");
  const body = `# ${t ? "Trace: " : ""}${inert(question.replace(/\s+/g, " ").trim())}\n\n${a.answer ? `${inert(a.answer)} [inferred]\n` : ""}${t ? `${section("Steps", steps())}${section("Where it stopped", t.stopped.map((x) => `- ${inert(x)}`))}\n## Drawing\n\n${drawn(t)}\n\nA dotted line is a gap: nothing in the code says that one leads to the other.\n` : section("What it rests on", confirmed(a).map(line))}${section("Not confirmed", doubted.map((c) => `- ${inert(c.text)} (${c.why})`))}${section("Not found", a.unknown.map((u) => `- ${inert(u)}`))}${section("Not looked at", a.notLookedAt.map((u) => `- ${inert(u)}`))}
${t ? "Followed in" : "Asked about"} commit ${a.commit}, answered by ${a.model}, kept by ${inert(o.by)} on ${o.at.slice(0, 10)}. KILN found each quotation at its place. Whether it proves the statement is for the reader to judge.
`;
  return labelled(`---\ntype: ${t ? "trace" : "answer"}\ncommit: ${a.commit}\nkept-by: ${JSON.stringify(o.by)}\nkept-at: ${o.at}\ndigest: ${o.digest}\n${passages.length ? passageLines(passages) : ""}---\n\n${withholdSecrets(printable(body)).text}`, "factory");
}

export interface Kept { page: string; already: boolean }
const refused = (r: { status: string }): void => { if (r.status === "refused") throw new ExploreError("the record refused it"); };

export async function keep(s: Space, factory: Factory, o: { hostDir: string; by: string; question: string; as?: string }): Promise<Kept> {
  const store = openPrivate(o.hostDir, o.by);
  try {
    const q = questionNamed(store, o.question);
    if (q.space !== s.id) throw new ExploreError(`"${o.question}" was asked about another space`);
    if (!q.answer) throw new ExploreError(`"${o.question}" has no answer to keep`);
    const a = q.answer, n = (label: string): number => confirmed(a).filter((c) => c.label === label).length;
    if (confirmed(a).length === 0) throw new ExploreError("nothing in this answer was confirmed, so there is nothing to keep");
    const digest = digestOf(q.text, a), vault = s.knowledge;
    const kept = await alone(vault, async (): Promise<Kept> => {
      await ensureVault(vault);
      const paths = await pagePaths(vault);
      let path: string | undefined;
      for (const p of paths.filter((x) => x.startsWith("pages/answers/"))) if (new RegExp(`^digest: ${digest}$`, "m").test(/^---\n[\s\S]*?\n---/.exec((await readVaultFile(vault, p)) ?? "")?.[0] ?? "")) path = p;
      const already = path !== undefined;
      if (path === undefined) {
        const names = new Set(paths.map((p) => basename(p, ".md").toLowerCase())), wanted = titled(o.as ?? (a.trace ? `Trace of ${a.trace.start.kind === "place" ? "" : `${a.trace.start.kind} `}${a.trace.start.name}` : q.text)); // a link names a page without its folder, so a name is used once
        if (o.as !== undefined && names.has(wanted.toLowerCase())) throw new ExploreError(`there is a page "${wanted}" already: give it another name`);
        let name = wanted;
        for (let i = 2; names.has(name.toLowerCase()); i++) name = `${wanted} (${i})`;
        path = `pages/answers/${name}.md`;
        await put(vault, path, page(s, q.text, a, { by: o.by, at: new Date().toISOString(), digest }));
      }
      const index = (await readVaultFile(vault, "index.md")) ?? "# Index\n", link = `[[${basename(path, ".md")}]]`;
      if (!index.includes(link)) await put(vault, "index.md", `${index.trimEnd()}\n${/^- /m.test(index) ? "" : "\n"}- ${link}: ${a.trace ? "a trace" : "an answer"}, kept by ${o.by}\n`);
      await commitUnitWork(vault, `explore-answer-${digest}`, [path, "index.md"], a.trace ? "a trace was kept" : "an answer was kept");
      return { page: path, already };
    });
    const actor = actorFor(o.by), cause = `keep:${digest}`;
    const what = { page: recorded(kept.page, digest), digest, measured: n("measured"), inferred: n("inferred"), fromAPerson: n("from a person"), notConfirmed: a.claims.length - confirmed(a).length, by: actor };
    refused(await factory.commands.run(cause, "space.keep", {}, async (tx) => {
      const about = { subject: `space:${s.name}`, at: Date.now(), actor, cause, data: what };
      if (a.trace) await appendEvent(tx, { type: "explore.trace-kept", ...about });
      else await appendEvent(tx, { type: "explore.answer-kept", ...about });
      return { ok: true };
    }));
    store.setExploreKept(q.sessionId, kept.page);
    return kept;
  } finally {
    store.close();
  }
}

/** A page by its name, by the end of its path, or by the whole path. */
export async function pageNamed(vault: string, name: string): Promise<string> {
  const wanted = name.replace(/^\[\[|\]\]$/g, "").replace(/\.md$/, "").toLowerCase(), all = await pagePaths(vault);
  const found = all.filter((p) => { const x = p.slice(0, -3).toLowerCase(); return x === wanted || x.endsWith(`/${wanted}`); });
  if (found.length === 1) return found[0];
  throw new ExploreError(found.length === 0 ? `there is no page "${name}"` : `"${name}" could be ${found.map((p) => p.slice(6, -3)).join(" or ")}`);
}
export interface Corrected { id: string; page: string; already: boolean; /** A measured page: the correction wins, and the page shows both. */ against: "measured" | "inferred" | null }
const digestIn = (front: string): string | undefined => /^digest: (\w+)$/m.exec(front)?.[1];
export async function correct(s: Space, factory: Factory, o: { by: string; page: string; replaces: string; text: string }): Promise<Corrected> {
  const vault = s.knowledge, path = await pageNamed(vault, o.page), text = withholdSecrets(o.text.replace(/\s+/g, " ").trim()).text, replaces = o.replaces.trim();
  if (text === "") throw new ExploreError("say what is right, with --with \"text\"");
  if (replaces.includes("\n") || replaces.length < 4) throw new ExploreError("name the statement to replace: at least four characters, on one line of the page");
  const actor = actorFor(o.by), id = sha256(JSON.stringify([path, replaces, text, actor])).slice(0, 12);
  let digest: string | undefined;
  const done = await alone(vault, async (): Promise<Corrected> => {
    const now = (await readVaultFile(vault, path))!, before = await readCorrections(vault, path), front = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(now)?.[0] ?? "";
    const against = /^label: (measured|inferred)$/m.exec(front)?.[1] as "measured" | "inferred" | undefined, out = (already: boolean): Corrected => ({ id, page: path, already, against: against ?? null });
    digest = digestIn(front);
    const again = before.some((c) => c.id === id), plain = withoutCorrections(now, before);
    if (!again) {
      if (!plain.slice(front.length).includes(replaces) && !before.some((c) => c.text.includes(replaces))) throw new ExploreError(`the page ${basename(path, ".md")} does not say "${replaces}"`);
      const c: Correction = { id, page: path, replaces, text, by: o.by, at: new Date().toISOString() };
      await addRawSource(vault, correctionSlug(id), JSON.stringify(c, null, 2));
    }
    await put(vault, path, withCorrections(plain, await readCorrections(vault, path)));
    await commitUnitWork(vault, `explore-correction-${id}`, [path, `raw/${correctionSlug(id)}.md`], "a person corrected a page");
    return out(again);
  });
  const cause = `correct:${id}`;
  refused(await factory.commands.run(cause, "space.correct", {}, async (tx) => {
    await appendEvent(tx, { type: "explore.corrected", subject: `space:${s.name}`, at: Date.now(), actor, cause, data: { page: recorded(path, digest), correctionId: id, by: actor } });
    return { ok: true };
  }));
  return done;
}

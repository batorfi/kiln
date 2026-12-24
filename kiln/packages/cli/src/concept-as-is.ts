// r60 T035 (FR-020, FR-023, FR-026, research.md R8–R10): `kiln concept as-is` — what the code is today, as a private draft. A page in force is never written over: what a newer reading finds becomes suggestions.
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import { DraftError, draftPath, readDraft, startDraft } from "#bench/concept/draft.ts";
import type { Idea } from "#bench/concept/ideas.ts";
import { sameSuggestion } from "#bench/concept/suggestions.ts";
import { whyStopped } from "#bench/research.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { adoptedIn } from "#explore/adopt.ts";
import { readAgain } from "#explore/as-is/again.ts";
import type { Runner } from "#explore/as-is/inferred.ts";
import { areaName, MAP, VOCABULARY, type AsIsPage } from "#explore/as-is/measured.ts";
import { firstDraft } from "#explore/as-is/page.ts";
import { planReading, readCode } from "#explore/as-is/read.ts";
import { ExploreError } from "#explore/clone.ts";
import { lastScan } from "#explore/look.ts";
import { withSpace } from "#explore/serve.ts";
import { homeOf } from "#explore/space.ts";
import { materialOf, type CodePlace, type Material } from "#explore/sources.ts";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { joinDraft, MAKER, type ConceptPage } from "#knowledge/concepts/page.ts";
import { readConfig } from "#record/config/read.ts";
import { changedSince } from "#scan/claims-changed.ts";
import { Usage } from "./bench-client.ts";
import { factoryHome } from "./factory-home.ts";
import { benchModelFor } from "./bench-port.ts";
import { recordFact, type Place } from "./concept-port.ts";
import { at, chosen, pageAt, WHERE, type Ctx } from "./concept-commands.ts";
import { budgetOf, contextOf, inUse, modelFor } from "./explore-model.ts";

export interface Code extends CodePlace { commit: string; product: string }
/** The code that a factory or a space is about, at the commit of its last finished scan. Undefined: it has never been scanned. */
export async function codeOf(p: Place): Promise<Code | undefined> {
  if (p.space) { const last = await lastScan(p.space); return last ? { code: p.space.code, exclude: p.space.exclude, knowledge: p.space.knowledge, commit: last.commit, product: basename(p.space.repository) } : undefined; }
  if (!existsSync(p.store)) return undefined;
  const task = (await withReader(p.store, (r) => r.tasks({ kind: "kiln.scan" }))).filter((t) => t.outcome?.status === "completed").at(-1), input = task?.input as { repoPath?: string; exclude?: string[] } | undefined;
  const [last, came, about] = [await lastScan(p), await adoptedIn(p.store), p.client && (await p.client.bench.about())];
  const commit = last?.commit ?? came?.commit, repo = (about && !("refused" in about) ? about.repoPath : undefined) ?? input?.repoPath;
  return commit === undefined || repo === undefined ? undefined : { code: resolve(repo), exclude: input?.exclude ?? came?.exclude ?? [], knowledge: p.vault, commit, product: factoryHome(p.store)?.factoryId ?? basename(resolve(repo)) }; // setup's copy of the code is in a folder called "worktree"
}

/** What a person left out of the last scan, or of the space that this factory was made from. */
export async function leftOutIn(store: string): Promise<string[]> {
  const input = (await withReader(store, (r) => r.tasks({ kind: "kiln.scan" }))).filter((t) => t.outcome?.status === "completed").at(-1)?.input as { exclude?: string[] } | undefined;
  return input?.exclude ?? (await adoptedIn(store))?.exclude ?? [];
}

const ENDED = ["complete", "stopped", "cancelled"];
/** Starts a private session and stays until it has ended. */
async function through(c: Ctx, id: string, start: () => Promise<unknown>): Promise<void> {
  await start();
  while (!ENDED.includes(c.desk.store.session(id)!.state)) await new Promise((r) => setTimeout(r, 150));
  const end = c.desk.store.session(id)!;
  if (end.state !== "complete") throw new Error(`no answer: ${whyStopped(end.stopCode ?? "cancelled")}${end.errorDetail ? ` (${end.errorDetail.split("\n")[0]})` : ""}. What was read before is kept: run the same command again to go on`);
}
type Asking = Runner & { said: string; remote: boolean };
const NO_MODEL = "What needs no model: kiln concept as-is --measured-only";
/** The concept-maker of the factory, or the model that the space may use. */
async function withModel<T>(c: Ctx, code: Code, run: (r: Asking) => Promise<T>): Promise<T> {
  const { space, client, configDir, factoryId } = c.place;
  if (!space) {
    if (!client) throw new Error(`the factory is not running, and a model is asked through it (start it with: kiln owner ${at(c)}). ${NO_MODEL} ${at(c)}`);
    chosen(c);
    const parsed = readConfig(configDir), m = benchModelFor(parsed, factoryId, MAKER), window = [...parsed.models.values()].find((x) => String(x.id) === m.model)?.capabilities?.contextWindow;
    if (m.locality === "remote" && (parsed.factories.get(factoryId)?.profile ?? "local-only") === "local-only") throw new Error(`"${factoryId}" is local-only: nothing leaves this machine, and the concept-maker's model, ${m.model}, runs elsewhere. Choose a local one: kiln concept setup --local ${at(c)}. ${NO_MODEL} ${at(c)}`); // FR-081: not even offered
    return run({ place: factoryId, exclude: code.exclude, model: m.model, context: typeof window === "number" ? window : 8192, remote: m.locality === "remote", said: `the concept-maker, which runs on ${m.model}, ${WHERE[m.locality]}`,
      run: (id) => through(c, id, async () => { const r = await client.bench.start(id); if ("refused" in r) throw new Error(r.detail); }) });
  }
  const tell = (text: string): void => { if (!c.json) console.log(text); };
  return withSpace(homeOf(c.desk.hostDir, c.a.one("home")), space.name, { by: c.desk.owner, model: modelFor({ configDir, hostDir: c.desk.hostDir, say: tell }), budgetReached: budgetOf(configDir, c.desk.hostDir, space) }, (x) => {
    const now = inUse(x.space);
    if (!now || (x.factory && x.model === undefined)) throw new ExploreError(`"${space.name}" has no model that can be used here. ${NO_MODEL} ${at(c)}`);
    return run({ place: factoryId, model: now.id, context: contextOf(x.space) ?? 8192, remote: now.locality === "remote", said: `${now.id}, ${WHERE[now.locality]}${now.to === undefined ? "" : ` (${now.to})`}`, run: (id) => through(c, id, () => x.run({ do: "ask", session: id })) });
  });
}

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
const ideasOf = (p: ConceptPage): Idea[] => { const blocks = new Map(parseBlocks(joinDraft(p)).blocks.map((b) => [b.id, b])); return p.ideas.flatMap((i) => { const b = blocks.get(i.id); return b ? [{ ...i, text: b.text, section: b.section, removed: false }] : []; }); };

export async function asIs(c: Ctx, _name: string, words: string[]): Promise<number> {
  if (words.length > 0) throw new Usage(`"${words[0]}" was not expected: one area is named with --area`);
  const area = c.a.one("area"), bare = c.a.has("measured-only"), { store } = c.desk, code = await codeOf(c.place);
  if (!code) throw new Error(c.place.space ? `"${c.place.space.name}" has not been scanned yet: kiln explore scan ${c.place.space.name}` : `this factory has not scanned its code yet: kiln scan start ${at(c)} (see kiln scan)`);
  const openOf = (name: string) => store.openConcept(c.place.factoryId, name);
  for (const name of area === undefined ? [MAP, ...(bare ? [] : [VOCABULARY])] : [areaName(area)]) refuse(c, name);
  const m = await materialOf(code, code.commit);
  if (m.structure === null) throw new Error(`the knowledge base at ${code.knowledge} has no scan of commit ${code.commit.slice(0, 8)}. Name the right one with --vault-path, or scan again`);
  const draft = openOf(MAP), map = draft ? readDraft(c.author, draft.id).text : await textInForce(c, MAP), page = area === undefined ? undefined : await textInForce(c, areaName(area));
  const wanted = { product: code.product, ...(area === undefined ? {} : { area }), ...(map === undefined ? {} : { map }), ...(page === undefined ? {} : { page }) };
  if (bare) return finish(c, code, m, await readCode(m, await planReading(m, wanted, null)), false);
  return withModel(c, code, async (r) => {
    const plan = await planReading(m, wanted, r.context), { files, chars } = plan.send, parts = plan.parts.map.length + (plan.parts.map.length > 0 ? 1 : 0) + plan.parts.vocabulary.length + plan.parts.area.length;
    if (plan.area) refuse(c, areaName(plan.area.title));
    const what = `${count(files.length, "file")} of commit ${code.commit.slice(0, 8)}, about ${Math.max(1, Math.round(chars / 1000))},000 characters in ${count(parts, "request")}, to ${r.said}. Anything that looks like a secret is withheld.`;
    if (r.remote && !c.a.has("yes")) { // FR-081: said before anything leaves
      c.say(`This would send parts of ${what}\nNothing was sent.\nThe files:\n${files.slice(0, 40).map((f) => `  ${f}`).join("\n")}${files.length > 40 ? `\n  and ${files.length - 40} more` : ""}\n\nTo do it, run it again with --yes. Without a model: --measured-only`, { sent: false, files, chars, model: r.model });
      return 1;
    }
    if (!c.json) console.log(`Reading parts of ${what}`);
    const pages = await readCode(m, plan, { store, runner: r, onPart: (part, n, of, again) => { if (!c.json) console.log(`  ${part}, part ${n} of ${of}${again ? ": done before" : ""}`); } });
    return finish(c, code, m, pages, true);
  });
}
function refuse(c: Ctx, name: string): void {
  if (c.desk.store.openConcept(c.place.factoryId, name)) throw new DraftError(`you have a draft of "${name}" already, and it is not written over. Approve it (kiln concept check ${name} ${at(c)}), or give it up: kiln concept drop ${name} --draft ${at(c)}`);
}
const textInForce = async (c: Ctx, name: string): Promise<string | undefined> => (await pageAt(c, name))?.text;

async function finish(c: Ctx, code: Code, m: Material, pages: AsIsPage[], asked: boolean): Promise<number> {
  const out: { name: string; path?: string; claims: { measured: number; inferred: number }; dropped: number; suggestions?: number; cannotTell?: string[]; lookAt?: string[] }[] = [], lines: string[] = [];
  for (const p of pages) {
    const claims = { measured: p.statements.filter((s) => s.label === "measured").length, inferred: p.statements.filter((s) => s.label === "inferred").length };
    const left = p.dropped > 0 ? ` ${count(p.dropped, "statement")} had no place that KILN could find, and ${p.dropped === 1 ? "is" : "are"} left out.` : "", current = await pageAt(c, p.name);
    if (!current) {
      if (p.statements.length === 0) { lines.push(`${p.name}: nothing could be said that has a place in the code.${left}`); out.push({ name: p.name, claims, dropped: p.dropped }); continue; }
      const { draft } = startDraft(c.author, c.place.factoryId, p.name, { page: firstDraft(p, code.commit, c.author.owner) });
      await opened(c, draft.draft.id, p.name);
      const path = draftPath(c.desk.store, draft.draft);
      lines.push(`${p.name}: a draft of ${count(claims.measured, "measured sentence")}${claims.inferred > 0 ? ` and ${claims.inferred} that a model inferred` : ""}.${left}\n  Your file: ${path}`);
      out.push({ name: p.name, path, claims, dropped: p.dropped });
      continue;
    }
    const earlier = c.desk.store.conceptDrafts(c.place.factoryId).filter((d) => d.name === p.name), dropped = earlier.flatMap((d) => c.desk.store.conceptSuggestions(d.id, "dropped"));
    const refused = [...dropped.map((s) => s.text), ...earlier.flatMap((d) => c.desk.store.ideas(d.id).filter((i) => i.removed && i.origins.some((o) => o.kind === "code")).map((i) => i.text))].filter((t) => t !== "");
    const r = await readAgain({ ideas: ideasOf(current.page), found: p.statements, refused, stateOf: changedSince(code.code, code.commit), asked });
    const news = r.suggestions.filter((s) => !dropped.some((d) => sameSuggestion(d, s)));
    const more = [...(r.lookAt.length > 0 ? [`  The code behind ${r.lookAt.join(", ")} has changed, and nothing was found to put in ${r.lookAt.length === 1 ? "its" : "their"} place: read ${r.lookAt.length === 1 ? "it" : "them"} again.`] : []), ...(r.cannotTell.length > 0 ? [`  Whether the code behind ${r.cannotTell.join(", ")} has changed cannot be told: the commit that was read is not in the repository any more.`] : [])];
    if (news.length === 0) { lines.push([`${p.name}: version ${current.version} still says what the code shows.${left}`, ...more].join("\n")); out.push({ name: p.name, claims, dropped: p.dropped, suggestions: 0, cannotTell: r.cannotTell, lookAt: r.lookAt }); continue; }
    const { draft } = startDraft(c.author, c.place.factoryId, p.name, { page: { ...current.page, version: current.version }, about: { commit: code.commit.slice(0, 12) } });
    c.desk.store.addConceptSuggestions(draft.draft.id, news);
    await opened(c, draft.draft.id, p.name);
    lines.push([`${p.name}: ${count(news.length, "suggestion")} for version ${current.version + 1}. The page is as it was, and so are your own words in it.${left}`, ...more, `  See them: kiln concept show ${p.name} ${at(c)}`].join("\n"));
    out.push({ name: p.name, path: draftPath(c.desk.store, draft.draft), claims, dropped: p.dropped, suggestions: news.length, cannotTell: r.cannotTell, lookAt: r.lookAt });
  }
  const first = out.find((x) => x.path)?.name;
  c.say([
    `The code as it is, at commit ${code.commit.slice(0, 8)}. Nothing is approved, and only you can read it.`, "", ...lines,
    ...(first ? ["", `Put a sentence right: kiln concept correct ${first} <idea> --with "<text>" ${at(c)}`, ...(m.structure!.modules.length > 0 && first === MAP ? [`One area: kiln concept as-is --area "<name>" ${at(c)}`] : []), c.place.space ? `Approving needs a factory; your drafts go with the space: kiln init --from-space ${c.place.space.name}` : `Then: kiln concept check ${first} ${at(c)}`] : []),
  ].join("\n"), { commit: code.commit, pages: out });
  return 0;
}
const opened = (c: Ctx, id: string, name: string): Promise<void> => recordFact(c.place, actorFor(c.desk.owner), `concept-session:${id}`, { kind: "opened", conceptId: name });

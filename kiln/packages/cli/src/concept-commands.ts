// `kiln concept` (r59 T024, contracts/concept.md): work out what the product should be, in conversation. The talk and the draft are the person's alone; the shared set hears of them only when
// they share or approve. Whatever a model suggests waits for their accept.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline";
import { CONCEPT_ID, inForce, missingParts, partOf, readConcept, readConcepts, readPrd, viewOf } from "#durable/concept/documents.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { conceptEvidence } from "#durable/concept/coverage.ts";
import { allRoadmapRows, latestPassingVersion } from "#director/roadmap/versions.ts";
import { mergeBriefIntoRoadmapBrief } from "#director/roadmap/brief-feed.ts";
import { approveConcept, ConceptError, handOver, reviewDraft, shareDraft, type Draft, type Review } from "#knowledge/concepts/approve.ts";
import { openQuestions, parseBlocks, withoutIds } from "#knowledge/concepts/blocks.ts";
import { type Finding } from "#knowledge/concepts/checks.ts";
import { nameOf, neighbours, sentenceOf } from "#knowledge/concepts/links.ts";
import { bare, MAKER, originText, parsePage, type Citation, type ConceptPage } from "#knowledge/concepts/page.ts";
import { loadSet, versionText } from "#knowledge/concepts/set.ts";
import { AS_IS, conceptPage } from "#record/config/concept-paths.ts";
import { readConfig } from "#record/config/read.ts";
import { readRoadmapBrief, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { continueFrom, correctIdea, DraftError, draftPath, giveUp, readDraft, setAbout, startDraft, type Author, type Beginning, type OpenDraft } from "#bench/concept/draft.ts";
import { inert } from "#bench/citations.ts";
import { importText } from "#bench/concept/import.ts";
import { numberDraft } from "#bench/concept/requirements.ts";
import { accept, describeSuggestion, drop } from "#bench/concept/suggestions.ts";
import { sectionsToWrite } from "#bench/concept/write-up.ts";
import type { Turn } from "#bench/concept/session.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { bodyOf } from "#bench/notebook.ts";
import { checkNotes, originsOf } from "#bench/promote.ts";
import { answerOf, whyStopped } from "#bench/research.ts";
import { researchRequested } from "#bench/events.ts";
import { askQuestion, describePlan } from "#bench/plan.ts";
import type { SourceRow } from "#bench/store.ts";
import { describeConcepts } from "./brief-text.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage } from "./bench-client.ts";
import { benchModelFor, benchVaults } from "./bench-port.ts";
import { depsFor } from "./research-commands.ts";
import { conceptSetup, notChosen, searchMissing } from "./concept-setup.ts";
import { person, recordFact, withPlace, type Place } from "./concept-port.ts";
import { VIEW_WORDS } from "#knowledge/concepts/links.ts";
import { describeStanding, standingOf, type Standing } from "#scan/claims-changed.ts";
import { asIs, codeOf } from "./concept-as-is.ts";
import { openDifferences } from "#durable/concept/differences.ts";
import { printable } from "#scan/secrets.ts";
import { compare, differences, resolve } from "./concept-compare.ts";
import { adopt, describeTouched, pinned, whatItTouches } from "./concept-features.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln concept setup --store <dir> [--model <id> | --local] [--research off|named|search] [--this-factory-only] [--yes]     what may leave this machine
       kiln concept as-is --store <dir> | --from-space <space> [--area <name>] [--measured-only] [--yes]     what the code is today, as a draft (the factory must run, unless --measured-only)
       kiln concept correct <name> <idea> --with <text> --store <dir>     your words in place of one sentence; it is not offered again
       kiln concept start <name> --store <dir> [--from <file> | --note <id> | --concept <name>] [--with-brief] [--departs-from <as-is page>] [--experience]     vision, brief, prd, map, vocabulary, decisions, or a name of your own
       kiln concept talk <name> --store <dir>                     a conversation (the factory must run)
       kiln concept say <name> "text" --store <dir>               one message (the factory must run)
       kiln concept show <name> --store <dir> [--approved | --version <n>]
       kiln concept edit <name> --store <dir>                     where your draft is: open it in any editor
       kiln concept accept <name> (<suggestion>... | --all) --store <dir>
       kiln concept drop <name> (<suggestion>... | --draft) --store <dir>
       kiln concept write-up <name> --store <dir> [--section <heading>]   your ideas as finished text, to accept or not
       kiln concept research <name> "question" --store <dir> [--web <address>]... [--path <pattern>]...   shows a plan (the factory must run)
       kiln concept take <name> <research> [<finding>...] --store <dir> [--section <heading>]   shows its findings, or brings some in
       kiln concept check <name> --store <dir>
       kiln concept diff <name> --store <dir> [--with <version>] [--confirm]
       kiln concept share <name> --store <dir>                    puts the draft in the shared set, as a draft
       kiln concept approve <name> --digest <digest> --store <dir> [--interface true|false]
       kiln concept owner <name> --to <person> --store <dir>
       kiln concept import <file> --as <name> --store <dir>       a PRD or concept you already have, as a draft
       kiln concept coverage --store <dir>                        which requirements have a roadmap row, and how settled the concepts behind the rows are
       kiln concept defer <requirement> (--reason <text> | --undo) --store <dir>
       kiln concept pinned <feature> --store <dir>                which versions a feature is built from, and which are newer
       kiln concept adopt <feature> [<concept>...] --reason <text> --store <dir>   the feature takes newer versions, from its next step on
       kiln concept differences [<difference>] [--all] --store <dir>   where merged code and the concept say different things
       kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>] --store <dir>   you decide; KILN changes neither
       kiln concept compare <feature> --store <dir>               compares a merged feature again (the factory must run)
       kiln concept decline --store <dir>                         do not offer a concept set for this codebase again
       kiln concept list | map [<name>] --store <dir>
       kiln concept forget <name> --store <dir> [--yes]           deletes the conversation
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]; a factory that does not run: [--factory <name>] [--vault-path <dir>]; a draft in an explore space: --from-space <space> [--home <folder>] in place of --store`;
const VALUES = ["store", "from", "as", "note", "concept", "version", "section", "with", "digest", "interface", "to", "by", "host-dir", "config-dir", "factory", "vault-path", "model", "research", "web", "path", "reason", "from-space", "home", "area", "departs-from"];
const SWITCHES = ["json", "approved", "all", "draft", "confirm", "yes", "with-brief", "local", "this-factory-only", "undo", "measured-only", "experience"];
type ConceptMessage = ReturnType<Desk["store"]["conceptMessages"]>[number];
type Say = (text: string, data: unknown) => void;
export interface Ctx { a: BenchArgs; desk: Desk; author: Author; place: Place; say: Say; json: boolean }
type Run = (c: Ctx, name: string, words: string[]) => Promise<number>;

const COMMANDS: Record<string, { run: Run; model?: true; name?: "optional" }> = {
  setup: { run: setup, name: "optional" }, "as-is": { run: asIs, name: "optional" }, correct: { run: correct }, start: { run: start }, talk: { run: talk, model: true }, say: { run: sayOne, model: true }, show: { run: show }, edit: { run: edit }, accept: { run: acceptSome }, drop: { run: dropSome },
  "write-up": { run: writeUp, model: true }, research: { run: research, model: true }, take: { run: takeIn }, coverage: { run: coverage, name: "optional" }, defer: { run: defer, name: "optional" }, pinned: { run: pinned, name: "optional" }, adopt: { run: adopt, name: "optional" }, differences: { run: differences, name: "optional" }, resolve: { run: resolve, name: "optional" }, compare: { run: compare, name: "optional" }, check: { run: check }, diff: { run: diff }, share: { run: share }, approve: { run: approve }, owner: { run: owner }, list: { run: list, name: "optional" }, map: { run: map, name: "optional" }, forget: { run: forget }, import: { run: importOne }, decline: { run: decline, name: "optional" },
};

export async function conceptCommand(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const [sub, first, ...others] = a.words;
  // `import` names a file, and the concept with --as
  const [name, words] = ["defer", "pinned", "adopt", "as-is", "differences", "resolve", "compare"].includes(sub ?? "") ? [undefined, [first, ...others].filter((w) => w !== undefined)] : sub === "import" ? [a.one("as"), [first, ...others].filter((w) => w !== undefined)] : [first, others];
  const command = sub === undefined ? undefined : COMMANDS[sub];
  if (!command) return usage(sub ? `unknown subcommand "${sub}"` : "a subcommand is required");
  if (name === undefined && command.name !== "optional") return usage(sub === "import" ? "say what it is: --as prd, vision, brief, or a name of your own" : "name the concept");
  if (name !== undefined && (!CONCEPT_ID.test(name) || name === "doc")) return usage(`"${name}" is not a concept's name: use lower-case letters, digits and dashes, for example offline-capture`);
  const configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR;
  let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir, by: a.one("by"), vaults: benchVaults() });
    const d = desk;
    const say: Say = (text, data) => console.log(a.has("json") ? JSON.stringify(data) : printable(text)); // a page can quote somebody's code: nothing in it steers the terminal
    return await withPlace(a, d, configDir, (place) => command.run({ a, desk: d, author: { store: d.store, owner: bare(d.owner) }, place, say, json: a.has("json") }, name ?? "", words), command.model);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    const findings = e instanceof ConceptError ? e.findings : [];
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message, ...(findings.length > 0 ? { findings } : {}) }));
    else console.error(printable([(e as Error).message, ...findings.filter((f) => f.stops).map((f) => `  ✗ ${f.text}`)].join("\n")));
    return 1;
  } finally {
    desk?.store.close();
  }
}

// ── the draft ──
export const at = (c: Ctx): string => (c.place.space ? `--from-space ${c.place.space.name}${c.a.has("home") ? ` --home ${c.a.one("home")}` : ""}` : `--store ${c.a.one("store")}`);
async function mine(c: Ctx, name: string): Promise<OpenDraft> {
  const d = c.desk.store.openConcept(c.place.factoryId, name);
  if (!d) throw new DraftError(`you have no open draft of "${name}". Begin one: kiln concept start ${name} ${at(c)}`);
  return numbered(c, d.id);
}
/** A PRD's new requirements have their numbers before anybody reads or approves them. */
const numbered = async (c: Ctx, id: string): Promise<OpenDraft> => numberDraft(c.author, id, await readPrd(c.place.writer.snapshot));
export const pageAt = async (c: Ctx, name: string, version?: number): Promise<{ page: ConceptPage; text: string; version: number } | undefined> => {
  const record = await readConcept(c.place.writer.snapshot, name);
  const v = version === undefined ? inForce(record) : record?.versions.find((x) => x.version === version);
  if (!record || !v) return undefined;
  const text = await versionText(c.place.vault, conceptPage(name, record.part, record.view), v.commit);
  if (text === null) throw new Error(`version ${v.version} of "${name}" is not in the knowledge base at ${c.place.vault}`);
  const page = parsePage(text) ?? { concept: name, status: "approved" as const, owner: record.owner, version: v.version, lastIdea: 0, title: parseBlocks(text).title, body: text.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/^\s*#\s.*\n/, "").trim(), ideas: [], oneSentence: "" };
  return { page, text, version: v.version };
};

/** A vision that holds the brief goes on doing so. */
async function alsoHolds(c: Ctx, name: string): Promise<"brief"[]> {
  const brief = name === "vision" ? inForce(await readConcept(c.place.writer.snapshot, "brief")) : undefined;
  if (c.a.has("with-brief") && brief && !brief.page) throw new Error("the brief is approved on a page of its own already");
  return c.a.has("with-brief") || brief?.page ? ["brief"] : [];
}
async function start(c: Ctx, name: string, words: string[]): Promise<number> {
  if (words.length > 0) throw new Usage(`"${words[0]}" was not expected`);
  if (["note", "concept", "from"].filter((x) => c.a.has(x)).length > 1) throw new Usage("start from one thing: a file, a note or a concept");
  if (c.a.has("with-brief") && name !== "vision") throw new Usage("--with-brief is for the vision: kiln concept start vision --with-brief");
  await notAsIs(c, name);
  const departs = c.a.one("departs-from");
  if (departs !== undefined) {
    const from = await readConcept(c.place.writer.snapshot, departs);
    if (from?.view !== "as-is" || !inForce(from)) throw new Error(`"${departs}" is not an approved page of how the product is. See them: kiln concept list ${at(c)}`);
    if (name.startsWith(AS_IS)) throw new Usage("a page of how the product is departs from none");
  }
  const onPage = inForce(await readConcept(c.place.writer.snapshot, name))?.page;
  if (onPage) throw new Error(`the ${name} stands on the ${onPage}'s page: kiln concept start ${onPage} ${at(c)}`);
  const file = c.a.one("from");
  if (file !== undefined) return bringIn(c, name, file, false);
  const current = await pageAt(c, name);
  let from: Beginning = current ? { page: { ...current.page, version: current.version } } : {};
  const [note, other] = [c.a.one("note"), c.a.one("concept")];
  if (current && (note ?? other) !== undefined) throw new Error(`"${name}" is approved already: start it without --note or --concept to work on its next version`);
  if (note !== undefined) {
    const n = c.desk.notebook.read(note);
    checkNotes([n.note], "used in a concept", "factory");
    if (n.note.restricted) throw new Error(`note ${note} holds restricted knowledge. A concept can be worked on with a cloud model, and is read by everybody: write what may be said in your own words instead`); // r59 T049 (FR-054)
    const own = originsOf(n.note, n.text).every((o) => o === "human research");
    from = { text: bodyOf(n.text), ...(own ? {} : { importedFrom: `note ${n.note.id}` }) };
  } else if (other !== undefined) {
    const o = await pageAt(c, other);
    if (!o) throw new Error(`there is no approved concept "${other}"`);
    from = { page: { ...o.page, version: 0 } };
  }
  from.also = await alsoHolds(c, name);
  from.about = { ...(departs === undefined ? {} : { departsFrom: departs }), ...(c.a.has("experience") ? { experience: true } : {}) };
  const { draft, resumed } = startDraft(c.author, c.place.factoryId, name, from);
  if (resumed && Object.keys(from.about).length > 0) setAbout(c.desk.store, draft.draft.id, from.about);
  if (!resumed) await recordFact(c.place, actorFor(c.desk.owner), `concept-session:${draft.draft.id}`, { kind: "opened", conceptId: name });
  const path = draftPath(c.desk.store, draft.draft);
  c.say([
    resumed ? `You have a draft of "${name}" already; here it is again.` : current ? `A draft of the next version of "${name}", from version ${current.version}.` : `A new draft: ${name}.`,
    `Your file:   ${path}`, `Only you can read it. Its name, "${name}", is in the factory's record; its text is not.`,
    `Talk it out: kiln concept talk ${name} ${at(c)}`,
  ].join("\n"), { id: draft.draft.id, name, path, resumed, baseVersion: draft.draft.baseVersion });
  return 0;
}

/** r60 (R7): such a page is read from the code, and not begun by hand. */
async function notAsIs(c: Ctx, name: string): Promise<void> {
  if (viewOf(name, await readConcept(c.place.writer.snapshot, name)) === "as-is" && !inForce(await readConcept(c.place.writer.snapshot, name))) throw new Error(`a name that begins with "${AS_IS}" is for a page of how the code is today, which KILN reads for you: kiln concept as-is ${at(c)}. For how it should be, take another name`);
}
/** r60 (FR-023). A page in force gets a draft of its next version. */
async function correct(c: Ctx, name: string, words: string[]): Promise<number> {
  const [idea, ...more] = words, text = c.a.one("with");
  if (idea === undefined || more.length > 0) throw new Usage(`name one idea, for example i3. See them: kiln concept show ${name}`);
  if (text === undefined) throw new Usage('say what is right: --with "<text>"');
  let id = c.desk.store.openConcept(c.place.factoryId, name)?.id;
  if (id === undefined) {
    const current = await pageAt(c, name);
    if (!current) await mine(c, name); // says how to begin one
    if (!current!.page.ideas.some((i) => i.id === idea)) throw new DraftError(`there is no idea ${idea} in "${name}"`);
    id = startDraft(c.author, c.place.factoryId, name, { page: { ...current!.page, version: current!.version }, also: await alsoHolds(c, name) }).draft.draft.id;
    await recordFact(c.place, actorFor(c.desk.owner), `concept-session:${id}`, { kind: "opened", conceptId: name });
  }
  const o = correctIdea(c.author, id, idea, text), now = o.ideas.find((i) => i.id === idea)!;
  c.say(`In your draft of "${name}" now, as from you:\n  ${idea}  ${now.text}\n${now.origins.some((x) => x.replaces !== undefined) ? "The sentence it replaces stays with it, so KILN will not offer that one again.\n" : ""}Check it and approve it: kiln concept check ${name} ${at(c)}`, { idea: now, path: draftPath(c.desk.store, o.draft) });
  return 0;
}
/** FR-044. `imported`: somebody else's words, or older ones, marked as brought in from the file; else the person's own text. */
async function bringIn(c: Ctx, name: string, file: string, imported: boolean): Promise<number> {
  await notAsIs(c, name);
  if (c.desk.store.openConcept(c.place.factoryId, name)) throw new DraftError(`you have a draft of "${name}" already: approve it, or give it up with kiln concept drop ${name} --draft`);
  const bytes = readFileSync(file);
  if (bytes.length > 500_000 || bytes.includes(0)) throw new Error(`${file} is not a text KILN can take in (Markdown, up to 500 kB)`);
  const r = importText(bytes.toString("utf8"), partOf(name), await readPrd(c.place.writer.snapshot));
  if (r.text.trim() === "") throw new Error(`${file} is empty`);
  const { draft } = startDraft(c.author, c.place.factoryId, name, { text: r.text, also: await alsoHolds(c, name), ...(imported ? { importedFrom: basename(file) } : {}) });
  await recordFact(c.place, actorFor(c.desk.owner), `concept-session:${draft.draft.id}`, { kind: "opened", conceptId: name });
  const path = draftPath(c.desk.store, draft.draft);
  const version = (await readConcept(c.place.writer.snapshot, name))?.version ?? 0;
  c.say([
    `A draft of "${name}", from ${file}. Nothing is approved.`, `Your file:   ${path}`,
    ...(r.kept.length > 0 ? [`Requirements that keep their id: ${r.kept.join(", ")}`] : []),
    ...(r.renumbered.length > 0 ? [`These ids were used already, and got a new number: ${r.renumbered.map((x) => `${x.from} → ${x.to}`).join(", ")}`] : []),
    ...(version > 0 ? [`"${name}" is approved at version ${version}: compare them first with kiln concept diff ${name} ${at(c)}`] : []),
    `See what it still needs: kiln concept check ${name} ${at(c)}`,
  ].join("\n"), { id: draft.draft.id, name, path, kept: r.kept, renumbered: r.renumbered });
  return 0;
}
async function importOne(c: Ctx, name: string, words: string[]): Promise<number> {
  if (words.length !== 1) throw new Usage("name one file to import");
  return bringIn(c, name, words[0], true);
}
async function decline(c: Ctx): Promise<number> {
  const out = await c.place.writer.record("concept-offer-declined", { kind: "decline", conceptId: "" }, actorFor(c.desk.owner));
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  c.say("KILN will not offer a concept set here again. You can still begin one at any time: kiln concept start vision", { declined: true });
  return 0;
}

const NOTHING_NEW = "";
function showSuggestions(c: Ctx, o: OpenDraft, only?: Set<number>): string {
  const shown = o.suggestions.filter((s) => !only || only.has(s.n));
  if (shown.length === 0) return NOTHING_NEW;
  const key = `concept-shown:${o.draft.id}`;
  c.desk.store.setSetting(key, JSON.stringify([...new Set([...(JSON.parse(c.desk.store.setting(key) ?? "[]") as number[]), ...shown.map((s) => s.n)])]));
  return shown.map((s) => describeSuggestion(s, o.ideas)).join("\n\n");
}
/** r60 (FR-025): of an as-is page, the ideas whose code has gone on. */
async function standingHere(c: Ctx, page: Pick<ConceptPage, "view" | "ideas">): Promise<Standing | undefined> {
  const code = page.view === "as-is" ? await codeOf(c.place) : undefined;
  return code && standingOf(page, code.code);
}
async function show(c: Ctx, name: string): Promise<number> {
  if (c.a.has("approved") || c.a.has("version")) {
    const n = c.a.one("version");
    if (n !== undefined && !/^\d+$/.test(n)) throw new Usage("--version is a number");
    const p = await pageAt(c, name, n === undefined ? undefined : Number(n));
    if (!p) throw new Error(n === undefined ? `"${name}" has no approved version` : `"${name}" has no version ${n}`);
    const standing = await standingHere(c, p.page), said = standing && describeStanding(standing);
    c.say(`${p.text}${said ? `\nSince it was read, ${said}. Read the code again: kiln concept as-is ${at(c)}` : ""}`, { version: p.version, view: p.page.view ?? "to-be", ...(standing ?? {}), text: p.text });
    return 0;
  }
  const o = await mine(c, name);
  const suggestions = showSuggestions(c, o);
  const ideas = o.ideas.filter((i) => !i.removed), view = viewOf(name, await readConcept(c.place.writer.snapshot, name)), standing = await standingHere(c, { view, ideas }), since = standing && describeStanding(standing);
  c.say([
    `(${VIEW_WORDS[view ?? "to-be"]}${o.about.commit ? `, read at commit ${o.about.commit.slice(0, 8)}` : ""}${o.about.departsFrom ? `; departs from ${o.about.departsFrom}` : ""}${o.about.experience ? "; an experience concept" : ""})${since ? `\nSince it was read, ${since}.` : ""}`, "",
    o.text.trimEnd(), "", "── where the ideas come from ──", ...ideas.map((i) => `${i.id}  ${i.origins.map(originText).join("; ")}${i.assumption ? "; assumption" : ""}`),
    ...(suggestions ? ["", "── suggestions, not in the draft ──", suggestions, "", `Take them in: kiln concept accept ${name} <number>... ${at(c)}`] : []), "", `Your file: ${draftPath(c.desk.store, o.draft)}`,
  ].join("\n"), { id: o.draft.id, path: draftPath(c.desk.store, o.draft), view: view ?? "to-be", ...o.about, ...(standing ?? {}), text: o.text, ideas, suggestions: o.suggestions });
  return 0;
}
async function edit(c: Ctx, name: string): Promise<number> {
  const path = draftPath(c.desk.store, (await mine(c, name)).draft);
  c.say(path, { path });
  return 0;
}

const numbers = (words: string[]): number[] => words.flatMap((w) => w.split(",")).filter(Boolean).map((w) => { if (!/^\d+$/.test(w)) throw new Usage(`"${w}" is not a number`); return Number(w); });
async function acceptSome(c: Ctx, name: string, words: string[]): Promise<number> {
  const o = await mine(c, name);
  let ns = numbers(words);
  if (c.a.has("all")) {
    if (ns.length > 0) throw new Usage("name suggestions, or --all");
    const seen = new Set(JSON.parse(c.desk.store.setting(`concept-shown:${o.draft.id}`) ?? "[]") as number[]);
    const unseen = o.suggestions.filter((s) => !seen.has(s.n));
    if (unseen.length > 0) {
      c.say(`${showSuggestions(c, o, new Set(unseen.map((s) => s.n)))}\n\nYou had not seen these. Nothing was accepted: run it again to accept all ${o.suggestions.length}.`, { accepted: [], unseen: unseen.map((s) => s.n) });
      return 1;
    }
    ns = o.suggestions.map((s) => s.n);
  }
  if (o.suggestions.length === 0) throw new Error("there are no open suggestions");
  if (ns.length === 0) throw new Usage(`name a suggestion: ${o.suggestions.map((s) => s.n).join(", ")}`);
  const r = await take(c, o, ns);
  c.say(r.text, { accepted: r.accepted, outdated: r.outdated });
  return r.outdated.length > 0 ? 1 : 0;
}
async function take(c: Ctx, o: OpenDraft, ns: number[]): Promise<{ text: string; accepted: number[]; outdated: number[] }> {
  const { accepted, outdated } = accept(c.author, o.draft.id, ns);
  const own = accepted.filter((n) => o.suggestions.find((s) => s.n === n)?.yours);
  const mark = own.length === 0 ? "They are marked as suggested and accepted by you." : own.length === accepted.length ? "They are marked as from you: you had said them." : `${own.join(", ")}: from you, because you had said it. The others are marked as suggested and accepted by you.`;
  if (accepted.length > 0) await recordFact(c.place, actorFor(c.desk.owner), `concept-accepted:${randomUUID()}`, { kind: "accepted", conceptId: o.draft.name, count: accepted.length });
  return { accepted, outdated, text: [...(accepted.length > 0 ? [`In your draft now: ${accepted.join(", ")}. ${mark}`] : []), ...(outdated.length > 0 ? [`Not taken in: ${outdated.join(", ")}. You changed the words they were made for.`] : [])].join("\n") };
}
async function dropSome(c: Ctx, name: string, words: string[]): Promise<number> {
  if (c.a.has("draft")) {
    const d = c.desk.store.openConcept(c.place.factoryId, name);
    if (!d) throw new DraftError(`you have no open draft of "${name}"`);
    giveUp(c.author, d.id);
    c.say(`The draft is given up. Its file stays where it is: ${draftPath(c.desk.store, d)}`, { id: d.id, state: "dropped" });
    return 0;
  }
  const ns = numbers(words);
  if (ns.length === 0) throw new Usage("name a suggestion, or --draft to give the whole draft up");
  drop(c.author, (await mine(c, name)).draft.id, ns);
  c.say(`Dropped: ${ns.join(", ")}`, { dropped: ns });
  return 0;
}

// ── the conversation ──
async function setup(c: Ctx): Promise<number> {
  const { client, factoryId, store, configDir } = c.place;
  if (!client && !c.a.has("factory") && !readConfig(configDir).factories.has(factoryId)) throw new Usage("which factory is this? name it with --factory, or start it first");
  return conceptSetup({ factoryId, store, configDir, by: person(c.desk, configDir).by, model: c.a.one("model"), local: c.a.has("local"), research: c.a.one("research"), thisFactoryOnly: c.a.has("this-factory-only"), yes: c.a.has("yes"), at: at(c), ...(client ? { client } : {}) }, c.say);
}
/** FR-050: no session before a person has said what may leave. */
export function chosen(c: Ctx): void {
  const why = notChosen(c.place.configDir, c.place.factoryId, at(c));
  if (why) throw new Error(why);
}
export const WHERE = { local: "on this machine", private: "on your own network", remote: "in the cloud: what you write is sent there" };
function modelLine(c: Ctx): string {
  const m = benchModelFor(readConfig(c.place.configDir), c.place.factoryId, MAKER);
  return `The concept-maker runs on ${m.model}, ${WHERE[m.locality]}.`;
}
const ENDED = ["complete", "stopped", "cancelled"];
/** One turn: the session is private, the factory hears its number. */
async function turn(c: Ctx, o: OpenDraft, t: Turn, said?: string, progress = true): Promise<{ message: ConceptMessage; suggestions: Set<number> }> {
  const { store } = c.desk;
  const session = store.addConceptTurn(o.draft.id, t, said);
  const started = await c.place.client!.bench.start(session.id);
  if ("refused" in started) throw new Error(started.detail);
  let told = false;
  const since = Date.now();
  while (!ENDED.includes(store.session(session.id)!.state)) {
    await new Promise((r) => setTimeout(r, 150));
    if (progress && !told && !c.json && Date.now() - since > 2000 && store.session(session.id)!.state === "waiting") {
      told = true;
      const s = await c.place.client!.bench.status(session.id);
      if ("waitingFor" in s && s.waitingFor) console.log(`(waiting: ${s.waitingFor})`);
    }
  }
  const end = store.session(session.id)!;
  if (end.state !== "complete") throw new Error(`no answer: ${whyStopped(end.stopCode ?? "cancelled")}${end.errorDetail ? ` (${end.errorDetail.split("\n")[0]})` : ""}. ${said === undefined ? "" : "What you wrote is kept."}`.trim());
  const message = store.conceptMessages(o.draft.id).find((m) => m.sessionId === session.id && m.from === MAKER)!;
  return { message, suggestions: new Set(store.conceptSuggestions(o.draft.id).filter((s) => s.sessionId === session.id).map((s) => s.n)) };
}
function spoken(c: Ctx, id: string, r: { message: ConceptMessage; suggestions: Set<number> }): string {
  const { text, detail } = r.message;
  const suggestions = showSuggestions(c, readDraft(c.author, id), r.suggestions);
  return [
    text, ...(suggestions ? [`Suggestions, not in your draft:\n${suggestions}`] : []), ...(detail.open ? [`Still open:\n${detail.open.map((x) => `- ${x}`).join("\n")}`] : []),
    ...(detail.tooDeep ? [`For later, not for a concept: ${detail.tooDeep}\n(keep it: kiln note "…")`] : []), ...(detail.notes ?? []).map((n) => `(${n})`),
    ...(detail.question ? [`${detail.question.text}${detail.question.why ? `\n(${detail.question.why})` : ""}`] : []),
  ].join("\n\n");
}
async function sayOne(c: Ctx, name: string, words: string[]): Promise<number> {
  const text = words.join(" ").trim();
  if (text === "") throw new Usage("say something");
  chosen(c);
  const o = await mine(c, name);
  if (!c.json) console.log(`${modelLine(c)}\n`);
  const r = await turn(c, o, { task: "talk" }, text);
  c.say(spoken(c, o.draft.id, r), { message: r.message, suggestions: c.desk.store.conceptSuggestions(o.draft.id).filter((s) => r.suggestions.has(s.n)) });
  return 0;
}

const HELP = "Write what you think, and an empty line sends nothing. /show  /accept <numbers>  /drop <numbers>  /write-up [section]  /check  /end";
async function talk(c: Ctx, name: string): Promise<number> {
  chosen(c);
  const id = (await mine(c, name)).draft.id;
  const first = Math.max(0, ...c.desk.store.conceptSuggestions(id).map((s) => s.n));
  let takenIn = 0;
  const missing = searchMissing(c.place.configDir, c.place.factoryId);
  console.log(`${modelLine(c)}\n${missing ? `${missing}\n` : ""}This conversation is yours alone. Nothing enters your draft until you accept it.\n${HELP}`);
  const last = c.desk.store.conceptMessages(id).at(-1);
  if (last) console.log(`\nYou were here:\n${last.text}${last.detail.question ? `\n\n${last.detail.question.text}` : ""}`);
  const rl = createInterface({ input: process.stdin, output: process.stdin.isTTY ? process.stdout : undefined, prompt: "\n> " });
  let ended = false; // piped input ends while a line is still being answered
  rl.once("close", () => { ended = true; });
  const ask = (): void => { if (!ended) rl.prompt(); };
  ask();
  for await (const raw of rl) {
    const line = raw.trim();
    try {
      const [cmd, ...rest] = line.split(/\s+/);
      const o = await numbered(c, id); // what was written in the editor meanwhile counts
      if (line === "") { /* nothing said */ }
      else if (cmd === "/end") break;
      else if (cmd === "/show") await show(c, name);
      else if (cmd === "/check") await check(c, name);
      else if (cmd === "/accept") { const r = await take(c, o, numbers(rest)); takenIn += r.accepted.length; console.log(r.text); }
      else if (cmd === "/drop") { drop(c.author, id, numbers(rest)); console.log(`Dropped: ${rest.join(", ")}`); }
      else if (cmd === "/write-up") await write(c, o, rest.length > 0 ? rest.join(" ") : undefined);
      else if (cmd.startsWith("/")) console.log(HELP);
      else console.log(`\n${spoken(c, id, await turn(c, o, { task: "talk" }, line))}`);
    } catch (e) {
      console.log((e as Error).message);
    }
    ask();
  }
  rl.close();
  // FR-014: what was settled, what is open, what could come next. From what KILN knows, not from what a model says of it.
  const o = readDraft(c.author, id);
  const open = openQuestions(parseBlocks(o.text));
  const review = await reviewOf(c, o);
  const stops = review.findings.filter((f) => f.stops);
  const unwritten = o.ideas.some((i) => !i.removed && !i.wording.writtenUp);
  const waiting = o.suggestions.length;
  console.log([
    "", "── where it stands ──", `Settled: ${o.ideas.filter((i) => !i.removed).length} ideas in your draft${takenIn > 0 ? `, ${takenIn} of the suggestions among them taken in now` : ""}.`,
    `Open: ${open.length > 0 ? open.map((q) => `\n  - ${q}`).join("") : "no question stands in the draft."}`,
    ...(waiting > 0 ? [`Not answered: ${waiting} suggestion${waiting === 1 ? "" : "s"}${first > 0 ? "" : " from this conversation"} (${o.suggestions.map((s) => s.n).join(", ")}).`] : []),
    `Next: ${waiting > 0 ? `answer the suggestions (kiln concept show ${name})` : unwritten ? `have it written up as finished text (kiln concept write-up ${name})` : stops.length > 0 ? `${stops[0].text}` : `check it and approve it (kiln concept check ${name})`}.`,
  ].join("\n"));
  return 0;
}

async function write(c: Ctx, o: OpenDraft, section?: string): Promise<{ section: string; suggestions: number[] }[]> {
  const out: { section: string; suggestions: number[] }[] = [];
  for (const t of sectionsToWrite(o, section)) {
    if (!c.json) console.log(`\nWriting ${t.section ? `"${t.section}"` : "the opening"}…`);
    const r = await turn(c, o, t);
    out.push({ section: t.section, suggestions: [...r.suggestions] });
    if (!c.json) console.log(`\n${spoken(c, o.draft.id, r)}${r.suggestions.size === 0 ? "\n(it proposed no text for this section)" : ""}`);
  }
  return out;
}
async function writeUp(c: Ctx, name: string): Promise<number> {
  chosen(c);
  const o = await mine(c, name);
  if (o.ideas.every((i) => i.removed)) throw new Error("there is nothing in the draft to write up yet");
  if (!c.json) console.log(modelLine(c));
  const out = await write(c, o, c.a.one("section"));
  const all = out.flatMap((x) => x.suggestions);
  if (c.json) console.log(JSON.stringify(out));
  else if (all.length > 0) console.log(`\nYour draft is as it was. Take a section in: kiln concept accept ${name} <number>... ${at(c)}\nOr keep your own words, and edit: ${draftPath(c.desk.store, o.draft)}`);
  return all.length > 0 ? 0 : 1;
}

// ── research for a concept (R13) ──
async function research(c: Ctx, name: string, words: string[]): Promise<number> {
  const question = words.join(" ").trim();
  if (question === "") throw new Usage("ask a question");
  chosen(c);
  await mine(c, name);
  const about = await c.place.client!.bench.about();
  if ("refused" in about) throw new Error(about.detail);
  const v = askQuestion(await depsFor(c.desk, about, MAKER), question, about.factoryId, { noteIds: c.a.all("note"), codePaths: c.a.all("path"), addresses: c.a.all("web") });
  researchRequested(c.desk.workshopLog, v.session, c.desk.owner);
  const { id } = v.session;
  const missing = searchMissing(c.place.configDir, c.place.factoryId);
  c.say([
    id, "", describePlan(v), ...(missing ? ["", missing] : []), "", `Start it:  kiln research confirm ${id} --digest ${v.plan.digest.slice(0, 8)} ${at(c)}`, `Change it: kiln research plan ${id} --path <pattern> ${at(c)}`, `Then take in what you want: kiln concept take ${name} ${id} ${at(c)}`,
  ].join("\n"), { id, digest: v.plan.digest, files: v.files, web: v.webNote, plan: v.plan, ...(missing ? { missing } : {}) });
  return 0;
}
/** Where a finding stands: a page and the day it was read, or a file and its commit. */
const citation = (s: SourceRow): Citation => ({ ref: s.url ?? s.ref, at: s.commit?.slice(0, 12) ?? new Date(s.readAt).toISOString().slice(0, 10) });
async function takeIn(c: Ctx, name: string, words: string[]): Promise<number> {
  const [id, ...some] = words;
  if (id === undefined) throw new Usage("name a research, and which of its findings");
  const { store } = c.desk;
  const s = store.session(id);
  if (!s || s.kind !== "research") throw new Error(`no research ${id}`);
  const read = store.numberedSources(id);
  if (read.some((x) => x.restricted)) throw new Error(`${id} read restricted knowledge: nothing of it can go into a concept, which everybody reads`);
  const found = answerOf(store, id)?.findings ?? [];
  if (found.length === 0) throw new Error(`${id} has no findings${s.state === "complete" ? "" : `: it is ${s.state}`}`);
  const o = await mine(c, name);
  const wanted = numbers(some);
  if (wanted.length === 0) {
    c.say(`${found.map((f, i) => `${i + 1}. ${f.text}\n   ${f.sources.length > 0 ? f.sources.map((n) => citation(read[n - 1]).ref).join(", ") : "no source: it cannot be taken in"}`).join("\n")}\n\nTake some in: kiln concept take ${name} ${id} <number>... ${at(c)}`, found.map((f, i) => ({ n: i + 1, text: f.text, citations: f.sources.map((n) => citation(read[n - 1])) })));
    return 0;
  }
  for (const n of wanted) {
    if (!found[n - 1]) throw new Error(`${id} has no finding ${n}: it has ${found.length}`);
    if (found[n - 1].sources.length === 0) throw new Error(`finding ${n} rests on nothing that was read. Nothing was taken in: if you hold it to be true, write it yourself`);
  }
  // the person's own command is the accept
  const ns = store.addConceptSuggestions(o.draft.id, wanted.map((n) => {
    const f = found[n - 1];
    return { op: "add" as const, ideaId: null, section: c.a.one("section") ?? "What research found", text: inert(f.text), paragraphs: [], reason: "", assumption: false, basis: {}, sessionId: id, citations: f.sources.map((k, i) => ({ ...citation(read[k - 1]), ...(i === 0 && f.quote ? { quote: f.quote } : {}) })) };
  }));
  accept(c.author, o.draft.id, ns, "researcher");
  await recordFact(c.place, actorFor(c.desk.owner), `concept-accepted:${randomUUID()}`, { kind: "accepted", conceptId: name, count: ns.length });
  c.say(`In your draft now, marked as from research, with ${ns.length === 1 ? "its source" : "their sources"}: ${wanted.join(", ")}. KILN checked that each source was read, not that it supports the finding: that is yours to judge.`, { taken: wanted });
  return 0;
}

// ── the shared set ──
function toApprove(c: Ctx, o: OpenDraft): Draft {
  const i = c.a.one("interface");
  if (i !== undefined && i !== "true" && i !== "false") throw new Usage("--interface is true or false");
  return { conceptId: o.draft.name, markdown: o.text, ideas: o.ideas, lastIdea: o.draft.lastIdea, baseVersion: o.draft.baseVersion, suggestions: o.suggestions.map((s) => s.n), ...o.about, ...(o.draft.also.includes("brief") ? { also: ["brief" as const] } : {}), ...(i === undefined ? {} : { interface: i === "true" }) };
}
const reviewOf = (c: Ctx, o: OpenDraft): Promise<Review> => reviewDraft(c.place.set, toApprove(c, o), actorFor(c.desk.owner));
const lines = (fs: Finding[], mark: string): string[] => fs.map((f) => `  ${mark} ${f.text}`);
function describeReview(c: Ctx, o: OpenDraft, r: Review): string {
  const [stops, shows] = [r.findings.filter((f) => f.stops), r.findings.filter((f) => !f.stops)];
  const name = o.draft.name;
  return [
    withoutIds(o.text).trimEnd(), "", `── ${name}, version ${r.page.version} ──`,
    ...(stops.length > 0 ? ["This has to change before you can approve it:", ...lines(stops, "✗")] : ["Nothing stops an approval."]),
    ...(shows.length > 0 ? ["Worth a look; none of it stops you:", ...lines(shows, "·")] : []),
    ...(r.requirements ? [`Requirements: ${(Object.entries(r.requirements) as [string, string[]][]).filter(([, ids]) => ids.length > 0).map(([what, ids]) => `${what}: ${ids.join(", ")}`).join("; ") || "none added, changed or retired"}`] : []),
    ...(r.linkedFrom.length > 0 ? [`These pages link to it, and read them again if you changed what they rely on: ${r.linkedFrom.join(", ")}`] : []),
    ...(r.movedTo !== undefined ? [`"${name}" has moved on to version ${r.movedTo} since you began: kiln concept diff ${name} ${at(c)}`] : []),
    ...(stops.length === 0 && r.movedTo === undefined ? ["KILN checks for what is missing, not whether it is right or well written: that is yours to judge.", `Approve exactly this text: kiln concept approve ${name} --digest ${r.digest.slice(0, 12)}${r.page.interface === undefined ? "" : ` --interface ${r.page.interface}`} ${at(c)}`] : []),
  ].join("\n");
}
async function check(c: Ctx, name: string): Promise<number> {
  const o = await mine(c, name);
  const r = await reviewOf(c, o);
  // r60 (FR-005): from recorded links alone. Shown before the approval, and stops nothing
  const touches = await whatItTouches(c.place.store, name, r.requirements ? [...r.requirements.changed, ...r.requirements.retired] : []);
  const differ = (await openDifferences(c.place.writer.snapshot)).filter((d) => d.concepts.some((x) => x.id === name)).map((d) => d.id);
  const said = [...describeTouched(touches), ...(differ.length > 0 ? [`Merged code may say something else, and nobody has decided yet (inferred): ${differ.join(", ")}. See: kiln concept differences ${at(c)}`] : [])];
  c.say([describeReview(c, o, r), ...(said.length > 0 ? ["", ...said] : [])].join("\n"), { touches, differences: differ, digest: r.digest, version: r.page.version, findings: r.findings, linkedFrom: r.linkedFrom, ...(r.requirements ? { requirements: r.requirements } : {}), ...(r.movedTo === undefined ? {} : { movedTo: r.movedTo }) });
  return r.findings.some((f) => f.stops) || r.movedTo !== undefined ? 1 : 0;
}
async function approve(c: Ctx, name: string): Promise<number> {
  const o = await mine(c, name);
  const draft = toApprove(c, o);
  const digest = c.a.one("digest");
  const r = await reviewOf(c, o);
  if (digest === undefined || digest.length < 8 || !r.digest.startsWith(digest)) {
    c.say(`${describeReview(c, o, r)}\n\n${digest === undefined ? "This is what you would approve. Nothing was approved." : "The text is not the one you were shown. This is it now; nothing was approved."}`, { digest: r.digest, findings: r.findings, approved: false });
    return 1;
  }
  const done = await approveConcept(c.place.set, draft, person(c.desk, c.place.configDir), digest);
  c.desk.store.setConceptState(o.draft.id, "approved");
  let fed = "";
  if (o.draft.part === "brief" || o.draft.also.includes("brief")) {
    const w = writeRoadmapBrief(c.place.configDir, mergeBriefIntoRoadmapBrief(readRoadmapBrief(c.place.configDir), withoutIds(o.text)));
    fed = w.ok ? "\nThe roadmap brief has it too." : `\nThe roadmap brief was not updated: ${w.faults.map((x) => x.detail).join("; ")}`;
  }
  c.say(`${done.repeated ? "It is approved already" : "Approved"}: ${name}, version ${done.version}\n${done.path} in ${c.place.vault}${fed}`, done);
  return 0;
}
async function share(c: Ctx, name: string): Promise<number> {
  const r = await shareDraft(c.place.set, toApprove(c, await mine(c, name)), person(c.desk, c.place.configDir));
  c.say(`Your draft is in the shared set, marked as a draft: ${r.path}\nThe conversation is not. Share again after you change it.`, r);
  return 0;
}
async function owner(c: Ctx, name: string): Promise<number> {
  const to = c.a.one("to");
  if (!to) throw new Usage("say who takes it over: --to <person>");
  const r = await handOver(c.place.set, name, actorFor(to), person(c.desk, c.place.configDir));
  c.say(`"${name}" is ${r.to}'s now (it was ${r.from}'s)`, r);
  return 0;
}

async function diff(c: Ctx, name: string): Promise<number> {
  const o = await mine(c, name);
  const wanted = c.a.one("with");
  if (wanted !== undefined && !/^\d+$/.test(wanted)) throw new Usage("--with is a version's number");
  const other = await pageAt(c, name, wanted === undefined ? undefined : Number(wanted));
  if (!other) throw new Error(wanted === undefined ? `"${name}" has no approved version to compare with` : `"${name}" has no version ${wanted}`);
  const then = new Map(parseBlocks(other.page.body).blocks.map((b) => [b.id ?? b.text, b]));
  const now = new Map(parseBlocks(o.text).blocks.map((b) => [b.id ?? b.text, b]));
  const entries = [
    ...[...now].flatMap(([k, b]) => { const was = then.get(k); return !was ? [{ what: "new", section: b.section, now: b.text }] : was.text !== b.text ? [{ what: "changed", section: b.section, was: was.text, now: b.text }] : []; }),
    ...[...then].filter(([k]) => !now.has(k)).map(([, b]) => ({ what: "gone", section: b.section, was: b.text })),
  ];
  if (c.a.has("confirm")) {
    const current = await pageAt(c, name);
    if (current && current.version !== o.draft.baseVersion) continueFrom(c.author, o.draft.id, { version: current.version, lastIdea: current.page.lastIdea }, { lastIdea: o.draft.baseVersion === 0 ? 0 : (await pageAt(c, name, o.draft.baseVersion))!.page.lastIdea });
  }
  const text = entries.map((e) => `${e.what}${e.section ? `, in "${e.section}"` : ""}:${"was" in e ? `\n  - ${e.was}` : ""}${"now" in e ? `\n  + ${e.now}` : ""}`).join("\n\n");
  const next = c.a.has("confirm") ? `\n\nYour draft goes on from version ${other.version}. What it leaves out of that version is gone when you approve it.` : other.version !== o.draft.baseVersion && wanted === undefined ? `\n\nYour draft was made from version ${o.draft.baseVersion}. Take in what you want to keep, then go on from version ${other.version}: kiln concept diff ${name} --confirm ${at(c)}` : "";
  c.say(`Your draft beside version ${other.version}:\n\n${text || "no difference"}${next}`, { version: other.version, entries });
  return 0;
}

async function list(c: Ctx): Promise<number> {
  const read = c.place.writer.snapshot;
  const [records, missing] = [await readConcepts(read), await missingParts(read)];
  const drafts = c.desk.store.conceptDrafts(c.place.factoryId, "open");
  const rows = records.map((r) => ({ name: r.conceptId, status: inForce(r) ? "approved" : "draft, shared", version: r.version, view: r.view ?? "to-be", owner: r.owner, openQuestions: r.openQuestions, yourDraft: drafts.some((d) => d.name === r.conceptId), ...(inForce(r)?.page ? { page: inForce(r)!.page } : {}) }));
  const own = drafts.filter((d) => !records.some((r) => r.conceptId === d.name)).map((d) => ({ name: d.name, status: "draft, yours alone", version: 0, view: viewOf(d.name) ?? "to-be" as const, owner: actorFor(c.desk.owner), openQuestions: openQuestions(parseBlocks(readDraft(c.author, d.id).text)).length, yourDraft: true }));
  for (const r of rows) if (r.view === "as-is" && r.version > 0) { // what has gone on since is said beside the page, which stays as it is
    const p = await pageAt(c, r.name), standing = p && (await standingHere(c, p.page));
    if (standing) Object.assign(r, { changed: describeStanding(standing) });
  }
  const all = [...rows, ...own];
  c.say([
    ...(all.length > 0 ? all.map((r) => `${r.name.padEnd(24)}  ${(r.version ? `${r.status}, version ${r.version}` : r.status).padEnd(22)}  ${VIEW_WORDS[r.view].padEnd(15)}  ${r.owner}${"changed" in r && r.changed ? `  (${r.changed})` : ""}${r.openQuestions ? `  ${r.openQuestions} open question${r.openQuestions === 1 ? "" : "s"}` : ""}${r.yourDraft && r.version ? "  (you have a draft)" : ""}${"page" in r ? `  (on the ${r.page}'s page)` : ""}`) : ["no concept yet. Begin with: kiln concept start vision"]),
    ...(missing.length > 0 ? [`Still needed before the first feature: ${missing.join(", ")}`] : []),
  ].join("\n"), { concepts: all, missing });
  return 0;
}
async function map(c: Ctx, name: string): Promise<number> {
  const all = neighbours(await loadSet(c.place.vault, c.place.writer.snapshot));
  const some = name ? all.filter((n) => n.page.conceptId === name) : all;
  if (name && some.length === 0) throw new Error(`"${name}" is not in the shared set`);
  c.say(some.map(({ page, to, from }) => `${nameOf(page)}  ${page.title} (${VIEW_WORDS[page.view ?? "to-be"]}${page.departsFrom ? `, departs from ${page.departsFrom}` : ""})${page.status === "draft" ? " (draft)" : ""}\n  ${sentenceOf(page)}\n  links to:    ${to.join(", ") || "nothing yet"}\n  linked from: ${from.join(", ") || "nothing yet"}`).join("\n\n") || "no concept is shared yet", some.map(({ page, to, from }) => ({ name: nameOf(page), title: page.title, status: page.status, path: page.path, to, from })));
  return 0;
}
/** FR-071–FR-073. The same comparison as the Roadmap gate's, with the open questions themselves: here the pages can be read. */
async function coverage(c: Ctx): Promise<number> {
  const { store, vault, writer } = c.place;
  const [all, version] = [await allRoadmapRows(store), await latestPassingVersion(store)];
  const rows = version ? all.filter((r) => version.rowIds?.includes(r.id ?? "")) : all;
  const e = await conceptEvidence(writer.snapshot, rows);
  if (!e) { c.say("There is no concept set here, and it was declined. Begin one at any time: kiln concept start vision", null); return 0; }
  const behind = new Set(e.readiness.flatMap((r) => r.concepts.filter((x) => x.openQuestions > 0).map((x) => x.id)));
  const pages = behind.size > 0 ? await loadSet(vault, writer.snapshot) : [];
  const questions = new Map([...behind].flatMap((id): [string, string[]][] => { const p = pages.find((x) => x.conceptId === id && x.status === "approved") ?? pages.find((x) => x.conceptId === id); return p ? [[id, openQuestions(parseBlocks(p.body))]] : []; }));
  c.say(describeConcepts(e, questions), { ...e, questions: Object.fromEntries(questions) });
  return 0;
}
async function defer(c: Ctx, _name: string, words: string[]): Promise<number> {
  const [id, ...more] = words;
  const [reason, undo] = [c.a.one("reason")?.trim(), c.a.has("undo")];
  if (id === undefined || more.length > 0) throw new Usage("name one requirement, for example CAP-3");
  if (undo === (reason !== undefined && reason !== "")) throw new Usage("say why with --reason, or take it back with --undo");
  const out = await c.place.writer.record(`concept-defer:${randomUUID()}`, { kind: "defer", conceptId: "prd", requirement: id, reason: undo ? null : reason! }, actorFor(c.desk.owner));
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  c.say(undo ? `${id} is no longer deferred.` : `${id} is deferred: ${reason}`, { requirement: id, deferred: !undo });
  return 0;
}
async function forget(c: Ctx, name: string): Promise<number> {
  const { store } = c.desk;
  const drafts = store.conceptDrafts(c.place.factoryId).filter((d) => d.name === name);
  if (drafts.length === 0) throw new DraftError(`you have never worked on "${name}" here`);
  const messages = drafts.reduce((n, d) => n + store.conceptMessages(d.id).length, 0);
  const suggestions = drafts.reduce((n, d) => n + store.conceptSuggestions(d.id).length, 0);
  const what = `${messages} message${messages === 1 ? "" : "s"} and ${suggestions} suggestion${suggestions === 1 ? "" : "s"} about "${name}"`;
  if (!c.a.has("yes")) {
    c.say(`This would delete ${what}, for good. Your draft, whose ideas are in it, and every shared page stay.\nTo do it: kiln concept forget ${name} --yes ${at(c)}`, { messages, suggestions, deleted: false });
    return 1;
  }
  for (const d of drafts) { store.forgetConversation(d.id); store.setSetting(`concept-shown:${d.id}`, "[]"); }
  c.say(`Deleted: ${what}.`, { messages, suggestions, deleted: true });
  return 0;
}

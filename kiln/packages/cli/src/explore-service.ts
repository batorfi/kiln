// r61 T063, T064 (FR-053, FR-054, research R14): what the page Explore shows and does. A space belongs to no factory, so the front door answers. Everything here is what `kiln explore` calls too. The explored repository is only read.
// A question is private to its person: its words are in no address, in no log and in no list of work. What the repository says is text, never markup and never a command, until a person said yes to exactly these commands.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { BenchStore } from "#bench/store.ts";
import { whyStopped } from "#bench/research.ts";
import { showRecord } from "#durable/record/tools.ts";
import { ask, confirmed, openPrivate, questionNamed, questionsOf, scannedMaterial, shown, trace, type Mine } from "#explore/ask.ts";
import type { Cited, Claim } from "#explore/claims.ts";
import { ExploreError, lookAt } from "#explore/clone.ts";
import { placeOf, type Corrected, type Kept } from "#explore/keep.ts";
import { baselineOf, factsOf, hotSpotView, mapView, statusView, undescribed, type Facts } from "#explore/look.ts";
import type { SpaceModel } from "#explore/model.ts";
import { firstPages, withSpace } from "#explore/serve.ts";
import { contentsOf, findSpace, homeOf, listSpaces, openSpace, removeSpace, type Home, type Space } from "#explore/space.ts";
import { planTests, runTests } from "#explore/tests.ts";
import { drawn, entriesOf, outlineOf, startOf, walkFrom, type Trace } from "#explore/trace.ts";
import { listPages, type Entry } from "#knowledge/find.ts";
import { pageParts } from "#knowledge/page-parts.ts";
import { readConfig } from "#record/config/read.ts";
import { git, GitFailure } from "#scan/git.ts";
import { driftedPages, modulePagePath } from "#scan/pages.ts";
import { printable, withholdSecrets } from "#scan/secrets.ts";
import { moduleId } from "#scan/structure.ts";
import type { Route } from "#server/http.ts";
import { Fault, twice } from "./confirm.ts";
import { askedAbout, letGo } from "./explore-ask.ts";
import { budgetOf, choices, choose, ensureSettings, inUse, modelFor, takeModel } from "./explore-model.ts";
import { pictureView, type PictureView } from "./concept-view.ts";
import { partsOf } from "./knowledge-service.ts";
import { act, look, modelSaid, only, query, text, type Fields, type ModelSaid } from "./web-acts.ts";

export interface ExploreDeps {
  hostDir: string; configDir: string; me: () => string; changed: () => void;
  /** Of a space. A test plays it. */
  model?: (s: Space) => Promise<SpaceModel | undefined>;
  installed?: () => string[];
}
/** Something that goes on after the answer. It is known as long as KILN runs; what it did is in the space. */
interface Work { what: "open" | "scan" | "tests" | "ask"; space: string; since: number; state: "running" | "done" | "failed"; said?: string; stop: () => void; stopping?: true }
const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url)), MOST_QUESTION = 2000, MOST_LINES = 120;

/** A scan reads and compares for minutes, so it is a process of its own, and the pages go on answering. It ends with KILN; what it finished is kept. */
const scans = new Set<ChildProcess>();
let watching = false;
const endScans = (): void => { for (const c of scans) c.kill("SIGTERM"); };

/** As a drawing, for whoever likes one: the steps say the same. The double frame that Obsidian draws round the start would be a link here. */
function pictureOf(t: Trace): PictureView | null { if (t.links.length === 0) return null; const p = pictureView({ fence: "mermaid", source: drawn(t).replace(/^```mermaid\n|\n```$/g, "").replace(/\[\[("[^\n]*")\]\]/g, "[$1]"), sentence: "What calls what, from where it starts." }); return p.scene ? p : null; }
/** What the building blocks say names commands of the terminal. A page has buttons for these. */
export function withoutCommands(said: string): string {
  const out = said.replace(/(^|[.;] )([^.;:]*): kiln explore[\s\S]*$/, (_all, lead: string, words: string) => (lead === "" ? words : words.split(" ").length <= 7 ? lead.trim() : lead + words));
  return printable(out.replace(/[:,]? ?`?kiln explore[\s\S]*$/, "")).trim();
}
const why = (e: unknown): string => (e instanceof GitFailure ? `git could not read the repository: ${e.reason}` : withoutCommands((e as Error).message));
/** A reason that a person can read becomes the answer. Anything else is KILN's own fault, and stays one. */
async function told<T>(go: () => Promise<T>): Promise<T> { try { return await go(); } catch (e) { if (/works without a model, so it cannot answer/.test((e as Error)?.message)) throw new Fault(409, "something else works in this space now, such as its tests. Your question was not asked. Ask it when that has finished"); if (e instanceof ExploreError || e instanceof GitFailure) throw new Fault(422, why(e)); throw e; } }
const clean = <T>(x: T): T => (typeof x === "string" ? printable(x) : Array.isArray(x) ? x.map(clean) : x !== null && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [printable(k), clean(v)])) : x) as T;
const size = (n: number): string => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const PHASES: Record<string, string> = { inventory: "Listing the files", structure: "Reading modules and what they use", repository: "Reading the history", "build-ci": "Finding the commands and tests", reconciliation: "Comparing with the documents", synthesis: "Writing the pages" };
const phaseOf = (p: { phase?: string; module?: number }): string => (p.phase?.startsWith("understanding") ? `A model describes module ${p.module ?? 1}` : (PHASES[p.phase ?? ""] ?? "Starting"));
const WORDS: Record<string, string> = { waiting: "waiting", running: "being answered", asking: "being answered", stopped: "no answer", cancelled: "stopped" };

export class ExploreService {
  private readonly d: ExploreDeps;
  private readonly work: Work[] = [];
  constructor(d: ExploreDeps) { this.d = d; }
  private get home(): Home { return homeOf(this.d.hostDir); }
  private get by(): string { return this.d.me().replace(/^human@/, ""); }
  private async space(name: string): Promise<Space> { if (name === "") throw new Fault(400, "say which space", { field: "space" }); const s = (await listSpaces(this.home)).find((x) => x.name === name); if (!s) throw new Fault(404, "this space is not there any more", { stale: true }); return told(() => findSpace(this.home, name)); }
  private model(): (s: Space) => Promise<SpaceModel | undefined> { return this.d.model ?? modelFor({ configDir: this.d.configDir, hostDir: this.d.hostDir, say: () => { /* the page says which model it is */ } }); }

  /** Goes on after the answer. The reason of an end that was not hoped for is kept for the page. */
  private begin(what: Work["what"], space: string, stop: () => void, go: Promise<string | undefined>): Work {
    const w: Work = { what, space, since: Date.now(), state: "running", stop }; for (let i = this.work.length; i-- > 0; ) if (this.work[i]!.what === what && this.work[i]!.space === space && this.work[i]!.state !== "running") this.work.splice(i, 1);
    this.work.push(w); const over = (state: "done" | "failed", said?: string): void => { w.state = state; if (said) w.said = said; this.d.changed(); };
    go.then((said) => over("done", said), (e: unknown) => { if (!(e instanceof ExploreError) && !(e instanceof GitFailure)) console.error(`note: work on a space ended: ${(e as Error).name}`); over("failed", why(e)); }); this.d.changed(); return w;
  }
  private running(what: Work["what"], space: string): Work | undefined { return this.work.find((w) => w.what === what && w.space === space && w.state === "running"); }
  private at(space: string): object[] { return this.work.filter((w) => w.space === space).map((w) => ({ what: w.what, since: w.since, state: w.state, said: w.said ?? null, stopping: w.stopping ?? false })); }

  // ── reading ──
  async list(): Promise<object> {
    const all = await listSpaces(this.home), rows = [];
    for (const s of all) {
      if (s.state !== "ready") { rows.push({ name: s.name, state: s.state }); continue; }
      const v = await told(() => statusView(s)); rows.push({ name: s.name, state: v.scan.state === "never" ? "not read" : v.scan.state, read: v.scanned?.at ?? null, behind: v.behind, found: v.repositoryFound });
    }
    return clean({ spaces: rows, opening: this.work.filter((w) => w.what === "open" && w.state !== "done").map((w) => ({ name: w.space, state: w.state, said: w.said ?? null })) });
  }
  /** What stands beside every tab of a space. */
  async one(name: string): Promise<object> {
    const s = await this.space(name), v = await told(() => statusView(s)), use = this.using(s), mine = this.running("scan", name);
    const [events, drifted, without, base] = await Promise.all([showRecord(s.store), v.scanned ? driftedPages(s.knowledge, v.scanned.commit, s.code) : [], v.scanned ? undescribed(s) : [], baselineOf(s)]);
    const ms = (events.filter((e) => e.type === "scan.estimated").at(-1)?.data as { estimateMs?: number } | undefined)?.estimateMs ?? null;
    let plan: object | null = null; if (v.scanned) try { const p = await planTests(s, {}); plan = { commands: p.commands }; } catch { /* its facts are of an older KILN: the next scan writes them again */ }
    return clean({
      name: s.name, repository: s.repository, found: v.repositoryFound, commit: (v.scanned?.commit ?? s.commit).slice(0, 8), openedBy: s.openedBy, openedAt: s.openedAt, excluded: s.exclude,
      scan: { state: v.scan.state, doing: v.scan.state === "running" || v.scan.state === "interrupted" ? phaseOf(v.scan) : null, /** Another program of this person does it, such as a terminal. */ elsewhere: v.scan.state === "running" && !mine, estimateMs: ms }, scanned: v.scanned ? { at: v.scanned.at, modules: v.scanned.modules, described: v.scanned.modulesDescribed } : null, behind: v.behind,
      without: without.filter((u) => !u.reason.startsWith("this scan ran without a model")), drifted: drifted.map((x) => ({ page: this.named(x.page), why: x.why })), model: use, work: this.at(name),
      tests: plan === null ? null : { ...plan, ran: base?.tests ? { at: base.refreshedAt, commit: base.commit.slice(0, 8), tests: base.tests.map((t) => ({ name: t.name, status: t.status, failed: t.runsFailed, of: t.runsTotal })) } : null }, asked: askedAbout(this.d.hostDir, this.by, s),
    });
  }
  private named(path: string): string { return path.replace(/^pages\//, "").replace(/\.md$/i, ""); }
  private using(s: Space): (ModelSaid & { id: string }) | null { const u = inUse(s); if (!u) return null; return { id: u.id, ...modelSaid(readConfig(s.config), u.id), ...(u.to === undefined ? {} : { place: `elsewhere, at ${u.to}` }) }; }
  private async facts(s: Space): Promise<Facts> { if (!(await statusView(s)).scanned) throw new Fault(409, "KILN has not read this repository yet", { unread: true }); return told(() => factsOf(s)); }

  async map(name: string): Promise<object> {
    const s = await this.space(name), f = await this.facts(s), v = mapView(f), hot = new Set(hotSpotView(f).files.slice(0, 10).map((x) => x.file)), files = new Map(f.structure.modules.map((m) => [moduleId(m), m.files]));
    const parsed = Object.entries(v.notParsed).sort((a, b) => b[1] - a[1]).map(([l, n]) => `${count(n, "file")} in ${l}`);
    return clean({ commit: v.commit.slice(0, 8), groups: v.groups, modules: v.modules.map((m) => { const mine = files.get(m.id) ?? []; return { id: m.id, folder: m.folder, language: m.language ?? null, files: m.files, starts: m.entryPoints, uses: m.uses.map((u) => ({ module: u.module, tests: u.onlyInTests, at: u.at ? { file: u.at.file, from: u.at.from, to: u.at.to } : null })), usedBy: m.usedBy, changes: mine.reduce((n, x) => n + (f.repository.churn[x] ?? 0), 0), hot: mine.some((x) => hot.has(x)) }; }), unresolved: v.notResolved, notParsed: parsed, leftOut: v.leftOut });
  }
  /** The first sentence of its page, and whose word that is. */
  async module(name: string, id: string): Promise<object> { const s = await this.space(name), e = (await this.pages(s)).find((p) => p.path === modulePagePath(id)); if (!e) return { page: null, says: null }; const first = pageParts(e.text).find((p) => p.kind === "paragraph") as { text: string } | undefined; return clean({ page: e.name, says: first?.text ?? null, label: this.label(e) }); }
  private pages(s: Space): Promise<Entry[]> { return listPages([{ scope: "factory", path: s.knowledge }]); }
  private label(e: Entry): string | null { return /^---\r?\n[\s\S]*?^label: (measured|inferred)$[\s\S]*?\r?\n---/m.exec(e.text)?.[1] ?? null; }
  /** With a name: that page, as text in its parts. Without: which pages there are. */
  async page(name: string, wanted: string): Promise<object> {
    const s = await this.space(name), all = await this.pages(s); if (wanted === "") return clean({ pages: all.map((e) => ({ name: e.name, title: e.title, answer: e.kind === "answer", module: e.path.startsWith("pages/codebase/modules/") })) });
    const low = wanted.toLowerCase(), e = all.find((x) => x.name.toLowerCase() === low) ?? all.find((x) => x.name.toLowerCase().endsWith(`/${low}`)); if (!e) throw new Fault(404, "there is no such page in this space");
    return clean({ name: e.name, title: e.title, label: this.label(e), answer: e.kind === "answer", parts: partsOf(e.text), drifted: (await driftedPages(s.knowledge, s.commit, s.code)).find((x) => this.named(x.page) === e.name)?.why ?? null });
  }
  async hot(name: string): Promise<object> { const v = hotSpotView(await this.facts(await this.space(name))); return clean({ files: v.files, failed: v.failed ?? null, period: v.period ? { from: v.period.from, to: v.period.to, commits: v.period.commits, shallow: v.period.shallow } : null }); }
  async enters(name: string): Promise<object> { const s = await this.space(name); await this.facts(s); const { m } = await told(() => scannedMaterial(s)); return clean({ commit: m.commit.slice(0, 8), entries: (await entriesOf(m)).map((e) => ({ kind: e.kind, name: e.name, file: e.file, line: e.line, handler: e.handler ?? null })) }); }

  /** The lines that a statement names, as they are in the commit it was read from. Lines in which KILN recognises a secret are taken out, as everywhere. */
  async place(name: string, q: { file: string; from: string; to: string; commit: string }): Promise<object> {
    const s = await this.space(name), from = Number(q.from), to = Number(q.to || q.from), bad = (): Fault => new Fault(400, "this is no place in the code");
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || q.file === "" || q.file.length > 1000 || /[\x00-\x1f]/.test(q.file) || (q.commit !== "" && !/^[0-9a-f]{8,64}$/.test(q.commit))) throw bad();
    const all = await git(s.code, ["cat-file", "blob", `${q.commit || s.commit}:${q.file}`], { plain: true }).then((t) => t.split("\n"), () => { throw new Fault(404, "this file is not in that commit"); }); if (from > all.length) throw new Fault(404, "the file has no such line in that commit");
    const first = Math.max(1, from - 6), last = Math.min(all.length, Math.max(to + 6, from + 6), first + MOST_LINES), shownText = withholdSecrets(all.join("\n"), q.file).text.split("\n");
    return clean({ file: q.file, first, from, to: Math.min(to, all.length), lines: shownText.slice(first - 1, last).map((l) => l.slice(0, 400)), cut: last < to });
  }

  // ── questions ──
  private private_<T>(go: (store: BenchStore) => T): T { let store: BenchStore; try { store = openPrivate(this.d.hostDir, this.by); } catch (e) { if (e instanceof ExploreError) throw new Fault(403, why(e)); throw e; } let r: T; try { r = go(store); } catch (e) { store.close(); throw e; } if (r instanceof Promise) return r.finally(() => store.close()) as T; store.close(); return r; }
  /** One that was only noted when KILN ended does not go on by itself. */
  private goesOn(q: Mine): boolean { return ["waiting", "running", "asking"].includes(q.state) || (q.state === "planned" && this.running("ask", q.id) !== undefined); }
  private word(q: Mine): string { return q.keptAs ? "kept as a page" : q.state === "complete" ? (q.answer && confirmed(q.answer).length > 0 ? "answered" : "not known") : (WORDS[q.state] ?? (this.goesOn(q) ? "waiting" : "not begun")); }
  async questions(name: string): Promise<object> { const s = await this.space(name); return clean({ questions: this.private_((store) => questionsOf(store, s)).reverse().map((q) => ({ id: q.id, mode: q.mode, text: q.text, at: q.askedAt, word: this.word(q), waits: this.goesOn(q) })) }); }
  private async mine(id: string): Promise<{ q: Mine; s: Space }> { const q = await told(async () => this.private_((store) => questionNamed(store, id))), s = (await listSpaces(this.home)).find((x) => x.id === q.space); if (!s) throw new Fault(409, "the space that it was asked about is not here any more", { stale: true }); return { q, s }; }
  private cited(c: Cited): object { return { words: placeOf(c), ...("file" in c ? { file: c.file, from: c.from, to: c.to, commit: c.commit } : "correction" in c ? { page: this.named(c.page) } : "page" in c ? { page: this.named(c.page) } : {}) }; }
  private claim(c: Claim): object { return { text: c.text, label: c.label, sure: c.state === "confirmed", why: c.why ?? null, instead: c.replaces ?? null, does: c.step?.does ? [c.step.does, c.step.target].filter(Boolean).join(" ") : null, gap: c.gap ?? null, places: c.citations.map((x) => this.cited(x)) }; }
  private traced(t: Trace, commit: string): object { return { picture: pictureOf(t), steps: t.boxes.map((b, i) => ({ name: i === 0 ? t.start.name : b.name, file: b.file, from: b.line, to: b.line, commit })), stopped: t.stopped }; }
  async question(id: string): Promise<object> {
    const { q, s } = await this.mine(id), a = q.answer, over = q.state === "stopped" || q.state === "cancelled";
    // without an answer, what KILN can follow by itself is still worth something
    let alone: object | null = null; if (q.mode === "trace" && (over || (a && confirmed(a).length === 0))) try { const { m } = await scannedMaterial(s), start = await startOf(m, q.text); alone = this.traced(outlineOf(start, await walkFrom(m, start)), m.commit); } catch { /* the code has moved on */ }
    const order = a ? [...a.claims.filter((c) => c.label === "from a person"), ...a.claims.filter((c) => c.label !== "from a person")] : [];
    return clean({ id: q.id, space: s.name, mode: q.mode, text: q.text, at: q.askedAt, word: this.word(q), waits: this.goesOn(q), kept: q.keptAs ? this.named(q.keptAs) : null, commit: q.commit.slice(0, 8), why: over ? (q.state === "cancelled" ? "It was stopped" : whyStopped(q.stopCode ?? "internal")) : null, alone,
      answer: a ? { says: a.answer, failed: a.failed ?? null, model: a.model, known: confirmed(a).length > 0, claims: order.map((c) => this.claim(c)), unknown: a.unknown, read: [...new Set(a.read.map((r) => r.replace(/^code:/, "")))], notLookedAt: a.notLookedAt.map(withoutCommands), trace: a.trace ? this.traced(a.trace, a.commit) : null } : null });
  }
  private how(s: Space, signal: AbortSignal, onAsked: (id: string) => void) { const u = inUse(s); return { by: this.by, signal, onAsked, model: this.model(), budgetReached: budgetOf(this.d.configDir, this.d.hostDir, s), ...(u ? { modelId: u.id } : {}) }; }
  /** What a model that runs elsewhere costs and receives is said each time. One on this machine needs no second word. */
  private paid(a: Fields, s: Space, title: string, says: string[], of: unknown, go: () => Promise<object>): Promise<object> { const u = this.using(s); return u?.left ? twice(a, { title, says, model: { model: u.id, place: u.place, price: u.price, left: u.left } }, [s.id, u, of], go) : go(); }

  private async ask(a: Fields, mode: "ask" | "trace"): Promise<object> {
    const field = mode === "ask" ? "question" : "from"; only(a, ["space", field]); const s = await this.space(text(a, "space", 80, true)!), said = text(a, field, MOST_QUESTION, true, mode === "ask" ? "say what you want to know" : "say what to follow")!.trim();
    if (mode === "trace") await told(async () => { const { m } = await scannedMaterial(s); await startOf(m, said); }); // more than one start: the person chooses before anything is asked
    return this.paid(a, s, mode === "ask" ? "Ask this?" : "Follow this?", ["The model receives the question, and the parts of the code, its history and its pages that are read for it."], [mode, said], () => told(async () => {
      const stop = new AbortController(); let id = "", asked: (id: string) => void = () => {}; const known = new Promise<string>((r) => { asked = r; }), o = this.how(s, stop.signal, (x) => { id = x; asked(x); });
      const go = (mode === "ask" ? ask(this.home, s.name, { ...o, question: said }) : trace(this.home, s.name, { ...o, from: said })).then(() => id);
      const first = await Promise.race([known, go]); this.begin("ask", shown(first), () => stop.abort(), go.then(() => undefined)); return { done: mode, id: shown(first) };
    }));
  }
  private async stop(a: Fields): Promise<object> {
    only(a, ["space", "what", "question"]); const question = text(a, "question", 80, false);
    if (question !== undefined) { const { q, s } = await this.mine(question), w = this.running("ask", q.id); if (w) { w.stopping = true; w.stop(); } else await withSpace(this.home, s.name, { by: this.by }, (x) => x.run({ do: "stop", session: q.sessionId })); this.d.changed(); return { done: "stop" }; }
    const s = text(a, "space", 80, true)!, what = text(a, "what", 20, true)!, w = what === "scan" || what === "tests" ? this.running(what, s) : undefined; if (!w) throw new Fault(409, what === "scan" ? "this page did not start it, so it cannot stop it. Stop it where it was started" : "nothing runs any more", { stale: true });
    w.stopping = true; w.stop(); this.d.changed(); return { done: "stop" };
  }
  private async keep(a: Fields): Promise<object> {
    only(a, ["question", "as"]); const { q, s } = await this.mine(text(a, "question", 80, true)!), as = text(a, "as", 120, false)?.trim();
    const k = (await told(() => withSpace(this.home, s.name, { by: this.by }, (x) => x.run({ do: "keep", question: q.id, ...(as ? { as } : {}) })))) as unknown as Kept; this.d.changed(); return { done: "keep", page: this.named(k.page), already: k.already };
  }
  private async correct(a: Fields): Promise<object> {
    only(a, ["space", "page", "replaces", "text"]); const s = await this.space(text(a, "space", 80, true)!), page = text(a, "page", 300, true)!, replaces = text(a, "replaces", 2000, true, "copy the statement that is not right")!, right = text(a, "text", 2000, true, "say what is right")!;
    const c = (await told(() => withSpace(this.home, s.name, { by: this.by }, (x) => x.run({ do: "correct", page, replaces, text: right })))) as unknown as Corrected; this.d.changed(); return { done: "correct", page: this.named(c.page), already: c.already, measured: c.against === "measured" };
  }
  private async forget(a: Fields): Promise<object> {
    const all = a.act === "forget-all"; only(a, all ? ["space"] : ["question"]); const s = all ? await this.space(text(a, "space", 80, true)!) : null, one = all ? null : (await told(async () => this.private_((store) => questionNamed(store, text(a, "question", 80, true)!))));
    const which = s ? this.private_((store) => questionsOf(store, s)) : [one!], kept = which.filter((q) => q.keptAs).length;
    return twice(a, { title: all ? `Forget ${which.length === 1 ? "the one question" : `all ${which.length} questions`} about ${s!.name}?` : "Forget this question?", says: [`${which.length === 1 ? "The question, its answer" : "The questions, their answers"} and what was read for ${which.length === 1 ? "it" : "them"} are deleted. This cannot be undone.`, ...(kept ? [kept === 1 ? "The page that was kept stays." : `The ${kept} pages that were kept stay.`] : [])] }, which.map((q) => q.sessionId), async () => {
      for (const q of which) this.running("ask", q.id)?.stop(); await this.private_((store) => letGo(this.home, this.by, store, which)); this.d.changed(); return { done: a.act, deleted: which.length };
    });
  }

  // ── a space ──
  private async open(a: Fields): Promise<object> {
    only(a, ["repository", "name", "exclude"]); const said = text(a, "repository", 1000, true, "name the folder of the repository")!.trim(), path = said === "~" ? homedir() : said.startsWith("~/") ? join(homedir(), said.slice(2)) : said, name = text(a, "name", 50, false)?.trim(), exclude = (text(a, "exclude", 2000, false) ?? "").split("\n").map((x) => x.trim()).filter((x) => x !== "");
    if (!isAbsolute(path)) throw new Fault(400, "write the whole path of the folder, from the start of the disk", { field: "repository" });
    const o = await told(() => lookAt(path)), open = o.uncommitted.changed + o.uncommitted.untracked;
    return twice(a, { title: "Make a private copy to explore?", says: [`KILN copies ${o.path} into its own folder on this machine: about ${size(o.bytes)}, from commit ${o.commit.slice(0, 8)}.`, "The repository itself is only read. Nothing is written into it, and none of its commands run.", ...(open ? [`${count(open, "file")} in it ${open === 1 ? "is" : "are"} not committed. KILN reads commits, so ${open === 1 ? "it is" : "they are"} not looked at.`] : []), ...(exclude.length ? [`Left out: ${exclude.join(", ")}.`] : [])] }, [o.path, o.commit, name ?? null, exclude], () => told(async () => {
      let known: (n: string) => void = () => {}; const named = new Promise<string>((r) => { known = r; });
      const go = openSpace(this.home, { repository: o.path, by: this.by, exclude, ...(name ? { name } : {}), before: (_o, n) => known(n), fill: async (space, x) => { ensureSettings(space, this.d.configDir); await firstPages(space, { by: this.by, uncommitted: x.uncommitted }); } });
      const first = await Promise.race([named, go.then((s) => s.name)]); this.begin("open", first, () => {}, go.then(() => undefined)); return { done: "open", name: first };
    }));
  }
  private async scan(a: Fields): Promise<object> {
    only(a, ["space", "alone"]); const s = await this.space(text(a, "space", 80, true)!), alone = a.alone === true, start = async (): Promise<object> => {
      if (this.running("scan", s.name) || (await statusView(s)).scan.state === "running") throw new Fault(409, "it is being read already", { stale: true });
      const child = spawn(process.execPath, [MAIN, "explore", "scan", s.name, "--by", this.by, "--home", this.home.home, "--host-dir", this.d.hostDir, "--config-dir", this.d.configDir, "--json", ...(alone ? ["--no-model"] : [])], { stdio: ["ignore", "pipe", "ignore"] });
      if (!watching) { watching = true; process.once("exit", endScans); } scans.add(child); let out = ""; child.stdout.setEncoding("utf8"); child.stdout.on("data", (t: string) => { out = (out + t).slice(-200_000); });
      this.begin("scan", s.name, () => { child.kill("SIGTERM"); }, new Promise((yes, no) => { const end = (e?: Error): void => { scans.delete(child); let said: { error?: string; upToDate?: boolean } = {}; try { said = JSON.parse(out.trim().split("\n").at(-1) ?? "{}"); } catch { /* it was ended before it could say anything */ } if (e || said.error !== undefined || child.exitCode !== 0) no(new ExploreError(said.error ?? "it ended before it was done. What was finished is kept")); else yes(said.upToDate ? "Nothing in it has changed since the last time." : undefined); }; child.once("error", end); child.once("close", () => end()); }));
      return { done: "scan" };
    };
    return alone ? start() : this.paid(a, s, `Let ${this.using(s)?.id ?? "a model"} describe the modules?`, ["The model receives the text of each module’s files, and the first files of the modules it uses. How much that costs is not known before.", "Without it, KILN reads the code by itself: map, hot spots and pages stand without descriptions."], "scan", start);
  }
  async models(name: string): Promise<object> { const s = await this.space(name), c = choices(this.d.configDir); return clean({ now: this.using(s), installed: this.d.installed?.() ?? c.installed, elsewhere: c.elsewhere }); }
  private async choose(a: Fields): Promise<object> {
    only(a, ["space", "model"]); const s = await this.space(text(a, "space", 80, true)!), id = text(a, "model", 200, true, "choose a model")!; ensureSettings(s, this.d.configDir); const pick = await told(async () => choose(s, this.d, id)), take = (): Promise<object> => told(async () => { await takeModel(this.home, s, this.by, pick); this.d.changed(); return { done: "model", model: id }; });
    if (pick.to === undefined) return take(); const p = modelSaid(readConfig(this.d.configDir), id);
    return twice(a, { title: `Let ${id} read ${s.name}?`, says: ["When a scan describes a module, it receives the text of that module’s files, and the first files of the modules it uses.", "When you ask something or follow it through the code, it receives your question, and the parts of the code, its history and its pages that are read for it.", "Lines in which KILN recognises a secret are taken out. It does not recognise every secret.", "This holds for this space, until you choose another model."], model: { ...p, place: `elsewhere, at ${pick.to}` } }, [s.id, id, pick.locality, pick.to], take);
  }
  private async tests(a: Fields): Promise<object> {
    only(a, ["space", "commands", "setup", "env"]); const s = await this.space(text(a, "space", 80, true)!), setup = text(a, "setup", 1000, false)?.trim() || undefined, env = (text(a, "env", 1000, false) ?? "").split(/[\s,]+/).filter((x) => x !== "");
    await this.facts(s); const whole = await told(() => planTests(s, { ...(setup ? { setup } : {}), env })), some = a.commands; if (some !== undefined && (!Array.isArray(some) || some.length === 0 || some.some((c) => typeof c !== "string" || !whole.commands.includes(c)))) throw new Fault(400, "choose at least one of the commands that KILN found", { field: "commands" });
    const plan = { ...whole, commands: some === undefined ? whole.commands : whole.commands.filter((c) => (some as string[]).includes(c)) }; if (plan.commands.length === 0) throw new Fault(422, "no command that runs tests was found in this repository"); if (plan.commands.some((c) => printable(c) !== c)) throw new Fault(422, "a command of this repository holds signs that cannot be shown, so KILN does not run it"); if (this.running("tests", s.name)) throw new Fault(409, "they run already", { stale: true });
    return twice(a, clean({ title: plan.commands.length === 1 && !setup ? "Run exactly this command?" : "Run exactly these commands?", commands: [...(setup ? [setup] : []), ...plan.commands], says: [`${setup ? "The first runs once. The others run" : plan.commands.length === 1 ? "It runs" : "Each runs"} up to three times, to tell a failing test from one that fails now and then.`, "This is the repository’s own code. It runs as you: it can read your files and use the network.", `KILN runs it in a copy that is deleted afterwards, and passes on only these variables: ${plan.variables.join(", ")}.`] }), [s.id, plan], async () => {
      const stop = new AbortController(); this.begin("tests", s.name, () => stop.abort(new ExploreError("stopped. Nothing was noted, and the copy is deleted")), withSpace(this.home, s.name, { by: this.by }, (x) => runTests(x, plan, { env, signal: stop.signal })).then(() => undefined)); return { done: "tests" };
    });
  }
  private async remove(a: Fields): Promise<object> {
    only(a, ["space", "keep"]); const s = await this.space(text(a, "space", 80, true)!), keep = a.keep === true, parts = await contentsOf(s), asked = askedAbout(this.d.hostDir, this.by, s); if (this.at(s.name).some((w) => (w as Work).state === "running")) throw new Fault(409, "something works in this space. Stop it first, or wait until it is done", { stale: true });
    let kept = join(this.d.hostDir, "explore-kept", s.name); for (let n = 2; existsSync(kept); n++) kept = join(this.d.hostDir, "explore-kept", `${s.name}-${n}`);
    return twice(a, { title: `Remove the space ${s.name}?`, says: [`Deleted: ${parts.map((p) => `${p.what} (${size(p.bytes)})`).join(", ")}. This cannot be undone.`, ...(keep ? [`Its pages are copied to ${kept} first.`] : []), `${s.repository} is not touched.`, ...(asked ? [`Your ${count(asked, "question")} about it ${asked === 1 ? "stays" : "stay"} in your own store. Forget ${asked === 1 ? "it" : "them"} first if you do not want that.`] : [])] }, [s.id, keep, asked, parts.map((p) => p.path)], () => told(async () => { await removeSpace(this.home, s, { by: this.by, ...(keep ? { keepKnowledge: kept } : {}) }); this.d.changed(); return { done: "remove", ...(keep ? { kept } : {}) }; }));
  }

  async act(a: Fields): Promise<object> {
    switch (a.act) {
      case "open": return this.open(a);
      case "scan": return this.scan(a);
      case "stop": return this.stop(a);
      case "ask": return this.ask(a, "ask");
      case "trace": return this.ask(a, "trace");
      case "keep": return this.keep(a);
      case "correct": return this.correct(a);
      case "forget": case "forget-all": return this.forget(a);
      case "model": return this.choose(a);
      case "tests": return this.tests(a);
      case "remove": return this.remove(a);
      default: throw new Fault(400, "KILN does not know this here");
    }
  }
  routes(): Route[] {
    const s = (go: (name: string, q: (n: string) => string) => Promise<object>) => (req: Parameters<typeof query>[0]): Promise<object> => go(query(req, "space"), (n) => query(req, n));
    return [look("/explore", () => this.list()), look("/explore/space", s((n) => this.one(n))), look("/explore/map", s((n) => this.map(n))), look("/explore/module", s((n, q) => this.module(n, q("module")))), look("/explore/page", s((n, q) => this.page(n, q("name")))), look("/explore/hot", s((n) => this.hot(n))), look("/explore/enters", s((n) => this.enters(n))),
      look("/explore/place", s((n, q) => this.place(n, { file: q("file"), from: q("from"), to: q("to"), commit: q("commit") }))), look("/explore/questions", s((n) => this.questions(n))), look("/explore/question", (req) => this.question(query(req, "id"))), look("/explore/models", s((n) => this.models(n))), act("/explore/act", (a) => this.act(a))];
  }
}

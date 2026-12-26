// r60 T069 (contracts/concept-2.md): what the Concepts screen is shown. Data only, with every text as it stands in the page: the screen sets it as text and never as markup. Nothing here changes anything.
import { actorFor } from "#contracts/events/grammar.ts";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import { readPin, setNow, setOf, sourceOf } from "#durable/concept/pin.ts";
import { inForce, readConcept, readConcepts } from "#durable/concept/documents.ts";
import { openDifferences } from "#durable/concept/differences.ts";
import { backFrom, forwardFrom, requirementsTraced, type KnownFeature } from "#durable/concept/trace.ts";
import { withReader } from "#durable/record/tools.ts";
import { allRoadmapRows, latestPassingVersion } from "#director/roadmap/versions.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { MAP_LINE, OPEN_QUESTIONS, parseBlocks, sameWords, SOURCES, withoutIds, type PictureBlock } from "#knowledge/concepts/blocks.ts";
import { listPages } from "#knowledge/find.ts";
import { nameOf, neighbours, sentenceOf } from "#knowledge/concepts/links.ts";
import { joinDraft, MAKER, originText, type IdeaOrigin } from "#knowledge/concepts/page.ts";
import { makeScene, sayPicture, type Scene } from "#knowledge/concepts/picture/scene.ts";
import { kindOf, readPicture, type Flow } from "#knowledge/concepts/picture/source.ts";
import { requirementBlocks, readRequirements } from "#knowledge/concepts/prd.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { draftPath, readDraft, type OpenDraft } from "#bench/concept/draft.ts";
import { whyStopped } from "#bench/research.ts";
import type { ConceptSuggestion, Session } from "#bench/store.ts";
import { gitLines } from "#scan/git.ts";
import { placeOf, type CodePlaceRef } from "#scan/claims-changed.ts";
import { notChosen, searchMissing } from "./concept-setup.ts";
import { benchModelFor } from "./bench-port.ts";
import { at, COMMANDS, mine, pageAt, WHERE, type Ctx } from "./concept-service.ts";
import { person } from "./concept-port.ts";
import { approvalInTeam, seeTeam } from "./concept-team-view.ts";
import { readConfig } from "#record/config/read.ts";

/** What a command says with `--json`, without a terminal. */
export async function dataOf<T>(c: Ctx, command: string, name = "", words: string[] = [], options: Record<string, string | true> = {}): Promise<T> {
  let data: unknown;
  const a = { words: [], one: (n: string) => (typeof options[n] === "string" ? options[n] : n in options ? undefined : c.a.one(n)), all: (n: string) => (typeof options[n] === "string" ? [options[n]] : []), has: (n: string) => n in options || c.a.has(n) };
  await COMMANDS[command].run({ ...c, a, json: true, say: (_text, d) => { data = d; } }, name, words);
  return data as T;
}

// ── a text, in parts ──
export interface PictureView { kind: string; source: string; sentence: string; /** A mock-up is only an illustration, wherever it is shown (FR-043). */ illustrative: boolean; /** The same in words, for whoever does not see it. */ words: string[]; scene?: Scene; fault?: { line: number; text: string } }
export function pictureView({ fence, source, sentence }: Pick<PictureBlock, "fence" | "source" | "sentence">): PictureView {
  const read = readPicture(fence, source), base = { kind: kindOf(fence, source), source, sentence, illustrative: fence === "kiln-mockup" };
  return "fault" in read ? { ...base, words: [], fault: read.fault } : { ...base, words: sayPicture(read.picture), scene: makeScene(read.picture) };
}
export interface Part { kind: "heading" | "paragraph" | "item" | "table" | "code" | "said"; text: string; section: string; id?: string; origin?: string[]; /** Who worded it, when that is another than its origin says (FR-024). */ worded?: string; assumption?: true; picture?: PictureView; /** In a table: its rows. */ rows?: string[][]; /** r44: what it was read from in the code; `concept-routes.ts` makes places of them. */ cites?: CodePlaceRef[] }
type Origins = { id: string; origins: IdeaOrigin[]; assumption: boolean; wording?: { by: string; acceptedBy?: string; changedBy?: string; writtenUp?: boolean }; citations?: { ref: string; at?: string }[]; removed?: boolean }[];
const citesOf = (all: Origins[number]["citations"]): { cites?: CodePlaceRef[] } => { const c = (all ?? []).filter((x): x is CodePlaceRef => x.at !== undefined && /^[0-9a-f]{7,64}$/.test(x.at) && placeOf(x.ref) !== null).map(({ ref, at }) => ({ ref, at })); return c.length > 0 ? { cites: c } : {}; };
const wordedBy = (w: Origins[number]["wording"]): { worded?: string } => { const s = [...(w?.writtenUp ? [`written up by ${w.by}`] : []), ...(w?.changedBy ? [`reworded by ${w.changedBy.replace(/^human@/, "")}`] : [])]; return s.length > 0 ? { worded: s.join(", ") } : {}; };
/** Everything a page holds, in its order: what is no idea is shown too, so that nobody approves what they did not see. */
export function partsOf(markdown: string, ideas: Origins = []): Part[] {
  const text = markdown.replace(/\r\n/g, "\n"), lines = text.split("\n"), { blocks } = parseBlocks(text), known = new Map(ideas.map((i) => [i.id, i])), at = new Map(blocks.map((b) => [b.from, b]));
  const out: Part[] = [];
  let i = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text)?.[0].split("\n").length ?? 0, section = "";
  if (i > 0) i--;
  while (i < lines.length) {
    const b = at.get(i), line = lines[i], heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (b) {
      const idea = b.id ? known.get(b.id) : undefined;
      out.push({ kind: b.kind, text: b.text, section: b.section, ...(b.id ? { id: b.id } : {}), ...(idea ? { origin: idea.origins.map(originText), ...wordedBy(idea.wording), ...(idea.assumption ? { assumption: true as const } : {}), ...citesOf(idea.citations) } : {}), ...(b.picture ? { picture: pictureView(b.picture) } : {}) });
      i = b.to + 1;
    } else if (heading) { if (heading[1].length > 1) { section = heading[2]; out.push({ kind: "heading", text: section, section }); } i++; }
    else if (line.trim() === "" || line.trim() === MAP_LINE) i++;
    else if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      for (; i < lines.length && !at.has(i) && /^\s*\|/.test(lines[i]); i++) if (!/^\s*\|[\s:|-]+\|?\s*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((x) => x.trim().replaceAll("\\|", "|")));
      out.push({ kind: "table", text: "", section, rows });
    } else if (/^\s*(```|~~~)/.test(line)) {
      const mark = line.trim().slice(0, 3), from = ++i;
      while (i < lines.length && !lines[i].trim().startsWith(mark)) i++;
      out.push({ kind: "code", text: lines.slice(from, i++).join("\n"), section });
    } else { const from = i++; while (i < lines.length && !at.has(i) && lines[i].trim() !== "" && !/^(#{1,6}\s|\s*\||\s*(```|~~~))/.test(lines[i])) i++; out.push({ kind: "said", text: withoutIds(lines.slice(from, i).join(" ")), section }); }
  }
  return out;
}

export interface Piece { t: "same" | "gone" | "new"; text: string }
/** What was taken out and put in, by words, or for the source of a picture by lines. */
export function pieces(was: string, now: string, by: "words" | "lines" = "words"): Piece[] {
  const cut = (s: string): string[] => (by === "lines" ? s.split("\n") : (s.match(/\s+|[^\s]+/g) ?? [])), [a, b] = [cut(was), cut(now)];
  if (a.length * b.length > 4_000_000) return [{ t: "gone", text: was }, { t: "new", text: now }];
  const n = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) n[i][j] = a[i] === b[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
  const out: Piece[] = [], add = (t: Piece["t"], text: string): void => { const last = out.at(-1); if (last?.t === t) last.text += (by === "lines" ? "\n" : "") + text; else out.push({ t, text }); };
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) if (i < a.length && j < b.length && a[i] === b[j]) { add("same", a[i]); i++; j++; } else if (j >= b.length || (i < a.length && n[i + 1][j] >= n[i][j + 1])) add("gone", a[i++]); else add("new", b[j++]);
  return out;
}
export interface Change { what: "new" | "changed" | "gone"; id?: string; section: string; origin?: string[]; worded?: string; /** Of a text, or of the sentence of a picture. */ words: Piece[]; /** Of a picture's source. */ lines?: Piece[]; picture?: PictureView }
export function changesBetween(was: string, now: string, ideas: Origins = []): { changes: Change[]; same: number } {
  const [a, b] = [was, now].map((t) => partsOf(t, ideas).filter((p) => p.kind !== "heading" && p.section !== SOURCES)), key = (p: Part): string => p.id ?? `${p.kind}:${sameWords(p.text || JSON.stringify(p.rows))}`;
  const before = new Map(a.map((p) => [key(p), p])), after = new Set(b.map(key)), words = (p: Part): string => p.picture?.sentence ?? (p.rows ? p.rows.map((r) => r.join(" | ")).join("\n") : p.text);
  const told = (p: Part) => ({ ...(p.id ? { id: p.id } : {}), section: p.section, ...(p.origin ? { origin: p.origin } : {}), ...(p.worded ? { worded: p.worded } : {}), ...(p.picture ? { picture: p.picture } : {}) });
  const changes: Change[] = b.flatMap((p): Change[] => {
    const old = before.get(key(p));
    if (!old) return [{ what: "new", ...told(p), words: [{ t: "new", text: words(p) }] }];
    if (old.text === p.text) return [];
    return [{ what: "changed", ...told(p), words: pieces(words(old), words(p)), ...(p.picture || old.picture ? { lines: pieces(old.picture?.source ?? "", p.picture?.source ?? "", "lines") } : {}) }];
  });
  return { changes: [...changes, ...a.filter((p) => !after.has(key(p))).map((p): Change => ({ what: "gone", ...told(p), words: [{ t: "gone", text: words(p) }] }))], same: b.length - changes.length };
}

// ── the set ──
interface Listed { name: string; status: string; version: number; view: string; owner: string; openQuestions: number; yourDraft: boolean; page?: string; changed?: string }
/** The map as a scene, and where each page stands in it. */
function mapOf(pages: { name: string; title: string; draft: boolean; to: string[]; asIs: boolean }[]): { scene: Scene; places: { name: string; x: number; y: number; w: number; h: number; draft: boolean }[] } | null {
  if (pages.length === 0 || pages.length > 60) return null; // more than that cannot be read as a picture: the list holds them all
  const title = new Map(pages.map((p) => [p.name, p]));
  const flow: Flow = { form: "flow", dir: "TB", nodes: pages.map((p) => ({ id: p.name, label: p.title.slice(0, 80) || p.name, shape: "box" })), edges: pages.flatMap((p) => p.to.filter((t) => title.has(t)).map((to) => ({ from: p.name, to, label: "", line: title.get(to)!.asIs && !p.asIs ? "dashed" as const : "solid" as const, arrow: true }))) };
  const scene = makeScene(flow), boxes = scene.items.filter((i) => i.kind === "box"), texts = scene.items.filter((i) => i.kind === "text"), left = [...pages];
  return { scene, places: boxes.flatMap((b) => {
    const said = texts.find((t) => t.x >= b.x && t.y >= b.y && t.x + t.w <= b.x + b.w && t.y + t.h <= b.y + b.h), at = left.findIndex((p) => said && sameWords(p.title.slice(0, 80) || p.name) === sameWords(said.lines.join(" ")));
    if (at < 0) return [];
    const [p] = left.splice(at, 1);
    return [{ name: p.name, x: b.x, y: b.y, w: b.w, h: b.h, draft: p.draft }];
  }) };
}
export async function seeSet(c: Ctx): Promise<object> {
  const { concepts, missing } = await dataOf<{ concepts: Listed[]; missing: string[] }>(c, "list"), read = c.place.writer.snapshot;
  const records = await readConcepts(read), linked = neighbours(await loadSet(c.place.vault, read)), idOf = new Map(linked.map((n) => [nameOf(n.page), n.page.conceptId]));
  const rows = concepts.map((r) => {
    const n = linked.find((x) => x.page.conceptId === r.name), d = r.yourDraft ? c.desk.store.openConcept(c.place.factoryId, r.name) : undefined;
    const own = d && !n ? (() => { try { return parseBlocks(readDraft(c.author, d.id).text).title; } catch { return ""; } })() : undefined;
    return { ...r, shared: records.some((x) => x.conceptId === r.name && x.sharedDraft), title: n?.page.title || own || r.name, sentence: n ? sentenceOf(n.page) : "", departsFrom: n?.page.departsFrom ?? null, suggestions: d ? c.desk.store.conceptSuggestions(d.id, "open").length : 0, to: (n?.to ?? []).map((x) => idOf.get(x) ?? x), from: (n?.from ?? []).map((x) => idOf.get(x) ?? x) };
  });
  const lately = records.flatMap((r) => { const v = inForce(r); return v ? [{ name: r.conceptId, version: v.version, by: v.approvedBy, at: v.approvedAt }] : []; }).sort((a, b) => b.at - a.at).slice(0, 5);
  return {
    team: await seeTeam(c), factory: c.place.factoryId, you: actorFor(c.desk.owner), decider: person(c.desk, c.place.configDir).decider, concepts: rows, missing, lately, differences: (await openDifferences(read)).length,
    map: mapOf(rows.filter((r) => linked.some((n) => n.page.conceptId === r.name)).map((r) => ({ name: r.name, title: r.title, draft: r.version === 0, to: r.to, asIs: r.view === "as-is" }))),
  };
}
export async function seePage(c: Ctx, name: string, version?: number): Promise<object | null> {
  const record = await readConcept(c.place.writer.snapshot, name), p = await pageAt(c, name, version);
  if (!record || !p) return null;
  const linked = neighbours(await loadSet(c.place.vault, c.place.writer.snapshot)), n = linked.find((x) => x.page.conceptId === name), setPage = (x: string) => linked.find((y) => nameOf(y.page) === x)?.page;
  // r56 (FR-005): a name outside the set may be a page of the knowledge base: it has its own screen
  const strange = (n?.to ?? []).some((x) => !setPage(x)) ? await listPages([{ scope: "factory", path: c.place.vault }]) : [];
  const idOf = (x: string) => { const o = setPage(x), k = o ? undefined : strange.find((e) => e.name.split("/").at(-1)!.toLowerCase() === x.toLowerCase()); return { link: x, name: o?.conceptId ?? null, title: o?.title ?? k?.title ?? x, ...(k ? { page: k.name } : {}) }; };
  const v = record.versions.find((x) => x.version === p.version)!, newest = inForce(record)?.version === p.version;
  const listed = newest && record.view === "as-is" ? (await dataOf<{ changed?: string[]; gone?: string[] }>(c, "show", name, [], { approved: true })) : undefined;
  return {
    name, title: p.page.title, version: p.version, inForce: inForce(record)?.version ?? 0, view: record.view ?? "to-be", owner: record.owner, approvedBy: v.approvedBy, approvedAt: v.approvedAt, commit: p.page.commit ?? null, departsFrom: p.page.departsFrom ?? null,
    parts: partsOf(p.page.body, p.page.ideas), oneSentence: p.page.oneSentence, to: (n?.to ?? []).map(idOf), from: (n?.from ?? []).map(idOf), standing: listed ?? null,
    versions: record.versions.map((x) => ({ version: x.version, by: x.approvedBy, at: x.approvedAt })).reverse(), yourDraft: c.desk.store.openConcept(c.place.factoryId, name) !== undefined,
  };
}
/** A draft that somebody shared: its text as it was shared, for whoever is to read it. */
export async function seeShared(c: Ctx, name: string): Promise<object | null> {
  const record = await readConcept(c.place.writer.snapshot, name), page = (await loadSet(c.place.vault, c.place.writer.snapshot)).find((p) => p.conceptId === name && p.status === "draft");
  if (!record?.sharedDraft || !page) return null;
  return { name, title: page.title, shared: { by: record.sharedDraft.by, at: record.sharedDraft.at }, inForce: inForce(record)?.version ?? 0, owner: record.owner, parts: partsOf(page.body), oneSentence: page.oneSentence, yourDraft: c.desk.store.openConcept(c.place.factoryId, name) !== undefined };
}
export async function seeVersions(c: Ctx, name: string, from?: number, to?: number): Promise<object | null> {
  const record = await readConcept(c.place.writer.snapshot, name), newer = to ?? record?.version ?? 0, older = from ?? newer - 1;
  const [a, b] = [older > 0 ? await pageAt(c, name, older) : undefined, await pageAt(c, name, newer)];
  if (!record || !b || (older > 0 && !a)) return null;
  return { name, title: b.page.title, from: older, to: newer, versions: record.versions.map((v) => v.version), ...changesBetween(a?.page.body ?? "", b.page.body, [...(a?.page.ideas ?? []), ...b.page.ideas]) };
}

// ── from an idea to what was built, and back ──
async function known(c: Ctx, feature?: string) {
  const [all, version] = [await allRoadmapRows(c.place.store), await latestPassingVersion(c.place.store)], rows = version ? all.filter((r) => version.rowIds?.includes(r.id ?? "")) : all;
  return withReader(c.place.store, async (r) => {
    const read = c.place.writer.snapshot, walks = (await r.docs<{ status?: string }>("kiln.walk")).filter((d) => d.value.status !== undefined), pins = new Map((await r.docs<ConceptPinDocData>("kiln.concept-pin")).map((d) => [d.key, d.value]));
    const features: KnownFeature[] = await Promise.all(walks.map(async (d) => ({ feature: d.key, status: d.value.status!, pin: await readPin(read, d.key), ...(pins.get(d.key)?.merged ? { merged: pins.get(d.key)!.merged! } : {}) })));
    // r60 stage 3: a feature is traced in the set it began on; seen from a concept, one that began on the other set does not rest on this one
    const pin = features.find((f) => f.feature === feature)?.pin, set = pin ? await setOf(read, pin) : await setNow(read);
    return { rows, features: features.map((f) => (f.pin && sourceOf(f.pin) !== (set.source ?? "own") ? { ...f, pin: null } : f)), set };
  });
}
/** The files of a merged feature. Empty: they cannot be told, and nothing is guessed. */
async function filesOf(c: Ctx, f: { base: string | null; head: string | null } | null): Promise<string[]> {
  if (!f?.base || !f.head || ![f.base, f.head].every((x) => /^[0-9a-f]{7,64}$/.test(x))) return [];
  const about = c.place.client && (await c.place.client.bench.about());
  return about && !("refused" in about) ? gitLines(about.repoPath, ["diff", "--name-only", f.base, f.head, "--"]).catch(() => []) : [];
}
export async function seeTrace(c: Ctx, o: { name?: string; feature?: string }): Promise<object | null> {
  const { rows, features, set } = await known(c, o.feature);
  if (o.feature !== undefined) { const b = backFrom(o.feature, set, rows, features); return b && { ...b, files: await filesOf(c, b.feature) }; }
  const f = forwardFrom(o.name ?? "", set, rows, features), texts = await requirementTexts(c), seen = [...f.requirements.flatMap((r) => r.rows.flatMap((x) => x.feature ?? [])), ...f.features], files: Record<string, string[]> = {};
  for (const x of seen) files[x.feature] ??= await filesOf(c, x);
  return { ...f, requirements: f.requirements.map((r) => ({ ...r, text: texts.get(r.id) ?? "" })), files };
}
const requirementTexts = async (c: Ctx): Promise<Map<string, string>> => { const p = await pageAt(c, "prd"); return new Map(p ? readRequirements(p.page.body).map((r) => [r.id, r.text]) : []); };
export async function seePrd(c: Ctx): Promise<object> {
  const p = await pageAt(c, "prd");
  if (!p) return { version: 0, requirements: [], yourDraft: c.desk.store.openConcept(c.place.factoryId, "prd") !== undefined };
  const { rows, features, set } = await known(c), texts = await requirementTexts(c), titles = new Map((await loadSet(c.place.vault, c.place.writer.snapshot)).map((x) => [x.conceptId, x.title]));
  const e = await dataOf<{ coverage: { rowsServingNone: string[] } | null; rows: Record<string, string> } | null>(c, "coverage");
  return {
    version: p.version, yourDraft: c.desk.store.openConcept(c.place.factoryId, "prd") !== undefined, blocks: requirementBlocks(p.page.body).length,
    requirements: requirementsTraced(set, rows, features).map((r) => ({ ...r, text: texts.get(r.id) ?? "", title: r.conceptId ? (titles.get(r.conceptId) ?? r.conceptId) : null })), servingNone: (e?.coverage?.rowsServingNone ?? []).map((id) => e!.rows[id] ?? id),
  };
}

// ── the draft and the conversation, for their author ──
export const digestOf = (o: Pick<OpenDraft, "text">): string => sha256Hex(o.text);
function suggestionView(s: ConceptSuggestion, o: OpenDraft, opinion: boolean): object {
  const idea = (id: string) => { const i = o.ideas.find((x) => x.id === id); return i ? { id, text: i.text, origin: i.origins.map(originText) } : { id, text: "", origin: [] }; }, part = s.text ? partsOf(s.text)[0] : undefined;
  const was = s.ideaId ? partsOf(idea(s.ideaId).text)[0] : undefined;
  return {
    n: s.n, op: s.op, section: s.section ?? "", ideaId: s.ideaId, text: s.text, reason: s.reason, assumption: s.assumption, yours: s.yours === true, opinion, code: s.code ?? null, citations: s.citations.map((x) => x.ref), ...(part?.picture ? { picture: part.picture } : {}),
    ...(s.ideaId ? { was: { ...idea(s.ideaId), ...(was?.picture ? { picture: was.picture } : {}) }, words: pieces(was?.picture?.sentence ?? idea(s.ideaId).text, s.op === "remove" ? "" : (part?.picture?.sentence ?? s.text)), ...(part?.picture && was?.picture ? { lines: pieces(was.picture.source, part.picture.source, "lines") } : {}) } : {}),
    ...(s.op === "compose" ? { paragraphs: s.paragraphs, replaces: Object.keys(s.basis).map(idea) } : {}),
  };
}
export async function seeDraft(c: Ctx, name: string): Promise<object | null> {
  if (!c.desk.store.openConcept(c.place.factoryId, name)) return null;
  const o = await mine(c, name), record = await readConcept(c.place.writer.snapshot, name), now = inForce(record)?.version ?? 0;
  return {
    name, title: parseBlocks(o.text).title, digest: digestOf(o), text: o.text, parts: partsOf(o.text, o.ideas), sections: parseBlocks(o.text).sections.map((s) => s.name).filter((s) => s !== OPEN_QUESTIONS), suggestions: o.suggestions.map((s) => suggestionView(s, o, s.sessionId !== null && c.desk.store.session(s.sessionId)?.kind === "opinion")),
    baseVersion: o.draft.baseVersion, inForce: now, movedOn: now !== o.draft.baseVersion, path: draftPath(c.desk.store, o.draft), also: o.draft.also, ...o.about, shared: record?.sharedDraft ? { at: record.sharedDraft.at, by: record.sharedDraft.by } : null,
  };
}
const ENDED = ["complete", "stopped", "cancelled"];
export async function seeSession(c: Ctx, name: string): Promise<object | null> {
  const d = c.desk.store.openConcept(c.place.factoryId, name);
  if (!d) return null;
  const { store } = c.desk, messages = store.conceptMessages(d.id), last = store.conceptSessions(d.id).toSorted((a, b) => a.createdAt - b.createdAt).at(-1), { configDir, factoryId } = c.place;
  const model = (() => { try { const m = benchModelFor(readConfig(configDir), factoryId, MAKER); return { model: m.model, where: WHERE[m.locality] }; } catch (e) { return { model: null, where: (e as Error).message }; } })();
  const status = last && !ENDED.includes(last.state) && c.place.client ? await c.place.client.bench.status(last.id) : undefined;
  const turn = (s: Session): { task?: string; section?: string } => JSON.parse(s.question ?? "{}") as { task?: string; section?: string };
  return {
    name, messages: messages.map(({ n, from, text, detail, at }) => ({ n, from, text, detail, at })), model, notChosen: notChosen(configDir, factoryId, at(c)), /** For the terminal, where that is chosen. */ setup: `kiln concept setup ${["store", "host-dir", "config-dir"].flatMap((n) => { const v = c.a.one(n); return v ? [`--${n} ${/^[\w./@:+-]+$/.test(v) ? v : `'${v.replaceAll("'", "'\\''")}'`}`] : []; }).join(" ")}`, searchMissing: searchMissing(configDir, factoryId) || null, runs: c.place.client !== undefined,
    working: last && !ENDED.includes(last.state) ? { id: last.id, since: last.createdAt, now: Date.now(), task: turn(last).task ?? "talk", section: turn(last).section ?? null, waitingFor: status && "waitingFor" in status ? (status.waitingFor ?? null) : null } : null,
    failed: last && ["stopped", "cancelled"].includes(last.state) && (messages.at(-1)?.at ?? 0) <= (last.endedAt ?? 0) ? { why: whyStopped(last.stopCode ?? "cancelled"), detail: last.errorDetail?.split("\n")[0] ?? null, at: last.endedAt, stopped: last.state === "cancelled", said: messages.at(-1)?.from === "person" ? messages.at(-1)!.text : null } : null,
    research: store.sessions({ factoryId, kind: "research" }).slice(-20).map((s) => ({ id: s.id, state: s.state, question: s.question, at: s.createdAt })),
  };
}
/** What an approval is decided on: the text, what KILN checked, what changes and what it touches. */
export async function seeCheck(c: Ctx, name: string, options: Record<string, string | true>): Promise<object | null> {
  if (!c.desk.store.openConcept(c.place.factoryId, name)) return null;
  const r = await dataOf<object>(c, "check", name, [], options), o = await mine(c, name), now = await pageAt(c, name);
  return { ...r, inTeam: await approvalInTeam(c, name), name, title: parseBlocks(o.text).title, read: digestOf(o), parts: partsOf(o.text, o.ideas), from: now?.version ?? 0, ...changesBetween(now ? joinDraft(now.page) : "", o.text, [...(now?.page.ideas ?? []), ...o.ideas]), needsInterface: o.draft.part === "brief" || o.draft.also.includes("brief"), waiting: o.suggestions.length };
}

// r63 T017, T018 (FR-012 to FR-016, research R18): what a person writes beside a document: comments, their own words, and answers to the writer's questions. It is kept while they write and decides nothing.
// It goes out in the same commit as their move, or not at all: the move names the draft that was shown, by its digest, so nothing half written is sent and nothing written is lost without a word.
import { checkDocument, faultsSaid } from "#contracts/documents/check.ts";
import { changedWords, type OwnWords } from "#contracts/documents/compare.ts";
import { PartError, partsOf, withAnswer, withWords, type Part } from "#contracts/documents/parts.ts";
import { isActor } from "#contracts/events/grammar.ts";
import { canonicalJson, plain, sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { Tx } from "../store.ts";
import { refused, type FeatureCopy, type FeatureWorkDocData, type Move, type Refusal } from "../types.ts";
import { openIn, type GateDocumentDocData, type GateFile } from "../walk/document-check.ts";
import type { MoveDocData } from "./documents.ts";

export type DraftKind = "comment" | "words" | "answer";
/** `text` null takes it away. */
export interface DraftItem { kind: DraftKind; file: string; part: string; text: string | null; /** r68: the agent that wrote it down for the person. Once the person writes it anew, it is gone. */ with?: string }
interface Written { file: string; part: string; text: string; at: number; with?: string }
/** `kiln.gate-draft`, by gate and person. */
export interface GateDraftDocData { gateId?: string; by?: string; comments?: Written[]; words?: Written[]; answers?: Written[]; savedAt?: number }
export interface SentComment { n: number; file: string; part: string; /** How a person calls the part, and what it said then: the part may be gone later. */ title: string; was: string; text: string; reply?: { state: "changed" | "kept"; says: string } }
/** `kiln.gate-answers`, by gate: what was sent with the move, and what the writer said to it. */
export interface GateAnswersDocData {
  gateId?: string; by?: string; at?: number; move?: string;
  comments?: SentComment[]; words?: { file: string; part: string; title: string; was: string; text: string }[]; answers?: { file: string; part: string; asks: string; text: string }[];
  /** The documents with the words and answers in them, as they stand after the move. */
  files?: { name: string; path: string; digest: string; text: string }[];
  /** The writer has ended its next round. Comments without a reply were not answered. */
  answeredAt?: number;
}
/** `kiln.own-words`, by feature and gate: what a person wrote themselves, for all later rounds. */
export interface OwnWordsDocData { files?: Record<string, OwnWords[]> }
export const draftKey = (gateId: string, by: string): string => `${gateId}|${by}`;
export const ownWordsKey = (feature: string, gate: string): string => `${feature}|${gate}`;
const LIST = { comment: "comments", words: "words", answer: "answers" } as const, MOST: Record<DraftKind, number> = { comment: 4000, words: 20_000, answer: 1000 }, MOST_ITEMS = 200;
const itemsOf = (d: GateDraftDocData | undefined): [DraftKind, Written][] => (["comment", "words", "answer"] as const).flatMap((k) => (d?.[LIST[k]] ?? []).map((w): [DraftKind, Written] => [k, w]));
/** r63 T027: a comment on a drawing is about the whole of it, or about a place in it: how far from the left and from the top, in hundredths of what the page shows of it. */
const PLACE = /^(?:screen|(?:at|phone):(?:100|\d{1,2}),(?:100|\d{1,2}))$/;
export const placeIn = (part: string): { x: number; y: number; phone?: true } | null => { const m = /^(at|phone):(\d+),(\d+)$/.exec(part); return m ? { x: Number(m[2]), y: Number(m[3]), ...(m[1] === "phone" ? { phone: true as const } : {}) } : null; };
const placeSaid = (part: string): string | null => { const p = placeIn(part); return p ? `the drawing, ${p.x}% from its left and ${p.y}% from its top as seen in a window of ${p.phone ? 390 : 1280} by 800` : part === "screen" ? "the drawing" : null; };
/** Null: nothing is written. The times do not count. */
export const draftDigest = (d: GateDraftDocData | undefined): string | null => { const all = itemsOf(d); return all.length === 0 ? null : sha256Hex(canonicalJson(all.map(([k, w]) => ({ k, file: w.file, part: w.part, text: w.text })))); };

/** The documents with the person's words and answers in them. Throws a PartError in words for a person. */
/** `loose`: what no longer fits is left out, so that a person can still read it and take it back. */
export function applied(files: readonly GateFile[], d: GateDraftDocData | undefined, loose = false): { name: string; path: string; digest: string; text: string }[] {
  return files.map((f) => {
    let text = f.text; const put = (next: () => string): void => { try { text = next(); } catch (e) { if (!loose || !(e instanceof PartError)) throw e; } };
    for (const w of d?.words ?? []) if (w.file === f.name) put(() => withWords(text, w.part, w.text)); for (const a of d?.answers ?? []) if (a.file === f.name) put(() => withAnswer(text, a.part, a.text));
    return { name: f.name, path: f.path, digest: text === f.text ? f.digest : sha256Hex(text), text };
  });
}
export interface Draft extends GateDraftDocData { digest: string | null; /** Of the writer's questions, those that are still open. */ open: number }
const shown = (d: GateDraftDocData | undefined, files: readonly GateFile[]): Draft => ({ ...plain(d ?? {}), digest: draftDigest(d), open: applied(files, d, true).reduce((n, f, i) => n + openIn(files[i]!, f.text), 0) });
export async function readDraft(s: Pick<Services, "store">, gateId: string, by: string): Promise<Draft | null> {
  const g = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId); return g?.files ? shown(await s.store.snapshot<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, by)), g.files) : null;
}
class No extends Error { readonly r: Refusal; constructor(r: Refusal) { super(r.reason); this.r = r; } }
/** Keeps one thing that a person wrote. The last one counts. */
export async function saveDraft(s: Services, gateId: string, by: string, item: DraftItem): Promise<{ status: "saved"; draft: Draft } | Refusal> {
  const no = (detail: string, reason: "invalid-move" | "stale" | "unknown-gate" = "invalid-move"): never => { throw new No(refused(reason, { detail })); };
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person writes beside a document" });
  try {
    const draft = await s.store.commit(async (tx) => {
      const g = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateId, {}), m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null }), file = [...(g.files ?? []), ...(item?.kind === "comment" ? g.drawings ?? [] : [])].find((f) => f.name === item?.file), drawing = g.drawings?.some((f) => f.name === item?.file) === true;
      if (!g.files) no("this gate has no document", "unknown-gate"); if (m.record || m.withdrawn) no("this gate is decided", "stale"); if (!Object.hasOwn(LIST, item?.kind)) no("write a comment, words or an answer"); if (!file) no("this gate has no such document");
      const part = drawing ? undefined : partsOf(file!.text).find((p) => p.key === item.part); if ((drawing ? !PLACE.test(item.part) : !part) && item.text !== null) no("this part is not in the document");
      if (item.text !== null && (typeof item.text !== "string" || item.text.length > MOST[item.kind])) no(`this can have at most ${MOST[item.kind]} letters`);
      if (item.kind === "answer" && part && (part.kind !== "question" || (file as GateFile).was !== undefined)) no("this part asks nothing");
      const d = await tx.doc<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, by), {}), list = LIST[item.kind], rest = (d[list] ?? []).filter((w) => !(w.file === item.file && w.part === item.part)), text = item.text?.replace(/\r\n?/g, "\n").trim() ?? "", as = item.kind === "words" && text === part?.text ? "" : text;
      if (as !== "" && itemsOf(d).length >= MOST_ITEMS) no(`more than ${MOST_ITEMS} remarks at one gate cannot be kept`);
      Object.assign(d, { gateId, by, savedAt: s.now(), [list]: as === "" ? rest : [...rest, { file: item.file, part: item.part, text: as, at: s.now(), ...(typeof item.with === "string" && item.with.length <= 60 ? { with: item.with } : {}) }] });
      if (as !== "" && item.kind !== "comment") applied(plain(g.files!), { [list]: plain(d[list]!) } as GateDraftDocData); // words that would make another part are refused now, and not with the move
      return shown(plain(d), plain(g.files!));
    });
    return { status: "saved", draft };
  } catch (e) { if (e instanceof No) return e.r; if (e instanceof PartError) return refused("invalid-move", { detail: e.message }); return refused("store-error", { detail: (e as Error).message }); }
}

/** Somebody can change the file in the copy with an editor. What is decided is what was read: so the version is taken in here first, and the person reads it. True: it had changed. */
async function readAgain(s: Services, gateId: string): Promise<boolean> {
  const g = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId), copy = g?.files && s.work?.read ? await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", g.feature!) : undefined; if (!g?.files || !copy?.place) return false;
  const now = new Map((await s.work!.read!(copy as FeatureCopy, [...g.files, ...(g.drawings ?? [])].map((f) => f.path))).map((f) => [f.path, f])), fresh = (list: readonly GateFile[]): GateFile[] => list.map((f) => { const n = now.get(f.path); return n && n.digest !== f.digest ? { ...f, digest: n.digest, text: n.text } : f; }), files = fresh(g.files), drawings = g.drawings && fresh(g.drawings);
  if (files.every((f, i) => f === g.files![i]) && (drawings ?? []).every((f, i) => f === g.drawings![i])) return false;
  await s.store.commit(async (tx) => { (await tx.doc<GateDocumentDocData>("kiln.gate-document", gateId, {})).files = plain(files); if (drawings) (await tx.doc<GateDocumentDocData>("kiln.gate-document", gateId, {})).drawings = plain(drawings); }); return true;
}
/** What goes with a move. */
export interface Sent { digest: string; by: string; answers: GateAnswersDocData }
/** Judged before the decision takes its place. Null in `sent`: nothing was written. */
export async function sentWith(s: Services, gateId: string, move: Move): Promise<{ sent: Sent | null } | Refusal> {
  if (await readAgain(s, gateId)) return refused("stale", { detail: "the document was changed outside KILN since it was read; read it again. What you wrote is kept" });
  const g = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId);
  if (!g?.files) return move.answers === undefined ? { sent: null } : refused("invalid-move", { detail: "this gate has no document that could be answered" });
  const d = await s.store.snapshot<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, move.decidedBy)), digest = draftDigest(d);
  if (digest !== (move.answers ?? null)) return move.answers === undefined ? refused("invalid-move", { detail: `not-sent: you wrote ${itemsOf(d).length} remark${itemsOf(d).length === 1 ? "" : "s"} at this gate; send ${itemsOf(d).length === 1 ? "it" : "them"} with the move, or take ${itemsOf(d).length === 1 ? "it" : "them"} back` }) : refused("stale", { detail: "what you wrote beside the document changed since; read it again" });
  let files: ReturnType<typeof applied>; try { files = applied(g.files, d); } catch (e) { return refused("invalid-move", { detail: (e as Error).message }); }
  const parts = new Map(g.files.map((f) => [f.name, new Map(partsOf(f.text).map((p) => [p.key, p]))])), of = (w: Written): Part | undefined => parts.get(w.file)?.get(w.part), called = (w: Written): string => { const p = of(w); return p ? (p.id ?? p.title) || `part ${p.n}` : placeSaid(w.part) ?? w.part; }, was = (w: Written): string => of(w)?.text ?? "";
  if (move.kind === "approve") {
    const open = files.reduce((n, f, i) => n + openIn(g.files![i]!, f.text), 0); if (open > 0) return refused("invalid-move", { detail: `open-questions: ${open} question${open === 1 ? " is" : "s are"} open; answer ${open === 1 ? "it" : "them"} first` });
    const spec = files.find((f) => f.name === "spec.md")?.text ?? null, faults = files.flatMap((f, i) => (f.text === g.files![i]!.text ? [] : checkDocument({ file: f.name, text: f.text, spec, ofProject: g.files![i]!.was !== undefined }).faults)); // FR-015: after a person's change KILN looks again
    if (faults.length > 0) return refused("invalid-move", { detail: `your-words: ${faultsSaid(faults.slice(0, 5)).replaceAll("\n", " ")}` });
  }
  if (digest === null) return { sent: null };
  return { sent: { digest, by: move.decidedBy, answers: plain({
    gateId, by: move.decidedBy, at: s.now(), move: move.kind, files,
    comments: (d!.comments ?? []).map((c, i) => ({ n: i + 1, file: c.file, part: c.part, title: called(c), was: was(c), text: c.text })), words: (d!.words ?? []).map((w) => ({ file: w.file, part: w.part, title: called(w), was: was(w), text: w.text })), answers: (d!.answers ?? []).map((a) => ({ file: a.file, part: a.part, asks: of(a)?.question?.asks ?? "", text: a.text })),
  }) } };
}
/** In the commit of the move. */
export async function send(tx: Tx, s: Services, gateId: string, key: string, sent: Sent): Promise<void> {
  const d = await tx.doc<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, sent.by), {}); if (draftDigest(plain(d)) !== sent.digest) throw new Error("what you wrote beside the document changed while it was sent; read it again and decide again");
  const a = sent.answers, g = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateId, {}); Object.assign(d, { comments: [], words: [], answers: [], savedAt: s.now() }); Object.assign(await tx.doc<GateAnswersDocData>("kiln.gate-answers", gateId, {}), a);
  if (a.words!.length > 0) { const own = await tx.doc<OwnWordsDocData>("kiln.own-words", ownWordsKey(g.feature!, g.gate!), {}), files = { ...plain(own.files ?? {}) }; for (const w of a.words!) files[w.file] = [...(files[w.file] ?? []).filter((o) => o.key !== w.part), { key: w.part, text: w.text }]; own.files = files; }
  await appendEvent(tx, { type: "gate.answered", subject: gateId, at: s.now(), actor: sent.by, cause: key, data: { comments: a.comments!.length, words: a.words!.length, questions: a.answers!.length, digest: sent.digest } });
}

/** The writer's answers, from its last message: `C2: changed — …` or `C2: kept — …`. The first for each number counts; whatever is not in this form is no answer. */
export function repliesIn(report: string, comments: readonly SentComment[]): SentComment[] {
  const said = new Map<number, SentComment["reply"]>();
  for (const line of report.split("\n")) { const m = /^\W{0,6}C(\d{1,3})\W{1,6}(changed|kept)\b(.*)$/i.exec(line.slice(0, 4000)); if (m && !said.has(Number(m[1]))) said.set(Number(m[1]), { state: m[2]!.toLowerCase() as "changed" | "kept", says: m[3]!.replace(/^[\s*_`:—–.,-]+/, "").replace(/[*_`]+$/, "").trim().slice(0, 1500) }); }
  return comments.map((c) => { const { reply: _, ...rest } = c, r = said.get(c.n); return r && (r.state === "changed" || r.says !== "") ? { ...rest, reply: r } : rest; });
}
/** Words of a person that this version changed. */
export const ownChanged = (own: OwnWordsDocData | undefined, files: readonly { name: string; text: string }[]): { file: string; key: string; was: string; now: string | null }[] => files.flatMap((f) => changedWords(own?.files?.[f.name] ?? [], partsOf(f.text)).map((c) => ({ file: f.name, ...c })));

/** What the next writer is told about it. */
export interface ToldAnswers { comments: string; words: string; answers: string; /** Numbers of the comments that have to be answered. */ numbers: number[] }
export function toldOf(a: GateAnswersDocData): ToldAnswers {
  const one = (s: string): string => s.replace(/\s+/g, " ").trim(), short = (s: string): string => { const t = one(s); return t.length > 240 ? `${t.slice(0, 240)}…` : t; };
  return { numbers: (a.comments ?? []).map((c) => c.n), comments: (a.comments ?? []).map((c) => `C${c.n}. ${c.file}, ${c.title}${c.was ? ` (“${short(c.was)}”)` : ""}:\n${c.text}`).join("\n\n"), words: (a.words ?? []).map((w) => `- ${w.file}, ${w.title}: “${one(w.text)}”`).join("\n"), answers: (a.answers ?? []).map((q) => `- ${q.asks} → ${q.text}`).join("\n") };
}

export interface DraftsApi { read(gateId: string, by: string): Promise<Draft | null>; save(gateId: string, by: string, item: DraftItem): Promise<{ status: "saved"; draft: Draft } | Refusal> }

// r63 T020, T021 (FR-012 to FR-016, designs g02, g05, g05b, g06): a gate's documents as a person reads and answers them: in parts, with what changed since the last round, what they wrote, and what the writer answered.
// The page and the terminal show the same. It only reads.
import { applied, placeIn } from "#durable/gate/answers.ts";
import type { ObjectionsDocData } from "#durable/walk/objections.ts";
import { unseenIn, type Unseen } from "#durable/walk/seen.ts";
import { pictureView } from "./concept-view.ts";
import { existsSync } from "node:fs";
import { git } from "#scan/git.ts";
import type { FeatureWorkDocData } from "#durable/types.ts";
import { compare, pieces, type Change, type Pair, type Piece } from "#contracts/documents/compare.ts";
import { laterThan } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { partsOf, type Part } from "#contracts/documents/parts.ts";
import type { Factory } from "#durable/factory.ts";
import type { GateAnswersDocData, OwnWordsDocData, SentComment } from "#durable/gate/answers.ts";
import { ownWordsKey } from "#durable/gate/answers.ts";
import { withReader } from "#durable/record/tools.ts";
import type { DocName } from "#durable/store.ts";
import { gateDocumentKey, type GateDocumentDocData, type GateFile } from "#durable/walk/document-check.ts";
import { pageParts, type PagePart } from "#knowledge/page-parts.ts";
import { askedAs } from "#contracts/documents/clarify.ts";
import type { ClarifiedDocData, ClarifyDocData } from "#durable/gate/clarify.ts";
import { whoIs } from "#server/in-words.ts";
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { NotShown, shownTo } from "./viewer.ts";
/** A comment of the last round, and what came of it. `reply` null: the writer did not answer. */
export interface Said { round: number; who: string; title: string; text: string; reply: { state: "changed" | "kept"; says: string } | null }
export interface Row {
  key: string; n: number; kind: Part["kind"]; id: string | null; /** Empty when it is the number again. */ title: string; level: number; text: string; blocks: PagePart[];
  /** Against the last round. Null in the first. */
  change: Change | null; pieces?: Piece[];
  question?: { asks: string; options: string[]; answer: string | null };
  /** Written in this round, and not sent. */
  comment?: string; mine?: { text: string; pieces: Piece[] }; answer?: string;
  /** Words of the person from an earlier round, still as they wrote them. */
  kept?: true; said?: Said[];
  /** r65: what a clarification at this gate changed here. */
  clarified?: Piece[]; /** The comment is older than that change. */ since?: true; /** An answer of the person from a clarification, and the round it was given in: no question of the writer. */ settled?: number;
}
export interface FileView { name: string; path: string; rows: Row[]; /** What was said about parts that are no longer there, or about another document. */ loose: Said[]; counts: { items: number; tasks: number; questions: number; open: number }; /** The round that it is compared with. 0: with what the project had before. Null: with nothing. */ since: number | null }
export interface DrawingView { name: string; /** Nobody can guess it: the frame that shows the drawing has no other key. */ digest: string; title: string; /** Against the last round. Null in the first. */ change: "added" | "changed" | "same" | null; comments: { part: string; text: string; at: ReturnType<typeof placeIn> }[]; said: Said[] }
export interface DocumentView {
  gateId: string; feature: string; round: number; /** The one to read first. */ first: string; files: FileView[]; fine: string[]; tries: number;
  digest: string | null; written: { comments: number; words: number; answers: number }; questions: { all: number; open: number };
  /** Of the last round's comments. Null: there were none. */
  replies: { all: number; changed: number; kept: number; silent: number } | null;
  /** r65 (FR-016): clarified answers that this version does not have any more. */
  clarifiedMissing: { asks: string; answer: string }[];
  ownWords: { kept: number; changed: { file: string; title: string; was: string; now: string | null }[] };
  /** Files in the feature's folder that go into the commit of an approval, and that this gate does not show. */
  besides: string[];
  /** r63 T027: the pages that the designer drew. */
  drawings: DrawingView[];
  /** Parts that no judge has read as they stand now, with what this person wrote. Null: no judge read this document. */
  unseen: Unseen[] | null;
  earlier: { round: number; gateId: string; who: string; at: number; comments: number; words: number; answers: number }[];
}
/** The question of a gate whose work is a document, and what approving fixes (designs g02 to g06). */
export const ABOUT_DOCUMENT: Record<string, { asks: string; fixes: string }> = {
  "1-concept": { asks: "Is this worth building?", fixes: "Approving fixes what the feature rests on. It says nothing yet about its structure. It is the cheapest place to stop." },
  "2-architecture": { asks: "Is this the right structure?", fixes: "Approving fixes the parts and how they talk to each other. The specification must respect it. A wrong structure is expensive to change after the build." },
  "2a-experience": { asks: "Is this the right experience?", fixes: "Approving fixes the screens and their states. The UI review compares what is built with them." },
  "3-spec": { asks: "What exactly counts as done?", fixes: "Approving makes these requirements the measure. Code review and Verification check against them, not against taste." },
  "4-plan": { asks: "In what pieces and order will it be built?", fixes: "Approving fixes the order. Each task gets a test first and is one commit at the end. No code is written before the next gate." },
  "8-docs": { asks: "Do the documents say what was built?", fixes: "Approving puts these texts into the same branch as the code. The next person will trust them." },
  "9-pr": { asks: "Shall KILN open the pull request?", fixes: "Approving sends the branch and opens the pull request with this text. It does not merge: that is your second step. Nothing has left this machine until now." },
};
const SPEC = "spec.md";
/** What a gate is about, before what stands beside it. */
const FIRST = ["tasks.md", "spec.md", "concept.md", "design.md", "documentation.md"];
const NOT_ITS_OWN = (p: Part): boolean => p.title === p.id;

async function besidesOf(copy: FeatureWorkDocData | undefined, shown: string[], later: string[]): Promise<string[]> {
  if (!copy?.place || !copy.documents || !existsSync(copy.place)) return [];
  const out = await git(copy.place, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--ignore-submodules=all", "--", `:(literal)${copy.documents}`]).catch(() => ""); return out.split("\0").filter(Boolean).map((l) => l.slice(3)).filter((p) => !shown.includes(p) && !later.some((d) => p === `${copy.documents}/${d}` || p.startsWith(`${copy.documents}/${d}/`))).slice(0, 100);
}
export async function documentOf(o: { f: Pick<Factory, "drafts">; storeDir: string; me: string }, gateId: string): Promise<DocumentView | null> {
  const got = await withReader(o.storeDir, async (r) => {
    const read = <T>(name: DocName, key: string): Promise<T | undefined> => r.snapshot(name as never, key) as Promise<T | undefined>;
    const d = await read<GateDocumentDocData>("kiln.gate-document", gateId); if (!d?.files?.length || !d.feature || !d.gate) return null; if (shownTo() && d.files.some((f) => isMarkedRestricted(f.text))) throw new NotShown("this feature is restricted, so the person reads it in KILN");
    const rounds: { round: number; gateId: string; d?: GateDocumentDocData; a?: GateAnswersDocData }[] = [];
    for (let n = 1; n < (d.round ?? 1); n++) { const id = gateDocumentKey(d.feature, d.gate, n); rounds.push({ round: n, gateId: id, d: await read("kiln.gate-document", id), a: await read("kiln.gate-answers", id) }); }
    return { d, rounds, after: d.after ? await read<GateAnswersDocData>("kiln.gate-answers", d.after) : undefined, judge: await read<ObjectionsDocData>("kiln.objections", d.feature), own: await read<OwnWordsDocData>("kiln.own-words", ownWordsKey(d.feature, d.gate)), copy: await read<FeatureWorkDocData>("kiln.feature-work", d.feature), clarify: await read<ClarifyDocData>("kiln.clarify", gateId), clarified: await read<ClarifiedDocData>("kiln.clarified", ownWordsKey(d.feature, d.gate)) };
  });
  if (!got) return null; const { d, rounds, after, own } = got, draft = await o.f.drafts.read(gateId, o.me), round = d.round ?? 1;
  const mine = (list: { file: string; part: string; text: string }[] | undefined, file: string, part: string): string | undefined => list?.find((w) => w.file === file && w.part === part)?.text;
  const sentAt = Number(d.after?.split(":")[3] ?? round - 1), said = (c: SentComment): Said => ({ round: sentAt, who: whoIs(after!.by ?? "", o.me), title: c.title, text: c.text, reply: c.reply ?? null }), left = new Set(after?.comments ?? []), sameGate = d.after?.split(":")[2] === d.gate;
  const titleOf = (p: Part): string => p.id ?? p.title, changedOwn = (d.ownChanged ?? []).map((c) => { const p = partsOf(d.files!.find((f) => f.name === c.file)?.text ?? "").find((x) => x.key === c.key); return { file: c.file, title: p ? titleOf(p) : c.key.split("/").at(-1)!, was: c.was, now: c.now }; });
  let kept = 0;
  const answers = (got.clarify?.answers ?? []).filter((a) => a.state !== "taken-back"), changedBy = (file: string, part: string): { before: string; at: number } | null => { const by = file === SPEC ? answers.flatMap((a) => a.parts.filter((p) => p.key === part).map((p) => ({ before: p.before ?? "", at: a.at }))) : []; return by.length > 0 ? { before: by[0]!.before, at: by.at(-1)!.at } : null; };
  const settledIn = (asks: string): number | undefined => { const x = (got.clarified?.list ?? []).find((c) => askedAs(c.asks).toLowerCase() === askedAs(asks).toLowerCase()); return x && (Number(x.gateId.split(":")[3]) || 1); };
  const fileView = (f: GateFile): FileView => {
    const was = rounds.findLast((x) => x.d?.files?.some((b) => b.name === f.name)), now = partsOf(f.text), old = was ? was.d!.files!.find((b) => b.name === f.name)!.text : f.was, pairs: Pair[] = old !== undefined ? compare(partsOf(old), now) : now.map((p) => ({ change: "same", before: null, now: p }));
    const rows = pairs.map((pair): Row => {
      const p = (pair.now ?? pair.before)!, gone = pair.now === null, c = gone ? undefined : mine(draft?.comments, f.name, p.key), w = gone ? undefined : mine(draft?.words, f.name, p.key), a = gone ? undefined : mine(draft?.answers, f.name, p.key);
      const about = sameGate ? [...left].filter((x) => x.file === f.name && x.part === (pair.before?.key ?? p.key)) : []; for (const x of about) left.delete(x);
      const ours = !gone && own?.files?.[f.name]?.some((x) => x.key === p.key && x.text === p.text) === true; if (ours) kept++;
      const asked = f.was === undefined ? p.question : undefined, settled = asked?.answer ? settledIn(asked.asks) : undefined, by = gone ? null : changedBy(f.name, p.key), older = c !== undefined && by !== null && draft!.comments!.some((x) => x.file === f.name && x.part === p.key && x.at < by.at); return { key: p.key, n: p.n, kind: p.kind === "question" && !asked ? "section" : p.kind, id: p.id, title: NOT_ITS_OWN(p) ? "" : p.title, level: p.level, text: p.text, blocks: pageParts(p.text).map((b) => (b.kind === "picture" ? { ...b, picture: pictureView({ fence: b.fence, source: b.source, sentence: "Drawn from the text of this document." }) } : b)) as PagePart[], change: old !== undefined ? pair.change : null, ...(old !== undefined && pair.change === "changed" ? { pieces: pieces(pair.before!.text, p.text) } : {}),
        ...(asked ? { question: asked } : {}), ...(c !== undefined ? { comment: c } : {}), ...(w !== undefined ? { mine: { text: w, pieces: pieces(p.text, w) } } : {}), ...(a !== undefined ? { answer: a } : {}), ...(ours ? { kept: true as const } : {}), ...(about.length > 0 ? { said: about.map(said) } : {}), ...(by ? { clarified: pieces(by.before, p.text) } : {}), ...(older ? { since: true as const } : {}), ...(settled !== undefined ? { settled } : {}) };
    });
    const asks = rows.filter((r) => r.question && r.settled === undefined && r.change !== "gone");
    return { name: f.name, path: f.path, rows, loose: [], since: was?.round ?? (f.was === undefined ? null : 0), counts: { items: now.filter((p) => p.kind === "item").length, tasks: now.filter((p) => p.kind === "task").length, questions: asks.length, open: asks.filter((r) => r.question!.answer === null && r.answer === undefined).length } };
  };
  const files = d.files!.map(fileView), first = files.find((f) => FIRST.includes(f.name)) ?? files.at(-1)!, all = after?.comments ?? [], state = (s: string): number => all.filter((c) => c.reply?.state === s).length;
  const lastDrawn = rounds.findLast((x) => x.d?.drawings)?.d?.drawings, drawings = (d.drawings ?? []).map((x): DrawingView => {
    const before = lastDrawn?.find((b) => b.name === x.name), about = [...left].filter((c) => c.file === x.name); for (const c of about) left.delete(c);
    return { name: x.name, digest: x.digest, title: /<title>([^<]{1,120})<\/title>/i.exec(x.text)?.[1]!.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim() || x.name.slice(x.name.indexOf("/") + 1, -5).replace(/[-_]+/g, " "), change: !lastDrawn ? null : !before ? "added" : before.digest === x.digest ? "same" : "changed", comments: (draft?.comments ?? []).filter((c) => c.file === x.name).map((c) => ({ part: c.part, text: c.text, at: placeIn(c.part) })), said: about.map(said) };
  });
  for (const c of left) (files.find((f) => f.name === c.file) ?? first).loose.push(said(c));
  return { gateId, feature: d.feature!, round, first: first.name, files, fine: d.fine ?? [], tries: d.tries ?? 0, digest: draft?.digest ?? null, written: { comments: draft?.comments?.length ?? 0, words: draft?.words?.length ?? 0, answers: draft?.answers?.length ?? 0 },
    questions: { all: files.reduce((n, f) => n + f.counts.questions, 0), open: draft?.open ?? 0 }, replies: all.length === 0 ? null : { all: all.length, changed: state("changed"), kept: state("kept"), silent: all.filter((c) => !c.reply).length }, ownWords: { kept, changed: changedOwn }, clarifiedMissing: d.clarifiedMissing ?? [], besides: await besidesOf(got.copy, [...d.files!, ...(d.drawings ?? [])].map((f) => f.path), laterThan(v2, d.gate!)), drawings,
    unseen: got.judge?.seen?.[d.gate!] ? unseenIn(got.judge.seen[d.gate!], [...applied(d.files!, draft ?? undefined, true), ...(d.drawings ?? [])]) : null,
    earlier: rounds.filter((x) => x.a?.gateId).map((x) => ({ round: x.round, gateId: x.gateId, who: whoIs(x.a!.by ?? "", o.me), at: x.a!.at ?? 0, comments: x.a!.comments?.length ?? 0, words: x.a!.words?.length ?? 0, answers: x.a!.answers?.length ?? 0 })) };
}

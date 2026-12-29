// r63 T021 (FR-012 to FR-016, design 5): a gate's document in the terminal: read it by its parts, comment, answer, change words, and decide. The same as on the page, by the same functions; what is written is kept and goes out only with the move.
// The gate that waits is found by itself. Where more than one waits, the command says which.
import { askedBy } from "./acting.ts";
import { roleSaid } from "#contracts/flow/work.ts";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { Draft, DraftItem } from "#durable/gate/answers.ts";
import type { Look } from "#durable/types.ts";
import type { ClarifyView } from "#durable/gate/clarify.ts";
import { ABOUT_DOCUMENT, documentOf, type DocumentView, type FileView, type Row } from "./document-view.ts";
import { objectionsOf, type ObjectionView, type ObjectionsView } from "./objections-view.ts";
import type { GateKey } from "#contracts/moves.ts";
import { featuresOf } from "#server/records.ts";
import { gateName, whoIs } from "#server/in-words.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { named, plain } from "./team-words.ts";
import { meetText, meetView, type MeetView } from "./meet-view.ts";
import { recordOf } from "./which-record.ts";
import { sendView } from "./merge-view.ts";

export const PAPER_USAGE = `usage: kiln gate read [part] [--all] [--changes] [--file <document>] [--gate <id>] [--in <factory>|--store <dir>]    the document that waits for you, by its parts
       kiln gate read together                  at Merge: what came of trying this feature together with others
       kiln gate comment <part> "<text>"        kept until you decide. "" takes it back
       kiln gate answer <question> <a|b|"text">
       kiln gate change <part> --with <file>    your own words for a part, from a file. --undo takes them back
       kiln gate approve|revise|reject [--note <text>] [--target <gate>] [--yes]
       kiln gate approve --accept "O2: <why you accept it>"      needed for each objection that is still open
       kiln gate approve|reject --looked "SC-004: met"           for a success criterion that only a person can judge, or "SC-004: not met, <what is missing>"
       kiln gate clarify                        KILN looks for what is unclear in a specification, and asks you
       kiln gate look-again                     the judge reads the document again, with your own words in it
A part is its number (FR-002, T007), Q1 for a question, S1 for a drawing (S1@40,25 for a place in it, in % from its left and top), or the number that "read" shows, as in 4. Every command takes --file, --gate, --in and --store.`;
export const PAPER = ["read", "comment", "answer", "change", "approve", "revise", "reject", "look-again"];
const SWITCH = ["all", "changes", "yes", "undo"], VALUE = ["file", "gate", "in", "store", "host-dir", "config-dir", "note", "target", "with", "accept", "looked"];
/** What this needs of an owner. */
export type PaperClient = Pick<ChannelClient, "drafts" | "brief" | "submit" | "lookAgain"> & Partial<Pick<ChannelClient, "mergeOf" | "clarify">>;
export interface PaperOf { client: PaperClient; store: string; me: string; /** Null: nobody can be asked here. */ ask: ((q: string) => Promise<string | null>) | null; /** r68: the agent that writes for the person, or that prepared what they confirmed. */ with?: string }
class Wrong extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, one = (s: string): string => s.replace(/\s+/g, " ").trim(), short = (s: string, n = 90): string => { const t = one(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

export function wordsOf(args: string[]): { words: string[]; f: Record<string, string>; on: Set<string>; accept: string[]; looked: string[] } {
  const accept: string[] = [], looked: string[] = [], words: string[] = [], f: Record<string, string> = {}, on = new Set<string>();
  for (let i = 0; i < args.length; i++) { const a = args[i]!; if (!a.startsWith("--")) { words.push(a); continue; } const n = a.slice(2); if (SWITCH.includes(n)) on.add(n); else if (n === "accept" && args[i + 1] !== undefined) accept.push(args[++i]!); else if (n === "looked" && args[i + 1] !== undefined) looked.push(args[++i]!); else if (VALUE.includes(n) && args[i + 1] !== undefined) f[n] = args[++i]!; else throw new Wrong(VALUE.includes(n) ? `--${n} needs a value` : `${a} is not an option of this command`, 2); }
  return { words, f, on, accept, looked };
}
/** `SC-004: met`, with or without words behind it, or `SC-004: not met, …`. */
export function looksOf(all: string[]): Look[] {
  return all.map((s) => { const m = /^(SC-\d{1,5})\s*[:=]\s*(not\s+)?met\b[\s,.:;—–-]*([\s\S]*)$/i.exec(s.trim()); if (!m) throw new Wrong(`"${named(s, 60)}" does not say whether it is met. It is written as "SC-004: met" or "SC-004: not met, what is missing"`, 2); const text = m[3]!.trim(); if (m[2] && !text) throw new Wrong(`say what is missing at ${m[1]!.toUpperCase()}`, 2); return { id: m[1]!.toUpperCase(), met: !m[2], ...(text ? { text } : {}) }; });
}
/** `O2: because …`, as often as there are open objections. */
export function reasonsOf(all: string[]): { n: number; reason: string }[] {
  return all.map((s) => { const m = /^O?(\d{1,4})\s*[:=]\s*(\S[\s\S]*)$/i.exec(s.trim()); if (!m) throw new Wrong(`"${named(s, 60)}" names no objection. It is written as "O2: why you accept it"`, 2); return { n: Number(m[1]), reason: m[2]!.trim() }; });
}
export function objectionsText(x: ObjectionsView): string[] {
  const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), say = (e: ObjectionView): string[] => [`O${e.n}   ${e.title}  (${e.state === "open" ? "open" : e.state === "settled" ? "settled" : `approved over at ${e.gate}`})`, ...(e.text ? [`      ${cap(e.by)}: ${one(e.text)}`] : []), ...(e.answer ? [`      ${cap(e.answer.who)}: ${e.answer.state === "changed" ? "Changed." : "I keep it."} ${cap(one(e.answer.says))}${e.answer.same ? "  (the document itself did not change)" : ""}`.trimEnd()] : []), ...(e.looked && (e.looked.says || e.looked.state === "stays") ? [`      ${cap(e.by)}, after the answer: ${e.looked.state === "settled" ? "It is settled." : "It stays."} ${one(e.looked.says ?? "")}`.trimEnd()] : []), ...(e.reason ? [`      ${cap(e.reason.who)}, who approved it all the same: ${one(e.reason.text)}`] : [])];
  const out = [...x.open, ...x.done, ...x.before].flatMap(say); return [...(x.looking ? [`The ${x.judge} reads it again now.`] : []), ...(x.failed ? [`! The ${x.judge} could not look again: ${x.failed}.`] : []), ...(out.length ? [x.open.length ? `! ${many(x.open.length, "objection")} of the ${x.judge} ${x.open.length === 1 ? "is" : "are"} open. An approval needs a reason for each: --accept "O${x.open[0]!.n}: …"` : "No objection is open.", ...out] : []), ...x.unseenThen.map((u) => `! Approved at ${u.gate} without a judge's reading: ${u.parts.join("; ")}`)];
}
/** r63 T048: a judge that approves may still have found something, or say what it could not look at. A person hears that before they decide. With an objection its own words stand there already. */
export function judgedText(evidence: unknown, judge: string): string[] {
  const v = (evidence as { judgeVerdict?: { verdict?: string; note?: string; findings?: { text?: string }[] } | null } | null)?.judgeVerdict; if (v?.verdict !== "approve") return [];
  return [`The ${judge} has no objection.${v.note ? ` ${one(v.note)}` : ""}`, ...(v.findings ?? []).filter((x) => x.text).map((x) => `  - ${one(x.text!)}`)];
}
/** r63 T048: a gate whose work is no document (the safe point, the reviews, Verification, Documentation) is read and decided with the same commands. The Roadmap gate is not: beginning a feature takes settings. */
const bareOf = (gateId: string): DocumentView | null => { const [, feature, gate, n] = gateId.split(":"); return !feature || gate === "gate0" || !flowOf(CURRENT_FLOW).gates.some((g) => g.key === gate) ? null : { gateId, feature, round: Number(n) || 1, first: "", files: [], fine: [], tries: 0, clarifiedMissing: [], digest: null, written: { comments: 0, words: 0, answers: 0 }, questions: { all: 0, open: 0 }, replies: null, ownWords: { kept: 0, changed: [] }, besides: [], drawings: [], unseen: null, earlier: [] }; };
function bareText(store: string, v: DocumentView, x: ObjectionsView | null, judged: string[]): string {
  const gate = v.gateId.split(":")[2]!, flow = flowOf(CURRENT_FLOW), said = x ? objectionsText(x) : [], at = `--store ${store} --gate ${v.gateId}`;
  return [`${gateName(gate, flow)}, round ${v.round}: ${flow.gates.find((g) => g.key === gate)!.question}`, ...(said.length > 0 ? ["", ...said] : []), ...(judged.length > 0 ? ["", ...judged] : []), "", gate === "5-checkpoint" ? `kiln gate commands --store ${store} shows the safe point, and what KILN runs after each task.` : `kiln gate built ${at} shows what was built, and what KILN ran.`, `kiln gate brief ${at} shows everything about it.`].join("\n");
}
/** The gate that waits. `bare`: one without a document will do. */
async function gateOf(o: PaperOf, asked: string | undefined, bare: boolean): Promise<DocumentView> {
  const viewOf = async (id: string): Promise<DocumentView | null> => (await documentOf({ f: o.client, storeDir: o.store, me: o.me }, id)) ?? (bare ? bareOf(id) : null);
  if (asked !== undefined) { const v = await viewOf(asked); if (!v) throw new Wrong(`the gate ${named(asked, 80)} has no document`); return v; }
  const open = (await featuresOf(o.store, o.me)).filter((l) => l.outcome === "waits" && l.gateId !== null), views = (await Promise.all(open.map((l) => viewOf(l.gateId!)))).filter((v) => v !== null);
  if (views.length === 0) throw new Wrong(open.length === 0 ? "nothing waits for you here" : `no gate with a document waits. ${open.map((l) => `kiln gate brief --store ${o.store} --gate ${l.gateId}`).join("\n")}`);
  if (views.length > 1) throw new Wrong(`more than one gate waits. Say which:\n${views.map((v) => `  --gate ${v.gateId}`).join("\n")}`); return views[0]!;
}
const fileOf = (v: DocumentView, name: string | undefined): FileView => { const f = v.files.find((x) => x.name === (name ?? v.first)); if (!f) throw new Wrong(`this gate has ${v.files.map((x) => x.name).join(", ")}`); return f; };
const now = (f: FileView): Row[] => f.rows.filter((r) => r.change !== "gone"), asks = (f: FileView): Row[] => now(f).filter((r) => r.question && r.settled === undefined), number = (s: string): string => s.toUpperCase().replace(/(\d+)/g, (d) => String(Number(d))), handle = (f: FileView, r: Row): string => (r.question && r.settled === undefined ? `Q${asks(f).indexOf(r) + 1}` : r.id ?? String(r.n));
function partOf(f: FileView, said: string): Row {
  const q = /^q(\d{1,3})$/i.exec(said), r = q ? asks(f)[Number(q[1]) - 1] : now(f).find((x) => x.id !== null && number(x.id) === number(said)) ?? (/^\d{1,4}$/.test(said) ? now(f).find((x) => x.n === Number(said)) : undefined);
  if (!r) throw new Wrong(`${f.name} has no part ${named(said, 40)}. kiln gate read --file ${f.name} shows them`); return r;
}
const LETTERS = "abcdefghij", answered = (r: Row): string | null => r.answer ?? r.question!.answer;
function questionText(f: FileView, r: Row): string { const a = answered(r); return `${handle(f, r).padEnd(4)}${r.question!.asks}\n      ${a !== null ? `answered: ${a}${r.answer !== undefined ? "  (not sent yet)" : ""}` : r.question!.options.map((x, i) => `[${LETTERS[i]}] ${x}${i === 0 ? " (suggested)" : ""}`).join("  ") || "kiln gate answer takes your own words"}`; }
function beside(r: Row): string[] {
  return [...(r.said ?? []).flatMap((s) => [`      ${s.who}, round ${s.round}: ${one(s.text)}`, `      writer: ${s.reply ? `${s.reply.state === "changed" ? "Changed." : "Not changed."}${s.reply.says ? ` ${s.reply.says}` : ""}${s.reply.state === "changed" && r.change === "same" ? "  (this part itself is the same as before)" : ""}` : "– no answer"}`]), ...(r.kept ? ["      your words, kept"] : []), ...(r.comment !== undefined ? [`      you, not sent yet${r.since ? " (the text has changed since)" : ""}: ${one(r.comment)}`] : []), ...(r.mine ? [`      your words, not sent yet: ${one(r.mine.text)}`] : [])];
}
const wholeText = (r: Row): string => r.text.split("\n").map((l) => `      ${l}`).join("\n");
function rowText(f: FileView, r: Row, whole: boolean): string {
  const name = r.kind === "section" ? `${String(r.n).padEnd(6)}${r.title}` : `${handle(f, r).padEnd(6)} ${whole ? r.title : r.title || short(r.text)}`.trimEnd(), flag = r.change === "added" ? "  (added)" : r.change === "changed" ? "  (changed)" : "";
  return [name + flag, ...(whole && r.text ? [wholeText(r)] : []), ...beside(r)].join("\n");
}
const changedText = (r: Row): string => (r.pieces ?? []).map((p) => (p.kind === "same" ? p.text : p.kind === "gone" ? `[-${p.text.trim()}-] ` : `{+${p.text.trim()}+} `)).join("").replace(/ {2,}/g, " ").trim();

export function readText(v: DocumentView, o: { file?: string; part?: string; all?: boolean; changes?: boolean; objections?: ObjectionsView | null; judged?: string[]; clarify?: ClarifyView | null }): string {
  const f = fileOf(v, o.file), gate = v.gateId.split(":")[2]!, out: string[] = [];
  if (o.part !== undefined) { const r = partOf(f, o.part); return r.question ? [questionText(f, r), ...beside(r)].join("\n") : [rowText(f, r, true), ...(r.pieces ? ["", `      ${f.since === 0 ? "Changed" : "Since the last round"}: ${changedText(r)}`] : [])].join("\n"); }
  out.push(`${gateName(gate, flowOf(CURRENT_FLOW))}, round ${v.round}: ${ABOUT_DOCUMENT[gate]?.asks ?? flowOf(CURRENT_FLOW).gates.find((g) => g.key === gate)?.question ?? f.name}`, `${f.name}${v.files.length > 1 ? `   also here: ${v.files.filter((x) => x !== f).map((x) => `${x.name}${x.counts.open ? ` (${many(x.counts.open, "question")} open)` : ""}`).join(", ")}` : ""}`, "");
  if (v.besides.length > 0) out.push(`Approving also commits ${many(v.besides.length, "file")} that this gate does not show: ${v.besides.slice(0, 8).join(", ")}${v.besides.length > 8 ? " …" : ""}`);
  for (const x of v.clarifiedMissing) out.push(`! The writer left out what you clarified: ${one(x.asks)} You answered: ${one(x.answer)}`); for (const c of v.ownWords.changed) out.push(`! The writer changed your own words at ${c.title} (${c.file}). You wrote: ${one(c.was)}`); if (v.replies && v.replies.silent > 0) out.push(`! ${v.replies.silent} of ${many(v.replies.all, "comment")} of the last round ${v.replies.silent === 1 ? "has" : "have"} no answer.`);
  if (o.objections) { const t = objectionsText(o.objections); if (t.length > 0) out.push(...t, ""); }
  if (o.judged?.length) out.push(...o.judged, "");
  if (v.unseen?.length) out.push(`! The ${o.objections?.judge ?? "judge"} has not seen as it stands now: ${v.unseen.slice(0, 8).map((u) => `${u.title} (${u.file})`).join(", ")}${v.unseen.length > 8 ? " …" : ""}. kiln gate look-again asks for it`, "");
  v.drawings.forEach((d, i) => { out.push(`S${i + 1}   ${d.title}  (${d.name}${d.change === "added" || d.change === "changed" ? `, ${d.change === "added" ? "new" : "changed"}` : ""})`, ...beside({ said: d.said } as unknown as Row), ...d.comments.map((c) => `      you, not sent yet${c.at ? `, at ${c.at.x},${c.at.y}` : ""}: ${one(c.text)}`)); }); if (v.drawings.length > 0) out.push("The page of this gate shows these as drawings.", "");
  if (o.changes) {
    if (f.since === null) return [...out, "This is its first round. Nothing can have changed."].join("\n"); let same = 0;
    for (const r of f.rows) { if (r.question && r.change !== "gone") { if (r.change !== "same") out.push(questionText(f, r)); continue; } if (r.change === "same" && !r.said && !r.kept) { if (r.kind !== "section") same++; continue; } if (r.change === "gone") out.push(`${(r.id ?? "–").padEnd(6)} ${r.title || short(r.text)}  (taken out)`); else out.push([rowText(f, { ...r, said: undefined, kept: undefined, comment: undefined, mine: undefined }, r.change === "added"), ...(r.pieces ? [`      ${changedText(r)}`] : []), ...beside(r)].join("\n")); }
    for (const s of f.loose) out.push(`${s.title}:\n${beside({ said: [s] } as unknown as Row).join("\n")}`); return [...out, "", same > 0 ? `${many(same, "point")} did not change.` : "[-taken out-] {+put in+}"].join("\n");
  }
  for (const q of asks(f)) out.push(questionText(f, q)); if (asks(f).length > 0) out.push(""); const settled = now(f).filter((r) => r.question && r.settled !== undefined); for (const q of settled) out.push(`Clarified: ${one(q.question!.asks)}\n      ${one(q.question!.answer!)}`); if (settled.length > 0) out.push("");
  if (o.clarify && f.name === "spec.md") out.push(o.clarify.now?.state === "asking" ? `KILN asks you question ${o.clarify.now.nth} of at most ${o.clarify.most}: kiln gate clarify` : o.clarify.why === null ? "kiln gate clarify looks for what is unclear, and asks you." : "", ""); const rows = now(f).filter((r) => !r.question);
  for (const r of rows) out.push(rowText(f, r, o.all === true)); const w = v.written, wrote = [[w.comments, "comment"], [w.words, "changed part"], [w.answers, "answer"]].filter(([n]) => (n as number) > 0).map(([n, s]) => many(n as number, s as string));
  out.push("", o.all ? "" : `kiln gate read <part> shows one part, --all everything${f.since !== null ? ", --changes what is new" : ""}.`, wrote.length > 0 ? `Kept, not sent yet: ${wrote.join(", ")}.` : ""); return out.filter((x, i) => x !== "" || out[i - 1] !== "").join("\n").trimEnd();
}
const keptText = (d: Draft): string => { const n = [[d.comments?.length ?? 0, "comment"], [d.words?.length ?? 0, "changed part"], [d.answers?.length ?? 0, "answer"]].filter(([x]) => (x as number) > 0).map(([x, s]) => many(x as number, s as string)); return `Kept. ${n.length ? `${n.join(", ")}. They are sent with your move.` : "Nothing is written now."}${d.open > 0 ? ` ${many(d.open, "question")} still open.` : ""}`; };

export async function paper(o: PaperOf, sub: string, args: string[]): Promise<{ code: number; text: string }> {
  try {
    const { words, f, on, accept, looked } = wordsOf(args), v = await gateOf(o, f.gate, ["read", "approve", "revise", "reject"].includes(sub)), brief = await o.client.brief(v.gateId), x = brief ? objectionsOf(brief.evidence, { flow: flowOf(CURRENT_FLOW), gate: v.gateId.split(":")[2] as GateKey, me: o.me }) : null, most = { read: 1, comment: 2, answer: 2, change: 1 }[sub] ?? 0; if (words.length > most) throw new Wrong(`"${named(words[most], 40)}" is one word too many. Put a text in quotation marks`, 2);
    const meets: MeetView | null = brief ? meetView((brief.evidence as { meets?: never }).meets, v.gateId.split(":")[2]!, (who) => whoIs(who, o.me)) : null, other = (together = false): string[] => meetText(meets, { together, at: `--gate ${v.gateId}${o.store ? ` --store ${o.store}` : ""}` }), below = (s: string): string => { const m = other(); return m.length > 0 ? `${s}\n\n${m.join("\n")}` : s; };
    if (sub === "read" && words[0] === "together") { if (!brief) throw new Wrong(`the gate ${named(v.gateId, 80)} does not wait for you`); return { code: 0, text: other(true).join("\n") }; }
    if (v.files.length === 0 && !brief) throw new Wrong(`the gate ${named(v.gateId, 80)} does not wait for you`);
    if (sub === "read" && v.files.length === 0) { if (words[0] !== undefined || f.file) throw new Wrong("this gate has no document, and no parts"); return { code: 0, text: below(bareText(o.store, v, x, brief && x && !x.looking ? judgedText(brief.evidence, x.judge) : [])) }; }
    if (sub === "read") return { code: 0, text: (words[0] === undefined ? below : (s: string): string => s)(readText(v, { ...(f.file ? { file: f.file } : {}), ...(words[0] !== undefined ? { part: words[0] } : {}), all: on.has("all"), changes: on.has("changes"), clarify: await o.client.clarify?.of(v.gateId), objections: x, judged: brief && x && !x.looking ? judgedText(brief.evidence, x.judge) : [] })) };
    if (accept.length > 0 && sub !== "approve") throw new Wrong("--accept goes with approve", 2);
    if (looked.length > 0 && !["approve", "revise", "reject"].includes(sub)) throw new Wrong("--looked goes with a decision", 2); const looks = looksOf(looked), missing = sub === "approve" ? [] : looks.filter((l) => !l.met);
    if (sub === "look-again") { const r = await o.client.lookAgain(v.gateId, `cli:${randomUUID()}`, o.me); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason); return { code: 0, text: `The ${roleSaid(r.result.role)} reads it again. kiln gate read shows what comes of it.` }; }
    if (sub === "comment" || sub === "answer" || sub === "change") {
      if (words[0] === undefined) throw new Wrong("name the part", 2);
      const place = sub === "comment" ? /^s(\d{1,3})(?:@(\d{1,3}),(\d{1,3}))?$/i.exec(words[0]) : null, drawn = place && v.drawings.length > 0 ? v.drawings[Number(place[1]) - 1] : null;
      if (drawn) { if (words[1] === undefined) throw new Wrong("write the comment, in quotation marks", 2); if (Number(place![2] ?? 0) > 100 || Number(place![3] ?? 0) > 100) throw new Wrong("a place is two numbers from 0 to 100", 2); const s = await o.client.drafts.save(v.gateId, o.me, { ...(o.with ? { with: o.with } : {}), kind: "comment", text: words[1].trim() === "" ? null : words[1], file: drawn.name, part: place![2] === undefined ? "screen" : `at:${Number(place![2])},${Number(place![3])}` }); if (s.status === "refused") throw new Wrong(s.detail ?? s.reason); return { code: 0, text: keptText(s.draft) }; }
      const doc = fileOf(v, f.file), r = partOf(doc, sub === "answer" && /^\d{1,3}$/.test(words[0]) ? `Q${words[0]}` : words[0]); let item: Omit<DraftItem, "file" | "part">;
      if (sub === "change") { if ((f.with === undefined) === !on.has("undo")) throw new Wrong("--with names the file with your words, --undo takes them back", 2); let text: string | null = null; if (f.with !== undefined) try { text = readFileSync(f.with, "utf8"); } catch { throw new Wrong(`the file ${named(f.with, 120)} cannot be read`, 2); } if (text?.trim() === "") throw new Wrong("the file is empty. --undo takes your words back", 2); item = { kind: "words", text }; }
      else { if (words[1] === undefined) throw new Wrong(sub === "comment" ? "write the comment, in quotation marks" : "say which answer, or write your own", 2); if (sub === "answer" && !r.question) throw new Wrong(`${handle(doc, r)} asks nothing`); const pick = sub === "answer" && /^[a-j]$/i.test(words[1]) ? r.question!.options[LETTERS.indexOf(words[1].toLowerCase())] : words[1]; if (pick === undefined) throw new Wrong(`${handle(doc, r)} has no answer ${words[1]}`); item = { kind: sub, text: pick.trim() === "" ? null : pick }; }
      const s = await o.client.drafts.save(v.gateId, o.me, { ...item, file: doc.name, part: r.key, ...(o.with ? { with: o.with } : {}) }); if (s.status === "refused") throw new Wrong(s.detail ?? s.reason); return { code: 0, text: keptText(s.draft) };
    }
    // a decision. What it is made on is said first: nobody else may have changed it since it was read
    const gate = gateName(v.gateId.split(":")[2]!, flowOf(CURRENT_FLOW)), b = brief; if (!b) throw new Wrong("this gate was decided in the meantime"); const c = (await o.client.clarify?.of(v.gateId))?.now ?? null, ends = c !== null && c.state !== "ended"; const w = v.written, wrote = [w.comments ? many(w.comments, "comment") : "", w.words ? many(w.words, "changed part") : "", w.answers ? many(w.answers, "answer") : ""].filter(Boolean).join(", ");
    if (sub === "revise" && !v.digest && !f.note?.trim()) throw new Wrong(v.files.length ? "say what should change: kiln gate comment, or --note" : "say what should change: --note", 2); if (sub === "reject" && (!f.target || !f.note?.trim())) throw new Wrong("a rejection needs --target and --note", 2);
    const accepts = sub === "approve" ? reasonsOf(accept) : []; if (sub === "approve" && x) for (const e of x.open) if (!accepts.some((a) => a.n === e.n)) {
      const said = on.has("yes") ? null : await o.ask?.(`${objectionsText({ ...x, open: [e], done: [], before: [], unseenThen: [], looking: false, failed: null }).slice(1).join("\n")}\nWhy do you accept it? It is shown again at Code review and at Merge: `); if (!said?.trim()) throw new Wrong(`O${e.n} is still open: ${e.title}. An approval needs your reason: --accept "O${e.n}: …"`); accepts.push({ n: e.n, reason: said.trim() });
    }
    // r63 T038: at Merge the approval sends the branch, so it is said before
    const way = sub === "approve" && v.gateId.split(":")[2] === "9-pr" ? await o.client.mergeOf?.(v.feature) : null, sends = way ? sendView(way, null, undefined, String) : null; if (sends?.stops) throw new Wrong([sends.stops, ...sends.conflicts, ...sends.failed, ...sends.found.map((x) => `${x.what}: ${x.where}`)].join("\n  "));
    if (!on.has("yes")) { const a = await o.ask?.(`${sends ? `${sends.does}${sends.host ? ` It goes to ${sends.host.name}.` : ""}\n` : ""}${sub === "approve" ? "Approve" : sub === "revise" ? "Send back" : "Reject"} ${gate}, round ${v.round}, of ${v.feature}${wrote ? `, with ${wrote}` : ""}${ends ? ". This ends the questions that KILN is asking" : ""}? [y/N] `); if (a === undefined || a === null) throw new Wrong("nobody can be asked here. --yes says that you have read it", 2); if (!/^y(es)?$/i.test(a.trim())) return { code: 1, text: "Nothing was decided. What you wrote is kept." }; }
    const out = await o.client.submit(v.gateId, `cli:${randomUUID()}`, { kind: sub as "approve", decidedBy: o.me, briefRef: b.briefRef as string, stateVersion: b.stateVersion, ...(f.note?.trim() || missing.length > 0 ? { note: [...missing.map((l) => `${l.id} is not met: ${l.text}`), ...(f.note?.trim() ? [f.note] : [])].join("\n") } : {}), ...(looks.length > 0 ? { looked: looks } : {}), ...(f.target ? { target: f.target as never } : {}), ...(v.digest ? { answers: v.digest } : {}), ...(c ? { clarified: c.change } : {}), ...(accepts.length > 0 ? { accepts } : {}), ...(o.with ? { preparedWith: o.with } : {}) });
    if (out.status === "refused") throw new Wrong(`nothing was decided: ${(out.detail ?? out.reason).replace(/^(open-questions|your-words|not-sent|objections-open|clarifying): /, "")}`);
    return { code: 0, text: sub === "approve" ? `${gate} is approved${wrote ? `, with ${wrote}` : ""}.${w.comments ? " Every later step is told of what you wrote." : ""}` : sub === "revise" ? `${v.files.length ? "Sent back to the writer" : `${gate} is sent back`}${wrote ? ` with ${wrote}` : ""}.` : `${gate} is rejected. The work goes back to ${f.target}.` };
  } catch (e) { if (e instanceof Wrong) return { code: e.code, text: e.message + (e.code === 2 ? `\n${PAPER_USAGE}` : "") }; throw e; }
}
export async function paperCommand(sub: string, args: string[]): Promise<number> {
  let f: Record<string, string>; try { f = wordsOf(args).f; } catch (e) { console.error(`${(e as Error).message}\n${PAPER_USAGE}`); return 2; }
  const of = recordOf(f), helper = askedBy() ?? process.env.KILN_PREPARED_WITH; if (typeof of === "string") { console.error(of); return 2; }
  let client; try { client = await connect(channelSocketPath(of.store)); } catch { console.error(`${named(of.name)} does not run. kiln workshop start starts it`); return 3; }
  const { createInterface } = await import("node:readline/promises"), ask = process.stdin.isTTY ? async (q: string): Promise<string | null> => { const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(plain(q)); } finally { r.close(); } } : null;
  try { const r = await paper({ client, store: of.store, me: of.me, ask, ...(helper ? { with: helper } : {}) }, sub, args); (r.code === 0 ? console.log : console.error)(plain(r.text)); return r.code; } catch (e) { console.error(`KILN did not answer: ${(e as Error).message}`); return 4; } finally { client.close(); }
}

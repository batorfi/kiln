// r35 T039, T041: what the Bench screen shows, read from the private store and the notebook. Text goes out as text; a command and its output with nothing hidden in them. Nothing here asks a model.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { orderNeeds } from "#durable/needs/order.ts";
import type { NeedsOrder, NeedsYouItem } from "#durable/types.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import type { Desk } from "#bench/desk.ts";
import { gateLink } from "#bench/links.ts";
import { bodyOf, OWN_FILE } from "#bench/notebook.ts";
import { benchName, lookingNow } from "#team/bench.ts";
import { isRevoked, readTrust } from "#team/trust.ts";
import { describePlan, type PlanView } from "#bench/plan.ts";
import { promotionText, wouldShare } from "#bench/promote.ts";
import { draftIdOf, whyStopped } from "#bench/research.ts";
import { inPlain, MOST_OUTPUT } from "#bench/spike/command.ts";
import { isLive, isWaiting, secondsLeft, type CameFrom, type Command, type Measurement, type Spike } from "#bench/spike/records.ts";
import { lastWords } from "#bench/spike/session.ts";
import type { Note, Promotion, Session } from "#bench/store.ts";
import { askedAnswer } from "#bench/tend.ts";
import type { Candidate } from "#contracts/candidate.ts";
import { activeIn, changedFiles, NO_SANDBOX, reportOf, UNGATED, UNGATED_MEANS } from "./bench-service.ts";
import { markHeld } from "./focus-service.ts";
import type { FeatureGates } from "./gate-links.ts";
import { partsOf } from "./knowledge-service.ts";
import { teamAt, waitingHere, type ToHandOn, type ToShare } from "./bench-team.ts";
import { refOfShared, toldIn, type Shared } from "./shared-results.ts";
import { commandState, outcome, plain, stateOf } from "./spike-commands.ts";

export const digestOf = (x: unknown): string => createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 16);
/** Of the words as they are, the ones that cannot be seen among them. */
export const wordsDigest = (c: Pick<Command, "text">): string => digestOf(c.text);
const ACTIVE = ["planned", "waiting", "running", "asking"], ENDED = ["complete", "stopped", "cancelled"];
const refOf = (tier: string, page: string): string => `${tier}/${page.replace(/^(?:pages|knowledge)\//, "").replace(/\.md$/, "")}`;

// ── notes ──
const field = (text: string, key: string): string | undefined => { const v = new RegExp(`^${key}: (.*)$`, "m").exec(text.startsWith("---\n") ? text.slice(0, text.indexOf("\n---\n", 3) + 1) : "")?.[1]; if (!v?.startsWith('"')) return v; try { return String(JSON.parse(v)); } catch { return v; } };
/** Where a note came from, in a few words. */
function cameFrom(n: Note, text: string): string {
  const of = (k: string): string => field(text, k) ?? "";
  if (n.source === "code") return `from the code, ${of("file")}, lines ${of("lines").replace("-", " to ")}`;
  if (n.source === "fed") return `from your Feed, item ${of("item").replace(/^feed:/, "")}${of("file") ? `: ${of("file")}${of("lines") ? `, lines ${of("lines").replace("-", " to ")}` : ""}` : ""}`;
  if (n.source === "web") return `from ${of("address")}`;
  if (n.source === "kiln-item") return `from ${of("item").replace(":", " ")}`;
  return { "cli-text": "typed here", "cli-stdin": "piped in at the terminal", "cli-file": `from the file ${of("file")}`, voice: "spoken", research: "research", spike: "spike report", [OWN_FILE]: "a file of your own" }[n.source] ?? n.source;
}
const titleOf = (body: string, n: Note): string => { const l = body.split("\n").map((x) => x.replace(/^#+\s*/, "").replace(/^[-*>]\s+/, "").trim()).find((x) => x !== "") ?? (n.attachment ? "A file that is kept beside this note" : "A note without words"); return l.length > 90 ? `${l.slice(0, 89)}…` : l; };
export interface NoteRow { id: string; title: string; at: number; source: string; from: string; labels: string; restricted: boolean; /** It may hold a secret, and was not cleared. */ secret: string | null; links: { to: string; name: string }[]; pages: string[]; first: string }
/** Every note as its file is now. A file is read once, whatever the number. */
export function noteRows(desk: Desk, candidates: readonly Candidate[], gates: readonly FeatureGates[] = []): (NoteRow & { text: string })[] {
  const { store, notebook } = desk, root = notebook.folder(), done = store.promotions().filter((p) => p.state === "done"), links = store.links.all(), named = new Map([...candidates.map((c): [string, string] => [c.id, c.name]), ...gates.flatMap((f) => f.gates.map((g): [string, string] => [gateLink(f.id, g.key), `${g.name}, ${f.name}`]))]);
  return notebook.list().toReversed().map((n) => {
    const file = join(root, n.path), text = existsSync(file) && lstatSync(file).isFile() ? readFileSync(file, "utf8") : "", body = bodyOf(text), labels = readPageLabels(text), spike = store.spikes.reportedIn(n.id);
    return {
      id: n.id, title: titleOf(body, n), at: n.capturedAt, source: n.source, from: cameFrom(n, text), labels: labels?.origins ? describePageLabels(labels) : "", restricted: n.restricted, secret: n.clearedAt === null ? n.secretFlag : null, text: body, first: body.trim().slice(0, 200),
      links: links.filter((l) => l.id === n.id || l.id === spike?.id || (n.source === "research" && l.id === `s-${n.id.slice(2)}`)).map((l) => ({ to: l.to, name: named.get(l.to) ?? l.to.replace(/^gate:/, "") })),
      pages: [...new Set(done.filter((p) => p.noteIds.includes(n.id)).flatMap((p) => p.pages.map((page) => refOf(p.tier, page))))],
    };
  });
}
export function noteView(desk: Desk, id: string, candidates: readonly Candidate[], gates: readonly FeatureGates[] = []) {
  const { note, text } = desk.notebook.read(id), { text: _t, ...row } = noteRows(desk, candidates, gates).find((r) => r.id === id)!, body = bodyOf(text), spike = desk.store.spikes.reportedIn(id), report = spike ? reportOf(desk, spike.id) : null;
  return {
    ...row, digest: createHash("sha256").update(text).digest("hex"), text: body, parts: partsOf(report?.text ?? body), mayEdit: note.source !== OWN_FILE, file: join(desk.notebook.folder(), note.path), beside: note.attachment, ownVault: desk.notebook.isOwnVault, checked: note.secretFlag === null ? "none found" : note.clearedAt === null ? `it may hold one (${note.secretFlag})` : "you said that it holds none",
    ...(note.source === "research" ? { research: `s-${id.slice(2)}` } : {}), ...(spike && report ? { spike: { id: spike.id, answer: spike.answer, question: spike.question, branch: spike.branch, minutes: spike.minutes, used: Math.round(spike.usedSeconds / 60) }, measured: report.measured, notMeasured: report.notMeasured } : {}),
    sharing: desk.store.promotions().filter((p) => p.noteIds.includes(id) && ["drafting", "awaiting-confirmation", "writing"].includes(p.state)).map((p) => ({ id: p.id, tier: p.tier, state: p.state })),
  };
}
export function promotionView(desk: Desk, p: Promotion, why?: string) {
  const s = p.sessionId ? desk.store.session(p.sessionId) : undefined, ready = p.state !== "drafting" && p.state !== "cancelled", shown = !ready ? null : p.state === "awaiting-confirmation" ? wouldShare(desk.store, p) : { text: promotionText(desk.store, p), origins: p.origins };
  return {
    id: p.id, tier: p.tier, state: p.state, notes: p.noteIds, pages: p.pages.map((page) => refOf(p.tier, page)), isReport: desk.store.spikes.reportedIn(p.noteIds[0]!) !== undefined,
    ...(shown ? { text: shown.text, parts: partsOf(shown.text), digest: digestOf(shown.text), says: [...shown.origins, "exploratory"].join(" · ") } : {}), ...(p.state === "drafting" ? { waiting: s?.state === "waiting" } : {}),
    ...(why ? { why } : p.state === "cancelled" && s?.stopCode ? { why: `${whyStopped(s.stopCode)}${s.errorDetail ? ` (${s.errorDetail.split("\n")[0]})` : ""}` } : {}),
  };
}

// ── research ──
export function researchRow(desk: Desk, s: Session) {
  const { ms, usd } = desk.store.spentBy(s.id), plan = s.planId ? desk.store.plan(s.planId) : undefined;
  return { id: s.id, state: s.state, question: s.question ?? "", at: s.createdAt, minutes: Math.round(ms / 6000) / 10, usd, read: desk.store.sources(s.id).length, pages: desk.store.ownWebPages(s.id).filter((w) => w.refused === null).length, mostPages: plan?.web.maxPages ?? 0, ...(s.stopCode ? { why: whyStopped(s.stopCode) } : {}), note: desk.store.note(draftIdOf(s))?.id ?? null };
}
/** The plan in the words of the terminal, line by line. */
export const planOf = (v: PlanView) => ({ digest: v.plan.digest, confirmed: v.plan.confirmedAt !== null, lines: describePlan(v).split("\n").map((l) => [l.slice(0, 10).trim(), l.slice(10)]), notes: v.plan.noteIds, paths: v.plan.codePaths.filter((p) => p !== "**"), web: v.plan.web.addresses, webAllowed: v.plan.web.allowed, leaves: v.plan.leaves });
export function researchView(desk: Desk, s: Session, plan: PlanView | null) {
  const row = researchRow(desk, s), p = s.planId ? desk.store.plan(s.planId) : undefined;
  let text: string | null = null; try { text = row.note ? desk.notebook.read(row.note).text : null; } catch { /* its owner took the file away */ }
  return { ...row, ended: ENDED.includes(s.state), from: s.parentId, model: p?.model ?? null, place: p?.locality ?? null, ...(plan ? { plan: planOf(plan) } : {}), parts: text === null ? null : partsOf(bodyOf(text)), searched: desk.store.searched(s.id), searchHost: p?.web.searchHost ?? null, refused: desk.store.refusals(s.id) };
}
export const askedView = (desk: Desk, s: Session) => ({ id: s.id, state: s.state, question: s.question ?? "", at: s.createdAt, ...(s.state === "complete" ? { parts: partsOf(askedAnswer(desk.store, s)) } : {}), ...(s.stopCode ? { why: `${whyStopped(s.stopCode)}${s.errorDetail ? ` (${s.errorDetail.split("\n")[0]})` : ""}` } : {}) });

// ── spikes ──
export function spikeRow(desk: Desk, s: Spike) {
  const all = desk.store.spikes.commands(s.id);
  return { id: s.id, question: s.question, state: s.state, paused: s.paused, answer: s.answer, because: s.because, minutes: s.minutes, used: Math.min(s.minutes, Math.round(s.usedSeconds / 60)), at: s.createdAt, endedAt: s.endedAt, note: s.reportNote, waits: isLive(s) ? all.filter((c) => isWaiting(c) && c.sessionId !== null).length : 0, runs: all.some((c) => c.state === "running"), says: stateOf(s) };
}
export function commandRow(c: Command) {
  const { text, hidden } = inPlain(c.text.replace(/\r\n/g, "\n"));
  return { id: c.id, spike: c.spikeId, text, hidden, state: c.state, says: commandState(c), byYou: c.sessionId === null, standing: c.byStanding, changed: c.changed, because: c.because, commit: c.commit?.slice(0, 7) ?? null, askedAt: c.askedAt, startedAt: c.startedAt, ms: c.ms, exit: c.exit, secret: c.clearedAt === null ? c.secretFlag : null, series: c.series, minutes: c.minutes, moved: c.moved.length, left: c.left.length };
}
/** FR-007: a command that waits, with everything a person needs to decide. */
async function waitingView(desk: Desk, s: Spike, c: Command) {
  const { files, since } = await changedFiles(desk, s), no = desk.store.spikes.earlierNo(c), session = desk.store.session(c.sessionId!)!, place = desk.store.spikes.placeOf(session.id);
  return { ...commandRow(c), digest: wordsDigest(c), purpose: plain(c.purpose), folder: s.folder, since: since.slice(0, 7), files: files.map(plain), output: MOST_OUTPUT / 1024 ** 2, wasInterrupted: c.state === "interrupted", ...(no ? { no: { because: no.because === null ? null : plain(no.because), at: no.askedAt } } : {}), ...(place !== "local" ? { goesTo: session.model } : {}) };
}
export const commandView = (c: Command) => ({ ...commandRow(c), purpose: plain(c.purpose), digest: wordsDigest(c), output: plain(c.output), outcome: c.startedAt === null || c.state === "running" ? "" : outcome(c) });
const measured = (m: Measurement) => ({ id: m.id, name: m.name, value: `${m.value}${m.unit ? ` ${m.unit.replace(/\*$/, "")}` : ""}`, from: m.commandIds, found: m.found, middle: m.median !== null, lowest: m.lowest, highest: m.highest, unitSeen: !m.unit?.endsWith("*") });
/** Their words as they are, with nothing hidden in them. */
const cameView = (f: CameFrom | null) => f && { by: f.by, at: f.at, leftOut: f.leftOut, measured: f.measured.map((m) => ({ name: plain(m.name), value: plain(m.value), unit: m.unit === null ? null : plain(m.unit) })), runs: f.runs.map((r) => ({ text: plain(r.text), exit: r.exit, state: r.state, output: r.output === undefined ? null : plain(r.output) })) };
export async function spikeView(desk: Desk, s: Spike, guard: string | null) {
  const { spikes } = desk.store, all = spikes.commands(s.id), sessions = spikes.sessions(s.id), at = activeIn(desk, s.id), said = spikes.said(s.id), last = sessions.at(-1), drafting = desk.store.sessions({ kind: "report" }).find((x) => x.question === s.id && ACTIVE.includes(x.state));
  return {
    ...spikeRow(desk, s), judgedBy: s.judgedBy, branch: s.branch, base: s.base.slice(0, 7), baseName: s.baseName, folder: s.folder, secondsLeft: secondsLeft(s), warned: s.warnedAt !== null, candidate: s.candidate, factory: s.factoryId, live: isLive(s),
    from: cameView(spikes.cameFrom(s.id)), ungated: UNGATED, means: UNGATED_MEANS, noSandbox: NO_SANDBOX, guard,
    waiting: isLive(s) ? await Promise.all(all.filter((c) => isWaiting(c) && c.sessionId !== null).map((c) => waitingView(desk, s, c))) : [], commands: all.map(commandRow), measured: spikes.measurements(s.id).map(measured),
    said: said.map((x) => ({ text: x.text, at: x.at, heard: x.round !== null })), tasks: sessions.map((x) => ({ task: x.question ?? "", at: x.createdAt, model: x.model, place: spikes.placeOf(x.id), state: x.state, ...(x.stopCode ? { why: whyStopped(x.stopCode) } : {}) })),
    agent: at ? { state: at.state, model: at.model, place: spikes.placeOf(at.id) } : null, answered: last && !at ? lastWords(desk.store, last.id) : null, drafting: Boolean(drafting), cost: sessions.reduce((n, x) => n + desk.store.spentBy(x.id).usd, 0),
  };
}

// ── in a team ──
export function sharedView(desk: Desk, x: Shared, mine: boolean) { const labels = readPageLabels(x.text); return { id: benchName(x), ref: refOfShared(x), title: x.title, by: x.member, at: Date.parse(x.at), kind: x.kind, version: x.version, labels: labels ? describePageLabels(labels) : "", mine }; }
export function teamView(desk: Desk, configDir: string) {
  const t = teamAt(desk, configDir); if (!t) return { member: null, looking: [], shared: [], handed: [], members: [], decider: false, asOf: null };
  const trust = readTrust(t.repoPath), told = toldIn(desk.hostDir), seen = join(t.repoPath, ".git", "FETCH_HEAD");
  return {
    member: t.member, trusted: trust !== undefined, decider: trust?.roadmap.deciders.includes(t.member) ?? false, members: trust ? Object.keys(trust.members).filter((m) => m !== t.member && !isRevoked(trust, m)).sort() : [], asOf: existsSync(seen) ? lstatSync(seen).mtimeMs : null,
    looking: lookingNow(told.looking, Date.now()).map((l) => ({ id: benchName(l), words: l.words, by: l.member, at: Date.parse(l.at), mine: l.member === t.member })), shared: told.shared.sort((p, q) => q.at.localeCompare(p.at)).map((x) => sharedView(desk, x, x.member === t.member)),
    handed: waitingHere(desk, configDir).map((h) => ({ id: benchName(h), question: h.question, judgedBy: h.judgedBy, by: h.member, at: Date.parse(h.at), used: h.usedMinutes, runs: h.runs.length, branch: h.branch })),
  };
}
export const toShareView = (x: ToShare) => ({ title: x.title, text: x.text, parts: partsOf(bodyOf(x.text)), says: [...x.labels.origins, "exploratory"].join(" · "), kind: x.kind, version: x.version, beside: x.beside, lines: bodyOf(x.text).trim().split("\n").length });
export const handOnView = (x: ToHandOn) => ({ branch: x.handed.branch, commits: x.commits, goesTo: x.goesTo, to: x.handed.to, question: x.handed.question, judgedBy: x.handed.judgedBy, used: x.handed.usedMinutes, commit: x.handed.commit.slice(0, 7), measured: x.handed.measured, runs: x.handed.runs.map((r) => ({ text: inPlain(r.text).text, exit: r.exit, state: r.state, output: r.output === undefined ? null : inPlain(r.output).text })), leftOut: x.handed.leftOut, outputs: x.outputs, tooLarge: x.tooLarge.map(plain) });

// ── what waits ──
/** T041: a command that waits and a time box that is over, for the owner of this bench only. They come from the private store, never through the factory's record. */
export function benchNeeds(desk: Desk): NeedsYouItem[] {
  const { spikes } = desk.store, live = spikes.spikes({ live: true });
  return [
    ...spikes.waiting().map((c): NeedsYouItem => ({ section: "waiting-on-you", headline: c.state === "interrupted" ? "A command in your spike was interrupted" : "A command in your spike waits", blocks: null, stakes: 1, blockingOthers: false, waitingSince: c.askedAt, bench: { spike: c.spikeId, command: inPlain(c.text).text, about: spikes.must(c.spikeId).question }, through: "policy" })) /* it stands still because every command waits for a yes */,
    ...live.filter((s) => s.state === "time-up").map((s): NeedsYouItem => ({ section: "waiting-on-you", headline: "The time of your spike is up", blocks: null, stakes: 0, blockingOthers: false, waitingSince: spikes.upSince(s.id) ?? s.createdAt, bench: { spike: s.id, about: s.question } })),
  ];
}
export const withBench = (items: readonly NeedsYouItem[], desk: Desk, order?: NeedsOrder): NeedsYouItem[] => markHeld(orderNeeds([...items, ...benchNeeds(desk)], order), desk);

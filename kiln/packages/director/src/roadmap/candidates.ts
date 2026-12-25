// r35 T028 (FR-040 to FR-046, R9): the candidates of one factory: possible features, without an order. A document each, changed only through the running factory; the events name it and say what kind of change it was, never its words.
// Nothing here reads a private note or changes the roadmap.
import { CANDIDATE_FROM, MOST, type Candidate, type CandidateCommand, type LinkedWork } from "#contracts/candidate.ts";
import { actorFor } from "#contracts/events/grammar.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { Refuse } from "#durable/commands.ts";
import { appendEvent } from "#durable/record/append.ts";
import { withReader } from "#durable/record/tools.ts";
import type { Tx } from "#durable/store.ts";
import { servesProblem } from "#durable/concept/coverage.ts";
import { readPrd } from "#durable/concept/documents.ts";
import { refused, type CandidateResult, type CommandApi, type CommandOutcome, type RowProposalDocData } from "#durable/types.ts";
import { mayTendCandidates } from "#record/config/candidate-rights.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { runRetrying } from "../store.ts";

const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };
const bare = (person: string): string => person.replace(/^human@/, "");
const same = (a: string, b: string): boolean => bare(a) === bare(b);

/** Of the candidate as a person sees it. A new total of work changes nothing that somebody decides on. */
export const candidateDigest = (c: Candidate): string => { const { work: _, ...seen } = c; return sha256Hex(canonicalJson(JSON.parse(JSON.stringify(seen)))); };
export const readCandidates = (storeDir: string): Promise<Candidate[]> => withReader(storeDir, async (r) => (await r.docs<Candidate>("kiln.candidate")).map((d) => d.value).filter((c) => c.id).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1)));

/** One line of plain words, as others will read it. Fails with the reason. */
export function saidLine(what: string, text: unknown, most: number): string {
  const t = typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  if (t === "") no(`${what} is missing`);
  if (t.length > most) no(`${what} is longer than ${most} characters`);
  if (/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u.test(t.replace(/[\u200c\u200d]/g, ""))) no(`${what} holds a character that cannot be seen`);
  const secret = findSecretLike(t);
  if (secret) no(`${what} may contain a secret (${secret.pattern})`);
  return t;
}
const assumed = (all: unknown): string[] => {
  if (!Array.isArray(all) || all.length > MOST.assumptions) no(`a candidate has up to ${MOST.assumptions} assumptions`);
  return [...new Set((all as unknown[]).map((t) => saidLine("an assumption", t, MOST.assumption)))];
};
const ID = /^cd-[0-9a-f]{10}$/, REF = /^(?:factory|workshop|team|shared)\/[^\n\r]{1,300}$/;

export interface Acting { by: string; key: string; at: number; /** Whether they may change what somebody else proposed; if not, who may. */ tends: ReturnType<typeof mayTendCandidates> }
export async function candidateEffect(tx: Tx, c: CandidateCommand, { by, key, at, tends }: Acting): Promise<CandidateResult> {
  const read = async (id: string): Promise<Candidate> => { if (typeof id !== "string" || !ID.test(id)) no(`"${String(id).slice(0, 40)}" is no candidate`); return tx.doc<Candidate>("kiln.candidate", id, {} as Candidate); };
  const must = async (id: string): Promise<Candidate> => { const x = await read(id); if (!x.id) no(`there is no candidate ${id}`); return x; };
  const result = (x: Candidate): CandidateResult => ({ id: x.id, state: x.state, digest: candidateDigest(x) });
  const event = { subject: "factory", at, actor: actorFor(by), cause: key }, who = actorFor(by);
  const seen = (x: Candidate, digest: string): void => { if (candidateDigest(x) !== digest) throw new Refuse(refused("stale", { detail: `${x.id} was changed since you saw it. Nothing was done: look at it again` })); };
  const mayTend = (what: string): void => { if (!tends.may) throw new Refuse(refused("not-authorized", { detail: `only a Decider or a Curator can ${what} a candidate${tends.who.length > 0 ? `: ${tends.who.join(", ")}` : ""}` })); };
  const changed = (x: Candidate): void => { x.version++; if (!same(by, x.by)) x.others = true; };

  if (c.kind === "propose") {
    const x = await read(c.id);
    if (x.id) no(`${c.id} is there already`);
    if (!CANDIDATE_FROM.includes(c.from)) no("where it comes from is not known");
    const made: Candidate = { id: c.id, name: saidLine("the name", c.name, MOST.name), sentence: saidLine("the sentence", c.sentence, MOST.sentence), assumptions: assumed(c.assumptions).map((text) => ({ text })), evidence: [], from: c.from, by, at, state: "open", others: false, version: 1, work: {} };
    Object.assign(x, made);
    await appendEvent(tx, { type: "bench.candidate-proposed", ...event, data: { candidateId: c.id, from: c.from, by: who } });
    return result(x);
  }
  if (c.kind === "work") {
    let x = await must(c.id);
    for (let i = 0; x.state === "merged" && x.into && i < 50; i++) x = await must(x.into); // it counts where the candidate went
    const w: LinkedWork = { kind: c.work.kind, minutes: Number(c.work.minutes), usd: Number(c.work.usd) };
    if (!/^[0-9a-f]{16,64}$/.test(c.key) || !["research", "spike"].includes(w.kind) || ![w.minutes, w.usd].every((n) => Number.isFinite(n) && n >= 0)) no("this is no account of work");
    if (canonicalJson({ ...x.work[c.key] }) === canonicalJson({ ...w })) return result(x);
    x.work[c.key] = w;
    await appendEvent(tx, { type: "bench.candidate-changed", ...event, actor: "factory", data: { candidateId: x.id, what: "work" } });
    return result(x);
  }

  const x = await must(c.id);
  if (c.kind === "evidence") {
    seen(x, c.seen);
    if (x.state === "closed" || x.state === "merged") no(x.state === "merged" ? `${x.id} was merged into ${x.into}: add it there` : `${x.id} is closed: open it again first`);
    // FR-042: what is still private is no evidence. The names of private things never look like a page's
    if (typeof c.ref !== "string" || !REF.test(c.ref)) no("evidence is a page that others can read: factory/<page>, workshop/<page> or team/<page>, or a result that was shared with the team");
    const proves = Array.isArray(c.proves) ? c.proves : [], unknown = proves.find((t) => !x.assumptions.some((a) => a.text === t));
    if (unknown !== undefined) no(`it does not assume "${String(unknown).slice(0, 80)}"`);
    if (x.evidence.some((e) => e.ref === c.ref)) {
      // it is there already: all that can be new is what it proves
      const news = x.assumptions.filter((a) => proves.includes(a.text) && a.proof !== c.ref);
      if (news.length === 0) no(`${c.ref} is evidence of it already`);
      for (const a of news) a.proof = c.ref;
      changed(x);
      await appendEvent(tx, { type: "bench.candidate-changed", ...event, data: { candidateId: x.id, what: "edited", by: who } });
      return result(x);
    }
    if (x.evidence.length >= MOST.evidence) no(`a candidate has up to ${MOST.evidence} pieces of evidence`);
    if (c.answer !== undefined && !["yes", "no", "partly"].includes(c.answer)) no("the answer is yes, no or partly");
    x.evidence.push({ ref: c.ref, says: saidLine("what it says", c.says, MOST.says), ...(c.answer ? { answer: c.answer } : {}), by, at });
    for (const a of x.assumptions) if (proves.includes(a.text)) a.proof = c.ref;
    changed(x);
    await appendEvent(tx, { type: "bench.candidate-evidenced", ...event, data: { candidateId: x.id, page: c.ref, by: who } });
    return result(x);
  }
  if (c.kind === "reopen") {
    mayTend("open again"); seen(x, c.seen);
    if (x.state !== "closed") no(`${x.id} is ${x.state}, not closed`);
    x.reopened = { because: saidLine("the reason", c.because, MOST.because), by, at };
    delete x.closed; x.state = "open"; changed(x);
    await appendEvent(tx, { type: "bench.candidate-reopened", ...event, data: { candidateId: x.id, by: who } });
    return result(x);
  }
  const mustBeOpen = (y: Candidate, what: string): void => { if (y.state !== "open") no(y.state === "proposed" ? `${y.id} is proposed for the roadmap: it can be ${what} once that proposal is decided` : y.state === "on-roadmap" ? `${y.id} is on the roadmap already` : y.state === "merged" ? `${y.id} was merged into ${y.into}` : `${y.id} is closed`); };
  if (c.kind === "edit") {
    if (!(same(by, x.by) && !x.others)) mayTend(same(by, x.by) ? "change, once somebody else has added to it," : "change");
    seen(x, c.seen); mustBeOpen(x, "changed");
    const before = candidateDigest(x);
    if (c.name !== undefined) x.name = saidLine("the name", c.name, MOST.name);
    if (c.sentence !== undefined) x.sentence = saidLine("the sentence", c.sentence, MOST.sentence);
    if (c.assumptions !== undefined) x.assumptions = assumed(c.assumptions).map((text) => { const was = x.assumptions.find((a) => a.text === text); return { text, ...(was?.proof ? { proof: was.proof } : {}) }; });
    for (const t of c.unproven ?? []) { const a = x.assumptions.find((y) => y.text === t); if (!a) no(`it does not assume "${String(t).slice(0, 80)}"`); else delete a.proof; }
    for (const ref of c.without ?? []) {
      if (!x.evidence.some((e) => e.ref === ref)) no(`${ref} is no evidence of it`);
      x.evidence = x.evidence.filter((e) => e.ref !== ref);
      for (const a of x.assumptions) if (a.proof === ref) delete a.proof;
    }
    if (candidateDigest(x) === before) no("nothing would change");
    changed(x);
    await appendEvent(tx, { type: "bench.candidate-changed", ...event, data: { candidateId: x.id, what: "edited", by: who } });
    return result(x);
  }
  if (c.kind === "merge") {
    mayTend("merge");
    if (c.into === c.id) no("a candidate cannot be merged into itself");
    const y = await must(c.into);
    seen(x, c.seen); seen(y, c.intoSeen); mustBeOpen(x, "merged"); mustBeOpen(y, "merged");
    y.evidence.push(...x.evidence.filter((e) => !y.evidence.some((o) => o.ref === e.ref)).map((e) => ({ ...e })));
    for (const a of x.assumptions) { const there = y.assumptions.find((o) => o.text === a.text); if (!there) y.assumptions.push({ ...a }); else if (!there.proof && a.proof) there.proof = a.proof; }
    if (y.evidence.length > MOST.evidence || y.assumptions.length > MOST.assumptions) no("together they hold more evidence or assumptions than a candidate can have: take some off first");
    for (const [k, w] of Object.entries(x.work)) y.work[k] = { ...w };
    if (x.others || !same(x.by, y.by)) y.others = true;
    x.state = "merged"; x.into = y.id; changed(x); changed(y);
    await appendEvent(tx, { type: "bench.candidate-changed", ...event, data: { candidateId: x.id, what: "merged", into: y.id, by: who } });
    return result(y);
  }
  if (c.kind === "to-roadmap") {
    // FR-046: a proposal like any other. It waits for a person, and only their accept makes a row
    seen(x, c.seen); mustBeOpen(x, "proposed");
    const serves = Array.isArray(c.serves) ? [...new Set(c.serves)] : [], wrong = serves.length > 0 ? servesProblem(await readPrd((name, id) => tx.doc(name, id, {}) as never), serves) : null;
    if (wrong) no(wrong);
    const id = `row-${sha256Hex(`${x.id}:${x.version}`).slice(0, 10)}`;
    Object.assign(await tx.doc<RowProposalDocData>("kiln.row-proposal", id, {}), { id, op: "add", short: x.name, serves, reason: x.sentence, from: { kind: "candidate", by }, candidate: x.id, state: "open", at });
    x.state = "proposed"; x.row = id; changed(x);
    await appendEvent(tx, { type: "roadmap.row-proposed", ...event, data: { proposalId: id, op: "add", from: "candidate" } });
    await appendEvent(tx, { type: "bench.candidate-changed", ...event, data: { candidateId: x.id, what: "proposed", by: who } });
    return result(x);
  }
  if (c.kind === "close") {
    // r54 (FR-024): one that a person made from their Feed and nobody else has touched, they can take back themselves
    if (!(x.from === "feed" && same(by, x.by) && !x.others)) mayTend("close");
    seen(x, c.seen); mustBeOpen(x, "closed");
    x.closed = { because: saidLine("the reason", c.because, MOST.because), by, at };
    x.state = "closed"; changed(x);
    await appendEvent(tx, { type: "bench.candidate-closed", ...event, data: { candidateId: x.id, by: who } });
    return result(x);
  }
  return no("this is nothing that can be done with a candidate");
}

/** FR-052: a planner's proposal names the candidate it came from. It waits with the proposal, and cannot be proposed twice. */
export async function proposedFrom(tx: Tx, id: string, proposalId: string, at: number, cause: string): Promise<void> {
  const x = await tx.doc<Candidate>("kiln.candidate", id, {} as Candidate);
  if (x.state !== "open") no(`the planner names the candidate ${id}, which ${x.id ? `is ${x.state} by now` : "does not exist"}. Nothing was taken from its reply; ask again`);
  x.state = "proposed"; x.row = proposalId; x.version++;
  await appendEvent(tx, { type: "bench.candidate-changed", subject: "factory", at, actor: "director", cause, data: { candidateId: id, what: "proposed" } });
}
/** What a person decided about the proposal. Declined, the candidate is open again. */
export async function proposalDecided(tx: Tx, id: string, proposalId: string, rowId: string | undefined, by: string, at: number, cause: string): Promise<void> {
  const x = await tx.doc<Candidate>("kiln.candidate", id, {} as Candidate);
  if (x.state !== "proposed" || x.row !== proposalId) return;
  if (rowId) { x.state = "on-roadmap"; x.row = rowId; } else { x.state = "open"; delete x.row; }
  x.version++;
  await appendEvent(tx, { type: "bench.candidate-changed", subject: "factory", at, actor: actorFor(by), cause, data: { candidateId: id, what: rowId ? "on-roadmap" : "declined", by: actorFor(by) } });
}

/** One act. Sent again after an answer that got lost, it answers as before: what was seen goes into its key, and changes with every act. */
export async function runCandidateCommand(commands: CommandApi, configDir: string, c: CandidateCommand, by: string): Promise<CommandOutcome<CandidateResult>> {
  const key = `candidate:${sha256Hex(canonicalJson(JSON.parse(JSON.stringify({ c, by })))).slice(0, 40)}`, tends = mayTendCandidates(configDir, by);
  return runRetrying(commands, key, "roadmap.candidate", JSON.parse(JSON.stringify(c)), (tx) => candidateEffect(tx, c, { by, key, at: Date.now(), tends }));
}

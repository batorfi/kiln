// r65 T009, T016 (FR-011, FR-013, FR-018, research R3, R5): the work behind a clarification. One task looks for questions, works in one answer, or takes one back; the gate stays open the whole time.
// The answer is written under Clarifications before a model is asked what follows from it, so nothing that a person said can be lost. Each change goes in three steps: kept with its text before and after, written into the file, and
// taken into the document of the gate. A crash finds the file with either text and goes on; with a third one, somebody changed it, and the change is made anew in that text.
import { MOST_ASKED, askedAs, hasEntry, newFaults, outOfReach, readReply, takenBack, withEntry, withWanted, type AskedQuestion, type PartChange, type Wanted } from "#contracts/documents/clarify.ts";
import { faultsSaid } from "#contracts/documents/check.ts";
import { PartError, partsOf } from "#contracts/documents/parts.ts";
import { stepsAt } from "#contracts/flow/work.ts";
import { plain, sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import { appendUnitEvent } from "../record/unit-events.ts";
import type { Services } from "../services.ts";
import { AT_LIMIT } from "../spend.ts";
import { defineKilnTask, type NextState, type TaskKind, type Tx } from "../store.ts";
import type { FeatureCopy, FeatureWorkDocData, JSON, TaskId, UnitResult } from "../types.ts";
import { gateDocumentKey, TEMPLATES, type GateDocumentDocData } from "../walk/document-check.ts";
import { tellClarify, type Told } from "../walk/told.ts";
import { backgroundFor } from "../concept/pin.ts";
import { applied, draftKey, ownWordsKey, type GateDraftDocData, type OwnWordsDocData } from "./answers.ts";
import { blocked, CLARIFIER, endClarify, SPEC, specIn, wordsOf, wordsTaken, type ClarifiedAnswer, type ClarifiedDocData, type ClarifyDocData, type ClarifyJob, type Proposal } from "./clarify.ts";
import type { GateDocData, MoveDocData } from "./documents.ts";
import { pinnedFlowOfGate } from "./flow.ts";

/** What stands in the file before and after, and what is true once it does. */
interface Put { before: string; after: string; parts: PartChange[]; proposals: Proposal[]; questions: AskedQuestion[] | null }
type Check = { phase: "entry" } | { phase: "ask"; wrong?: string } | { phase: "take"; unitId: TaskId; again: boolean; saw: Record<string, string> } | { phase: "apply"; wanted: Wanted[]; questions: AskedQuestion[]; again: boolean; saw: Record<string, string> } | { phase: "back" } | { phase: "write"; put: Put; from: "entry" | "apply" | "back"; then: Check | null };
type Run = Parameters<TaskKind<ClarifyJob, Check, { done: boolean }>["phases"]["entry"]>[1];
type Next = NextState<Check, { done: boolean }>;
const over = (done: boolean): Next => ({ status: "terminal", outcome: { status: "completed", result: { done } } }), on = (checkpoint: Check): Next => ({ status: "running", checkpoint });
const day = (at: number): string => new Date(at).toISOString().slice(0, 10);

export function clarifyKind(s: Services): TaskKind<ClarifyJob, Check, { done: boolean }> {
  type Task = { id: TaskId; input: ClarifyJob };
  const copyOf = async (feature: string): Promise<FeatureCopy> => (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy;
  const pathOf = async (t: Task): Promise<string> => specIn((await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", t.input.gateId))!.files!).path;
  /** The file as it is now. Null: it is not there. */
  const fileNow = async (t: Task): Promise<string | null> => (await s.work!.read!(await copyOf(t.input.feature), [await pathOf(t)]))[0]?.text ?? null;
  /** A commit that counts only while this task is the one that works, and the gate is open. */
  const step = async (t: Task, run: Run, change: (tx: Tx, d: ClarifyDocData) => Promise<Next>): Promise<void> => {
    await run.commit(async (tx) => {
      const d = await tx.doc<ClarifyDocData>("kiln.clarify", t.input.gateId, {}), m = await tx.doc<MoveDocData>("kiln.move", t.input.gateId, { record: null });
      return d.task !== t.id || m.record || m.withdrawn ? over(false) : change(tx, d);
    });
    s.watch.notify(t.input.feature);
  };
  const answerIn = (t: Task, d: ClarifyDocData): ClarifiedAnswer => d.answers!.find((a) => a.n === (t.input as { n: number }).n)!;
  const end = (tx: Tx, d: ClarifyDocData, t: Task, how: "all" | "nothing" | "stopped"): Promise<void> => endClarify(tx, d, { how, by: how === "stopped" ? d.stopping ?? d.by! : "factory", cause: `task:${t.id}`, at: s.now() });
  /** The next question, or the end. */
  const goOn = async (tx: Tx, d: ClarifyDocData, t: Task, questions: AskedQuestion[]): Promise<Next> => {
    const left = questions.slice(0, MOST_ASKED - (d.shown ?? 0)), [q, ...rest] = left; d.waiting = plain(rest);
    if (d.stopping) { d.waiting = plain(left); await end(tx, d, t, "stopped"); } else if (!q) await end(tx, d, t, (d.shown ?? 0) === 0 ? "nothing" : "all");
    else { d.count = (d.count ?? 0) + 1; Object.assign(d, { state: "asking", now: plain({ ...q, n: d.count }), shown: (d.shown ?? 0) + 1, task: null, busy: false }); }
    return over(true);
  };
  const failed = (d: ClarifyDocData, t: Task, reason: "model" | "limit" | "unreadable", says: string): Next => { Object.assign(d, { state: "failed", failed: { reason, says: says.slice(0, 300), n: t.input.kind === "look" ? null : t.input.n }, task: null, busy: false }); return over(false); };
  /** Only the entry stands in the document. The person is told so, and the next question comes. */
  const entryOnly = (tx: Tx, d: ClarifyDocData, t: Task, why: string): Promise<Next> => { const a = answerIn(t, d); a.state = "entry-only"; a.why = why.slice(0, 300); return goOn(tx, d, t, plain(d.waiting ?? [])); };
  const drafts = async (t: Task): Promise<{ draft?: GateDraftDocData; own?: OwnWordsDocData }> => ({ draft: await s.store.snapshot<GateDraftDocData>("kiln.gate-draft", draftKey(t.input.gateId, t.input.by)), own: await s.store.snapshot<OwnWordsDocData>("kiln.own-words", ownWordsKey(t.input.feature, t.input.gate)) });

  /** What a request is told, with the text of each part that it sees. */
  const toldNow = async (t: Task, text: string, wrong?: string): Promise<{ told: Told; saw: Record<string, string>; copy: FeatureCopy; background?: unknown }> => {
    const { feature, gate, gateId, round } = t.input, g = (await s.store.snapshot<GateDocData>("kiln.gate", gateId))!, flow = (await pinnedFlowOfGate(s, g, gateId))!, copy = await copyOf(feature), d = (await s.store.snapshot<ClarifyDocData>("kiln.clarify", gateId))!, paper = (await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId))!, { draft, own } = await drafts(t);
    const seen = applied([{ ...specIn(paper.files!), text }], draft, true)[0]!.text, mine = wordsOf(draft, own), parts = partsOf(seen), before = flow.gates.slice(0, flow.gates.findIndex((x) => x.key === gate)).flatMap((x) => (stepsAt(flow, x.key) ?? []).flatMap((y) => y.documents.map((n) => `${copy.documents}/${n}`)));
    const material = await s.work!.prepare(copy, { documents: before, command: "clarify", words: "" }), had = (await s.store.snapshot<ClarifiedDocData>("kiln.clarified", ownWordsKey(feature, gate)))?.list ?? [], a = t.input.kind === "answer" ? answerIn(t, d) : null;
    const answered = new Map([...parts.filter((p) => p.kind === "question" && p.question!.answer).map((p) => [askedAs(p.question!.asks), p.question!.answer!] as const), ...had.map((x) => [askedAs(x.asks), x.answer] as const)]); if (a) answered.delete(askedAs(a.asks));
    const told = tellClarify({ title: (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature))?.name ?? feature, round, folder: copy.documents, branch: copy.branch, parts: parts.map((p) => ({ key: p.key, title: p.id ? "" : p.title, text: p.text, ...(mine.has(p.key) ? { mine: true as const } : {}), ...(outOfReach(p) ? { shut: true as const } : {}) })), approved: material.documents.map((x) => x.path),
      writerAsks: parts.filter((p) => p.kind === "question" && !p.question!.answer).map((p) => p.question!.asks), answered: [...answered].map(([asks, answer]) => ({ asks, answer })), material, most: MOST_ASKED - (d.shown ?? 0), ...(a ? { answer: { asks: a.asks, text: a.text, stillOpen: (d.waiting ?? []).map((q) => q.asks) } } : {}), ...(wrong ? { wrong } : {}) });
    const background = await backgroundFor((name, key) => s.store.snapshot(name, key), feature, gate);
    return { told, saw: Object.fromEntries(parts.map((p) => [p.key, p.text])), copy, ...(background ? { background } : {}) };
  };
  /** Numbers that a part had in any round, so that a new one never gets one of them. */
  const usedBefore = async (t: Task): Promise<string[]> => { const out: string[] = []; for (let n = 1; n < t.input.round; n++) for (const f of (await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(t.input.feature, t.input.gate, n)))?.files ?? []) if (f.name === SPEC) out.push(...partsOf(f.text).flatMap((p) => (p.id ? [p.id] : []))); return out; };

  /** The changes in this text. What cannot be done is said in words, for the model. Words of the person are not touched: what is wanted there becomes a proposal. */
  const work = (text: string, wanted: readonly Wanted[], saw: Record<string, string>, o: { draft?: GateDraftDocData; own?: OwnWordsDocData; used: string[]; template: string | null; path: string }): { text: string; parts: PartChange[]; proposals: Proposal[]; wrong: string[]; meanwhile: boolean } => {
    const mine = wordsOf(o.draft, o.own), wrong: string[] = [], parts: PartChange[] = [], proposals: Proposal[] = []; let now = text, meanwhile = false;
    let with_ = applied([{ name: SPEC, path: o.path, digest: "", text, step: "" }], o.draft, true)[0]!.text;
    for (const w of wanted) try {
      const at = w.part ?? (w.kind === "edge" ? partsOf(now).find((p) => p.kind === "section" && p.level > 0 && /^edge cases/i.test(p.title))?.key : undefined);
      if (at !== undefined && mine.has(at)) { const c = withWanted(with_, w, o.used).change, had = proposals.find((p) => p.part === at); with_ = withWanted(with_, w, o.used).text; if (had) had.text = c.after; else proposals.push({ part: at, title: c.title, mine: c.before!, text: c.after, state: "open" }); continue; }
      const p = at === undefined ? undefined : partsOf(now).find((x) => x.key === at), had = parts.find((x) => x.key === at); if (p && !had && saw[at!] !== undefined && saw[at!] !== p.text) { meanwhile = true; continue; } // somebody wrote there while the model worked
      const r = withWanted(now, w, o.used); now = r.text; if (had) had.after = r.change.after; else parts.push(r.change);
    } catch (e) { if (!(e instanceof PartError)) throw e; wrong.push(e.message); }
    if (wrong.length === 0) { const faults = newFaults(text, now, { file: SPEC, template: o.template }); if (faults.length > 0) wrong.push(faultsSaid(faults.slice(0, 5))); const marks = (x: string): number => x.split(/NEEDS[ -]CLARIFICATION/i).length; if (marks(now) > marks(text)) wrong.push("a new text says that something needs clarification; ask that as a question instead"); }
    return { text: now, parts, proposals, wrong, meanwhile };
  };
  const templateOf = async (t: Task): Promise<string | null> => (await s.work!.read!(await copyOf(t.input.feature), [TEMPLATES[SPEC]!]))[0]?.text ?? null;
  const gone = "the specification is not in the copy of this feature";

  return defineKilnTask<ClarifyJob, Check, { done: boolean }>({
    name: "kiln.clarify", version: 1, initial: (i) => (i.kind === "take-back" ? { phase: "back" } : i.kind === "answer" && !i.entered ? { phase: "entry" } : { phase: "ask" }),
    phases: {
      entry: async (t, run) => {
        const text = await fileNow(t); await s.hooks.at("feature.clarify-entry"); if (run.signal.aborted) return;
        await step(t, run, async (tx, d) => {
          const a = answerIn(t, d); if (text === null) return failed(d, t, "unreadable", gone); let after: string;
          try { after = hasEntry(text, { asks: a.asks, answer: a.text }) ? text : withEntry(text, { asks: a.asks, answer: a.text }, day(a.at)); } catch (e) { if (!(e instanceof PartError)) throw e; return failed(d, t, "unreadable", e.message); }
          d.busy = true; return on({ phase: "write", put: { before: text, after, parts: [], proposals: [], questions: null }, from: "entry", then: { phase: "ask" } });
        });
      },
      ask: async (t, run) => {
        const text = await fileNow(t); let r: Awaited<ReturnType<typeof toldNow>> | null = null, why = gone;
        if (text !== null) try { r = await toldNow(t, text, t.checkpoint.wrong); } catch (e) { why = (e as Error).message; }
        await s.hooks.at("feature.clarify-ask"); if (run.signal.aborted) return;
        await step(t, run, async (tx, d) => {
          if (!r) return failed(d, t, "unreadable", why); const { feature, gate, round, model, roleVersion } = t.input, label = `clarify:${gate}:${round}`;
          const id = await tx.createTask("kiln.unit", plain({ label, steps: 1, role: CLARIFIER, model, workspace: r.copy.place, needsLane: true, feature, atLimit: "end", territory: [], writesOnly: true, ...(roleVersion !== undefined ? { roleVersion } : {}), told: r.told.text, ...(r.background ? { background: r.background } : {}) }) as unknown as JSON, { kind: "task", taskId: t.id });
          await appendUnitEvent(tx, s, "unit.queued", { unit: id, label, owner: t.id, actor: `task:${t.id}`, cause: `task:${t.id}`, correlation: `run:${feature}` });
          await appendEvent(tx, { type: "step.told", subject: feature, at: s.now(), actor: "factory", cause: `task:${id}`, data: { unit: Number(id), feature, gate, role: CLARIFIER, given: plain(r.told.given) } as unknown as JSON });
          return { status: "waiting", checkpoint: { phase: "take", unitId: id, again: t.checkpoint.wrong !== undefined, saw: r.saw }, on: [id] };
        });
      },
      take: async (t, run) => {
        const { unitId, again, saw } = t.checkpoint, [o] = await run.outcomes([unitId]); await s.hooks.at("feature.clarify-take"); if (run.signal.aborted) return;
        // the record says that a step failed, also when nobody waits for it any more
        const why = o!.status === "completed" ? null : o!.status === "failed" ? o!.message : ((o as { reason?: string }).reason ?? "it was stopped");
        await step(t, run, async (tx, d) => {
          if (why !== null) { if (o!.status === "failed") await appendUnitEvent(tx, s, "unit.failed", { unit: unitId, label: `clarify:${t.input.gate}:${t.input.round}`, owner: t.id, actor: `task:${t.id}`, cause: `task:${unitId}`, correlation: `run:${t.input.feature}`, reason: why }); return failed(d, t, why.includes(AT_LIMIT) ? "limit" : "model", why); }
          const first = t.input.kind === "look", spec = specIn(plain((await tx.doc<GateDocumentDocData>("kiln.gate-document", t.input.gateId, {})).files!)).text, had = (await tx.doc<ClarifiedDocData>("kiln.clarified", ownWordsKey(t.input.feature, t.input.gate), {})).list ?? [];
          const asked = [...partsOf(spec).flatMap((p) => (p.kind === "question" ? [p.question!.asks] : [])), ...had.map((x) => x.asks), ...(d.answers ?? []).filter((a) => a.state !== "taken-back").map((a) => a.asks)];
          const r = readReply(String((o as unknown as { result: UnitResult }).result.results?.at(-1) ?? ""), { most: MOST_ASKED - (d.shown ?? 0), asked, first });
          if (r.wrong.length > 0) return !again ? on({ phase: "ask", wrong: r.wrong.join("\n") }) : first ? failed(d, t, "unreadable", `the model did not answer in the form that KILN needs: ${r.wrong[0]}`) : entryOnly(tx, d, t, "the model did not answer in the form that KILN needs");
          return first ? goOn(tx, d, t, r.questions) : on({ phase: "apply", wanted: plain(r.changes), questions: plain(r.questions), again, saw });
        });
      },
      apply: async (t, run) => {
        const { wanted, questions, again, saw } = t.checkpoint, text = await fileNow(t), used = await usedBefore(t), template = await templateOf(t), path = await pathOf(t); await s.hooks.at("feature.clarify-apply"); if (run.signal.aborted) return;
        await step(t, run, async (tx, d) => {
          if (text === null) return failed(d, t, "unreadable", gone); if (d.stopping) { await end(tx, d, t, "stopped"); return over(true); }
          // read in this commit, so that words which the person writes at this moment are not overwritten
          const draft = plain(await tx.doc<GateDraftDocData>("kiln.gate-draft", draftKey(t.input.gateId, t.input.by), {})), own = plain(await tx.doc<OwnWordsDocData>("kiln.own-words", ownWordsKey(t.input.feature, t.input.gate), {})), ids = (d.answers ?? []).flatMap((a) => a.parts.map((p) => p.key));
          const r = work(text, wanted, saw, { draft, own, used: [...used, ...ids], template, path });
          if (r.wrong.length > 0) return again ? entryOnly(tx, d, t, `the changes could not be made: ${r.wrong[0]}`) : on({ phase: "ask", wrong: r.wrong.join("\n") });
          if (r.meanwhile && r.parts.length === 0 && r.proposals.length === 0) return entryOnly(tx, d, t, "somebody changed these parts meanwhile");
          d.busy = true; return on({ phase: "write", put: { before: text, after: r.text, parts: plain(r.parts), proposals: plain(r.proposals), questions }, from: "apply", then: plain(t.checkpoint) as Check });
        });
      },
      back: async (t, run) => {
        const text = await fileNow(t); await s.hooks.at("feature.clarify-back"); if (run.signal.aborted) return;
        await step(t, run, async (tx, d) => {
          const a = answerIn(t, d), stay = (names: string[]): Next => { Object.assign(d, { state: d.before!, inTheWay: names, task: null, busy: false }); delete d.before; return over(false); }; if (text === null) return stay([SPEC]);
          const names = blocked(text, plain(a), plain(await tx.doc<GateDraftDocData>("kiln.gate-draft", draftKey(t.input.gateId, t.input.by), {}))), r = takenBack(text, { asks: a.asks, answer: a.text, changes: plain(a.parts) }); if (names.length > 0 || "inTheWay" in r) return stay(names.length > 0 ? names : (r as { inTheWay: string[] }).inTheWay);
          d.busy = true; return on({ phase: "write", put: { before: text, after: r.text, parts: [], proposals: [], questions: null }, from: "back", then: null });
        });
      },
      write: async (t, run) => {
        const { put, from, then } = t.checkpoint, now = await fileNow(t); await s.hooks.at("feature.clarify-kept"); if (run.signal.aborted) return;
        // somebody else wrote into the file in between: their text counts, and the change is made anew in it
        if (now !== put.before && now !== put.after) return step(t, run, async (_tx, d) => { d.busy = false; return on(from === "entry" ? { phase: "entry" } : from === "back" ? { phase: "back" } : then!); });
        if (now !== put.after) await s.work!.write!(await copyOf(t.input.feature), [{ path: await pathOf(t), text: put.after }]);
        await s.hooks.at("feature.clarify-written"); if (run.signal.aborted) return;
        await step(t, run, async (tx, d) => {
          const g = await tx.doc<GateDocumentDocData>("kiln.gate-document", t.input.gateId, {}), a = answerIn(t, d), list = await tx.doc<ClarifiedDocData>("kiln.clarified", ownWordsKey(t.input.feature, t.input.gate), {}), at = s.now(), all = plain(list.list ?? []), its = (x: { gateId: string; n: number }): boolean => x.gateId === t.input.gateId && x.n === a.n;
          g.files = plain(g.files!).map((f) => (f.name === SPEC ? { ...f, text: put.after, digest: sha256Hex(put.after) } : f)); d.busy = false; if (put.after !== put.before) d.change = (d.change ?? 0) + 1;
          if (from === "entry") { if (!all.some(its)) list.list = [...all, { gateId: t.input.gateId, n: a.n, asks: a.asks, answer: a.text, day: day(a.at), parts: [] }]; if (d.stopping) { await end(tx, d, t, "stopped"); return over(true); } return on(then!); }
          if (from === "apply") { a.state = "written"; a.parts = put.parts; a.proposals = put.proposals; list.list = all.map((x) => (its(x) ? { ...x, parts: put.parts.map((p) => p.title) } : x)); return goOn(tx, d, t, put.questions!); }
          for (const p of a.proposals) if (p.state === "taken") await wordsTaken(tx, t.input.gateId, t.input.by, p.part, p.had ?? null, at);
          a.state = "taken-back"; list.list = all.filter((x) => !its(x)); Object.assign(d, { state: d.before!, task: null }); delete d.before;
          await appendEvent(tx, { type: "gate.clarify-taken-back", subject: t.input.gateId, at, actor: t.input.by, cause: `task:${t.id}`, data: { feature: t.input.feature, gate: t.input.gate, round: t.input.round, n: a.n } }); return over(true);
        });
      },
    },
    abort: async (_t, run) => { await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } })); },
  });
}

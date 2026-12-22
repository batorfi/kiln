// r34 T035 (FR-033, FR-037…FR-040): a research session from a confirmed plan to a checked draft, with a scripted model that uses the real read tools.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import type { TurnInput, TurnResult, UnitCheckpoint } from "#durable/types.ts";
import { sessionEvents } from "#bench/events.ts";
import { Notebook } from "#bench/notebook.ts";
import { askQuestion, followUp, type PlanDeps, type PlanWishes } from "#bench/plan.ts";
import { draftIdOf, researchHandler, shortenTo } from "#bench/research.ts";
import type { BenchDeps } from "#bench/session-task.ts";
import { until, withBed, type Bed } from "./support/factory.ts";
import { repository } from "./support/notes.ts";

type Step = { tool: string; args: Record<string, unknown> } | string;
/** Plays the steps of one conversation: a tool call, or the answer. Steps count what was read and answered, so a repeated round plays the same step. */
export const play = (steps: (i: TurnInput) => Step, seen: TurnInput[] = []) => async (input: TurnInput): Promise<TurnResult> => {
  seen.push(input);
  const log = input.checkpoint.toolCalls ?? [];
  const step = steps(input);
  if (typeof step === "string") return { kind: "done", result: { label: input.role, results: [...log.map((c) => c.result), step] } };
  const r = await input.sources!.call(step.tool, step.args, input.signal);
  return { kind: "continue", checkpoint: { ...input.checkpoint, round: log.length, toolCalls: [...log, { id: `c${log.length}`, name: step.tool, arguments: step.args, replaySafe: true, executed: true, result: r.content, isError: r.isError, round: log.length }] } };
};
const answer = (findings: unknown[]): string => JSON.stringify({ findings, confidence: { level: "medium", why: "one file" }, notFound: [] });
const inOrder = (...steps: Step[]) => (i: TurnInput): Step => steps[Math.min(i.checkpoint.toolCalls?.length ?? 0, steps.length - 1)];

function rig(bed: Bed, over: { locality?: () => "local" | "remote"; cap?: BenchDeps["capReached"] } = {}) {
  const repoPath = join(bed.home, "..", "repo");
  repository(repoPath, { "src/lease.ts": "export const LEASE_SECONDS = 30;\n", "docs/a.md": "docs\n" });
  const notebook = new Notebook(bed.bench, { defaultFolders: [join(bed.home, "notebook")], shared: [] });
  const base = { store: bed.bench, notebook, repoPath, vaults: {}, isExcluded: () => false };
  const plan: PlanDeps = { ...base, model: { model: "m", locality: "local" }, web: { allow: false, hosts: [], policy: "p" }, research: { limits: { maxPages: 10, linkDepth: 1 } } };
  const deps: Partial<BenchDeps> = {
    handlers: { research: researchHandler({ ...base, localityOf: over.locality ?? (() => "local"), contextOf: () => 8192 }) },
    events: (s, what) => sessionEvents(bed.bench, s, what), capReached: over.cap,
  };
  const confirmed = (question: string, w: PlanWishes = { noteIds: [], codePaths: [] }): string => { const v = askQuestion(plan, question, "alpha", w); bed.bench.confirmPlan(v.session.id, v.plan.digest); return v.session.id; };
  const ended = (id: string) => until("the research ended", () => ["complete", "stopped", "cancelled"].includes(bed.bench.session(id)!.state));
  const draft = (id: string): string => notebook.read(draftIdOf({ id })).text;
  return { notebook, plan, deps, confirmed, ended, draft };
}

test("a confirmed question becomes a draft with checked sources; an unconfirmed one does not run", () => withBed(async (bed) => {
  const r = rig(bed);
  const { f } = await bed.open({ deps: r.deps, script: play(inOrder(
    { tool: "search-sources", args: { scope: "code", query: "lease" } }, { tool: "read-source", args: { ref: "code:src/lease.ts" } },
    answer([{ text: "leases last 30 seconds", sources: ["S1"], quote: "LEASE_SECONDS = 30" }, { text: "they never expire", sources: ["S4"] }]))) });
  const unconfirmed = askQuestion(r.plan, "q", "alpha", { noteIds: [], codePaths: [] }).session.id;
  assert.match((await f.bench.start(unconfirmed) as { detail: string }).detail, /not confirmed/);
  const id = r.confirmed("How long is a lease?");
  assert.equal((await f.bench.start(id) as { status?: string }).status, "started");
  await r.ended(id);
  assert.equal(bed.bench.session(id)!.state, "complete", bed.bench.session(id)!.errorDetail ?? "");
  const text = r.draft(id);
  assert.match(text, /- leases last 30 seconds \[S1\]\n {2}> LEASE_SECONDS = 30/);
  assert.match(text, /- they never expire \*no source\*/);
  assert.match(text, /origins: \["research step"\]\nmaturity: exploratory\nrole: researcher\nmodel: "m"\ncomplete: true/);
  assert.equal(r.notebook.list().find((n) => n.id === draftIdOf({ id }))!.source, "research");
}));

test("an answer in the wrong form is asked for once more; the second is kept and marked as not checked", () => withBed(async (bed) => {
  const r = rig(bed);
  const seen: TurnInput[] = [];
  const { f } = await bed.open({ deps: r.deps, script: play(() => "thirty seconds, I think", seen) });
  const id = r.confirmed("q");
  assert.equal((await f.bench.start(id) as { status?: string }).status, "started");
  await r.ended(id);
  assert.equal(seen.length, 2);
  assert.match(seen[1].brief!, /not in the agreed form/);
  assert.match(r.draft(id), /nothing in it could be checked[\s\S]*> thirty seconds, I think/);
}));

test("what stops a session keeps what was read: a failing model, a cap, a cancel, and a model that moved", () => withBed(async (bed) => {
  let cap: "cap-time" | null = null;
  let where: "local" | "remote" = "local";
  let mode = "fail";
  const r = rig(bed, { cap: () => cap, locality: () => where });
  const read: Step = { tool: "read-source", args: { ref: "code:src/lease.ts" } };
  const { f } = await bed.open({ deps: r.deps, script: async (i) => {
    if ((i.checkpoint.toolCalls?.length ?? 0) === 0) return play(() => read)(i);
    if (mode === "fail") throw Object.assign(new Error("PRIVATE detail"), { name: "ModelUnavailableError" });
    if (mode === "cap") { cap = "cap-time"; return play(() => read)(i); }
    return new Promise((_r, reject) => i.signal.addEventListener("abort", () => reject(new Error("aborted"))));
  } });
  const failed = r.confirmed("q1");
  assert.equal((await f.bench.start(failed) as { status?: string }).status, "started");
  await r.ended(failed);
  assert.match(r.draft(failed), /\*\*Incomplete\*\*: the model could not be reached\.[\s\S]*\[S1\] code:src\/lease\.ts/);
  assert.doesNotMatch(r.draft(failed), /PRIVATE detail/);

  mode = "cap";
  const capped = r.confirmed("q2");
  assert.equal((await f.bench.start(capped) as { status?: string }).status, "started");
  await r.ended(capped);
  assert.equal(bed.bench.session(capped)!.stopCode, "cap-time");
  assert.match(r.draft(capped), /today's time for research is used up/);

  [cap, mode] = [null, "hang"];
  const cancelled = r.confirmed("q3");
  assert.equal((await f.bench.start(cancelled) as { status?: string }).status, "started");
  await until("it read something", () => bed.bench.sources(cancelled).length === 1 && bed.bench.round(cancelled, 0) !== undefined);
  await f.bench.cancel(cancelled);
  assert.match(r.draft(cancelled), /you cancelled it/);

  where = "remote";
  const moved = r.confirmed("q4");
  assert.equal((await f.bench.start(moved) as { status?: string }).status, "started");
  await r.ended(moved);
  assert.equal(bed.bench.session(moved)!.stopCode, "egress-blocked", "it was confirmed for this machine");
  assert.equal(bed.bench.sources(moved).length, 0);
}));

test("a follow-up knows the question, the findings and the numbered sources before it, and continues the numbers", () => withBed(async (bed) => {
  const r = rig(bed);
  const seen: TurnInput[] = [];
  const { f } = await bed.open({ deps: r.deps, script: play((i) => {
    const n = i.checkpoint.toolCalls?.length ?? 0;
    if (i.brief!.includes("And the docs?")) return n === 0 ? { tool: "read-source", args: { ref: "code:docs/a.md" } } : answer([{ text: "both", sources: ["S1", "S2"] }]);
    return n === 0 ? { tool: "read-source", args: { ref: "code:src/lease.ts" } } : answer([{ text: "thirty seconds", sources: ["S1"] }]);
  }, seen) });
  const first = r.confirmed("How long?");
  assert.equal((await f.bench.start(first) as { status?: string }).status, "started");
  await r.ended(first);
  const next = followUp(r.plan, first, "And the docs?", { noteIds: [], codePaths: [] });
  assert.equal(next.confirmed, true);
  assert.equal((await f.bench.start(next.session.id) as { status?: string }).status, "started");
  await r.ended(next.session.id);
  const brief = seen.at(-1)!.brief!;
  assert.match(brief, /Earlier question: How long\?\n- thirty seconds \[S1\]/);
  assert.match(brief, /\[S1\] code:src\/lease\.ts/);
  assert.match(r.draft(next.session.id), /- both \[S1\] \[S2\]/);
}));

test("the conversation is kept within its share of the context; the newest result stays whole", () => {
  const call = (n: number) => ({ id: `c${n}`, name: "read-source", arguments: { ref: `code:${n}` }, replaySafe: true, executed: true as const, result: `[S${n}] code:${n}\n${"x".repeat(5900)}`, isError: false, round: n });
  const before: UnitCheckpoint = { phase: "work", done: 0, results: [], toolCalls: Array.from({ length: 12 }, (_, n) => call(n)) };
  const after = shortenTo(8192 * 4 * 0.6, before).toolCalls!;
  assert.equal(after.length, 12);
  assert.equal(after.at(-1)!.result, before.toolCalls![11].result);
  assert.match(after[0].result, /^\[S0\] code:0\n\(shortened/);
  assert.ok(after.reduce((n, c) => n + c.result.length, 0) < 8192 * 4 * 0.6 + 12 * 250);
  assert.ok(before.toolCalls![0].result.length > 5000, "the saved conversation is not changed");
  assert.equal(shortenTo(10, { ...before, toolCalls: [call(1)] }).toolCalls![0].result.length > 5000, true);
});

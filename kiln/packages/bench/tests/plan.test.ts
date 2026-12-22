// r34 T029/T034 (FR-031, FR-034, FR-040, FR-041): the plan a person confirms, and the caps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { capReached } from "#bench/caps.ts";
import { askQuestion, describePlan, editPlan, followUp, showPlan, type PlanDeps } from "#bench/plan.ts";
import { repository, withDesk, write, type Desk } from "./support/notes.ts";

const deps = (d: Desk, over: Partial<PlanDeps> = {}): PlanDeps => ({ store: d.store, notebook: d.notebook, repoPath: join(d.root, "repo"), vaults: {}, isExcluded: () => false, model: { model: "m", locality: "local" }, web: { allow: false, hosts: [], policy: "profile: local-only" }, research: { limits: { maxPages: 10, linkDepth: 1 } }, ...over });
const none = { noteIds: [], codePaths: [] };
const setUp = (d: Desk): string => repository(join(d.root, "repo"), { "src/a.ts": "a\n", "docs/b.md": "b\n" });
const complete = (d: Desk, id: string): void => { const p = d.store.plan(d.store.session(id)!.planId!)!; d.store.confirmPlan(id, p.digest); for (const s of ["waiting", "running", "complete"] as const) d.store.setState(id, s); };

test("asking only makes a plan: it names what is read, the model, the time, and what leaves the machine", () => withDesk((d) => {
  const commit = setUp(d);
  const v = askQuestion(deps(d), "why?", "alpha", none);
  assert.equal(v.session.state, "planned");
  assert.equal(v.plan.confirmedAt, null);
  const text = describePlan(v);
  assert.match(text, new RegExp(`code at ${commit.slice(0, 7)}: the whole repository \\(2 files\\)`));
  assert.match(text, /none of your notes/);
  assert.match(text, /not allowed \(profile: local-only\); the research runs without it/);
  assert.match(text, /not known yet/);
  assert.match(text, /nothing leaves this machine/);
  const remote = describePlan(askQuestion(deps(d, { model: { model: "big", locality: "remote" } }), "why?", "alpha", none));
  assert.match(remote, /a remote provider/);
  assert.match(remote, /Leaves +the question, the attached notes and everything that is read, to big/);
  assert.match(remote, /cost not known yet/);
}));

test("an edit makes another plan; the old digest confirms nothing; a confirmed plan cannot change", () => withDesk((d) => {
  setUp(d);
  const v = askQuestion(deps(d), "why?", "alpha", none);
  const e = editPlan(deps(d), v.session.id, { noteIds: [], codePaths: ["src"] });
  assert.equal(e.files, 1);
  assert.equal(d.store.confirmPlan(v.session.id, v.plan.digest).status, "changed");
  assert.equal(showPlan(deps(d), v.session.id).plan.confirmedAt, null);
  assert.equal(d.store.confirmPlan(v.session.id, e.plan.digest).status, "confirmed");
  assert.throws(() => editPlan(deps(d), v.session.id, none), /confirmed/);
  assert.throws(() => editPlan(deps(d), askQuestion(deps(d), "x", "alpha", none).session.id, { noteIds: [], codePaths: ["nowhere"] }), /no file .* matches nowhere/);
}));

test("a question that cannot be asked leaves nothing behind; a flagged note cannot be attached", () => withDesk((d) => {
  setUp(d);
  const flagged = d.notebook.add({ source: "cli-text", text: "sk-abcdefghijklmnop" });
  assert.throws(() => askQuestion(deps(d), " ", "alpha", none));
  assert.throws(() => askQuestion(deps(d), "q", "alpha", { noteIds: [flagged.id], codePaths: [] }));
  assert.throws(() => askQuestion(deps(d), "q", "alpha", { noteIds: ["n-0000000000"], codePaths: [] }));
  assert.equal(d.store.sessions({ kind: "research" }).length, 0);
}));

test("a repository with no commit yet, and knowledge that exists", () => withDesk((d) => {
  write(d.root, { "repo/x": "x", "wiki/pages/a.md": "a" });
  const v = askQuestion(deps(d, { vaults: { factory: join(d.root, "wiki") } }), "q", "alpha", none);
  assert.equal(v.plan.commit, null);
  assert.match(describePlan(v), /no code; factory knowledge/);
}));

test("the estimate is the middle of earlier runs on the same model", () => withDesk((d) => {
  setUp(d);
  for (const minutes of [1, 4, 30]) {
    const { id } = askQuestion(deps(d), "q", "alpha", none).session;
    d.store.addUsage(id, [{ requestedModel: "m", servedModel: "m", provider: "p", locality: "local", tokens: { input: 1, output: 1 }, costUsd: 0, ms: minutes * 60_000 }]);
    complete(d, id);
  }
  assert.match(describePlan(askQuestion(deps(d), "q", "alpha", none)), /about 4 minutes \(from 3 earlier runs\) · no cost/);
  assert.match(describePlan(askQuestion(deps(d, { model: { model: "other", locality: "local" } }), "q", "alpha", none)), /not known yet/);
}));

test("a follow-up within the plan is confirmed already; one that reads more, or goes elsewhere, is not", () => withDesk((d) => {
  setUp(d);
  const first = askQuestion(deps(d), "q", "alpha", { noteIds: [], codePaths: ["src"] }).session.id;
  assert.throws(() => followUp(deps(d), first, "more?", none), /planned/);
  complete(d, first);
  const note = d.notebook.add({ source: "cli-text", text: "n" });
  const same = followUp(deps(d), first, "more?", none);
  assert.equal(same.confirmed, true);
  assert.equal(same.session.parentId, first);
  assert.equal(followUp(deps(d), first, "more?", { noteIds: [], codePaths: ["docs"] }).confirmed, false);
  assert.equal(followUp(deps(d), first, "more?", { noteIds: [note.id], codePaths: [] }).confirmed, false);
  const away = followUp(deps(d, { model: { model: "m", locality: "remote" } }), first, "more?", none);
  assert.equal(away.confirmed, false);
  assert.equal(d.store.plan(away.plan.id)!.confirmedAt, null);
}));

test("caps: none by default; reached by time or by money, today only", () => withDesk((d) => {
  const { id } = d.store.createSession({ kind: "ask", factoryId: "alpha" });
  d.store.addUsage(id, [{ requestedModel: "m", servedModel: "m", provider: "p", locality: "remote", tokens: { input: 1, output: 1 }, costUsd: 2, ms: 120_000 }]);
  assert.equal(capReached(d.store, {}), null);
  assert.equal(capReached(d.store, { minutesPerPersonPerDay: 3, usdPerPersonPerDay: 3 }), null);
  assert.equal(capReached(d.store, { minutesPerPersonPerDay: 2 }), "cap-time");
  assert.equal(capReached(d.store, { usdPerPersonPerDay: 2 }), "cap-spend");
}));

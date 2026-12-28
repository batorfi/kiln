// r34 T051 (FR-050–054, research.md R12): the keeper suggests, once a day, about notes that changed — and never changes one, looks when it is off, or sends a note away unasked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Notebook } from "#bench/notebook.ts";
import type { ModelChoice } from "#bench/promote.ts";
import { askedAnswer, askHandler, beginTending, tendHandler, whatToDo, type KeeperDeps } from "#bench/tend.ts";
import { BenchStore, type Session } from "#bench/store.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { until, withBed, type Bed } from "./support/factory.ts";

const DAY = 86_400_000;
type Step = { ref: string } | { suggestions: unknown[] } | { text: string };
interface Rig { d: KeeperDeps; bed: Bed; notebook: Notebook; clock: { now: number }; model: ModelChoice; briefs: string[]; look(steps: (b: TurnInput) => Step[]): Promise<Session | undefined>; go(id: string, steps: (b: TurnInput) => Step[]): Promise<Session>; file(id: string): string }
/** One factory, a wiki with a page about leases, and a keeper that follows `steps`: read, then answer. */
const rig = (run: (r: Rig) => Promise<void>): Promise<void> => withBed(async (bed) => {
  const clock = { now: Date.now() };
  const store = new BenchStore(bed.home, { now: () => clock.now });
  const notebook = new Notebook(store, { defaultFolders: [join(bed.home, "notebook")], shared: [], now: () => clock.now });
  const wiki = join(bed.home, "..", "wiki");
  mkdirSync(join(wiki, "pages"), { recursive: true });
  writeFileSync(join(wiki, "pages", "leases.md"), "# Leases\nA lease lasts 30 seconds.\n");
  const model: ModelChoice = { model: "m", locality: "local" };
  const d: KeeperDeps = { store, notebook, repoPath: bed.home, vaults: { factory: wiki }, isExcluded: () => false, model: () => model, contextOf: () => 8192 };
  const briefs: string[] = [];
  let steps: (b: TurnInput) => Step[] = () => [];
  const { f } = await bed.open({ deps: { store, handlers: { tend: tendHandler(d), ask: askHandler(d) } }, script: async (i): Promise<TurnResult> => {
    briefs.push(i.brief!);
    const log = i.checkpoint.toolCalls ?? [];
    const all = steps(i);
    const step = all[Math.min(log.length, all.length - 1)];
    if (!("ref" in step)) return { kind: "done", result: { label: "", results: ["text" in step ? step.text : JSON.stringify(step)] } };
    const r = await i.sources!.call("read-source", { ref: step.ref }, i.signal);
    return { kind: "continue", checkpoint: { ...i.checkpoint, round: log.length, toolCalls: [...log, { id: `c${log.length}`, name: "read-source", arguments: step, replaySafe: true, executed: true, result: r.content, isError: r.isError, round: log.length }] } };
  } });
  const go = async (id: string, s: (b: TurnInput) => Step[]): Promise<Session> => {
    steps = s;
    assert.equal(((await f.bench.start(id)) as { status?: string }).status, "started");
    await until("it ended", () => ["complete", "stopped", "cancelled"].includes(store.session(id)!.state));
    return store.session(id)!;
  };
  try {
    await run({
      d, bed, notebook, clock, model, briefs, file: (id) => join(notebook.folder(), store.note(id)!.path),
      look: async (s) => { const session = beginTending(d, "alpha"); return session && go(session.id, s); }, go,
    });
  } finally {
    await f.close();
    store.close();
  }
});
const link = (id: string, text = "it is about leases") => ({ type: "link", notes: [id], page: "factory:leases", text });

test("a link, a contradiction and a ready note are suggested; the notes are unchanged byte for byte; the factory's store knows nothing of it", () => rig(async (r) => {
  const a = r.notebook.add({ source: "cli-text", text: "PRIVATE the lease lasts 60 seconds" });
  const b = r.notebook.add({ source: "cli-text", text: "retries are safe" });
  const before = [a, b].map((n) => readFileSync(r.file(n.id), "utf8"));
  const s = await r.look(() => [{ ref: "factory:leases" }, { suggestions: [link(a.id), { type: "contradiction", notes: [a.id], page: "factory:leases", text: "60 seconds against\n30" }, { type: "ready", notes: [b.id], text: "clear" }] }]);
  assert.equal(s!.state, "complete");
  assert.match(r.briefs[0], /PRIVATE the lease[\s\S]*"factory": the factory's knowledge pages/);
  assert.deepEqual(r.d.store.suggestions("open").map((x) => [x.type, x.noteIds, x.target, x.text]), [["link", [a.id], "factory:leases", "it is about leases"], ["contradiction", [a.id], "factory:leases", "60 seconds against 30"], ["ready", [b.id], null, "clear"]]);
  assert.deepEqual(r.d.store.suggestions().map(whatToDo), [`add this to ${a.id}: [[leases]]`, `compare ${a.id} and factory:leases, and change what is wrong`, `share it with: kiln note promote ${b.id} --to <workshop|factory|team> --store <dir>`]);
  assert.deepEqual([a, b].map((n) => readFileSync(r.file(n.id), "utf8")), before);
  for (const f of readdirSync(r.bed.storeDir, { recursive: true, withFileTypes: true })) if (f.isFile()) assert.doesNotMatch(readFileSync(join(f.parentPath, f.name), "latin1"), /PRIVATE|it is about leases|60 seconds/);
}));

test("what the model made up is dropped: unknown types and notes, pages it did not read, a link that is already there", () => rig(async (r) => {
  const a = r.notebook.add({ source: "cli-text", text: "about [[leases]]" });
  const b = r.notebook.add({ source: "cli-text", text: "b" });
  await r.look(() => [{ ref: "factory:none" }, { suggestions: [link(b.id), { type: "delete", notes: [b.id], text: "x" }, { type: "ready", notes: ["n-0000000000"], text: "x" }, { type: "contradiction", notes: [b.id], text: "with what?" }, { type: "ready", notes: [b.id], text: " " }, null] }]);
  assert.deepEqual(r.d.store.suggestions(), []);
  r.clock.now += DAY;
  writeFileSync(r.file(a.id), readFileSync(r.file(a.id), "utf8") + "\nmore");
  await r.look(() => [{ ref: "factory:leases" }, { suggestions: [link(a.id)] }]);
  assert.deepEqual(r.d.store.suggestions(), []);
}));

test("one look suggests at most three things, the first ones", () => rig(async (r) => {
  const notes = [1, 2, 3, 4, 5].map((n) => r.notebook.add({ source: "cli-text", text: `note ${n}` }));
  await r.look(() => [{ suggestions: [{ type: "ready", notes: ["n-0000000000"], text: "made up" }, ...notes.map((n, i) => ({ type: "ready", notes: [n.id], text: `s${i + 1}` }))] }]);
  assert.deepEqual(r.d.store.suggestions("open").map((x) => x.text).sort(), ["s1", "s2", "s3"], "one that was made up does not count");
}));

test("once a day, and only what changed; a dismissed suggestion comes back only when its note changes", () => rig(async (r) => {
  const a = r.notebook.add({ source: "cli-text", text: "leases, first" });
  const steps = () => [{ ref: "factory:leases" }, { suggestions: [link(a.id)] }];
  assert.ok(await r.look(steps));
  r.notebook.add({ source: "cli-text", text: "second" });
  assert.equal(await r.look(steps), undefined, "not twice a day");
  const [s] = r.d.store.suggestions();
  r.d.store.answerSuggestion(s.id, "dismissed");
  r.clock.now += DAY;
  assert.ok(await r.look(() => [{ ref: "factory:leases" }, { ref: `note:${a.id}` }, { suggestions: [link(a.id)] }]));
  assert.doesNotMatch(r.briefs.at(-1)!, /leases, first/, "only the new note is given");
  r.clock.now += DAY;
  assert.equal(await r.look(steps), undefined, "nothing changed");
  assert.deepEqual(r.d.store.suggestions("open"), []);
  writeFileSync(r.file(a.id), readFileSync(r.file(a.id), "utf8") + "\nchanged");
  assert.ok(await r.look(() => [{ ref: "factory:leases" }, { suggestions: [link(a.id, "again")] }]));
  assert.deepEqual(r.d.store.suggestions("open").map((x) => x.text), ["again"]);
}));

test("off: the notebook is not read, and a look that had begun leaves nothing; a remote model only if the owner allowed it; a flagged note is never given", () => rig(async (r) => {
  assert.equal(beginTending(r.d, "alpha"), undefined);
  assert.equal(r.d.store.setting("notebookPath"), undefined, "no notebook is made for it");
  const a = r.notebook.add({ source: "cli-text", text: "leases" });
  const secret = r.notebook.add({ source: "cli-text", text: `key ${"AKIA" + "IOSFODNN7EXAMPLE"}` });
  assert.ok(secret.secretFlag);
  r.d.store.setSetting("suggestions", "off");
  const list = r.notebook.list;
  r.notebook.list = () => assert.fail("the notebook was read");
  assert.equal(beginTending(r.d, "alpha"), undefined);
  r.d.store.setSetting("suggestions", "on");
  r.model.locality = "remote";
  assert.equal(beginTending(r.d, "alpha"), undefined);
  r.notebook.list = list;
  r.d.store.setSetting("remoteKeeper", "on");
  await r.look(() => { r.d.store.setSetting("suggestions", "off"); return [{ suggestions: [{ type: "ready", notes: [a.id], text: "x" }] }]; });
  assert.deepEqual(r.d.store.suggestions(), []);
  assert.doesNotMatch(r.briefs.join(), /AKIA/);
  assert.doesNotMatch(r.briefs.join(), new RegExp(secret.id));
}));

test("a question is answered from notes and pages with checked references, also with suggestions off", () => rig(async (r) => {
  const a = r.notebook.add({ source: "cli-text", text: "I measured 31 seconds" });
  r.d.store.setSetting("suggestions", "off");
  const s = r.d.store.createSession({ kind: "ask", factoryId: "alpha", question: "how long?" });
  await r.go(s.id, () => [{ ref: "factory:leases" }, { ref: `note:${a.id}` }, { text: JSON.stringify({ answer: "30 seconds; you measured 31.", findings: [{ text: "It lasts 30 seconds", sources: ["S1"], quote: "lasts 30 seconds" }, { text: "You measured 31", sources: ["S2", "S9"] }], confidence: "high", notFound: [] }) }]);
  const text = askedAnswer(r.d.store, r.d.store.session(s.id)!);
  assert.match(text, /## In short\n\n30 seconds; you measured 31\.\n\n## Findings/);
  assert.match(text, /- It lasts 30 seconds \[S1\]\n {2}> lasts 30 seconds\n- You measured 31 \[S2\]\n {2}\*\(a reference/);
  assert.match(text, new RegExp(`\\[S1\\] factory:leases, lines 1-2\\n- \\[S2\\] note:${a.id}`));
}));

test("T057: an answer that rests on nothing it read is asked for once more, and never presented as checked", () => rig(async (r) => {
  const loose = { text: JSON.stringify({ findings: [{ text: "It lasts 30 seconds", sources: ["S1"] }], confidence: "high" }) };
  const s = r.d.store.createSession({ kind: "ask", factoryId: "alpha", question: "how long?" });
  await r.go(s.id, (b) => (/cited nothing you had read/.test(b.brief!) ? [{ ref: "factory:leases" }, loose] : [loose]));
  assert.match(askedAnswer(r.d.store, r.d.store.session(s.id)!), /30 seconds \[S1\]/);
  const twice = r.d.store.createSession({ kind: "ask", factoryId: "alpha", question: "how long now?" });
  await r.go(twice.id, () => [loose]);
  const text = askedAnswer(r.d.store, r.d.store.session(twice.id)!);
  assert.match(text, /\*no source\*[\s\S]*nothing was read/);
  assert.doesNotMatch(text, /Each reference was checked/);
}));

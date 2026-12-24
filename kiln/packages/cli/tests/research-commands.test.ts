// r34 T036/T038 (FR-010, FR-031, FR-040, SC-003): `kiln research` through the real command line, against a real factory with the real lane and a scripted model — then everything
// others could read is searched for what was private.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { KEEPER_ROLE_TEMPLATE, NOTEBOOK_KEEPER_ROLE_TEMPLATE, RESEARCHER_ROLE_TEMPLATE, WIKI_LINT_ROLE_TEMPLATE, EXPLORER_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { until } from "../../bench/tests/support/factory.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

const world = async (run: (w: World) => Promise<void>): Promise<void> => { const w = makeWorld(); try { await run(w); } finally { w.remove(); } };
const answer = (text: string): string => JSON.stringify({ findings: [{ text, sources: ["S1"] }], confidence: { level: "high", why: "read" }, notFound: [] });
const READ = { tool: "read-source", args: { ref: "code:src/lease.ts" } };

test("ask, look, confirm, read the draft, ask further; nothing private is found where others can read", () => world(async (w) => {
  const QUESTION = "why does my embarrassing lease mistake happen";
  const FINDING = "the giraffe lease lasts thirty seconds only";
  const NOTE = "my secret worry about the okapi deadline";
  const o = await openResearch(w, (i) => reply(i, [READ, { tool: "read-source", args: { ref: "code:hidden/x.ts" } }, answer(FINDING)]));
  try {
    const S = ["--store", w.storeDir];
    const note = json(await kiln(["note", NOTE, "--json", "--host-dir", w.host, "--config-dir", w.config])).id;
    const asked = await w.run(QUESTION, ...S, "--note", note, "--json");
    assert.equal(asked.code, 0, asked.stderr + asked.stdout);
    const { id, digest } = json(asked);
    const shown = await w.run("plan", id, ...S);
    assert.match(shown.stdout, /nothing leaves this machine/);
    assert.match(shown.stdout, /researcher on gemma-test \(this machine\)/);
    assert.match(shown.stdout, new RegExp(`1 of your notes \\(${note}\\)`));
    assert.match((await w.run("status", id)).stdout, /its plan is not confirmed/);

    assert.equal((await w.run("confirm", id, ...S)).code, 1, "a confirmation names the plan that was seen");
    const changed = json(await w.run("plan", id, "--path", "src", ...S, "--json"));
    const stale = await w.run("confirm", id, "--digest", digest.slice(0, 8), ...S);
    assert.equal(stale.code, 1);
    assert.match(stale.stdout, /not the one you confirmed/);
    assert.equal(o.store.sessions({ kind: "research" })[0].state, "planned");
    assert.deepEqual(changed.plan.noteIds, [note], "what was not named again stays");

    const done = await w.run("confirm", id, "--digest", changed.digest.slice(0, 8), ...S, "--wait");
    assert.equal(done.code, 0, done.stdout + done.stderr);
    assert.match(done.stdout, new RegExp(`${FINDING} \\[S1\\]`));
    assert.match(done.stdout, /Could not read[\s\S]*hidden\/x\.ts/);
    assert.equal(json(await w.run("status", id, "--json")).state, "complete");
    const more = await w.run("follow-up", id, `${QUESTION} again`, ...S, "--wait");
    assert.equal(more.code, 0, more.stdout + more.stderr);
    assert.match((await w.run("follow-up", id, "and docs?", "--path", "docs", ...S)).stdout, /goes further than what you confirmed/);

    const events = (await showRecord(w.storeDir)).filter((e) => String(e.type).startsWith("bench."));
    assert.deepEqual(events.map((e) => [e.type, e.actor.replace(/\d+/, "N")]), [["bench.research-confirmed", "human@zsolt"], ["bench.research-completed", "task:N"], ["bench.research-confirmed", "human@zsolt"], ["bench.research-completed", "task:N"]]);
    const log = readFileSync(join(w.host, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(log.filter((e) => e.type === "bench.research-requested").length, 3);
    const settled = log.filter((e) => e.type === "model.request-settled");
    assert.equal(settled.length, 6);
    assert.ok(settled.every((e) => e.data.row === "bench" && e.data.role === "researcher"));
  } finally {
    await o.close();
  }
  mkdirSync(join(w.root, "events"));
  writeFileSync(join(w.root, "events", "events.jsonl"), readFileSync(join(w.host, "events.jsonl")));
  for (const phrase of [QUESTION, FINDING, NOTE]) {
    assert.deepEqual(filesContaining(phrase, [w.storeDir, w.repo, join(w.root, "events")]), []);
    assert.notDeepEqual(filesContaining(phrase, [w.host]), [], "the search finds it where it does belong");
  }
  assert.ok(!existsSync(join(w.root, "wiki")) && !existsSync(join(w.root, "shop")));
}));

test("cancel, unknown research, no factory, and wrong use", () => world(async (w) => {
  const o = await openResearch(w, (i) => new Promise((_r, no) => i.signal.addEventListener("abort", () => no(new Error("aborted")))));
  const S = ["--store", w.storeDir];
  try {
    const { id, digest } = json(await w.run("q", ...S, "--json"));
    assert.equal((await w.run("confirm", id, "--digest", digest, ...S)).code, 0);
    assert.match((await w.run("cancel", id, ...S)).stdout, /is cancelled/);
    assert.match((await w.run("status")).stdout, /cancelled/);
    const [unknown, alone, option, none] = await Promise.all([w.run("show", "s-0000000000"), w.run("plan"), w.run("q", "--write"), w.run()]);
    assert.deepEqual([unknown.code, alone.code, option.code, none.code], [1, 2, 2, 2]);
  } finally {
    await o.close();
  }
  const off = await w.run("q", ...S);
  assert.equal(off.code, 1);
  assert.match(off.stderr, /is not running/);
}));

test("the role given to new factories is the one in this repository", () => {
  assert.equal(KEEPER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/keeper.md", import.meta.url), "utf8"));
  assert.equal(WIKI_LINT_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/wiki-lint.md", import.meta.url), "utf8"));
  assert.equal(NOTEBOOK_KEEPER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/notebook-keeper.md", import.meta.url), "utf8"));
  assert.equal(RESEARCHER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/researcher.md", import.meta.url), "utf8"));
  assert.equal(EXPLORER_ROLE_TEMPLATE, readFileSync(new URL("../../../../kiln.config/agents/explorer.md", import.meta.url), "utf8"));
});

test("a local-only factory: --web asks nothing, says why, and offers the research without it; a page is not kept either", () => world(async (w) => {
  const o = await openResearch(w, (i) => reply(i, [answer("x")]));
  try {
    const asked = json(await w.run("q", "--store", w.storeDir, "--web", "https://docs.example/a", "--json"));
    assert.match(asked.web, /not allowed \(profile: local-only\); the research runs without it/);
    assert.deepEqual([asked.plan.web.allowed, asked.plan.leaves], [false, []]);
    assert.match((await w.run("q", "--store", w.storeDir, "--web", "http://127.0.0.1/")).stderr, /private network/);
    const kept = await kiln(["note", "add", "--web", "https://docs.example/a", "--host-dir", w.host, "--config-dir", w.config]);
    assert.equal(kept.code, 1);
    assert.match(kept.stderr, /not allowed \(profile: local-only\); nothing was requested/);
    assert.doesNotMatch(readFileSync(join(w.host, "events.jsonl"), "utf8"), /bench\.web-read/);
  } finally {
    await o.close();
  }
}));

test("the keeper's daily look and the owner's questions, from the command line; the factory's record says nothing of either", () => world(async (w) => {
  const note = (...args: string[]) => kiln(["note", ...args, "--host-dir", w.host, "--config-dir", w.config]);
  const id = /n-[0-9a-f]{10}/.exec((await note("PRIVATE leases are settled")).stdout)![0];
  const o = await openResearch(w, (i) => reply(i, i.brief!.startsWith("Question") ? [{ tool: "read-source", args: { ref: `note:${id}` } }, answer("They are settled")] : [JSON.stringify({ suggestions: [{ type: "ready", notes: [id], text: "clear enough" }] })]));
  try {
    assert.match((await note("suggestions")).stdout, /no suggestions/);
    o.bench.startTending();
    await until("the look ended", () => o.store.sessions({ kind: "tend" })[0]?.state === "complete");
    const [s] = json(await note("suggestions", "--json"));
    assert.deepEqual([s.type, s.noteIds, s.text], ["ready", [id], "clear enough"]);
    assert.match((await note("suggestions", "--accept", s.id)).stdout, new RegExp(`kiln note promote ${id}`));
    assert.equal((await note("suggestions", "--dismiss", s.id)).code, 1);
    assert.equal((await note("suggestions", "--accept", "g-0")).code, 1);
    const asked = await note("ask", "are leases settled?", "--store", w.storeDir);
    assert.equal(asked.code, 0, asked.stderr);
    assert.match(asked.stdout, new RegExp(`They are settled[\\s\\S]*note:${id}`));
    await o.bench.tend();
    assert.equal(o.store.sessions({ kind: "tend" }).length, 1, "once a day");
    const pending = o.store.createSession({ kind: "tend", factoryId: "alpha", question: "[]" });
    assert.match((await note("settings", "--suggestions", "off")).stdout, /suggestions +off/);
    assert.equal(o.store.session(pending.id)!.state, "cancelled");
    assert.doesNotMatch(readFileSync(join(w.host, "events.jsonl"), "utf8"), /PRIVATE|leases|They are|clear enough/);
  } finally {
    await o.close();
  }
}));

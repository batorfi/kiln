// r60 stage 3 (T105, T106; FR-055, FR-060, FR-070–FR-075): the team and the second opinion on the Concepts screen: the same rules as the commands, over real routes, two real workshops and a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { teamNeeds } from "../src/concept-team-view.ts";
import { page, shared, withScreen, withShops, type Shop, type Web } from "./support/shops.ts";
import { reply } from "./support/research.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const waits = (s: Shop) => teamNeeds(s.w.host, s.w.config).map((n) => n.headline);
const revise = (s: Shop) => s.revise("capture", (t) => t.replace("thirty days", "sixty days"));
const until = async <T>(what: () => Promise<T | undefined | false>): Promise<T> => { for (let i = 0; i < 300; i++) { const x = await what(); if (x) return x; await new Promise((r) => setTimeout(r, 50)); } throw new Error("it did not come"); };

test("what would go to the team is shown with what stops it, and only exactly that goes", () => withShops(async ({ ann, ben, remote }) => {
  const held = await ann.approve("held", page("Held", "See [[capture]]."));
  assert.equal(held.code, 0, held.stdout + held.stderr);
  await withScreen(ann, async (x) => {
    const before = (await x.get("/concepts")).body.team;
    assert.deepEqual([before.member, before.reads, before.confirmed, before.concepts, before.proposals, before.deciders], ["ann", "own", true, [], [], ["ann", "ben"]]);
    const d = (await x.get("/concepts/shareable")).body, of = (n: string): Any => d.concepts.find((c: Any) => c.name === n);
    assert.deepEqual([of("capture").contributors, of("held").links, of("capture").no, of("capture").byDeciders], [["ann"], ["capture"], undefined, false]);
    assert.match(JSON.stringify(of("capture").parts), /thirty days/, "the whole text can be read before it goes");
    assert.equal((await x.team(["share", "capture"], { yes: true })).status, 400, "not without what was shown");
    assert.equal((await x.team(["share", "--all"], { yes: true, digest: "x" })).status, 422);
    assert.deepEqual((await x.team(["share", "capture"], { yes: true, digest: "capture:000000000000" })).body.done.shared, []);
    assert.deepEqual((await x.get("/concepts")).body.team.concepts, [], "nothing went");
    const sent = (await x.team(["share", "capture"], { yes: true, digest: `capture:${of("capture").digest.slice(0, 12)}` })).body.done;
    assert.deepEqual([sent.arrived, sent.shared[0].inForce], [true, true]);
    assert.deepEqual((await x.get("/concepts/shareable")).body.concepts.map((c: Any) => c.name), ["held"]);
    assert.equal((await x.get("/concepts")).body.team.reads, "own");
    assert.equal((await x.team(["use"])).status, 200);
    const now = (await x.get("/concepts")).body;
    assert.deepEqual([now.team.reads, now.team.concepts[0].owner, now.concepts.map((c: Any) => c.name)], ["team", "ann", ["capture"]]);
    assert.equal((await x.team(["leave"])).status, 200);
    assert.deepEqual((await x.get("/concepts")).body.concepts.map((c: Any) => c.name).sort(), ["capture", "held"]);
    renameSync(remote, `${remote}.away`);
    const far = await x.team(["share", "held"], { yes: true, digest: "held:0" });
    assert.deepEqual([far.status, /cannot be reached/.test(far.body.error), /kiln /.test(far.body.error)], [422, true, false]);
    assert.ok((await x.team(["list"])).body.done.unreachable, "the screen says that it knows only what it had");
    renameSync(`${remote}.away`, remote);
  });
  await ben.ok("team", "use");
}));

test("a proposal is read and signed on the screen; it waits in Needs you for the one who is asked, and for nobody else", () => withShops(async (t) => {
  const { ann, ben } = t;
  await shared(t);
  await ben.data("start", "capture");
  await ann.ok("team", "list");
  assert.deepEqual(waits(ann), [], "that somebody revises a concept waits for nobody");
  assert.equal((await revise(ben)).code, 0);
  await ann.ok("team", "list");
  assert.deepEqual([waits(ann), waits(ben)], [["Read and sign: capture, version 2, proposed by ben"], []]);
  await withScreen(ann, async (x) => {
    const [p] = (await x.get("/concepts")).body.team.proposals;
    assert.deepEqual([p.concept, p.version, p.by, p.yours, p.asked], ["capture", 2, "ben", true, ["ann"]]);
    const s = (await x.get(`/concepts/proposal?id=${p.id}`)).body;
    assert.deepEqual([s.state, s.from, s.version, s.yours, s.signed, s.signatures.map((v: Any) => v.member), s.contributors], ["pending", 1, 2, true, false, ["ben"], ["ann", "ben"]]);
    assert.match(JSON.stringify(s.changes), /thirty[\s\S]*sixty/);
    for (const bad of ["../../x", "nothing-here", ""]) assert.equal((await x.get(`/concepts/proposal?id=${encodeURIComponent(bad)}`)).status, 404, bad);
    assert.equal((await x.team(["agree", p.id], { digest: "0000000000" })).body.done?.signed, false, "another text than the one that was shown is not signed");
    assert.equal((await x.get(`/concepts/proposal?id=${p.id}`)).body.signed, false);
    const answer = await x.team(["agree", p.id], { digest: s.digest }); assert.equal(answer.status, 200, JSON.stringify(answer.body)); const { done } = answer.body;
    assert.deepEqual([done.signed, done.inForce], [true, true]);
    assert.deepEqual([(await x.get(`/concepts/proposal?id=${p.id}`)).body.state, (await x.get("/concepts")).body.concepts[0].version, waits(ann)], ["in force", 2, []]);
  });
}));

test("a member's approval on the screen says whose signature it takes; the owner of a concept needs nobody else", () => withShops(async (t) => {
  await shared(t);
  const change = async (s: Shop, x: Web, to: string): Promise<Any> => {
    const begun = await x.act("start", "capture"); assert.equal(begun.status, 200, JSON.stringify(begun.body)); const { path } = begun.body.done;
    writeFileSync(path, readFileSync(path, "utf8").replace(/(thirty|sixty) days/, to));
    return (await x.get("/concepts/check?name=capture")).body;
  };
  await withScreen(t.ann, async (x) => {
    const c = await change(t.ann, x, "sixty days");
    assert.deepEqual([c.inTeam.member, c.inTeam.owner, c.inTeam.enough], ["ann", "ann", true]);
    assert.equal((await x.act("approve", "capture", { options: { digest: c.digest }, read: c.read })).body.done.inForce, true);
  });
  await t.ben.ok("team", "list");
  await withScreen(t.ben, async (x) => {
    const c = await change(t.ben, x, "ninety days");
    assert.deepEqual([c.inTeam.owner, c.inTeam.enough, c.inTeam.asked], ["ann", false, ["ann"]]);
    const done = (await x.act("approve", "capture", { options: { digest: c.digest }, read: c.read })).body.done;
    assert.deepEqual([done.inForce, done.arrived, done.asked], [false, true, ["ann"]]);
    const p = (await x.get(`/concepts/proposal?id=${done.proposal}`)).body;
    assert.deepEqual([p.by, p.signed, p.yours, p.state], ["ben", true, false, "pending"]);
  });
}));

test("a team space that cannot be read keeps nothing else in Needs you from being seen", () => withShops(async ({ ann }) => {
  assert.deepEqual(teamNeeds(join(ann.w.root, "nowhere"), ann.w.config), []);
  writeFileSync(join(ann.w.host, "team-trust.json"), "{");
  assert.deepEqual(teamNeeds(ann.w.host, ann.w.config), []);
}));

test("a second opinion on the screen: who may be asked is shown before, its remarks after, and one is taken as a suggestion", () => withShops(async ({ ann }) => {
  const entry = (id: string, provider: string, tier: string): string => `- id: ${id}\n  provider: ${provider}\n  family: ${id}\n  version: "1"\n  tier: ${tier}\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192 }\n`;
  writeFileSync(join(ann.w.config, "models.yaml"), readFileSync(join(ann.w.config, "models.yaml"), "utf8") + entry("second", "local", "other") + entry("cloud", "cloudy", "far"));
  writeFileSync(join(ann.w.config, "providers", "cloudy.yaml"), "id: cloudy\nlocality: remote\nkind: openrouter\nendpoint: https://example.test\n");
  let answer: string | Error = JSON.stringify({ remarks: [{ kind: "premise", ideas: ["i1"], why: "Nobody measured thirty days.", instead: "A note is kept until it is sent." }, { kind: "premise", ideas: ["i44"], why: "x" }] });
  await withScreen(ann, async (x) => {
    assert.equal((await x.get("/concepts/opinion?name=capture")).status, 404, "there is no draft");
    await x.act("start", "capture"); await x.act("say", "capture", { words: ["hello"] });
    const idle = async (): Promise<Any> => until(async () => { const o = (await x.get("/concepts/opinion?name=capture")).body; return !o.running && !o.working && o; });
    await until(async () => (await x.get("/concepts/session?name=capture")).body.messages.length >= 2);
    const first = await idle();
    assert.deepEqual([first.offered.map((m: Any) => m.model), first.tookPart, first.notOffered.map((m: Any) => m.id).sort(), first.last, first.plan.model], [["second"], ["gemma-test"], ["cloud", "gemma-test"], null, "second"]);
    const no = await x.act("opinion", "capture", { options: { model: "cloud" } });
    assert.match(no.body.error ?? (await until(async () => { const o = await idle(); return o.trouble && o; })).trouble.error, /cannot give a second opinion here/);
    await x.act("opinion", "capture", { options: { model: "second" } });
    const { last } = await until(async () => { const o = await idle(); return o.last && o; });
    assert.deepEqual([last.model, last.dropped, last.remarks.length, last.remarks[0].ideas[0].text, last.remarks[0].taken], ["second", 1, 1, "A note is kept for thirty days.", null]);
    const draft = (await x.get("/concepts/draft?name=capture")).body;
    assert.equal((await x.act("opinion-take", "capture", { words: ["1"], read: draft.digest })).status, 200);
    const after = (await x.get("/concepts/draft?name=capture")).body;
    assert.deepEqual([after.suggestions.length, after.suggestions[0].opinion, after.digest === draft.digest], [1, true, true], "beside the draft, not in it");
    assert.equal((await idle()).last.remarks[0].taken, "open");
    answer = new Error("the model is gone");
    await x.act("opinion", "capture", { options: { model: "second" } });
    assert.ok((await until(async () => { const o = await idle(); return o.failed && o; })).failed.why);
  }, (i) => { if (i.model === "second" && answer instanceof Error) throw answer; return reply(i, [i.model === "second" ? (answer as string) : '{"say": "Good."}']); });
}));

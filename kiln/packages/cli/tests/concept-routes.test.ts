// r60 T069, T070 (contracts/concept-2.md; FR-050–FR-054, SC-008): the routes of the Concepts screen around a real factory, bench, knowledge base and command line, and a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { conceptRoutes } from "../src/concept-routes.ts";
import { changesBetween, partsOf, pieces } from "../src/concept-view.ts";
import { startWebServer } from "#server/http.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { mkMove, PLAIN } from "../../durable/tests/walk/support.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

const SECRET = "test-secret";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
interface Web { w: World; f: Awaited<ReturnType<typeof openResearch>>["f"]; get(path: string): Promise<{ status: number; body: Any }>; act(command: string, name?: string, more?: { words?: string[]; options?: Any; read?: string }): Promise<{ status: number; body: Any }>; digest(name: string): Promise<string>; raw(path: string, init: RequestInit): Promise<Response>; cli(...args: string[]): ReturnType<typeof kiln> }
async function web(run: (x: Web) => Promise<void>, script: (i: TurnInput) => Promise<TurnResult> = (i) => reply(i, ['{"say": "Good."}'])): Promise<void> {
  const w = makeWorld(), o = await openResearch(w, script), s = await startWebServer({ secret: SECRET, routes: conceptRoutes({ storeDir: w.storeDir, hostDir: w.host, configDir: w.config }) });
  const raw = (path: string, init: RequestInit) => fetch(`http://127.0.0.1:${s.port}${path}`, init), told = async (r: Response) => ({ status: r.status, body: await r.json() });
  const x: Web = {
    w, f: o.f, raw, get: async (path) => told(await raw(path, { headers: { cookie: `kiln_secret=${SECRET}` } })),
    act: async (command, name, more = {}) => told(await raw("/concepts/act", { method: "POST", headers: { "x-kiln-secret": SECRET, "content-type": "application/json" }, body: JSON.stringify({ command, name, ...more }) })),
    digest: async (name) => (await x.get(`/concepts/draft?name=${name}`)).body.digest, cli: (...args) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]),
  };
  try { await run(x); } finally { await s.stop(); await o.close(); w.remove(); }
}
const until = async <T>(what: () => Promise<T | undefined | false>): Promise<T> => { for (let i = 0; i < 200; i++) { const x = await what(); if (x) return x; await new Promise((r) => setTimeout(r, 50)); } throw new Error("it did not come"); };
const PAGE = "# Sync\n\nRecords are sent later.\n\n## Principles\n\n- A note is never lost.\n\n**In one sentence:** Records are sent later.\n";
const write = async (x: Web, name: string, text: string): Promise<void> => {
  assert.equal((await x.act("start", name)).status, 200);
  const r = await x.act("text", name, { options: { text }, read: await x.digest(name) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
};
const approve = async (x: Web, name: string): Promise<Any> => {
  const c = (await x.get(`/concepts/check?name=${name}`)).body;
  const r = await x.act("approve", name, { options: { digest: c.digest }, read: c.read });
  assert.equal(r.status, 200, JSON.stringify([r.body, c.findings]));
  return r.body.done;
};

test("a concept is begun, written, checked and approved on the screen, and the terminal says the same", () => web(async (x) => {
  assert.deepEqual((await x.get("/concepts")).body.concepts, []);
  assert.equal((await x.get("/concepts/draft?name=sync")).status, 404);
  await write(x, "sync", PAGE);
  const draft = (await x.get("/concepts/draft?name=sync")).body;
  assert.equal(statSync(draft.path).mode & 0o077, 0, "only its author can read the file");
  assert.deepEqual(draft.parts.map((p: Any) => [p.kind, p.id, p.origin?.[0]]), [["paragraph", "i1", "from you (zsolt)"], ["heading", undefined, undefined], ["item", "i2", "from you (zsolt)"], ["said", undefined, undefined]]);
  assert.deepEqual((await x.get("/concepts")).body.map, null, "a private draft is not on the map");
  const set = (await x.get("/concepts")).body.concepts;
  assert.deepEqual([set[0].status, set[0].title], ["draft, yours alone", "Sync"]);

  const c = (await x.get("/concepts/check?name=sync")).body;
  assert.deepEqual([c.version, c.from, c.findings.filter((f: Any) => f.stops), c.changes.length], [1, 0, [], 3]);
  assert.equal((await x.act("approve", "sync", { options: { digest: "00000000" }, read: c.read })).body.done.approved, false, "another text than the one that was shown is not approved");
  assert.equal((await approve(x, "sync")).version, 1);
  const now = (await x.get("/concepts")).body, listed = json(await x.cli("list", "--json")).concepts;
  assert.deepEqual(now.concepts.map((r: Any) => [r.name, r.status, r.version, r.owner, r.openQuestions]), listed.map((r: Any) => [r.name, r.status, r.version, r.owner, r.openQuestions]));
  assert.deepEqual([now.map.places.map((p: Any) => p.name), now.lately.map((l: Any) => [l.name, l.version])], [["sync"], [["sync", 1]]]);
  const page = (await x.get("/concepts/page?name=sync")).body;
  assert.deepEqual([page.version, page.approvedBy, page.oneSentence], [1, "human@zsolt", "Records are sent later."]);
}));

test("two places at once: a change made from a text that is there no more saves nothing, and both texts are told", () => web(async (x) => {
  await write(x, "sync", PAGE);
  const { digest, path, text } = (await x.get("/concepts/draft?name=sync")).body;
  writeFileSync(path, text.replace("sent later. ^i1", "sent when there is a signal. ^i1")); // the person's own editor
  for (const [command, options] of [["text", { text: PAGE }], ["share", {}], ["correct", { with: "x" }], ["approve", { digest: "12345678" }]] as const) {
    const r = await x.act(command, "sync", { options, read: digest, ...(command === "correct" ? { words: ["i1"] } : {}) });
    assert.equal(r.status, 409, command);
    assert.match(r.body.now.text, /sent when there is a signal/);
  }
  assert.match(readFileSync(path, "utf8"), /sent when there is a signal/);
  assert.equal((await x.act("text", "sync", { options: { text: PAGE } })).status, 409, "one that does not say what it was made from");
  const both = await Promise.all(["One.", "Two."].map(async (t) => x.act("text", "sync", { options: { text: `# Sync\n\n${t}\n` }, read: await x.digest("sync") })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "of two at the same moment one is told");
}));

test("named commands only, with their own options, behind the secret in the header", () => web(async (x) => {
  for (const command of ["setup", "talk", "edit", "show", "constructor", "__proto__", "approve; rm", ""]) assert.equal((await x.act(command, "sync")).status, 400, command);
  for (const options of [{ store: "/tmp" }, { "host-dir": "/tmp" }, { from: "/etc/hosts" }, { by: "ana" }, { "with-brief": "yes" }, { note: true }]) assert.equal((await x.act("start", "sync", { options })).status, 400, JSON.stringify(options));
  for (const name of ["../x", "Sync", "--store", "doc", ""]) assert.equal((await x.act("start", name)).status, 400, name);
  const body = JSON.stringify({ command: "start", name: "sync" });
  assert.equal((await x.raw("/concepts/act", { method: "POST", headers: { cookie: `kiln_secret=${SECRET}` }, body })).status, 403, "a cookie goes along by itself");
  assert.equal((await x.raw(`/concepts/act?secret=${SECRET}`, { method: "POST", body })).status, 403);
  assert.equal((await x.raw("/concepts/session?name=sync", {})).status, 403);
  assert.equal((await x.raw("/concepts/draft?name=sync", { headers: { "x-kiln-secret": SECRET, origin: "http://elsewhere.example" } })).status, 403);
  assert.equal((await x.raw("/concepts/act", { method: "POST", headers: { "x-kiln-secret": SECRET }, body: "{" })).status, 400);
  const none = await x.act("share", "sync");
  assert.deepEqual([none.status, none.body.error], [404, 'you have no open draft of "sync"']);
}));

const SOURCE = 'flowchart TB\n  a["Capture"] --> b["Sync"]';
test("a message is answered while the page looks on; a suggested picture is changed as text and comes into the draft", () => {
  let go = (): void => {}; const wait = new Promise<void>((r) => { go = r; });
  return web(async (x) => { try {
    await write(x, "sync", PAGE);
    const factory = `${x.w.config}/factories/alpha.yaml`, chosen = readFileSync(factory, "utf8");
    writeFileSync(factory, "name: alpha\n");
    const none = await x.act("say", "sync", { words: ["Draw it."] });
    assert.deepEqual([none.status, /setup/.test(none.body.error)], [422, false], "nobody has said yet what may leave this machine; what to type is not told");
    assert.ok((await x.get("/concepts/session?name=sync")).body.notChosen);
    const told = (await x.get("/concepts/session?name=sync")).body.setup as string;
    assert.equal(told, `kiln concept setup --store ${x.w.storeDir} --host-dir ${x.w.host} --config-dir ${x.w.config}`);
    const ran = await kiln([...told.split(" ").slice(1), "--local", "--research", "off", "--yes"]);
    assert.doesNotMatch(ran.stderr, /another bench|--host-dir|Usage/, "the command that the page shows is whole: it comes to this factory and bench"); // this made-up configuration itself is not one that setup would change
    writeFileSync(factory, chosen);
    assert.equal((await x.act("say", "sync", { words: ["Draw how it fits together."] })).status, 202);
    const s = (await x.get("/concepts/session?name=sync")).body;
    assert.deepEqual([s.running, s.messages.at(-1).text, s.working.task], ["say", "Draw how it fits together.", "talk"]);
    assert.equal((await x.act("say", "sync", { words: ["And?"] })).status, 422, "one at a time");
    go();
    const d = await until(async () => { const y = (await x.get("/concepts/draft?name=sync")).body; return y.suggestions.length > 0 && y; });
    const [p] = d.suggestions;
    assert.deepEqual([p.op, p.picture.kind, p.picture.words, p.picture.scene.items.length > 0], ["add", "system", ["Capture → Sync"], true]);
    const drawn = await x.raw("/concepts/picture", { method: "POST", headers: { "x-kiln-secret": SECRET }, body: JSON.stringify({ kind: "system", source: `${SOURCE}\n  click a "https://x.example"`, sentence: "x" }) });
    assert.equal(((await drawn.json()) as Any).fault.line, 3);
    const e = await x.act("picture", "sync", { options: { suggestion: String(p.n), source: SOURCE.replace("Sync", "Send"), sentence: "First the one." }, read: d.digest });
    assert.equal(e.status, 200, JSON.stringify(e.body));
    const after = (await x.get("/concepts/draft?name=sync")).body, pic = after.parts.find((y: Any) => y.picture);
    assert.deepEqual([after.suggestions.length, pic.id, pic.picture.words, pic.picture.sentence, pic.origin], [0, e.body.done.idea, ["Capture → Send"], "First the one.", ["suggested, accepted by zsolt"]]);
    assert.equal((await x.act("picture", "sync", { options: { idea: pic.id, source: "a\n```\n# b", sentence: "x" }, read: after.digest })).status, 422);
    await until(async () => (await x.get("/concepts/session?name=sync")).body.running === null);
    assert.equal((await x.act("forget", "sync", { options: { yes: true } })).status, 200);
    assert.deepEqual((await x.get("/concepts/session?name=sync")).body.messages, []);
  } finally { go(); } }, async (i) => { await wait; return reply(i, [JSON.stringify({ say: "Here.", proposals: [{ op: "picture", kind: "system", source: SOURCE, sentence: "First one, then the other.", section: "How it works" }] })]); });
});

test("from an idea to its requirement, row and feature, and back; the PRD with what is not covered; what changed between two versions", () => web(async (x) => {
  await write(x, "sync", PAGE); await approve(x, "sync");
  await write(x, "vision", `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one sentence:** Inspections go on.\n`); await approve(x, "vision");
  await write(x, "prd", "# PRD\n\n## Goals\n\n- Inspections go on, as the [[vision]] says.\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **SYNC** (Must) Sends later. → [[sync]]\n- **SYNC** (Could) Sends at night. → [[sync]]\n\n**In one sentence:** Sends.\n"); await approve(x, "prd");
  assert.equal((await editRoadmapRow(x.f.commands, x.w.storeDir, "one", { short: "Send later", deps: [], serves: ["SYNC-1"] }, "human@zsolt")).status, "applied");
  await x.f.walks.admit("a", "one", PLAIN);
  const gate = (await x.f.walks.next("one")).openGate!;
  assert.equal((await x.f.gates.submit(gate.gateId, "m", await mkMove(x.f, gate, { admit: {}, decidedBy: "human@zsolt" }))).status, "committed");
  await x.f.walks.next("one", gate.gateId);
  const prd = (await x.get("/concepts/prd")).body;
  assert.deepEqual(prd.requirements.map((r: Any) => [r.id, r.priority, r.title, r.rows.map((y: Any) => [y.short, y.feature?.status])]), [["SYNC-1", "Must", "Sync", [["Send later", "in progress"]]], ["SYNC-2", "Could", "Sync", []]]);
  const t = (await x.get("/concepts/trace?name=sync")).body;
  assert.deepEqual([t.requirements[0].text.includes("Sends later"), t.requirements[0].rows[0].feature.version], [true, 1]);
  const back = (await x.get("/concepts/trace?feature=one")).body;
  assert.deepEqual([back.short, back.requirements, back.files], ["Send later", [{ id: "SYNC-1", priority: "Must", conceptId: "sync" }], []]);
  assert.equal((await x.get("/concepts/trace?feature=nowhere")).status, 404);

  await x.act("start", "sync");
  const d = (await x.get("/concepts/draft?name=sync")).body;
  await x.act("text", "sync", { options: { text: d.text.replace("sent later. ^i1", "sent when there is a signal. ^i1") }, read: d.digest });
  const c = (await x.get("/concepts/check?name=sync")).body;
  assert.equal((await x.get("/concepts/draft?name=sync")).body.parts[0].worded, undefined, "one's own words, changed by oneself");
  assert.deepEqual([c.changes.map((y: Any) => [y.what, y.id]), c.touches.inProgress, c.touches.requirements], [[["changed", "i1"]], ["one"], ["SYNC-1", "SYNC-2"]]);
  await approve(x, "sync");
  const v = (await x.get("/concepts/versions?name=sync")).body;
  assert.deepEqual([v.from, v.to, v.changes.map((y: Any) => y.what)], [1, 2, ["changed"]]);
  assert.equal((await x.get("/concepts/versions?name=sync&from=7")).status, 404);
  assert.equal((await x.get("/concepts/page?name=sync&version=1")).body.version, 1);
  assert.equal((await x.act("defer", "", { words: ["SYNC-2"], options: { reason: "later" } })).status, 200);
  assert.equal((await x.get("/concepts/prd")).body.requirements[1].state, "deferred");
  assert.equal((await x.act("decline", "")).status, 200, "r61: the page can say that no set is wanted");
}));

test("everything a page holds is shown, what is no idea too; what changed is told by words, and in a source by lines", () => {
  const text = "# T\n\nOne. ^i1\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nx = 1\n```\n\n## H\n\n- item ^i2\n\n**In one sentence:** x\n";
  assert.deepEqual(partsOf(text).map((p) => [p.kind, p.text || p.rows]), [["paragraph", "One."], ["table", [["a", "b"], ["1", "2"]]], ["code", "x = 1"], ["heading", "H"], ["item", "item"], ["said", "**In one sentence:** x"]]);
  assert.deepEqual(pieces("a b c", "a x c"), [{ t: "same", text: "a " }, { t: "gone", text: "b" }, { t: "new", text: "x" }, { t: "same", text: " c" }]);
  const p = (s: string) => `# T\n\n\`\`\`mermaid\n${s}\n\`\`\`\n**Picture:** Same. ^i1\n`;
  const { changes, same } = changesBetween(p("flowchart TB\n  a --> b"), p("flowchart TB\n  a --> c"));
  assert.deepEqual([changes[0].lines, changes[0].words, same], [[{ t: "same", text: "flowchart TB" }, { t: "gone", text: "  a --> b" }, { t: "new", text: "  a --> c" }], [{ t: "same", text: "Same." }], 0]);
  assert.deepEqual(partsOf("# T\n\nOne. ^i1\n", [{ id: "i1", origins: [{ kind: "you", by: "human@ana" }], assumption: false, wording: { by: "human@ana", changedBy: "human@zsolt" } }]).map((y) => [y.origin, y.worded]), [[["from you (ana)"], "reworded by zsolt"]], "whose idea it is, and who worded it");
});

test("a draft that somebody shared waits for a person and can be read; what is private waits for nobody", () => web(async (x) => {
  const waiting = async () => (await x.f.needs()).filter((n) => n.conceptId !== undefined);
  await write(x, "sync", PAGE);
  assert.deepEqual([await waiting(), (await x.get("/concepts/page?name=sync&shared=1")).status], [[], 404]);
  assert.equal((await x.act("share", "sync", { read: await x.digest("sync") })).status, 200);
  assert.deepEqual((await waiting()).map((n) => [n.section, n.conceptId, n.headline, n.stakes]), [["waiting-on-you", "sync", "Read and approve a concept: sync, shared as a draft by zsolt", 0]]);
  const d = (await x.get("/concepts/page?name=sync&shared=1")).body;
  assert.deepEqual([d.title, d.shared.by, d.inForce, d.parts[0].text], ["Sync", "human@zsolt", 0, "Records are sent later."]);
  assert.equal((await x.get("/concepts")).body.concepts[0].shared, true);
  await approve(x, "sync");
  assert.deepEqual([await waiting(), (await x.get("/concepts")).body.concepts[0].shared], [[], false]);
}));

// r56 T042 (FR-005)
test("a concept's link to an ordinary page of the knowledge base says which page it is", () => web(async (x) => {
  const wiki = join(x.w.root, "wiki"); mkdirSync(join(wiki, "pages"), { recursive: true }); writeFileSync(join(wiki, "pages", "retry-policy.md"), "# Retry policy\n\nThree times.\n");
  await write(x, "sync", PAGE.replace("Records are sent later.\n\n##", "Records are sent later, as [[retry-policy]] says.\n\n##")); await approve(x, "sync");
  const to = (await x.get("/concepts/page?name=sync")).body.to;
  assert.deepEqual(to.find((l: Any) => l.link === "retry-policy"), { link: "retry-policy", name: null, title: "Retry policy", page: "retry-policy" });
}));

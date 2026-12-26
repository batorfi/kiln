// r61 T063, T065 (FR-053, FR-054, research R14): Explore in the browser. Every act is done once on a prepared repository, which is the same afterwards. No model but a played one, nothing outside a temporary folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TurnInput } from "#durable/types.ts";
import { showRecord } from "#durable/record/tools.ts";
import { fingerprint } from "../../explore/tests/support/fingerprint.ts";
import { commitAll, gitIn, played, PRICES, put, SHOP, sourceWith, withWorld, type World } from "../../explore/tests/support/world.ts";
import type { Files } from "../../scan/tests/support/repo.ts";
import { ExploreService, withoutCommands } from "../src/explore-service.ts";
import { PlaceService } from "../src/place-service.ts";
import { playedZed, type PlayedZed } from "./support/editor.ts";

const good = (i: TurnInput): unknown => ({ answer: "In price.py.", claims: [{ text: "Above the limit ten percent go off.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }] });
interface At { w: World; s: ExploreService; p: PlaceService; zed: PlayedZed; act(a: object): Promise<any>; sure(a: object): Promise<{ said: any; done: any }>; one(): Promise<any>; until(what: string): Promise<any>; ended(id: string): Promise<any> }
async function room(files: Files, run: (x: At) => Promise<void>, o: { answer?: (i: TurnInput) => unknown; open?: boolean } = {}): Promise<void> {
  await withWorld(files, async (w) => {
    const zed = playedZed(w.root), p = new PlaceService({ hostDir: w.home.hostDir, me: () => "human@ana", zed: () => zed.command }), s = new ExploreService({ places: p, hostDir: w.home.hostDir, configDir: join(w.root, "no-config"), me: () => "human@ana", changed: () => {}, model: async () => played(() => "", { answer: o.answer ?? good }), installed: () => ["played:1"] });
    const act = (a: object): Promise<any> => s.act(a as never), wait = async (ready: () => Promise<any>): Promise<any> => { for (let n = 0; n < 1200; n++) { const r = await ready(); if (r) return r; await new Promise((r2) => setTimeout(r2, 50)); } throw new Error("it did not end"); };
    const x: At = { w, s, p, zed, act, sure: async (a) => { const p = await act(a); assert.ok(p.seen && p.digest, `it is said first: ${JSON.stringify(p)}`); return { said: p.seen, done: await act({ ...a, confirmed: p.digest }) }; }, one: () => s.one("shop") as Promise<any>,
      until: (what) => wait(async () => { const j = (await x.one()).work.find((k: any) => k.what === what); return j && j.state !== "running" ? j : null; }), ended: (id) => wait(async () => { const q: any = await s.question(id); return q.waits ? null : q; }) };
    if (o.open !== false) { await x.sure({ act: "open", repository: w.repo }); await wait(async () => ((await s.list()) as any).spaces.some((r: any) => r.name === "shop" && r.state !== "opening") && !((await s.list()) as any).opening.length); }
    await run(x);
  });
}
const no = (status: number, words: RegExp) => (e: any): true => { assert.equal(e.status, status, e.message); assert.match(e.message, words); return true; };
const read = async (x: At): Promise<void> => { await x.act({ act: "scan", space: "shop", alone: true }); const j = await x.until("scan"); assert.equal(j.state, "done", j.said); };

test("from a folder to a map, hot spots, what enters, and a page, and each fact leads to its lines in the code", () => room(SHOP, async (x) => {
  assert.deepEqual((await x.s.list() as any).spaces.map((r: any) => [r.name, r.state]), [["shop", "not read"]]);
  await assert.rejects(x.s.map("shop"), no(409, /has not read this repository yet/));
  assert.ok((await x.one()).scan.estimateMs > 0, "how long it takes is said before it starts");
  await read(x); const one = await x.one(); assert.deepEqual([one.scan.state, one.behind, one.scanned.modules, one.tests.commands.length > 0, one.tests.ran], ["done", 0, one.scanned.modules, true, null]);
  const m = await x.s.map("shop") as any, orders = m.modules.find((k: any) => k.id === "orders"); const at = orders.uses[0].at; assert.deepEqual([orders.uses.length, orders.uses[0].module, orders.uses[0].tests, at.file, at.from, at.to, at.copy], [1, "prices", false, "packages/orders/index.js", 1, 1, "own"]); assert.deepEqual(m.modules.find((k: any) => k.id === "prices").usedBy, ["orders"]);
  const p = await x.p.lines(at.seal) as any; assert.equal(p.lines[0], 'import { price } from "prices";'); assert.equal((await x.p.open(at.seal)).state, "opened"); assert.deepEqual(x.zed.starts(), [[x.w.repo, join(x.w.repo, "packages/orders/index.js") + ":1"]], "in the person's own copy, not in KILN's");
  const about = await x.s.module("shop", "orders") as any; assert.equal(about.page, "codebase/modules/orders"); const page = await x.s.page("shop", about.page) as any; assert.ok(page.parts.length > 0); assert.ok(((await x.s.page("shop", "")) as any).pages.length > 3);
  assert.deepEqual((await x.s.hot("shop") as any).failed, null); assert.ok(Array.isArray((await x.s.enters("shop") as any).entries));
}));
test("a question is answered with its places, stays private until it is kept, and is forgotten after a second yes", () => room(PRICES, async (x) => {
  await read(x); const r = await x.act({ act: "ask", space: "shop", question: "Where is the discount?" }); assert.match(r.id, /^q-[0-9a-f]{6}$/); const q = await x.ended(r.id);
  assert.deepEqual([q.word, q.answer.says, q.answer.claims.map((c: any) => [c.text, c.sure, c.places[0].file])], ["answered", "In price.py.", [["Above the limit ten percent go off.", true, "src/orders/price.py"]]]);
  const c = q.answer.claims[0].places[0], p = await x.p.lines(c.seal) as any; assert.ok(p.lines.some((l: string) => l.includes("def apply_discount"))); assert.doesNotMatch(p.lines.join("\n"), /zebra/, "a secret is taken out of what is shown");
  assert.equal((await x.s.page("shop", "") as any).pages.some((k: any) => k.answer), false);
  const k = await x.act({ act: "keep", question: r.id }); assert.equal(k.already, false); const page = await x.s.page("shop", k.page) as any; assert.ok(page.parts.length > 0); const named = Object.keys(page.places); assert.ok(named.some((n) => n.startsWith("src/orders/price.py:")) && JSON.stringify(page.parts).includes(`\`${named.find((n) => n.startsWith("src/orders/price.py:"))}\``), "a kept answer names its places, and they open too");
  const f = await x.act({ act: "correct", space: "shop", page: k.page, replaces: "Above the limit ten percent go off.", text: "Above the limit twelve percent go off." }); assert.equal(f.already, false); assert.match(JSON.stringify((await x.s.page("shop", k.page) as any).parts), /twelve percent/);
  await assert.rejects(x.act({ act: "correct", space: "shop", page: k.page, replaces: "It rains.", text: "no" }), no(422, /does not say/));
  const g = await x.sure({ act: "forget", question: r.id }); assert.match(g.said.says.join(" "), /cannot be undone.*page that was kept stays/); assert.deepEqual((await x.s.questions("shop") as any).questions, []); assert.ok(((await x.s.page("shop", k.page)) as any).parts.length > 0);
  assert.doesNotMatch(JSON.stringify(await showRecord(join(x.w.home.home, "shop", "store"))), /Where is the discount/, "the record does not say what was asked");
}));
test("something is followed through the code; more than one start is no guess, and without an answer the calls that KILN found still stand there", () => room(PRICES, async (x) => {
  await read(x); await assert.rejects(x.act({ act: "trace", space: "shop", from: "nothing at all" }), (e: any) => { assert.equal(e.status, 422); assert.doesNotMatch(e.message, /kiln explore/); return true; });
  const r = await x.act({ act: "trace", space: "shop", from: "src/orders/checkout.py:4" }), q = await x.ended(r.id); assert.equal(q.mode, "trace"); assert.match(q.why, /./); assert.deepEqual(q.alone.steps.map((s: any) => s.name).sort(), ["add_tax", "apply_discount", "checkout"]); assert.ok(q.alone.picture.scene.items.length > 3, "it is drawn");
}, { answer: () => { throw Object.assign(new Error("no"), { name: "ModelUnavailableError" }); } }));
test("a question that is being answered can be stopped", () => room(PRICES, async (x) => {
  await read(x); const r = await x.act({ act: "ask", space: "shop", question: "Where is the discount?" }); assert.equal((await x.s.question(r.id) as any).waits, true); await x.act({ act: "stop", question: r.id }); assert.equal((await x.ended(r.id)).word, "stopped");
}, { answer: (i) => new Promise((_, bad) => i.signal!.addEventListener("abort", () => bad(new Error("aborted")))) }));
test("the tests of the repository run after a yes to exactly these commands, in a copy that is gone afterwards", () => room({ ...SHOP, "package.json": '{ "name": "shop", "workspaces": ["packages/*"], "scripts": { "test": "node packages/orders/run.mjs" } }\n', "packages/orders/run.mjs": 'import { writeFileSync } from "node:fs"; writeFileSync("ran-here", process.cwd());\n' }, async (x) => {
  await read(x); const before = fingerprint(x.w.repo), a = { act: "tests", space: "shop" }, p = await x.act(a); assert.deepEqual(p.seen.commands, (await x.one()).tests.commands); assert.match(p.seen.says.join(" "), /runs as you/); assert.equal((await x.one()).tests.ran, null, "asking runs nothing");
  await assert.rejects(x.act({ ...a, setup: "node -e 1", confirmed: p.digest }), no(409, /something else now/)); await assert.rejects(x.act({ ...a, commands: ["rm -rf /"] }), no(400, /that KILN found/)); await assert.rejects(x.act({ ...a, env: "NOT_SET_ANYWHERE" }), no(422, /no variable/));
  await x.act({ ...a, confirmed: p.digest }); const j = await x.until("tests"); assert.equal(j.state, "done", j.said); assert.deepEqual((await x.one()).tests.ran.tests.map((t: any) => t.status), ["passing"]); assert.deepEqual(fingerprint(x.w.repo), before); assert.equal(existsSync(join(x.w.repo, "ran-here")), false);
}));
test("a question that comes while the tests still run is refused in words, and can be asked afterwards", () => room({ ...PRICES, "package.json": '{ "name": "shop", "scripts": { "test": "node -e \\"setTimeout(()=>{},1500)\\"" } }' }, async (x) => {
  await read(x); const a = { act: "tests", space: "shop" }, p = await x.act(a); await x.act({ ...a, confirmed: p.digest }); await assert.rejects(x.act({ act: "ask", space: "shop", question: "Where is the discount?" }), (e: any) => e.status === 409 && /such as its tests.*was not asked/.test(e.message));
  for (let i = 0; i < 200 && !(await x.one()).tests.ran; i++) await new Promise((r) => setTimeout(r, 100)); const r = await x.act({ act: "ask", space: "shop", question: "Where is the discount?" }); assert.equal((await x.ended(r.id)).word, "answered");
}));
test("a model that runs elsewhere reads nothing before a second yes, and that yes is in the record", () => room(SHOP, async (x) => {
  const config = join(x.w.root, "no-config"); for (const [f, t] of Object.entries({ "providers/ollama-local.yaml": "type: ollama\nendpoint: http://127.0.0.1:9\nresidency: managed-by-kiln\nlocality: local\n", "providers/far.yaml": "type: anthropic\nlocality: remote\ncredentials: env:NOT_SET_ANYWHERE\ndata_handling:\n  training: false\n  retention_days: 30\n  region: eu\n", "models.yaml": '- id: far-model\n  provider: far\n  family: far\n  version: "1"\n  tier: standard\n' })) { mkdirSync(join(config, f, ".."), { recursive: true }); writeFileSync(join(config, f), t); }
  assert.deepEqual((await x.s.models("shop") as any).elsewhere.map((m: any) => m.id), ["far-model"]); const p = await x.act({ act: "model", space: "shop", model: "far-model" }); assert.match(p.seen.says.join(" "), /receives your question/); assert.match(p.seen.model.place, /far.*30 days/); assert.equal((await x.one()).model, null);
  await x.act({ act: "model", space: "shop", model: "far-model", confirmed: p.digest }); assert.equal((await x.one()).model.left, true); assert.deepEqual((await showRecord(join(x.w.home.home, "shop", "store"))).filter((e) => e.type === "explore.model-allowed").map((e) => e.actor), ["human@ana"]);
  await read(x); const q = await x.act({ act: "ask", space: "shop", question: "What costs tea?" }); assert.ok(q.seen.model.left, "each question says it again"); assert.deepEqual((await x.s.questions("shop") as any).questions, []); assert.ok((await x.act({ act: "scan", space: "shop" })).seen.model.left);
}));
test("nothing that Explore does changes the repository, down to its times and links; a space goes after a second yes, and its pages can stay", () => room(PRICES, async (x) => {
  put(x.w.repo, { "open-work.txt": "x\n" }); gitIn(x.w.repo, "status"); const before = fingerprint(x.w.repo), same = (what: string): void => assert.deepEqual(fingerprint(x.w.repo), before, `after ${what}`);
  await x.sure({ act: "open", repository: join(x.w.repo, "src") }).then(({ said }) => assert.match(said.says.join(" "), /1 file in it is not committed/)); for (let n = 0; n < 200 && !(await x.s.list() as any).spaces.some((r: any) => r.state === "not read"); n++) await new Promise((r) => setTimeout(r, 50)); same("opening");
  await read(x); same("reading"); const r = await x.act({ act: "ask", space: "shop", question: "Where is the discount?" }); await x.ended(r.id); same("asking"); const t = await x.act({ act: "trace", space: "shop", from: "src/orders/checkout.py:4" }); await x.ended(t.id); same("following");
  const k = await x.act({ act: "keep", question: r.id }); same("keeping"); await x.act({ act: "correct", space: "shop", page: k.page, replaces: "Above the limit ten percent go off.", text: "Twelve." }); same("correcting"); for (const see of [x.s.map("shop"), x.s.hot("shop"), x.s.enters("shop"), x.one(), x.s.list(), x.s.page("shop", "")]) await see; same("looking"); await x.sure({ act: "forget-all", space: "shop" }); same("forgetting");
  const gone = await x.sure({ act: "remove", space: "shop", keep: true }); assert.match(gone.said.says.join(" "), /is not touched/); same("removing"); assert.ok(existsSync(join(gone.done.kept, "pages"))); assert.deepEqual((await x.s.list() as any).spaces, []);
}, { open: false }));
test("a request that names a person, a wrong folder or something KILN does not know is refused in words without a command", () => room(SHOP, async (x) => {
  await assert.rejects(x.act({ act: "open", repository: "shop" }), no(400, /whole path/)); await assert.rejects(x.act({ act: "open", repository: join(x.w.root, "nowhere") }), no(422, /there is no folder/)); await assert.rejects(x.act({ act: "open", repository: x.w.root }), no(422, /not in a git repository/));
  const p = await x.act({ act: "open", repository: x.w.repo }); await assert.rejects(x.act({ act: "open", repository: x.w.repo, confirmed: p.digest }), (e: any) => { assert.match(e.message, /already has a space/); assert.doesNotMatch(e.message, /kiln /); return true; });
  await assert.rejects(x.act({ act: "scan", space: "shop", by: "x" }), no(400, /does not know by/)); await assert.rejects(x.act({ act: "scan", space: "other" }), no(404, /not there any more/)); await assert.rejects(x.act({ act: "dance" }), no(400, /does not know/)); await assert.rejects(x.act({ act: "ask", space: "shop", question: "Who is the worst developer?" }), no(422, /does not rate/));
  for (const [said, plain] of [["there is no space. Open one: kiln explore open <repository>", "there is no space."], ["nothing is known yet: kiln explore scan shop", "nothing is known yet"], ["you have no question \"q\". All of them: kiln explore questions", "you have no question \"q\"."]] as const) assert.equal(withoutCommands(said), plain);
  put(x.w.repo, { "new.md": "new\n" }); commitAll(x.w.repo, "second"); await read(x); assert.equal((await x.one()).behind, 0);
}));

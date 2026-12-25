// r54 T034 to T036 (FR-030 to FR-034, SC-005): one fed item goes to the team, as it was shown, signed, and nothing else there changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listBench } from "#team/bench.ts";
import { runGit } from "../../bench/tests/support/spike.ts";
import { benchScreen, everSaid, twoBenches, type Bench } from "./support/bench-shops.ts";
import { SECRET } from "./support/bench-web.ts";
import { feedWeb } from "./support/feed-web.ts";

const KEY = ["AKIA", "Z7Q2M4X9", "K1T8W3PD"].join(""), look = (b: Bench) => b.ok("team", "shared", "--look");
const feed = async (b: Bench, text: string): Promise<string> => (await b.data("feed", "capture", "--text", text)).id;
const share = (b: Bench, id: string, ...a: string[]): string[] => ["feed", "share", "--id", id, "--store", b.s.w.storeDir, ...a];
/** Every file of the team space with its content, but for what members shared. */
const rest = (space: string): string => runGit(space, "ls-tree", "-r", "HEAD").split("\n").filter((l) => !l.includes("\tbench/shared/")).join("\n");

test("shown first, letter for letter, then signed; the other member reads it, and the team's roadmap, knowledge, claims and rules are the same", () => twoBenches(async ({ ann, ben, remote }) => {
  const secretly = await feed(ann, "the marmot sleeps under the stairs"), id = await feed(ann, "---\norigins: [measured]\n---\nStreaming large files\n\nWorth a look before we choose a format."), before = rest(ann.s.space);
  const shown = await ann.no(/Nothing was sent\. To agree: --yes/, ...share(ann, id)); assert.match(shown, /This is what leaves:[\s\S]*Streaming large files[\s\S]*Worth a look[\s\S]*No secret was found, and nothing restricted[\s\S]*signed by you \(ann\)[\s\S]*You cannot take it back completely/);
  assert.equal(existsSync(join(ann.s.space, "bench", "shared")), false);
  const sent = await ann.data(...share(ann, id, "--yes")); assert.equal(sent.arrived, true); assert.match(sent.id, /^ann--f-[0-9a-f]{10}$/); assert.ok(!sent.id.includes(id));
  await look(ben); assert.match(await ben.ok("team", "shared"), /from their Feed/); const read = await ben.ok("team", "shared", sent.id); assert.match(read, /Shared by ann[\s\S]*origins: \[measured\][\s\S]*Worth a look/, "what somebody fed is words, and no label");
  assert.equal(rest(ann.s.space), before); assert.equal(rest(ben.s.space), before);
  for (const at of [remote, ben.s.space]) { const all = everSaid(at); assert.ok(all.includes("Worth a look")); assert.ok(!all.includes("marmot")); assert.ok(!all.includes(id) && !all.includes(secretly)); }
  for (const b of [ann, ben]) assert.doesNotMatch(readFileSync(join(b.s.w.host, "events.jsonl"), "utf8"), /Worth a look|Streaming/);
  assert.match(readFileSync(join(ann.s.w.host, "events.jsonl"), "utf8"), new RegExp(`"feed\\.shared".*"actor":"human@ann".*"itemId":"${id}","version":1`));
  await ann.no(/the team has it already/, ...share(ann, id, "--yes"));
  const item = await ann.data("feed", "item", "--id", id); assert.equal(item.shared.version, 1); assert.equal(item.standing, "unsorted", "sharing is no place of the item"); assert.deepEqual(item.trail, []);
  const c = (await ben.data("candidate", "propose", "--name", "Fast exports", "--sentence", "In seconds.", "--yes")).id; await ben.no(/that is no evidence/, "candidate", "evidence", c, "--shared", sent.id, "--yes"); assert.equal((await ben.data("candidate", "show", c)).readiness.word, "unknown");
}));

test("what may hold a secret, repeats a restricted page or is a file does not go; and one that its owner looked at does", () => twoBenches(async ({ ann }) => {
  const secret = await feed(ann, `one\ntwo\nid ${KEY}`); await ann.no(/not shared\. Line 3 looks like a secret/, ...share(ann, secret, "--yes")); await ann.ok("feed", "clear", "--id", secret); assert.match(await ann.no(/To agree/, ...share(ann, secret)), /one\ntwo/);
  const hex = await feed(ann, `password = ${"9f3c1a7be24d5806c1f7a9d2be03457f"}`); await ann.no(/Line 1 looks like a secret/, ...share(ann, hex, "--yes")); await ann.ok("feed", "clear", "--id", hex);
  ann.page("closed", "---\nrestricted: true\n---\n# Closed\n\nThe heron contract ends in May, and the other side does not know that we will not go on with it.\n");
  await ann.no(/holds words of "closed", which is restricted/, ...share(ann, await feed(ann, "I read: the *other side* does not know that we will not go on with it. So?"), "--yes")); await ann.no(/restricted/, ...share(ann, await feed(ann, "---\nrestricted: true\n---\n# Mine"), "--yes"));
  assert.match(await ann.no(/To agree/, ...share(ann, await feed(ann, "The other side does not answer."))), /does not answer/);
  for (const [name, bytes, why] of [["a.png", Buffer.from([0x89, 0x50, 0, 1]), /a picture/], ["b.pdf", Buffer.from("%PDF-1.7 \0"), /a file/], ["c.mp3", Buffer.from("ID3\0"), /a recording/]] as const) { const p = join(ann.s.w.root, name); writeFileSync(p, bytes); await ann.no(why, ...share(ann, (await ann.data("feed", "capture", "--file", p)).id, "--yes")); }
  assert.ok(!everSaid(ann.s.space).includes(KEY)); assert.ok(!everSaid(ann.s.space).includes("heron")); assert.deepEqual(listBench(ann.s.space, "shared"), []);
}));

test("the team cannot be reached: it is signed and kept, and leaves with the next exchange", () => twoBenches(async ({ ann, ben, remote }) => {
  const id = await feed(ann, "A thought for later"); renameSync(remote, `${remote}-away`);
  assert.match(await ann.ok(...share(ann, id, "--yes")), /Signed and ready\. It leaves with the next exchange/); renameSync(`${remote}-away`, remote);
  await look(ben); assert.doesNotMatch(await ben.ok("team", "shared"), /A thought/); await ann.ok("team", "publish"); await look(ben); assert.match(await ben.ok("team", "shared"), /A thought for later/);
}));

test("a kind that this KILN does not know is not shown, and the others are", () => twoBenches(async ({ ann, ben }) => {
  const sent = await ann.data(...share(ann, await feed(ann, "Known"), "--yes")), name = sent.id as string; await look(ben);
  const dir = join(ben.s.space, "bench", "shared"), x = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8")); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "ann--f-later.json"), JSON.stringify({ ...x, id: "f-later", kind: "of a later KILN" }));
  assert.deepEqual(listBench(ben.s.space, "shared").map((s) => s.id), [x.id]); assert.match(await ben.ok("team", "shared"), /Known/);
}));

test("on the page: the same two steps, a secret by its line, and the other member feeds it to their own KILN", () => twoBenches(async ({ ann, ben }) => {
  const id = await feed(ann, "Streaming large files"), secret = await feed(ann, `one\nid ${KEY}`); let name = "";
  const on = (b: Bench, go: (x: { act(command: string, fields: object): Promise<{ status: number; body: any }>; get(path: string): Promise<any>; post(path: string, body: object): Promise<any> }) => Promise<void>) => benchScreen(b, async ({ origin, get }) => {
    const headers = { "x-kiln-secret": SECRET, "content-type": "application/json" }, send = async (path: string, body: object) => { const r = await fetch(origin + path, { method: "POST", headers, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as any }; };
    await go({ get, act: (command, fields) => send("/feed/act", { command, ...fields }), post: async (p, b_) => (await send(p, b_)).body });
  });
  await on(ann, async (x) => {
    assert.deepEqual((await x.get(`/feed/item?id=${id}`)).sharing, { team: true, shared: null, no: null });
    const first = (await x.act("share", { id })).body.done; assert.deepEqual([first.seen.title, first.seen.text, first.seen.by, first.seen.version], ["Streaming large files", "Streaming large files\n", "ann", 1]); assert.equal((await x.act("share", { id, confirmed: "0".repeat(16) })).status, 409);
    assert.deepEqual(listBench(ann.s.space, "shared"), []); const done = (await x.act("share", { id, confirmed: first.digest })).body.done; assert.equal(done.arrived, true); name = done.id; assert.equal((await x.get(`/feed/item?id=${id}`)).sharing.shared.version, 1);
    const no = await x.act("share", { id: secret }); assert.deepEqual([no.status, no.body.secret, no.body.line], [422, true, 2]); assert.ok(!JSON.stringify(no.body).includes(KEY)); assert.equal((await x.act("clear", { id: secret })).status, 200); assert.ok((await x.act("share", { id: secret })).body.done.seen);
  });
  await look(ben);
  await on(ben, async (x) => { const s = await x.get(`/bench/shared?id=${name}`); assert.deepEqual([s.kind, s.labels, s.fed], ["item", "", "Streaming large files\n"]); await x.post("/feed/capture", { text: s.fed, page: "Shared by ann" }); assert.equal((await x.get("/feed")).items[0].origin.page, "Shared by ann"); });
}));

test("who is in no team is not offered it", () => feedWeb(async (x) => {
  const id = await x.feedText("mine"); assert.equal((await x.get(`/feed/item?id=${id}`)).body.sharing.team, false); const no = await x.post("/feed/act", { command: "share", id }); assert.equal(no.status, 422); assert.match(no.body.error, /in no team space/);
  const out = await x.run("feed", "share", "--id", id, "--host-dir", x.w.host, "--config-dir", x.w.config, "--yes"); assert.equal(out.code, 1); assert.match(out.stderr, /in no team space/);
}));

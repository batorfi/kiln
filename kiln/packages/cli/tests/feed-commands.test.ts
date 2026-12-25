// r56 T051 (FR-066): what a person captured arrives in the knowledge base as they captured it. Before, only a line about it did.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { json } from "./support/kiln.ts";
import { withActs, type ActRig } from "./support/acts.ts";

const TEXT = "Leases last thirty seconds.\n\nA second paragraph, with the reason.\n\nA third one.";
const captured = async (r: ActRig, ...a: string[]): Promise<string> => json(await r.run("feed", "capture", ...a, "--by", "human@ana", "--host-dir", r.w.host, "--config-dir", r.w.config, "--json")).id;
const route = (r: ActRig, id: string, by = "human@ana", store = r.w.storeDir) => r.run("feed", "route", "--id", id, "--destination", "knowledge-page", "--by", by, "--host-dir", r.w.host, "--store", store, "--config-dir", r.w.config, "--json");
const trail = async (r: ActRig, id: string): Promise<{ state: string }[]> => json(await r.run("feed", "item", "--id", id, "--host-dir", r.w.host, "--config-dir", r.w.config, "--json")).trail;

test("an item of several paragraphs leaves its whole text as the source", () => withActs(async (r) => {
  const id = await captured(r, "--text", TEXT), t = await route(r, id); assert.equal(t.code, 0, t.stdout + t.stderr); assert.equal(readFileSync(join(r.wiki, `raw/feed-${id}.md`), "utf8"), TEXT); assert.deepEqual((await trail(r, id)).map((x) => x.state), ["active"]);
  assert.deepEqual([(await r.acts.work())[0].name, (await r.acts.work())[0].state], [`feed-${id}`, "done"]); assert.equal(r.acts.fromFeed({ item: id, in: "workshop" }).text, TEXT);
}));
test("what has no text, holds a secret, may not be written or reaches nobody is not marked as sent", () => withActs(async (r) => {
  const picture = join(r.w.root, "a.png"); writeFileSync(picture, Buffer.from([0x89, 0x50, 0, 1, 2])); const pic = await captured(r, "--file", picture), key = ["sk", "live", "4f9aB2cD8eF1gH6jK3mN7pQ5rS0tU"].join("-"), secret = await captured(r, "--text", `one\ntwo\napi_key: ${key}`), good = await captured(r, "--text", TEXT);
  const a = await route(r, pic); assert.equal(a.code, 1); assert.match(json(a).detail, /no text that KILN can read/); const b = await route(r, secret); assert.equal(b.code, 1); assert.match(json(b).detail, /line 3/); assert.ok(!b.stdout.includes(key));
  const c = await route(r, good, "human@ben"); assert.equal(c.code, 1); assert.match(c.stdout, /private to them/); const d = await route(r, good, "human@ana", join(r.w.root, "nowhere")); assert.equal(d.code, 3);
  for (const id of [pic, secret, good]) assert.ok((await trail(r, id)).every((x) => x.state !== "active"), id); assert.equal(r.sent.length, 0); assert.ok(!existsSync(join(r.wiki, "raw")) || readdirSync(join(r.wiki, "raw")).length === 0);
  assert.equal((await route(r, good)).code, 0); // and after a refusal it can still be sent
}));
test("a person who may not write knowledge is told so, and the item waits again", () => withActs(async (r) => {
  const id = await captured(r, "--text", TEXT), t = await route(r, id); assert.equal(t.code, 1); assert.match(t.stdout, /only a Curator/); assert.deepEqual((await trail(r, id)).map((x) => x.state), ["failed"]);
}, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ana\n    roles: [Decider]\n" }));

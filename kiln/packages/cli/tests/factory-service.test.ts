// r61 T043, T044 (FR-030, SC-004): a factory is put on the list and taken off. No file of it is touched, and it is the list of the terminal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import { startSupervisor } from "#server/supervisor/supervisor.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

const names = async (a: any): Promise<string[]> => (await a.get("/frame")).body.factories.map((f: any) => f.id), all = (dir: string): string[] => (readdirSync(dir, { recursive: true }) as string[]).map((f) => `${f} ${statSync(join(dir, f)).size}`).sort();
const made = async (dir: string): Promise<string> => { mkdirSync(dir, { recursive: true }); await (await openAdminWriter(dir)).close(); return dir; };

test("a factory is put on the list, taken off after a second yes, and put back under the name it had. Its files stay", () => workshop((w) => atDoor(w, async (a) => {
  const store = await made(join(w.dir, "orders")), before = all(store); assert.deepEqual(await names(a), ["billing"]);
  const r = await a.post("/factories/act", { act: "add", folder: store, name: "Orders API" }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.id, "orders-api"); assert.deepEqual(await names(a), ["billing", "orders-api"], "the menu shows it at once");
  assert.equal((await a.post("/factories/act", { act: "add", folder: store, name: "Again" })).status, 409); assert.match((await a.post("/factories/act", { act: "add", folder: w.dir, name: "x" })).body.error, /no factory in this folder/);
  const off = await a.sure("/factories/act", { act: "take-off", factory: "orders-api" }); assert.match(off.said.says.join(" "), /files stay where they are/); assert.deepEqual(await names(a), ["billing"]); assert.deepEqual(all(store), before);
  const l = (await a.get("/factories")).body; assert.deepEqual([l.on.length, l.off.map((f: any) => [f.name, f.folder, f.there])], [1, [["Orders API", store, true]]]);
  assert.equal((await a.post("/factories/act", { act: "add", folder: store, name: "Orders" })).body.id, "orders-api"); assert.equal((await a.get("/factories")).body.off.length, 0);
})));
test("one that kiln init made is taken off its own list, and comes back to it", () => workshop((w) => atDoor(w, async (a) => {
  await a.sure("/factories/act", { act: "take-off", factory: "billing" }); assert.deepEqual(await names(a), []); assert.equal((await a.post("/factories/act", { act: "take-off", factory: "billing" })).status, 404);
  assert.equal((await a.post("/factories/act", { act: "add", folder: join(w.configDir, "factories", "billing"), name: "billing" })).body.id, "billing", "the folder above its store is enough"); assert.deepEqual(await names(a), ["billing"]);
  assert.deepEqual(readFileSync(join(w.configDir, "workshop", "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).type), ["workshop.factory-registered", "workshop.factory-retired", "workshop.factory-registered"]);
})));
test("the terminal leaves the same list and the same events", () => workshop(async (w) => {
  const one = join(w.dir, "h1"), two = join(w.dir, "h2"), store = await made(join(w.dir, "orders")); mkdirSync(one); mkdirSync(two); const said = (dir: string) => readFileSync(join(dir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => /^workshop\.factory/.test(e.type)).map(({ type, subject, actor, data }) => ({ type, subject, actor, data }));
  await atDoor({ ...w, hostDir: one, configDir: w.configDir }, async (a) => { assert.equal((await a.post("/factories/act", { act: "add", folder: store, name: "Orders" })).status, 200); await a.sure("/factories/act", { act: "take-off", factory: "orders" }); });
  const s = await startSupervisor({ hostDir: two, repoRoot: w.dir, budgetBytes: 1 }), c = await connect(channelSocketPath(two)); try { await c.registerFactory(store, "Orders"); await c.retireFactory("orders"); } finally { c.close(); await s.close(); }
  assert.deepEqual(said(one), said(two)); assert.equal(said(one).length, 2);
}));
test("a name or a folder that is none is refused, and nobody else can be named", () => workshop((w) => atDoor(w, async (a) => {
  for (const [b, status] of [[{ folder: "orders", name: "x" }, 400], [{ folder: "", name: "x" }, 400], [{ folder: w.dir, name: "" }, 400], [{ folder: w.dir, name: "\u202e" }, 400], [{ folder: w.dir, name: "x", by: "human@mara" }, 400], [{ folder: w.dir, name: "x", id: "y" }, 400]] as const) assert.equal((await a.post("/factories/act", { act: "add", ...b })).status, status, JSON.stringify(b));
})));

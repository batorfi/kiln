// r44 T018 (FR-031, FR-032): allowing another agent, changing that and ending it, at the real front door.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { atClients, recordClient } from "../src/agent-service.ts";
import { changesOf } from "../src/models-and-policy-screen.ts";
import { atDoor, ME, workshop } from "./support/workshop-room.ts";

const events = (hostDir: string): any[] => (existsSync(join(hostDir, "events.jsonl")) ? readFileSync(join(hostDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []).filter((e) => e.type.startsWith("client."));
const CLAUDE = { act: "allow", name: "claude", where: "elsewhere", about: ["factory:billing"] };

test("an agent is allowed only after a second yes, which shows what is held back; then its settings are there, and it stands under Changes with who did it", () => workshop(async (w) => atDoor(w, async (a) => {
  assert.deepEqual((await a.get("/agents")).body, { asked: [], allowed: [], ended: [], things: [{ key: "factory:billing", name: "billing" }] });
  const first = await a.post("/agents/act", CLAUDE); assert.match(first.body.seen.title, /^claude may read what KILN knows about billing/); assert.match(first.body.seen.says.join(" "), /KILN has no say in where the text goes/); assert.ok(first.body.seen.held.includes("everything that looks like a secret"));
  assert.deepEqual([(await a.get("/agents")).body.allowed, events(w.hostDir)], [[], []], "nothing before the yes");
  const did = await a.sure("/agents/act", CLAUDE); assert.equal(did.body.done, "allow"); assert.deepEqual(JSON.parse(did.body.settings.zed).context_servers.kiln.args.slice(1), ["mcp", "--client", "claude", "--host-dir", w.hostDir, "--config-dir", w.configDir]);
  const [line] = (await a.get("/agents")).body.allowed; assert.deepEqual([line.name, line.where, line.about, line.by, line.asked], ["claude", "elsewhere", ["billing"], "anna", 0]);
  assert.deepEqual(events(w.hostDir).map((e) => [e.type, e.actor, e.data]), [["client.allowed", ME, { name: "claude", where: "elsewhere", about: ["factory:billing"] }]]);
  const changes = await changesOf(w.store, w.hostDir) as { title: string; detail: string }[]; assert.ok(changes.some((c) => c.title === "The agent claude" && c.detail === `may ask KILN · by ${ME}`), JSON.stringify(changes));
})));

test("a second agent of the same name is told so, and a person decides; what is allowed can be changed, ended and given again", () => workshop(async (w) => atDoor(w, async (a) => {
  await a.sure("/agents/act", CLAUDE); const again = await a.post("/agents/act", { ...CLAUDE, name: "Claude" }); assert.equal(again.status, 409); assert.match(again.body.error, /another name, or change/);
  await a.sure("/agents/act", { ...CLAUDE, act: "change", where: "here" }); assert.equal((await a.get("/agents/one?name=claude")).body.where, "here");
  assert.equal((await a.post("/agents/act", { act: "end", name: "claude" })).body.done, "end"); assert.equal((await a.post("/agents/act", { act: "end", name: "claude" })).status, 409);
  const now = (await a.get("/agents")).body; assert.deepEqual([now.allowed.length, now.ended.length], [0, 1]); assert.equal((await a.post("/agents/act", { ...CLAUDE, act: "change" })).status, 404);
  await a.sure("/agents/act", CLAUDE); assert.equal((await a.get("/agents")).body.allowed.length, 1); assert.deepEqual(events(w.hostDir).map((e) => e.type), ["client.allowed", "client.changed", "client.ended", "client.allowed"]);
})));

test("a yes counts only for what was shown: with other rules it is shown again", () => workshop(async (w) => atDoor(w, async (a) => {
  const { body } = await a.post("/agents/act", CLAUDE); w.edit("factories/billing.yaml", "profile: hybrid", "profile: local-only");
  const late = await a.post("/agents/act", { ...CLAUDE, confirmed: body.digest }); assert.equal(late.status, 409); assert.match(late.body.seen.held.join(" "), /everything about billing: it works only on this machine/); assert.equal((await a.get("/agents")).body.allowed.length, 0);
})));

test("what is no name, no place or nothing there is refused with its field, and nobody can say in whose name", () => workshop(async (w) => atDoor(w, async (a) => {
  for (const [body, field] of [[{ ...CLAUDE, name: "" }, "name"], [{ ...CLAUDE, name: "a\nb" }, "name"], [{ ...CLAUDE, name: "x".repeat(41) }, "name"], [{ ...CLAUDE, name: "<b>claude</b>" }, "name"], [{ ...CLAUDE, where: "cloud" }, "where"], [{ ...CLAUDE, about: [] }, "about"], [{ ...CLAUDE, about: ["factory:nowhere"] }, "about"]] as const) { const r = await a.post("/agents/act", body); assert.ok(r.status >= 400 && r.body.field === field, JSON.stringify(r)); }
  assert.equal((await a.post("/agents/act", { ...CLAUDE, by: "human@ben" })).status, 400); assert.equal((await a.get("/agents/one?name=nobody")).status, 404); assert.deepEqual(events(w.hostDir), []);
})));

test("one that nobody allowed is shown until a person leaves it, and what one was given is told without a word of it", () => workshop(async (w) => atDoor(w, async (a) => {
  atClients(w.hostDir, (s) => { s.knock("codex", Date.now()); s.knock("codex", Date.now()); }); assert.deepEqual((await a.get("/agents")).body.asked.map((k: any) => [k.name, k.times]), [["codex", 2]]);
  assert.equal((await a.post("/agents/act", { act: "leave", name: "codex" })).body.done, "leave"); assert.deepEqual((await a.get("/agents")).body.asked, []);
  await a.sure("/agents/act", CLAUDE); await recordClient(w.hostDir, "script:claude", { type: "client.answered", data: { name: "claude", tool: "kiln_module", about: "factory:billing", held: true, served: { files: [{ file: "src/a.ts", from: 0, to: 0 }] } } }); await recordClient(w.hostDir, "script:claude", { type: "client.refused", data: { name: "claude", tool: "kiln_ask", why: "busy", about: "factory:billing" } });
  const one = (await a.get("/agents/one?name=claude")).body; assert.deepEqual(one.given.map((g: any) => [g.asked, g.about, g.got, g.state]), [["a question that needs a model", "billing", "nothing, another one was being answered", "refused"], ["the module of a file", "billing", "src/a.ts", "held"]]); assert.deepEqual([one.asked, one.held], [2, 1]);
})));

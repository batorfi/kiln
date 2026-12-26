// r44 T022 (FR-037, research R9): a question of another agent, answered by a played model: only on this machine, one at a time, and nothing of it stays.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TurnInput } from "#durable/types.ts";
import { BenchStore } from "#bench/store.ts";
import { ensureVault, commitUnitWork } from "#knowledge/vault.ts";
import { factoryIdOf } from "#explore/serve.ts";
import { enterFactory, WorkshopStore } from "#server/factory-registry.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { sourceWith, played } from "../../explore/tests/support/world.ts";
import { put } from "../../knowledge/tests/support/vaults.ts";
import { AgentAnswers } from "../src/agent-answers.ts";
import { atClients } from "../src/agent-service.ts";
import { realWikiPort } from "../src/wiki-port.ts";
import { agentRoom } from "./support/agent-room.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

const Q = "PLANTED-QUESTION: where is the price of tea?", good = (i: TurnInput): unknown => ({ answer: "PLANTED-ANSWER in prices.", claims: [{ text: "Tea costs three.", source: sourceWith(i, "export function price"), quote: 'return name === "tea" ? 3 : 5;' }, { text: "It changes every day.", source: 1, quote: "nothing of this kind is there" }] });
const play = (answer: (i: TurnInput) => unknown) => ({ everyMs: 5, model: async () => played(() => "", { answer }) });
const left = (hostDir: string): unknown => { const b = new BenchStore(hostDir); try { return [b.sessions({ kind: "explore" }).length, b.sessions({ kind: "knowledge" }).length]; } finally { b.close(); } };

test("a question about a space is answered statement by statement with places, how sure each is, model and time, and is deleted", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["space:shop"]); let seen = "", listed: unknown[] = []; const a = await r.ask("kiln_ask", { question: Q }, { client: "zed", play: play((i) => { seen = JSON.stringify(i); const b = new BenchStore(r.w.hostDir); try { listed = b.exploreQuestions(r.space.id); } finally { b.close(); } return good(i); }) });
  assert.ok(a.data, a.text); assert.deepEqual(a.data.statements.map((s: any) => [s.text, s.how, s.places.map((p: any) => p.file)]), [["Tea costs three.", "inferred", ["packages/prices/index.js"]], ["It changes every day.", "not confirmed", []]]); assert.equal(a.data.commit, r.space.commit); assert.equal(a.data.model, "played:1"); assert.match(a.text, /\[not confirmed\] It changes every day/);
  assert.match(seen, /PLANTED-QUESTION/); assert.deepEqual(listed, [], "it is on no list of the person"); assert.deepEqual(left(r.w.hostDir), [0, 0]); for (const p of ["PLANTED-QUESTION", "PLANTED-ANSWER"]) assert.deepEqual(filesContaining(p, [r.w.dir]), [], p);
  const e = r.events().at(-1); assert.deepEqual([e.type, e.data.model, e.data.served.files.map((f: any) => f.file), typeof e.data.seconds], ["client.answered", "played:1", ["packages/prices/index.js"], "number"]);
}));

test("one at a time: the second is told so at once, and lookups go on; what is stopped is stopped and cleared up", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["space:shop"]); let begun: () => void = () => {}; const started = new Promise<void>((y) => { begun = y; }), stop = new AbortController();
  const first = r.ask("kiln_ask", { question: Q }, { client: "zed", signal: stop.signal, play: play((i) => new Promise((_, no) => { begun(); i.signal!.addEventListener("abort", () => no(new Error("aborted"))); })) }); await started;
  const second = await r.ask("kiln_ask", { question: "And milk?" }, { client: "zed", play: play(good) }); assert.match(second.text, /Another question is being answered/); assert.equal(r.events().at(-1).data.why, "busy"); assert.ok((await r.ask("kiln_module", { file: "packages/orders/index.js" }, { client: "zed" })).data);
  stop.abort(); assert.equal((await first).failed, true); assert.deepEqual(left(r.w.hostDir), [0, 0]); assert.equal(atClients(r.w.hostDir, (s) => s.agentQuestion()), null); assert.ok((await r.ask("kiln_ask", { question: "And milk?" }, { client: "zed", play: play(good) })).data);
}));

test("what a killed program left is cleared up by the next question", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["space:shop"]); const b = new BenchStore(r.w.hostDir); let id: string; try { b.setSetting("owner", "human@anna"); id = b.askExplore({ factoryId: "explore-shop", space: r.space.id, mode: "ask", text: Q, commit: r.space.commit, agent: { elsewhere: false } }).sessionId; } finally { b.close(); }
  atClients(r.w.hostDir, (s) => { s.beginAgentQuestion({ token: "dead", pid: 2 ** 30, since: 1, place: r.space.id }); s.nameAgentQuestion("dead", id); }); assert.ok((await r.ask("kiln_ask", { question: "And milk?" }, { client: "zed", play: play(good) })).data); assert.deepEqual(left(r.w.hostDir), [0, 0]); assert.deepEqual(filesContaining("PLANTED-QUESTION", [r.w.dir]), []);
}));

test("without a model on this machine there is no answer, and nothing is spent", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["space:shop", "factory:billing"]); assert.match((await r.ask("kiln_ask", { question: Q, about: "shop" }, { client: "zed" })).text, /has no model yet/); assert.match((await r.ask("kiln_ask", { question: Q, about: "billing" }, { client: "zed" })).text, /does not run now/); assert.equal(r.events().at(-1).data.why, "no model"); assert.deepEqual(left(r.w.hostDir), [0, 0]);
}));

async function running(run: (x: { ask(client: string, question: string): Promise<any>; sent: TurnInput[]; host: string; root: string }) => Promise<void>, o: { remote?: boolean; open?: boolean } = {}): Promise<void> {
  const w = makeWorld(), wiki = join(w.root, "wiki"), shop = join(w.root, "shop"), sent: TurnInput[] = []; if (o.remote) writeFileSync(join(w.config, "providers", "local.yaml"), "id: local\nlocality: remote\nkind: openrouter\n");
  if (o.open) writeFileSync(join(w.config, "factories", "alpha.yaml"), "name: alpha\nprofile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n");
  await ensureVault(wiki); await ensureVault(shop); put(wiki, { "pages/leases.md": "# Leases\n\nA lease lasts 30 seconds.\n", "pages/price.md": "---\nrestricted: true\n---\n# Lease price\n\nA lease costs PLANTED-PRICE.\n" }); await commitUnitWork(wiki, "u", ["pages"], "pages");
  const x = await openResearch(w, (i) => { sent.push(i); return reply(i, [JSON.stringify({ operation: "query", answer: "It lasts thirty seconds.", citedPages: ["factory:leases"] })]); }, undefined, realWikiPort), s = new WorkshopStore(w.host);
  try { const f = enterFactory(w.host, s, w.storeDir, "leases"); for (const [name, where] of [["zed", "here"], ["claude", "elsewhere"]] as const) s.setClient({ name, where, about: [{ key: `factory:${f.factoryId}`, place: w.storeDir }], allowedBy: "human@ana", allowedAt: 1 }); await run({ sent, host: w.host, root: w.root, ask: (client, question) => new AgentAnswers({ hostDir: w.host, configDir: w.config, client, me: () => { const b = new BenchStore(w.host); try { return b.setting("owner") ?? "human@ana"; } finally { b.close(); } } }).call("kiln_ask", { question }, new AbortController().signal) }); } finally { s.close(); await x.close(); w.remove(); }
}
test("a question about a running factory is answered from its knowledge base, and is deleted", () => running(async (x) => {
  const a = await x.ask("zed", "PLANTED-QUESTION how long is a lease?"); assert.ok(a.data, a.text); assert.deepEqual([a.data.state, a.data.answer, a.data.how, a.data.pages.map((p: any) => p.page)], ["answered", "It lasts thirty seconds.", "inferred", ["leases"]]); assert.ok(x.sent.length > 0); assert.deepEqual(left(x.host), [0, 0]); assert.deepEqual(filesContaining("PLANTED-QUESTION", [x.root]), []);
}));
test("a factory whose own model runs elsewhere does not answer another agent", () => running(async (x) => { const a = await x.ask("zed", "how long is a lease?"); assert.match(a.text, /only with a model on this machine/); assert.equal(x.sent.length, 0); }, { remote: true }));
test("asked by one whose model runs elsewhere, the local model does not read a restricted page either, and the answer says that something was held back", () => running(async (x) => {
  const a = await x.ask("claude", "how much does a lease cost, and how long is it?"); assert.ok(a.data, a.text); assert.equal(a.data.heldBack, true); assert.doesNotMatch(JSON.stringify([a, x.sent]), /PLANTED-PRICE|Lease price/); await x.ask("zed", "how much does a lease cost, and how long is it?"); assert.match(JSON.stringify(x.sent), /PLANTED-PRICE/);
}, { open: true }));
test("a local-only factory answers nothing to one whose model runs elsewhere", () => running(async (x) => { const a = await x.ask("claude", "how long is a lease?"); assert.match(a.text, /works only on this machine/); assert.equal(x.sent.length, 0); }));
test("rules that change while the model works count for the answer", () => agentRoom(async (r) => {
  r.allow("claude", "elsewhere", ["space:shop"]); const file = join(r.space.config, "factories", `${factoryIdOf(r.space)}.yaml`), open = "profile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n"; mkdirSync(join(r.space.config, "factories"), { recursive: true }); writeFileSync(file, open); const ok = await r.ask("kiln_ask", { question: Q }, { play: play(good) }); assert.ok(ok.data, ok.text);
  const no = await r.ask("kiln_ask", { question: Q }, { play: play((i) => { writeFileSync(file, "profile: local-only\n"); return good(i); }) }); assert.deepEqual([no.data, no.failed], [undefined, true]); assert.match(no.text, /rules were changed meanwhile/); assert.equal(r.events().at(-1).data.why, "rules"); assert.match(readFileSync(file, "utf8"), /local-only/); assert.deepEqual(left(r.w.hostDir), [0, 0]);
}));

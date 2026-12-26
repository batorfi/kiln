// r44 T021 (FR-033 to FR-035, research R8, SC-005): phrases are planted wherever something is that another agent must not get, and every tool is asked for them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { BenchStore } from "#bench/store.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { atClients } from "../src/agent-service.ts";
import { agentRoom, page, SECRET, type AgentRoom } from "./support/agent-room.ts";

const OPEN = "profile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n    - { category: spec, locality: remote, allow: true }\n    - { category: design, locality: remote, allow: true }\n";
const NO_CUSTOMERS = `${OPEN}    - { category: path-pattern, pattern: "customers", locality: remote, allow: false }\n`;
const PAGES = {
  "pages/late-fees.md": page("Late fees", "A late fee is five percent. The word is PLANTED."), "pages/margin.md": page("Margin of PLANTED-TITLE", "PLANTED-RESTRICTED margin is nine.", "restricted: true\n"), "pages/from-margin.md": page("Made of it", "PLANTED-SOURCE nine as well.", 'sources: ["[[margin]]"]\n'),
  "pages/key.md": page("Keys", `PLANTED key: the token = "${SECRET}" stands here.`), "pages/customers/list.md": page("List", "PLANTED-CUSTOMER Ben Miller."),
};
const every = async (r: AgentRoom, about: string, client = "claude"): Promise<string> => JSON.stringify(await Promise.all(([["kiln_status", {}], ["kiln_territory", {}], ["kiln_who_builds", { paths: ["packages/orders/", "packages/customers/"] }], ["kiln_search", { words: "PLANTED" }], ["kiln_search", { words: "nine" }], ["kiln_search", { words: "customers" }], ["kiln_module", { file: "packages/orders/index.js" }], ["kiln_module", { file: "packages/customers/index.js" }], ["kiln_module", { file: "packages/prices/index.js" }], ["kiln_calls", { from: "packages/orders/index.js:3" }], ["kiln_calls", { from: "packages/prices/index.js:2" }], ["kiln_calls", { from: "packages/customers/index.js:1" }]] as [string, object][]).map(([t, a]) => r.ask(t, { ...a, about }, { client }))));

test("one whose model runs elsewhere gets no restricted page, nor one made from it, and is told that something was held back and not what", () => agentRoom(async (r) => {
  r.w.write("factories/billing.yaml", OPEN); r.pages(PAGES); r.allow("claude", "elsewhere", ["factory:billing"]); r.allow("zed", "here", ["factory:billing"]);
  const s = await r.ask("kiln_search", { words: "PLANTED" }), names = s.data.pages.map((p: any) => p.page).sort(); assert.deepEqual(names, ["customers/list", "key", "late-fees"]); assert.equal(s.data.heldBack, true); assert.match(s.text, /Something was held back\.$/); assert.doesNotMatch(JSON.stringify(s), /[Mm]argin|RESTRICTED|TITLE|SOURCE/);
  const nothing = await r.ask("kiln_search", { words: "nine" }); assert.deepEqual([nothing.data.pages, nothing.data.total, nothing.data.heldBack], [[], 0, true]); const never = await r.ask("kiln_search", { words: "zebra" }); assert.equal(never.data.heldBack, undefined);
  assert.equal((await r.ask("kiln_search", { words: "PLANTED" }, { client: "zed" })).data.pages.length, 5, "a model on this machine may read them"); assert.doesNotMatch(await every(r, "billing"), /PLANTED-(RESTRICTED|TITLE|SOURCE)/);
  const noted = r.events().filter((e) => e.data.tool === "kiln_search"); assert.equal(noted[0].data.held, true); assert.doesNotMatch(JSON.stringify(noted.filter((e) => e.data.name === "claude")), /margin/i);
}));

test("a secret goes to nobody, wherever the model runs", () => agentRoom(async (r) => {
  r.w.write("factories/billing.yaml", OPEN); r.pages(PAGES); r.allow("claude", "elsewhere", ["factory:billing"]); r.allow("zed", "here", ["factory:billing"]); await r.feature("r1", `Fees ${SECRET}`, [`packages/${SECRET}/**`]);
  for (const client of ["claude", "zed"]) { const all = await every(r, "billing", client); assert.ok(!all.includes(SECRET), client); assert.match(all, /secret withheld/); } assert.ok(!readFileSync(join(r.w.hostDir, "events.jsonl"), "utf8").includes(SECRET)); assert.equal((await r.ask("kiln_status", {}, { client: "zed" })).data.heldBack, true);
}));

test("a rule about names holds paths, pages, modules, calls and features back, wherever it stands among the rules", () => agentRoom(async (r) => {
  r.w.write("factories/billing.yaml", NO_CUSTOMERS); r.pages(PAGES); r.allow("claude", "elsewhere", ["factory:billing"]); await r.feature("r1", "Import of customers", ["packages/orders/**"]); await r.feature("r2", "Late fees", ["packages/customers/**", "packages/prices/**"]);
  const all = await every(r, "billing"); assert.doesNotMatch(all, /customers|PLANTED-CUSTOMER|Miller/);
  const m = await r.ask("kiln_module", { file: "packages/orders/index.js" }); assert.deepEqual([m.data.uses, m.data.heldBack], [["prices"], true]); const c = await r.ask("kiln_calls", { from: "packages/orders/index.js:3" }); assert.deepEqual([c.data.places.map((p: any) => p.name), c.data.calls, c.data.heldBack], [["total", "price"], [{ from: 0, to: 1 }], true]);
  const gone = await r.ask("kiln_module", { file: "packages/customers/index.js" }), never = await r.ask("kiln_module", { file: "packages/customer/index.js" }); assert.equal(gone.text, never.text, "held back and not there are one answer"); const w = await r.ask("kiln_who_builds", { paths: ["packages/orders/"] }); assert.equal(w.data.verdict, "not known"); assert.equal(w.data.heldBack, true);
}));

test("a factory that lets no text leave gives names and places only; one that is local-only, or whose rules cannot be read, gives nothing", () => agentRoom(async (r) => {
  r.pages(PAGES); r.allow("claude", "elsewhere", ["factory:billing", "space:shop"]); const about = "billing", s = await r.ask("kiln_search", { words: "late fee", about }); assert.deepEqual([s.data.pages[0].title, s.data.pages[0].lines, s.data.heldBack], ["Late fees", [], true]); assert.ok((await r.ask("kiln_module", { file: "packages/orders/index.js", about })).data.module); assert.match((await r.ask("kiln_ask", { question: "What is a late fee?", about })).text, /let no text of pages or code leave/);
  r.w.edit("factories/billing.yaml", "profile: hybrid", "profile: local-only"); const none = await every(r, "billing"); assert.doesNotMatch(none, /orders|Late fees|structured|"data"/); assert.match(none, /works only on this machine/); assert.equal(r.events().at(-1).data.why, "rules");
  assert.match(await every(r, "shop"), /works only on this machine/, "a space begins so too"); r.w.write("factories/billing.yaml", "profile: [\n"); assert.match((await r.ask("kiln_status", { about })).text, /cannot read the rules/); r.allow("zed", "here", ["factory:billing"]); assert.ok((await r.ask("kiln_status", {}, { client: "zed" })).data, "for one on this machine there is nothing to weigh");
}));

test("what is a person's own is in no answer: notebook, Feed, own questions and research", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["factory:billing", "space:shop"]); const b = new BenchStore(r.w.hostDir); try { b.setSetting("owner", "human@anna"); b.askExplore({ factoryId: "explore-shop", space: r.space.id, mode: "ask", text: "PLANTED-QUESTION", commit: r.space.commit }); b.askKnowledge({ factoryId: "billing", text: "PLANTED-ASKED", scopes: ["factory"], model: "m", place: "local" }); b.createSession({ kind: "research", factoryId: "billing", question: "PLANTED-RESEARCH" } as never); } finally { b.close(); }
  atClients(r.w.hostDir, (s) => s.captureItem({ kind: "text", contentHash: "PLANTED-FEED", source: "PLANTED-FEED", secretFlagged: false }, 1));
  for (const about of ["billing", "shop"]) assert.doesNotMatch(await every(r, about, "zed"), /PLANTED-/);
}));

test("a warning about a page does not tell what another page says", () => agentRoom(async (r) => {
  r.w.write("factories/billing.yaml", OPEN); r.pages(PAGES); r.allow("claude", "elsewhere", ["factory:billing"]); r.allow("zed", "here", ["factory:billing"]); const a = await openAdminWriter(r.w.store); try { await a.run("test:finding", "test.finding", {}, async (tx) => { Object.assign(await tx.doc<Record<string, unknown>>("kiln.wiki-finding", "f1", {}), { id: "f1", status: "open", kind: "contradiction", page: "pages/late-fees.md", text: "[[late-fees]] and [[margin]] contradict each other: PLANTED-FINDING nine" }); return {}; }); } finally { await a.close(); }
  const [far, near] = [await r.ask("kiln_search", { words: "late fee" }), await r.ask("kiln_search", { words: "late fee" }, { client: "zed" })]; assert.deepEqual([far.data.pages[0].warnings.includes("Contradicted"), far.data.heldBack], [true, true]); assert.doesNotMatch(JSON.stringify(far), /PLANTED-FINDING|margin/); assert.match(JSON.stringify(near), /PLANTED-FINDING/);
}));

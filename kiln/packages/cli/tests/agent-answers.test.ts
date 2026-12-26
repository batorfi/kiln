// r44 T020 (FR-030, FR-031, FR-036, FR-038, FR-039): what another agent gets: the same as a person in the terminal, with place, commit and how sure it is, and what is noted of it.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { AgentAnswers } from "../src/agent-answers.ts";
import { atClients } from "../src/agent-service.ts";
import { agentRoom, page } from "./support/agent-room.ts";
import { kiln } from "./support/kiln.ts";
import { both, does, page as teamPage, sure, teamRoom, type Side } from "./support/team-room.ts";
import { enterFactory, WorkshopStore } from "#server/factory-registry.ts";
import { openAdminWriter } from "#durable/admin.ts";

test("modules, calls and pages come with their place and commit, as the commands of the terminal say them", () => agentRoom(async (r) => {
  r.allow("claude", "here", ["factory:billing", "space:shop"]); r.pages({ "pages/late-fees.md": page("Late fees", "A late fee is five percent.\nIt is asked once.") });
  const m = await r.ask("kiln_module", { file: "packages/prices/index.js", about: "billing" }); assert.deepEqual([m.data.module, m.data.usedBy, m.data.how, m.data.about], ["prices", ["orders"], "measured", "billing"]); assert.equal(m.data.commit, r.space.commit); assert.match(m.text, /Used by: orders\./);
  const c = await r.ask("kiln_calls", { from: "packages/orders/index.js:5", about: "billing" }); assert.deepEqual(c.data.places.map((p: any) => `${p.name} ${p.file}:${p.line}`), ["total packages/orders/index.js:3", "price packages/prices/index.js:1", "note packages/customers/index.js:1"]); assert.match(c.text, /Measured at commit [0-9a-f]{8}/);
  const s = await r.ask("kiln_search", { words: "late fee", about: "billing" }); assert.deepEqual([s.data.total, s.data.pages[0].title, s.data.pages[0].path], [1, "Late fees", "pages/late-fees.md"]); assert.match(s.data.pages[0].commit, /^[0-9a-f]{40}$/); assert.match(s.text, /five percent/); assert.match(s.text, /not labelled/);
  const map = await kiln(["explore", "map", "shop", "--host-dir", r.w.hostDir, "--config-dir", r.w.configDir, "--by", "anna", "--json"]); assert.equal(map.code, 0, map.stderr); const mod = JSON.parse(map.stdout).modules.find((x: any) => x.id === "prices");
  const inSpace = await r.ask("kiln_module", { file: "packages/prices/index.js", about: "shop" }); assert.deepEqual(inSpace.data.usedBy, mod.usedBy); assert.equal((await r.ask("kiln_status", { about: "shop" })).data.scan, "done"); assert.equal((await r.ask("kiln_territory", { about: "shop" })).data.writes, false);
  assert.deepEqual(r.events().filter((e) => e.data.tool === "kiln_module").at(-1).data, { name: "claude", tool: "kiln_module", about: "space:shop", held: false, served: { files: [{ file: "packages/prices/index.js", from: 0, to: 0, commit: r.space.commit }], pages: ["factory:codebase/modules/prices"] } });
}));

test("who builds here: somebody, nobody, or not known, because a feature may write anywhere", () => agentRoom(async (r) => {
  r.allow("claude", "here", ["factory:billing"]); const who = (paths: string[]) => r.ask("kiln_who_builds", { paths }); assert.equal((await who(["packages/orders/"])).data.verdict, "nobody");
  await r.feature("r1", "Late fees", ["packages/orders/**"]); await r.feature("r0", "Finished", ["docs/**"], { ended: true });
  const some = await who(["./packages/orders/index.js", "docs/"]); assert.equal(some.data.verdict, "somebody"); assert.deepEqual(some.data.features.map((f: any) => f.name), ["Late fees"]); assert.match(some.text, /billing: "Late fees", in packages\/orders\/\*\*/); assert.equal((await who(["docs/"])).data.verdict, "nobody", "what is finished holds nothing");
  await r.feature("r2", "Anything"); const maybe = await who(["docs/"]); assert.equal(maybe.data.verdict, "not known"); assert.match(maybe.text, /"Anything" is under way and may write anywhere/);
  assert.deepEqual((await r.ask("kiln_territory")).data.features.map((f: any) => [f.name, f.paths, f.limited]).sort(), [["Anything", null, false], ["Late fees", ["packages/orders/**"], true]]); assert.equal((await r.ask("kiln_status")).data.running, false);
}));

test("a team's claims count, with their age; without a copy that a person confirmed it is not known", () => teamRoom(async (t) => {
  const { ann, ben } = t; await both(t); await sure(ann, { act: "propose", what: "item", name: "Refunds" }); await sure(ann, { act: "publish" }); await does(ben, { act: "fetch" }); const p = (await teamPage(ben)).waits.proposals[0]; await does(ben, { act: "sign", proposal: p.id, digest: (await ben.web.get(`/team/proposal?id=${p.id}`)).body.digest });
  await ben.team("publish"); await does(ann, { act: "fetch" }); const c = await does(ann, { act: "claim", item: (await teamPage(ann)).roadmap[0].id }); await does(ann, { act: "narrow", claim: c.id, paths: "src/pay/**" }); await ann.team("publish"); await does(ben, { act: "fetch" });
  const at = async (s: Side) => { const store = join(s.configDir, "factories", "shop", "store"); await (await openAdminWriter(store)).close(); const w = new WorkshopStore(s.hostDir); try { enterFactory(s.hostDir, w, store, "shop"); w.setClient({ name: "claude", where: "here", about: [{ key: `factory:${w.listFactories()[0]!.factoryId}`, place: store }], allowedBy: `human@${s.name}`, allowedAt: 1 }); } finally { w.close(); } return (paths: string[]) => new AgentAnswers({ hostDir: s.hostDir, configDir: s.configDir, client: "claude", me: () => `human@${s.name}` }).call("kiln_who_builds", { paths }, new AbortController().signal) as Promise<any>; };
  const bens = await at(ben), old = new Date(Date.now() - 3 * 3_600_000); for (const f of ["FETCH_HEAD", "HEAD"]) if (existsSync(join(ben.repo, ".git", f))) utimesSync(join(ben.repo, ".git", f), old, old);
  const r = await bens(["src/pay/card.ts"]); assert.equal(r.data.verdict, "somebody", r.text); assert.deepEqual(r.data.team.claims.map((x: any) => [x.by, x.item, x.paths]), [["anna", "Refunds", ["src/pay/**"]]]); assert.match(r.text, /as they were 3 hours ago/); assert.equal((await bens(["src/other/"])).data.verdict, "nobody");
  assert.match((await (await at(ann))(["src/pay/"])).text, /this workshop: "Refunds"/);
  const trust = join(ben.hostDir, "team-trust.json"); assert.ok(existsSync(trust)); (await import("node:fs")).rmSync(trust); const none = await bens(["src/pay/"]); assert.equal(none.data.verdict, "not known"); assert.match(none.text, /no copy of its claims that a person confirmed/);
}));

test("only who was allowed gets anything, about what was allowed, from the moment on that it changes; no refusal says what else there is", () => agentRoom(async (r) => {
  const none = await r.ask("kiln_status"); assert.equal(none.failed, true); assert.match(none.text, /Nobody has allowed "claude"/); assert.equal(none.data, undefined); for (let i = 0; i < 5; i++) await r.ask("kiln_search", { words: "orders" });
  assert.deepEqual(r.events().map((e) => [e.type, e.data.why]), [["client.refused", "not allowed"]], "noted once a minute"); assert.equal((await r.service.list()).asked[0]!.times, 6);
  r.allow("claude", "here", ["factory:billing"]); assert.ok((await r.ask("kiln_status")).data); const space = await r.ask("kiln_status", { about: "shop" }), made = await r.ask("kiln_status", { about: "nowhere" }); assert.equal(space.text, made.text); assert.match(space.text, /only about: billing/); assert.deepEqual(r.events().slice(-2).map((e) => [e.data.why, e.data.about]), [["not this one", "space:shop"], ["not this one", undefined]]);
  await r.service.act({ act: "end", name: "claude" }); assert.equal((await r.ask("kiln_status")).failed, true);
  atClients(r.w.hostDir, (s) => s.setClient({ name: "claude", where: "here", about: [{ key: "space:shop", place: "another-one" }], allowedBy: "human@anna", allowedAt: 1 })); assert.match((await r.ask("kiln_status", { about: "shop" })).text, /nothing left that you may ask about/, "a new space of the same name is another one");
}));

test("fields that are wrong are told to the agent, and nothing that it typed is noted", () => agentRoom(async (r) => {
  r.allow("claude", "here", ["factory:billing", "space:shop"]); assert.match((await r.ask("kiln_status")).text, /which one you mean: billing, shop/); const n = r.events().length, about = "billing";
  for (const [tool, args] of [["kiln_search", {}], ["kiln_search", { words: "x".repeat(201) }], ["kiln_search", { words: "a", more: 1 }], ["kiln_who_builds", { paths: [] }], ["kiln_who_builds", { paths: ["../../etc/passwd"] }], ["kiln_who_builds", { paths: ["/etc"] }], ["kiln_who_builds", { paths: "src" }], ["kiln_module", { file: "a/../../b" }], ["kiln_calls", { from: "packages/orders/index.js" }], ["kiln_ask", { question: " " }]] as const) { const x = await r.ask(tool, { ...args, about }); assert.equal(x.failed, true, JSON.stringify(args)); assert.equal(x.data, undefined); }
  assert.equal(r.events().length, n); assert.equal((await r.ask("kiln_module", { file: "PLANTED/path.js", about })).failed, true); await r.ask("kiln_who_builds", { paths: ["PLANTED/other"], about }); await r.ask("kiln_search", { words: "PLANTED", about }); await r.ask("kiln_status", { about: "PLANTED" });
  assert.doesNotMatch(readFileSync(join(r.w.hostDir, "events.jsonl"), "utf8"), /PLANTED/);
}));

test("an agent changes nothing: the repository, the pages, the records and the settings are the same after every tool", () => agentRoom(async (r) => {
  r.allow("claude", "elsewhere", ["factory:billing", "space:shop"]); await r.feature("r1", "Late fees", ["packages/orders/**"]);
  const state = (): string => { const out: string[] = [], go = (d: string): void => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) go(p); else if (!/\.sqlite-(wal|shm)$|\/index$/.test(p)) out.push(`${p} ${statSync(p).size} ${statSync(p).mtimeMs}`); } }; for (const d of [r.repo, r.wiki, r.w.configDir, r.space.dir]) go(d); return out.join("\n"); }, before = state();
  for (const about of ["billing", "shop"]) for (const [tool, args] of [["kiln_status", {}], ["kiln_territory", {}], ["kiln_who_builds", { paths: ["packages/orders/"] }], ["kiln_search", { words: "orders" }], ["kiln_module", { file: "packages/orders/index.js" }], ["kiln_calls", { from: "packages/orders/index.js:3" }], ["kiln_ask", { question: "What is a late fee?" }]] as const) await r.ask(tool, { ...args, about });
  assert.equal(state(), before);
}));

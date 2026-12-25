// r54 T007, T014, T016 (FR-008 to FR-010, FR-012, SC-003, SC-010): every place, there and back, and with an end in between. The target is compared with before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { captureItem, WorkshopStore, writeRawContent } from "#server/feed-store.ts";
import { makeNeedsApi } from "#server/needs.ts";
import { FeedService, FeedUnreachable, type Place, type Reach } from "../src/feed-service.ts";
import { renderBrief } from "../src/brief-text.ts";
import { git, withActs, type ActRig } from "./support/acts.ts";
import { json } from "./support/kiln.ts";

const ANA = "human@ana", TEXT = "Exports lose the last row.\nPHRASE";
const WALK = { flow: "v2" as const, facts: { paths: ["src/a.ts"], labels: [], journeys: [] } };
const add = (r: ActRig, text = TEXT): string => { const s = new WorkshopStore(r.w.host); try { const i = captureItem(r.w.host, s, { kind: "text", contentHash: text, source: "test", secretFlagged: false, way: "terminal", by: ANA }, 1); writeRawContent(r.w.host, i.id, Buffer.from(text)); return i.id; } finally { s.close(); } };
const service = (r: ActRig): FeedService => new FeedService({ hostDir: r.w.host, configDir: r.w.config, owner: "ana" });
const reach = (r: ActRig): Reach => ({ store: r.w.storeDir, act: (k, c, by) => r.o.f.feedAct(k, c, by), ingest: (n, t, f, by) => r.o.f.wikiIngest(n, t, f, by) as never });
const pointers = (r: ActRig): string => readRoadmapBrief(r.w.config).pointers.join("\n");
const gate = async (r: ActRig): Promise<string> => { await r.o.f.walks.admit("a", "fast", WALK); return (await r.o.f.walks.next("fast")).openGate!.gateId; };
const brief = async (r: ActRig, id: string): Promise<string> => renderBrief((await r.o.f.brief(id))!);
/** What stands at each place because of the item. */
const there: Record<Place, (r: ActRig, gate: string) => Promise<boolean>> = {
  "roadmap-input": async (r) => pointers(r).includes("(item "),
  suggestion: async (r) => (await makeNeedsApi({ features: new Map(), signals: new Map(), health: new Map() } as never, r.w.host).worthKnowing()).some((x) => /From your feed: Exports lose.*kiln feed item --id/.test(x.headline)),
  "gate-evidence": async (r, g) => (await brief(r, g)).includes("PHRASE"),
  "step-question": async (r) => JSON.stringify(await r.o.f.feedAct("look", { do: "state", place: "step-question", target: "plan" }, ANA)).includes("there"),
  "knowledge-page": async (r) => existsSync(join(r.wiki, "raw")), "not-now": async () => false,
};
const target = (to: Place, g: string): string | null => (to === "gate-evidence" ? g : to === "step-question" ? "plan" : null);

test("evidence is shown at its gate with its text and its person, goes when it is taken back, and stays once the gate is decided", () => withActs(async (r) => {
  const g = await gate(r), id = add(r), to = ["feed", "route", "--id", id, "--destination", "gate-evidence", "--target", g, "--store", r.w.storeDir, "--host-dir", r.w.host, "--config-dir", r.w.config];
  const asked = await r.run(...to, "--json"); assert.equal(asked.code, 1); assert.match(json(asked).shown, /Everybody at the gate[\s\S]*with your name[\s\S]*PHRASE/); assert.ok(!(await brief(r, g)).includes("PHRASE"), "nothing before the yes");
  const sent = json(await r.run(...to, "--yes", "--json")); assert.equal(sent.routing.state, "active");
  assert.match(await brief(r, g), /From a person's Feed\n {2}Exports lose the last row\.\n {4}ana put it here on .*No judge has seen it\. Where it is from: kiln feed item --id .*\n {4}\| Exports lose the last row\.\n {4}\| PHRASE/);
  const back = await r.run("feed", "unroute", "--routing", sent.routing.id, "--host-dir", r.w.host, "--config-dir", r.w.config); assert.equal(back.code, 0, back.stderr); assert.match(back.stdout, /waits again/); assert.ok(!(await brief(r, g)).includes("PHRASE"));
  const s = service(r);
  try {
    const again = (await s.route(id, "gate-evidence", { target: g, reach: async () => reach(r) })).routing!, shown = (await r.o.f.brief(g))!, open = (await r.o.f.walks.next("fast")).openGate!;
    assert.equal((await r.o.f.gates.submit(g, "m", { kind: "approve", decidedBy: ANA, briefRef: open.briefRef, stateVersion: shown.stateVersion, admit: {} } as never)).status, "committed");
    await assert.rejects(s.unroute(again.id, async () => reach(r)), /decided/); assert.equal(s.store.getRouting(again.id)!.state, "used"); assert.equal(s.view(s.must(id)).standing, "dealt-with");
  } finally { s.close(); }
}));

test("each place: chosen twice at once it is there once; taken back it is as before", () => withActs(async (r) => {
  const g = await gate(r), one = service(r), two = service(r);
  try {
    for (const to of ["roadmap-input", "suggestion", "gate-evidence", "step-question"] as const) {
      const id = add(r, `${TEXT} ${to}`), o = { target: target(to, g), reach: async () => reach(r) }, was = pointers(r);
      const both = await Promise.allSettled([one.route(id, to, o), two.route(id, to, o)]);
      assert.deepEqual(both.map((x) => x.status).sort(), ["fulfilled", "rejected"], to);
      const [done] = one.store.listRoutings(id); assert.equal(one.store.listRoutings(id).length, 1); assert.equal(done.state, "active");
      if (to === "step-question") assert.equal(((await r.o.f.feedAct(done.id, { do: "state", place: to, target: "plan" }, ANA)) as { is: string }).is, "there"); else assert.equal(await there[to](r, g), true, to);
      if (to === "roadmap-input") { assert.equal(pointers(r).split(`(item ${id})`).length, 2); one.store.writeProposal(id, "other words", {}, [], "m", 5); }
      assert.equal((await two.unroute(done.id, async () => reach(r))).state, "taken-back"); assert.equal(one.view(one.must(id)).standing, to === "roadmap-input" ? "waiting" : "unsorted");
      if (to === "gate-evidence" || to === "suggestion") assert.equal(await there[to](r, g), false);
      if (to === "roadmap-input") assert.ok(!pointers(r).includes(id) || was.includes(id), "found by its identifier, though its words had changed");
      await assert.rejects(one.unroute(done.id, async () => reach(r)), /does not stand/);
    }
    const id = add(r, "aside"); assert.equal((await one.route(id, "not-now")).routing, null); assert.equal(one.view(one.must(id)).standing, "dealt-with"); assert.deepEqual(one.store.listRoutings(id), []);
  } finally { one.close(); two.close(); }
}));

for (const when of ["before", "after"] as const) test(`ended ${when} the factory did it: it is carried on, and is there once`, () => withActs(async (r) => {
  const g = await gate(r), s = service(r), broken = reach(r);
  const cut = <A extends unknown[]>(f: (...a: A) => Promise<never>) => async (...a: A): Promise<never> => { if (when === "after") await f(...a); throw new Error("the connection is gone"); };
  const bad: Reach = { ...broken, act: cut(broken.act as never) as never, ingest: cut(broken.ingest as never) as never };
  try {
    for (const to of ["gate-evidence", "step-question", "knowledge-page"] as const) {
      const id = add(r, `${TEXT} ${to}`);
      await assert.rejects(s.route(id, to, { target: target(to, g), reach: async () => bad }), /connection is gone/);
      const [c] = s.store.listRoutings(id); assert.equal(c.state, "sending"); assert.equal(s.view(s.must(id)).standing, "dealt-with", "it does not wait for a second choice");
      await s.carryOn(); assert.equal(s.store.getRouting(c.id)!.state, "sending", "it needs the factory");
      await s.carryOn(reach(r)); await s.carryOn(reach(r));
      assert.equal(s.store.getRouting(c.id)!.state, "active", `${to}: ${s.store.getRouting(c.id)!.detail.why}`); assert.equal(s.store.listRoutings(id).length, 1);
      if (to === "knowledge-page") assert.equal(git(r.wiki, "ls-files", "raw").trim(), `raw/feed-${id}.md`);
    }
    assert.equal((await brief(r, g)).split("| PHRASE").length, 2);
  } finally { s.close(); }
}));

test("without its factory nothing is saved, and nothing is said to be taken back", () => withActs(async (r) => {
  const g = await gate(r), id = add(r), s = service(r), gone = async (): Promise<Reach> => { throw new FeedUnreachable("no factory"); };
  try {
    await assert.rejects(s.route(id, "gate-evidence", { target: g, reach: gone }), FeedUnreachable); assert.deepEqual(s.store.listRoutings(id), []);
    const c = (await s.route(id, "gate-evidence", { target: g, reach: async () => reach(r) })).routing!;
    await assert.rejects(s.unroute(c.id, gone), FeedUnreachable); assert.equal(s.store.getRouting(c.id)!.state, "active");
  } finally { s.close(); }
}));

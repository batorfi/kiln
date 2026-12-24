// r56 T005, T012 (FR-003 to FR-007, FR-077): which knowledge bases there are, who may write, and one page with all that is known of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mayWrite, openKnowledge, overview, pageView, type KnowledgeCtx } from "../src/knowledge-service.ts";
import { commit, page, put } from "../../knowledge/tests/support/vaults.ts";
import { withKnowledge, type Laid } from "./support/knowledge.ts";

const open = (v: Laid, findings: Awaited<ReturnType<KnowledgeCtx["findings"]>> = []): KnowledgeCtx => ({ ...openKnowledge({ store: v.store, hostDir: v.host }), findings: async () => findings });

test("the factory's, the workshop's and the team's are covered, each once, and the pinned copies are not shown twice", () => withKnowledge(async (v) => {
  const c = open(v); assert.deepEqual(c.bases, [{ scope: "factory", path: v.factory }, { scope: "workshop", path: v.workshop }, { scope: "team", path: v.team }]); assert.equal(c.code, v.code);
  const o = await overview(c), all = o.kinds.flatMap((k) => k.pages);
  assert.equal(o.total, 52); assert.deepEqual(all.filter((p) => p.name === "retry-policy").map((p) => p.scope).sort(), ["factory", "workshop"]);
  assert.deepEqual(Object.fromEntries(o.flags.map((f) => [f.flag, [f.yes, f.unknown]])), { restricted: [2, 0], drifted: [1, 1], due: [1, 0], orphaned: [1, 0] });
}));
test("without a team there is none", () => withKnowledge(async (v) => assert.deepEqual(open(v).bases.map((b) => b.scope), ["factory", "workshop"]), { team: false }));

test("Curators write in the factory's, everybody in the workshop's, nobody in the team's; who has the role is said", () => withKnowledge(async (v) => {
  const c = open(v); assert.deepEqual(mayWrite(c, "factory", "human@ana"), { may: true }); assert.deepEqual(mayWrite(c, "factory", "ana"), { may: true });
  assert.deepEqual(mayWrite(c, "factory", "human@ben"), { may: false, why: "only a Curator writes in this factory's knowledge", who: ["ana"] });
  assert.deepEqual(mayWrite(c, "workshop", "human@ben"), { may: true }); assert.equal(mayWrite(c, "team", "human@ana").may, false);
  assert.equal(mayWrite(c, "factory", "script:ana").may, false);
}));

test("a page says where it is, who changed it, what it cites, where its links lead and who leads to it", () => withKnowledge(async (v) => {
  put(v.factory, { "pages/hub.md": page("Hub", "To [[retry-policy]], [[idempotency-keys]], [[nowhere]] and [[billing-retries|the rule]].\n\n| a |\n|---|\n| 1 |", ["sources: [source-1]", `code: ["src/calm.ts@${v.first}"]`]) }); commit(v.factory);
  const p = (await pageView(open(v, [{ id: "f1", page: "pages/hub.md", text: "too long", status: "open", openedAt: 5 }]), "factory", "hub"))!;
  assert.equal(p.file, `${v.factory}/pages/hub.md`); assert.equal(p.changed?.by, "KILN fixture"); assert.equal(p.said, "external · exploratory"); assert.deepEqual(p.sources, ["source-1"]); assert.deepEqual(p.cites, [`src/calm.ts@${v.first}`]);
  assert.deepEqual(p.links.map((l) => [l.to, l.exists, l.scope]), [["retry-policy", true, "factory"], ["idempotency-keys", true, "team"], ["nowhere", false, undefined], ["billing-retries", true, "factory"]]);
  assert.ok(p.parts.some((x) => x.kind === "table")); assert.deepEqual(p.findings, [{ id: "f1", text: "too long", since: 5 }]);
  assert.ok((await pageView(open(v), "factory", "billing-retries"))!.linkedFrom.some((x) => x.name === "hub"));
  assert.equal((await pageView(open(v), "workshop", "retry-policy"))!.linkedFrom.length, 0); // the factory's own page of this name is meant there
}));

test("a broken page is shown with what is wrong; a concept says that it is one; what is not listed is null", () => withKnowledge(async (v) => {
  put(v.factory, { "pages/concept/orders.md": page("Orders", "An idea.") }); commit(v.factory);
  assert.match((await pageView(open(v), "factory", "broken"))!.problem!, /^the properties at the top of this file are broken/); assert.equal((await pageView(open(v), "factory", "concept/orders"))!.concept, true);
  for (const [s, n] of [["factory", "../../../../../outside"], ["factory", "link"], ["nowhere", "hub"], ["team", "billing-retries"]]) assert.equal(await pageView(open(v), s, n), null);
  assert.ok(JSON.stringify((await pageView(open(v), "factory", "hostile"))!.parts).includes("<script>alert(1)</script>")); // as text, for the screen to set as text
}));

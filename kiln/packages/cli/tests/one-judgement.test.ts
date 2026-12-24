// r56 T004 (FR-013, SC-002): a gate brief and `kiln wiki query` say the same of a page, for every prepared page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import type { WikiFindingDocData } from "#durable/types.ts";
import { BenchStore } from "#bench/store.ts";
import { sayFlag } from "#knowledge/flags.ts";
import { flagWords, makeRealLabelsPort } from "../src/labels-port.ts";
import { viewOf } from "../src/knowledge-questions.ts";
import type { KnowledgeCtx } from "../src/knowledge-service.ts";
import { sayQuestion } from "../src/question-commands.ts";
import { withVaults } from "../../knowledge/tests/support/vaults.ts";

test("a brief shows every flag of every page, in the one judge's words", () => withVaults(async (v) => {
  const findings = async (): Promise<WikiFindingDocData[]> => [{ id: "f", page: "pages/retention.md", text: "contradicts another page", status: "open" }];
  const pages = readdirSync(join(v.factory, "pages")).filter((p) => p !== "link.md").map((p) => `pages/${p}`), words = await flagWords(v.factory, pages, v.code, { findings }), brief = await makeRealLabelsPort(v.factory, v.code, { findings }).describe(pages);
  assert.ok(pages.length >= 49);
  for (const p of pages) for (const w of words[p]) assert.ok(brief[p].includes(w), `${p}: ${brief[p]}`);
  assert.equal(brief["pages/note-1.md"], "external · exploratory"); // nothing to say, and it is not called good
  assert.match(brief["pages/billing-retries.md"], /^external · exploratory · Drifted \(src\/retry\.ts has changed since/);
  assert.match(brief["pages/lost-commit.md"], /Drifted: unknown/); assert.match(brief["pages/rests-on-contract.md"], /Restricted \(it rests on contract/); assert.match(brief["pages/retention.md"], /Contradicted/);
}));

test("findings that cannot be read are said to be unknown, and take no other flag away", () => withVaults(async (v) => {
  const brief = await makeRealLabelsPort(v.factory, v.code, { findings: async () => { throw new Error("busy"); } }).describe(["pages/contract.md"]);
  assert.match(brief["pages/contract.md"], /Restricted .*Contradicted: unknown \(the open findings cannot be read\)/);
}));

test("an answer says of each page it was drawn from what a brief says", () => withVaults(async (v) => {
  const names = ["billing-retries", "lost-commit", "contract", "rests-on-contract", "retention", "lonely", "note-1"], cited = names.map((n) => `pages/${n}.md`), findings = async (): Promise<WikiFindingDocData[]> => [{ id: "f-1", page: "pages/retention.md", text: "contradicts another page", status: "open" }], store = new BenchStore(join(v.dir, "home"));
  try {
    const ctx: KnowledgeCtx = { bases: [{ scope: "factory", path: v.factory }], code: v.code, configDir: v.dir, findings }, q = store.askKnowledge({ factoryId: "a", text: "How often?", scopes: ["factory"], model: "m", place: "local" });
    store.setState(q.sessionId, "waiting"); store.setState(q.sessionId, "running"); store.setState(q.sessionId, "complete");
    store.setKnowledgeAnswer(q.sessionId, JSON.stringify({ state: "answered", text: "Three.", cited: names.map((page) => ({ scope: "factory", page, title: page })), removed: [], read: [], heldBack: 0, missing: "" }));
    const shown = await viewOf(store, store.knowledgeQuestion(q.sessionId)!, ctx), words = await flagWords(v.factory, cited, v.code, { findings });
    assert.deepEqual(shown.cited!.map((c) => c.flags.map(sayFlag)), cited.map((p) => words[p])); assert.equal(shown.cited!.filter((c) => c.flags.length > 0).length, 6);
    for (const w of words["pages/contract.md"]) assert.ok(sayQuestion(shown).includes(w));
  } finally { store.close(); }
}));

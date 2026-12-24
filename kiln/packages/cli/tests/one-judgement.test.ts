// r56 T004 (FR-013, SC-002): a gate brief and `kiln wiki query` say the same of a page, for every prepared page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { openFactory } from "#durable/factory.ts";
import type { LaneApi, WikiFindingDocData } from "#durable/types.ts";
import { commitLintFinding } from "#knowledge/store.ts";
import { flagWords, makeRealLabelsPort } from "../src/labels-port.ts";
import { makeWikiPort } from "../src/wiki-port.ts";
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

test("an answer in the terminal says of each cited page what a brief says", () => withVaults(async (v) => {
  const cited = ["billing-retries", "lost-commit", "contract", "rests-on-contract", "retention", "lonely", "note-1"].map((n) => `pages/${n}.md`), held = new Set<number>(), store = join(v.dir, "store");
  const lane: LaneApi = { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) };
  const f = await openFactory({ store, lane, workers: { runTurn: async () => ({ kind: "done", result: { label: "done", results: [JSON.stringify({ operation: "query", answer: "Three.", citedPages: cited })] } }) } });
  try {
    await f.ready;
    await commitLintFinding(f.commands, "f-1", "pages/retention.md", "contradicts another page", "human@ana");
    const r = (await makeWikiPort(v.code, store).query(f, v.factory, "ollama:stand-in", "How often?", undefined, undefined, "human@ana")) as { standing?: Record<string, string> };
    const words = await flagWords(v.factory, cited, v.code, { findings: async () => [{ id: "f-1", page: "pages/retention.md", text: "contradicts another page", status: "open" }] });
    assert.deepEqual(r.standing, Object.fromEntries(cited.filter((p) => words[p].length > 0).map((p) => [p, words[p].join("; ")])));
    assert.equal(Object.keys(r.standing ?? {}).length, 6);
  } finally { await f.close(); }
}));
